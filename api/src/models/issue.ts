import { randomUUID } from 'node:crypto'
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import type { Item } from '../../../shared/handover.js'
import { digest } from '../database/connection.js'

export interface Issue {
  key: string
  category: string
  item: Item
}

export function issueFor(item: Item, observations: ReadonlyMap<string, { category: string }>): Issue {
  const category = observations.get(item.refs[0])!.category
  const initial = item.refs.findLast(ref => observations.get(ref)?.category === category)!
  return { key: digest(category + '\n' + initial), category, item }
}

// Serialize creation of a hotel's issue threads across saved reports and manager actions.
export async function withHotelWrite<T>(pool: Pool, hotelId: string, write: (conn: PoolConnection) => Promise<T>) {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT hotel_id FROM hotel WHERE hotel_id=? FOR UPDATE', [hotelId],
    )
    if (!rows.length) throw new Error('The report hotel no longer exists')
    const result = await write(conn)
    await conn.commit()
    return result
  } catch (error) {
    try { await conn.rollback() } catch { conn.destroy() }
    throw error
  } finally {
    conn.release()
  }
}

export async function writeIssue(conn: PoolConnection, hotelId: string, { key, category, item }: Issue) {
  const [rows] = await conn.execute<(RowDataPacket & { id: string })[]>(
    'SELECT issue_id id FROM issue WHERE issue_hotel_id=? AND issue_thread_key=?',
    [hotelId, key],
  )
  if (rows[0]) return rows[0].id
  const [result] = await conn.execute<ResultSetHeader>(
    'INSERT INTO issue (issue_uuid,issue_hotel_id,issue_category,issue_room_number,issue_subject,issue_thread_key) VALUES (?,?,?,?,?,?)',
    [randomUUID(), hotelId, category, item.room ?? null, item.text, key],
  )
  return String(result.insertId)
}
