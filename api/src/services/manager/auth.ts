import { hash, verify } from 'argon2'
import { randomUUID } from 'node:crypto'
import type { managerModel, Identity } from '../../models/manager.js'

export interface Credentials { hotel: string; identifier: string; password: string }

export function managerAuthService(model: ReturnType<typeof managerModel>) {
  const dummyPassword = hash(randomUUID())

  async function authenticate(data: Credentials): Promise<Identity | undefined> {
    const numeric = /^[1-9]\d{0,19}$/.test(data.identifier) && BigInt(data.identifier) <= 18446744073709551615n
    const account = await model.findAccount(data.hotel, data.identifier, numeric)
    const valid = await verify(account?.passwordHash ?? await dummyPassword, data.password).catch(() => false)
    if (!valid || !account || account.active !== 1) return
    const { userId, hotelId, hotelCode, name } = account
    const identity = { userId, hotelId, hotelCode, name }
    await model.markLogin(identity)
    return identity
  }

  return { authenticate }
}
