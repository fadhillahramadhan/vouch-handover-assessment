import { type Pool, type RowDataPacket } from 'mysql2/promise'

export type Identity = { hotelId: string; hotelCode: string; userId: string; name: string }
interface LoginRow extends RowDataPacket, Identity { passwordHash: string; active: number }

export function managerModel(pool: Pool) {
  async function findAccount(hotel: string, identifier: string, useUserId: boolean) {
    const [rows] = await pool.execute<LoginRow[]>(
      'SELECT u.user_id userId,h.hotel_id hotelId,h.hotel_code hotelCode,u.user_name name,u.user_password_hash passwordHash,u.user_is_active active FROM hotel_user u JOIN hotel h ON u.user_hotel_id=h.hotel_id WHERE h.hotel_code=? AND ' + (useUserId ? 'u.user_id=CAST(? AS UNSIGNED)' : 'u.user_email=?') + ' LIMIT 1',
      [hotel, identifier.toLowerCase()],
    )
    return rows[0]
  }

  async function markLogin({ userId, hotelId }: Identity) {
    await pool.execute(
      'UPDATE hotel_user SET user_last_login_datetime=UTC_TIMESTAMP(3) WHERE user_hotel_id=? AND user_id=?',
      [hotelId, userId],
    )
  }

  return { findAccount, markLogin }
}
