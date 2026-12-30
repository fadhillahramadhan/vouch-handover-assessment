import { createHash, randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise'
import { hotelZone, type HandoverRequest, type Report, type Source, type Item } from './contract.js'
import { analyzeHandover } from './handover.js'
import type { Observation } from './extract.js'

export type Identity = { hotelId: string; hotelCode: string; userId: string; name: string }
type KeyRow = RowDataPacket & { id: string }

export function connectDatabase(uri: string) {
  const pool = mysql.createPool({
    uri, supportBigNumbers: true, bigNumberStrings: true,
    timezone: 'Z', dateStrings: true, connectionLimit: 8,
  })
  pool.on('connection', conn => {
    conn.query("SET SESSION time_zone = '+00:00'")
  })
  return pool
}

export function utcSql(iso: string) {
  return DateTime.fromISO(iso, { setZone: true }).toUTC().toFormat('yyyy-MM-dd HH:mm:ss.SSS')
}

export const digest = (text: string) => createHash('sha256').update(text).digest('hex')

async function writeSource(conn: PoolConnection, account: Identity, event: Observation, zone: string) {
  const [found] = await conn.execute<(KeyRow & {
    revision: number; text: string; timestamp: string | null; morning: string | null
  })[]>(
    'SELECT event_id id, event_revision revision, event_original_text text, event_raw_timestamp timestamp, event_morning_date morning FROM `event` WHERE event_hotel_id=? AND event_source_ref=? ORDER BY event_revision DESC LIMIT 1',
    [account.hotelId, event.id],
  )
  const prior = found[0]
  const { source } = event
  if (prior && prior.text === source.text && prior.timestamp === (source.timestamp ?? null) && prior.morning === source.shiftMorning) return prior.id
  const shiftDate = DateTime.fromISO(source.shiftMorning, { zone }).minus({ days: 1 }).toISODate()
  const [result] = await conn.execute<ResultSetHeader>(
    'INSERT INTO `event` (event_uuid,event_hotel_id,event_source_kind,event_source_ref,event_revision,event_type,event_room_number,event_original_text,event_occurred_datetime,event_shift_date,event_morning_date,event_raw_timestamp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    [randomUUID(), account.hotelId, source.kind, event.id, (prior?.revision ?? 0) + 1, event.category,
      event.room ?? null, source.text, source.timestamp ? utcSql(source.timestamp) : null,
      shiftDate, source.shiftMorning, source.timestamp ?? null],
  )
  return String(result.insertId)
}

async function writeIssue(conn: PoolConnection, account: Identity, category: string, initial: Observation, item: Item) {
  const key = digest(category + '\n' + initial.id)
  const [rows] = await conn.execute<KeyRow[]>(
    'SELECT issue_id id FROM issue WHERE issue_hotel_id=? AND issue_thread_key=?',
    [account.hotelId, key],
  )
  if (rows[0]) return rows[0].id
  const [result] = await conn.execute<ResultSetHeader>(
    'INSERT INTO issue (issue_uuid,issue_hotel_id,issue_category,issue_room_number,issue_subject,issue_thread_key) VALUES (?,?,?,?,?,?)',
    [randomUUID(), account.hotelId, category, item.room ?? null, item.text, key],
  )
  return String(result.insertId)
}

