import { InputError } from './validation.js'

export function reservationService(db, client) {
  const orders = db.collection('order')
  const lessons = db.collection('lesson')

  async function create(details) {
    const record = { ...details, status: 'open', createdAt: new Date(), expiresAt: new Date(Date.now() + 20 * 60_000) }
    try {
      await orders.insertOne(record)
      return record
    } catch (error) {
      if (error.code !== 11000) throw error
      const previous = await orders.findOne({ _id: details._id })
      if (previous?.name === details.name && previous.phone === details.phone && JSON.stringify(previous.lines) === JSON.stringify(details.lines)) {
        return previous
      }
      throw new InputError(409, 'That reservation token is already in use.')
    }
  }

  function confirm(id, requestedLesson, expectedRemainder) {
    return client.withSession((session) => session.withTransaction(async () => {
      const order = await orders.findOne({ _id: id }, { session })
      if (!order || !order.lines.some(({ lesson }) => lesson === requestedLesson)) {
        throw new InputError(404, 'Reservation or activity not found.')
      }
      if (order.status === 'reserved') return
      if (order.expiresAt <= new Date()) throw new InputError(409, 'The reservation has expired.')

      const ids = order.lines.map(({ lesson }) => lesson)
      const rows = await lessons.find({ _id: { $in: ids } }, { session }).toArray()
      const spaceById = new Map(rows.map((row) => [row._id, row.space]))
      const updates = order.lines.map(({ lesson, count }) => {
        const space = spaceById.get(lesson)
        if (!Number.isInteger(space) || space < count || (lesson === requestedLesson && space - count !== expectedRemainder)) {
          throw new InputError(409, 'Availability changed. Check your selection and try again.')
        }
        return { updateOne: { filter: { _id: lesson, space }, update: { $set: { space: space - count } } } }
      })
      const result = await lessons.bulkWrite(updates, { session })
      if (result.matchedCount !== updates.length) throw new InputError(409, 'Availability changed. Try again.')
      await orders.updateOne({ _id: id }, { $set: { status: 'reserved', reservedAt: new Date() }, $unset: { expiresAt: '' } }, { session })
    }))
  }

  async function countForLesson(id) {
    const [row] = await orders.aggregate([
      { $match: { status: 'reserved', 'lines.lesson': id } },
      { $project: { entries: { $filter: { input: '$lines', as: 'entry', cond: { $eq: ['$$entry.lesson', id] } } } } },
      { $group: { _id: null, total: { $sum: { $sum: '$entries.count' } } } },
    ]).toArray()
    return row?.total ?? 0
  }

  return { create, confirm, countForLesson }
}
