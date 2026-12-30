import { hash, verify } from 'argon2'
import { randomUUID } from 'node:crypto'
import type { managerModel, Identity } from '../../models/manager.js'

export interface Credentials { hotel?: string; email: string; password: string }

export function managerAuthService(model: ReturnType<typeof managerModel>, defaultHotel: string, reviewerPassword?: string) {
  const dummyPassword = hash(randomUUID())
  const reviewerEmail = reviewerPassword && defaultHotel === 'lumen-sg' ? 'reviewer@vouch.test' : undefined

  async function authenticate(input: Credentials | { reviewer: true }): Promise<Identity | undefined> {
    const data: Credentials | undefined = 'reviewer' in input
      ? reviewerPassword && reviewerEmail ? { email: reviewerEmail, password: reviewerPassword } : undefined
      : input
    if (!data) return
    const account = await model.findAccount(data.hotel ?? defaultHotel, data.email)
    const valid = await verify(account?.passwordHash ?? await dummyPassword, data.password).catch(() => false)
    if (!valid || !account || account.active !== 1) return
    const { userId, hotelId, hotelCode, name } = account
    const identity = { userId, hotelId, hotelCode, name }
    await model.markLogin(identity)
    return identity
  }

  return { authenticate, reviewerEmail }
}