export async function saveReport(pool: Pool, account: Identity, input: HandoverRequest) {
  const { report, observations } = analyzeHandover(input)
  const uuid = randomUUID()
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [hotel] = await conn.execute<KeyRow[]>(
      'SELECT hotel_id id FROM hotel WHERE hotel_id=? FOR UPDATE', [account.hotelId],
    )
    if (!hotel.length) throw new Error('The report hotel no longer exists')
    const [header] = await conn.execute<ResultSetHeader>(
      'INSERT INTO handover (handover_uuid,handover_hotel_id,handover_user_id,handover_morning_date,handover_timezone,handover_cutoff_datetime,handover_status,handover_warnings) VALUES (?,?,?,?,?,?,?,?)',
      [uuid, account.hotelId, account.userId, report.morningDate, input.hotel.timezone, utcSql(report.cutoff),
        report.warnings.length ? 'needs_review' : 'ready', JSON.stringify(report.warnings)],
    )
    const zone = hotelZone(input.hotel.timezone)
    const sourceIds = new Map<string, string>()
    for (const [index, item] of report.items.entries()) {
      const entries = item.refs.map(ref => observations.get(ref)!)
      const first = entries.findLast(entry => entry.category === entries[0].category)!
      const issueId = await writeIssue(conn, account, entries[0].category, first, item)
      const [detail] = await conn.execute<ResultSetHeader>(
        'INSERT INTO handover_detail (detail_hotel_id,detail_handover_id,detail_issue_id,detail_position,detail_description,detail_note,detail_display_room,detail_priority,detail_state) VALUES (?,?,?,?,?,?,?,?,?)',
        [account.hotelId, header.insertId, issueId, index, item.text, item.detail ?? null, item.room ?? null, item.priority, item.state],
      )
      let earlierResolved = false
      for (const [position, entry] of [...entries].reverse().entries()) {
        let sourceId = sourceIds.get(entry.id)
        if (!sourceId) {
          sourceId = await writeSource(conn, account, entry, zone)
          sourceIds.set(entry.id, sourceId)
        }
        const logStatus = entry.status === 'unknown' ? 'uncertain'
          : earlierResolved && entry.status !== 'resolved' ? 'reopened' : entry.status
        await conn.execute(
          'INSERT INTO issue_log (log_hotel_id,log_issue_id,log_event_id,log_status,log_review_reason) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE log_id=log_id',
          [account.hotelId, issueId, sourceId, logStatus, entry.warning ?? null],
        )
        earlierResolved = entry.status === 'resolved'
        await conn.execute(
          'INSERT INTO handover_detail_reference (reference_hotel_id,reference_issue_id,reference_detail_id,reference_event_id,reference_position) VALUES (?,?,?,?,?)',
          [account.hotelId, issueId, detail.insertId, sourceId, entries.length - position - 1],
        )
      }
    }
    await conn.commit()
    return { id: uuid, morningDate: report.morningDate }
  } catch (error) {
    try { await conn.rollback() } catch { conn.destroy() }
    throw error
  } finally {
    conn.release()
  }
}

export async function listReports(pool: Pool, account: Identity) {
  const [rows] = await pool.execute<(RowDataPacket & { id: string; morningDate: string })[]>(
    'SELECT handover_uuid id, handover_morning_date morningDate FROM handover WHERE handover_hotel_id=? ORDER BY handover_created_datetime DESC,handover_id DESC LIMIT 50',
    [account.hotelId],
  )
  return rows
}

interface StoredSource extends RowDataPacket, Source { ref: string; itemId: string }
interface StoredItem extends RowDataPacket, Omit<Item, 'refs'> { itemId: string }

export async function loadReport(pool: Pool, account: Identity, uuid: string): Promise<Report | undefined> {
  const [headers] = await pool.execute<(KeyRow & { morningDate: string; cutoffUtc: string; zone: string; warnings: string[] })[]>(
    'SELECT handover_id id,handover_morning_date morningDate,handover_cutoff_datetime cutoffUtc,handover_timezone zone,handover_warnings warnings FROM handover WHERE handover_hotel_id=? AND handover_uuid=?',
    [account.hotelId, uuid],
  )
  const header = headers[0]
  if (!header) return
  const [details] = await pool.execute<StoredItem[]>(
    'SELECT detail_id itemId, detail_description text, detail_note detail, detail_display_room room, detail_priority priority, detail_state state FROM handover_detail WHERE detail_hotel_id=? AND detail_handover_id=? ORDER BY detail_position',
    [account.hotelId, header.id],
  )
  const [refs] = await pool.execute<StoredSource[]>(
    'SELECT d.detail_id itemId,e.event_source_ref ref,e.event_original_text text,e.event_source_kind kind,e.event_raw_timestamp timestamp,e.event_morning_date shiftMorning FROM handover_detail d JOIN handover_detail_reference r ON r.reference_hotel_id=d.detail_hotel_id AND r.reference_detail_id=d.detail_id JOIN `event` e ON e.event_hotel_id=r.reference_hotel_id AND e.event_id=r.reference_event_id WHERE d.detail_hotel_id=? AND d.detail_handover_id=? ORDER BY d.detail_position,r.reference_position',
    [account.hotelId, header.id],
  )
  const sources: Record<string, Source> = Object.create(null)
  const byItem = new Map<string, string[]>()
  for (const row of refs) {
    sources[row.ref] = { text: row.text, timestamp: row.timestamp ?? undefined, kind: row.kind, shiftMorning: row.shiftMorning }
    const list = byItem.get(row.itemId) ?? []
    list.push(row.ref)
    byItem.set(row.itemId, list)
  }
  const items = details.map(row => ({
    text: row.text, detail: row.detail ?? undefined, room: row.room ?? undefined,
    priority: row.priority, state: row.state, refs: byItem.get(row.itemId) ?? [],
  }))
  const cutoff = DateTime.fromSQL(header.cutoffUtc, { zone: 'UTC' }).setZone(hotelZone(header.zone)).toISO()!
  return { morningDate: header.morningDate, cutoff, items, sources, warnings: header.warnings }
}
