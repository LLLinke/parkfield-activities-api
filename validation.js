import { timingSafeEqual } from 'node:crypto'

const slug = /^[a-z][a-z0-9-]{0,39}$/
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
const shortText = (value) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 100
const validSlug = (value) => typeof value === 'string' && slug.test(value)

export class InputError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function readReservation(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const phone = body?.phone
  if (!/^\p{L}{1,70}$/u.test(name) || typeof phone !== 'string' || !/^\d{1,20}$/.test(phone)) {
    throw new InputError(400, 'Use letters for the name and digits for the phone number.')
  }
  const token = typeof body?.token === 'string' && uuid.test(body.token) ? body.token : globalThis.crypto.randomUUID()
  const requested = Array.isArray(body?.lines)
    ? body.lines
    : (Array.isArray(body?.lessonIDs) ? body.lessonIDs : Array.isArray(body?.lessons) ? body.lessons : null)
      ?.map((lesson) => ({ lesson, count: Number(body.count ?? body.quantity ?? body.space ?? 1) })) ?? []
  if (requested.length === 0 || requested.length > 30) {
    throw new InputError(400, 'At least one activity is required.')
  }
  const checked = new Map()
  for (const row of requested) {
    const lesson = row?.lesson ?? row?.lessonId ?? row?.id
    const count = row?.count ?? row?.quantity ?? row?.space
    if (!validSlug(lesson) || !whole(count, 1, 1000) || checked.has(lesson)) {
      throw new InputError(400, 'Send one line per activity with a positive quantity.')
    }
    checked.set(lesson, count)
  }
  const lines = [...checked.keys()].sort().map((lesson) => ({ lesson, count: checked.get(lesson) }))
  return { _id: token, name, phone, lines }
}

export function readConfirmation(body) {
  if (typeof body?.reservation !== 'string' || !uuid.test(body.reservation) || !whole(body.space, 0, 1000)) {
    throw new InputError(400, 'Send a reservation ID and an expected remaining space value.')
  }
  return body
}

export async function readLessonEdit(body, teachers) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) {
    throw new InputError(400, 'Provide at least one lesson field.')
  }
  const fields = {}
  for (const [key, value] of Object.entries(body)) {
    if (key === '_id' || key === 'id') throw new InputError(400, 'The activity id cannot be updated.')
    let valid = false
    if (['topic', 'location', 'category'].includes(key)) valid = shortText(value)
    else if (key === 'price') valid = Number.isFinite(value) && value >= 0 && value <= 10000
    else if (key === 'space') valid = whole(value, 0, 1000)
    else if (key === 'photo') valid = typeof value === 'string' && /^[a-z0-9-]+\.(jpg|png|webp)$/i.test(value)
    else if (key === 'teacher') valid = validSlug(value) && Boolean(await teachers.findOne({ _id: value }))
    else valid = typeof value === 'string' || Number.isFinite(value)
    if (!valid) throw new InputError(400, `Invalid or read-only field: ${key}.`)
    fields[key] = typeof value === 'string' ? value.trim() : value
  }
  return fields
}

export function checkEditKey(supplied, secret) {
  if (!secret) return
  const key = Buffer.from(supplied ?? '')
  const expected = Buffer.from(secret ?? '')
  if (key.length !== expected.length || !timingSafeEqual(key, expected)) {
    throw new InputError(403, 'A valid edit key is required.')
  }
}
