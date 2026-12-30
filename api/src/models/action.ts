import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { Action, ActionInput } from '../../../shared/actions.js'
import type { Identity } from './manager.js'
import { withHotelWrite, writeIssue, type Issue } from './issue.js'

interface ActionRow extends RowDataPacket, Action { threadKey: string }

async function history(db: Pool | PoolConnection, hotelId: string, date: string, keys: string[]) {
  const groups = new Map<string, Action[]>()
  if (!keys.length) return groups
  const [rows] = await db.execute<ActionRow[]>(
    `SELECT i.issue_thread_key threadKey, a.action_uuid id, a.action_source_ref sourceRef,
            a.action_status status, a.action_note note, a.action_morning_date morningDate,
            a.action_created_datetime createdAt, u.user_name author
       FROM issue_action a
       JOIN issue i ON i.issue_hotel_id = a.action_hotel_id AND i.issue_id = a.action_issue_id
       JOIN hotel_user u ON u.user_hotel_id = a.action_hotel_id AND u.user_id = a.action_user_id
      WHERE a.action_hotel_id = ? AND a.action_morning_date <= ?
        AND i.issue_thread_key IN (${keys.map(() => '?').join(',')})
      ORDER BY a.action_morning_date DESC, a.action_id DESC`,
    [hotelId, date, ...keys],
  )
  for (const { threadKey, ...action } of rows) {
    const entries = groups.get(threadKey) ?? []
    entries.push({ ...action, createdAt: DateTime.fromSQL(action.createdAt, { zone: 'UTC' }).toISO()! })
    groups.set(threadKey, entries)
  }
  return groups
}

export function actionModel(pool: Pool) {
  return {
    list: (hotelId: string, date: string, keys: string[]) => history(pool, hotelId, date, keys),
    record(account: Identity, issue: Issue, input: ActionInput, canApply: (last?: Action) => boolean) {
      const { hotelId, userId } = account
      const { morningDate, sourceRef, status, note } = input
      return withHotelWrite(pool, hotelId, async conn => {
        const read = async () => (await history(conn, hotelId, morningDate, [issue.key])).get(issue.key) ?? []
        const [last] = await read()
        if (!canApply(last)) return
        const issueId = await writeIssue(conn, hotelId, issue)
        await conn.execute(
          `INSERT INTO issue_action
            (action_uuid,action_hotel_id,action_issue_id,action_user_id,action_morning_date,action_source_ref,action_status,action_note)
           VALUES (?,?,?,?,?,?,?,?)`,
          [randomUUID(), hotelId, issueId, userId, morningDate, sourceRef, status, note],
        )
        return read()
      })
    },
  }
}
