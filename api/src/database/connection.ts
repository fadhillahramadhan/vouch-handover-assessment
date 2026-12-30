import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import mysql from 'mysql2/promise'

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

export function digest(text: string) {
  return createHash('sha256').update(text).digest('hex')
}
