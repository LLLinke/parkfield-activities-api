import { readFile } from 'node:fs/promises'
import { connect } from './database.js'

const catalogue = JSON.parse(await readFile(new URL('./catalogue.json', import.meta.url), 'utf8'))
const { client, db } = await connect()
try {
  for (const [name, rows] of [['teacher', catalogue.teachers], ['lesson', catalogue.lessons]]) {
    await db.collection(name).bulkWrite(rows.map(({ _id, ...fields }) => ({
      updateOne: {
        filter: { _id },
        update: { $setOnInsert: name === 'lesson' ? { ...fields, photo: `${_id}.jpg` } : fields },
        upsert: true,
      },
    })))
  }
  await db.collection('order').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('order').createIndex({ 'lines.lesson': 1, status: 1 })
  console.log(`Catalogue ready in ${db.databaseName}.`)
} finally {
  await client.close()
}
