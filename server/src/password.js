import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const KEY_LENGTH = 64

/** Returns scrypt$<salt>$<derived>, both base64url. */
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('base64url')
  const derived = await derive(password, salt, KEY_LENGTH)
  return `scrypt$${salt}$${derived.toString('base64url')}`
}

export async function verifyPassword(password, stored) {
  const [scheme, salt, expected] = (stored ?? '').split('$')
  const expectedKey = Buffer.from(expected ?? '', 'base64url')
  const usable = scheme === 'scrypt' && Boolean(salt) && expectedKey.length === KEY_LENGTH

  // Derive even without a usable hash, so response time does not reveal that.
  const actual = await derive(password, usable ? salt : 'unconfigured', KEY_LENGTH)
  return usable && timingSafeEqual(actual, expectedKey)
}
