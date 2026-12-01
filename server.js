import { fileURLToPath } from 'node:url'
import express from 'express'
import { connect } from './database.js'
import { reservationService } from './reservations.js'
import { checkEditKey, InputError, readConfirmation, readLessonEdit, readReservation } from './validation.js'

const { client, db } = await connect()
const lessons = db.collection('lesson')
const teachers = db.collection('teacher')
const reservations = reservationService(db, client)
const app = express()
const webOrigin = process.env.PARKFIELD_WEB_ORIGIN || 'http://localhost:5176'
const photoDir = fileURLToPath(new URL('./photos/', import.meta.url))

app.disable('x-powered-by')
app.use((request, response, next) => {
  const path = request.path
  response.on('finish', () => console.log(`${request.method} ${path} ${response.statusCode}`))
  response.vary('Origin')
  const origin = request.get('Origin')
  const allowed = origin && (origin === webOrigin || /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin))
  if (allowed) {
    response.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Parkfield-Edit-Key',
    })
  }
  if (request.method === 'OPTIONS') return response.status(204).end()
  next()
})
app.use(express.json({ limit: '16kb' }))
app.use('/photos', express.static(photoDir, { index: false }))
app.use('/photos', (_request, response) => response.status(404).json({ error: 'Photograph not found.' }))

app.get('/', (_request, response) => response.json({ service: 'Parkfield Activities', lessons: '/lessons' }))

app.get('/lessons', async (request, response) => {
  const text = typeof request.query.term === 'string' ? request.query.term.trim().slice(0, 80).toLowerCase() : ''
  const teacher = typeof request.query.teacher === 'string' ? request.query.teacher : ''
  const category = typeof request.query.group === 'string' ? request.query.group : ''
  const cursor = lessons.find({ ...(teacher && { teacher }), ...(category && { category }) }).sort({ topic: 1 })
  const found = []
  for await (const row of cursor) {
    const searchable = [row.topic, row.location, row.price, row.space]
    if (!text || searchable.some((field) => String(field).toLowerCase().includes(text))) found.push(row)
  }
  response.json(found)
})

app.get('/teachers', async (_request, response) => {
  response.json(await teachers.find().sort({ lastName: 1, firstName: 1 }).toArray())
})

app.post('/orders', async (request, response) => {
  const order = await reservations.create(readReservation(request.body))
  response.status(order.status === 'open' ? 201 : 200).json({ reservation: order._id, status: order.status })
})

app.put('/lessons/:id', async (request, response) => {
  if (request.body?.reservation !== undefined) {
    const { reservation, space } = readConfirmation(request.body)
    await reservations.confirm(reservation, request.params.id, space)
    return response.json({ reservation, status: 'reserved' })
  }
  checkEditKey(request.get('X-Parkfield-Edit-Key'), process.env.PARKFIELD_EDIT_KEY)
  const fields = await readLessonEdit(request.body, teachers)
  const updated = await lessons.findOneAndUpdate({ _id: request.params.id }, { $set: fields }, { returnDocument: 'after' })
  if (!updated) throw new InputError(404, 'Activity not found.')
  response.json(updated)
})

app.get('/enrolment/:lessonid', async (request, response) => {
  const id = request.params.lessonid
  if (!await lessons.findOne({ _id: id }, { projection: { _id: 1 } })) throw new InputError(404, 'Activity not found.')
  response.json({ lessonId: id, enrolment: await reservations.countForLesson(id) })
})

app.use((_request, response) => response.status(404).json({ error: 'Route not found.' }))
app.use((error, _request, response, _next) => {
  if (error instanceof InputError) return response.status(error.status).json({ error: error.message })
  if (error.type === 'entity.parse.failed') return response.status(400).json({ error: 'Invalid JSON.' })
  if (error.type === 'entity.too.large') return response.status(413).json({ error: 'Request is too large.' })
  console.error(error.message)
  response.status(500).json({ error: 'Could not complete the request.' })
})

const port = Number(process.env.PORT || 3316)
const server = app.listen(port, process.env.PARKFIELD_BIND || '0.0.0.0', () => {
  console.log(`Parkfield Activities listening on ${port} using ${db.databaseName}.`)
})
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => client.close()))
