import { MongoClient } from 'mongodb'

export async function connect() {
  const uri = process.env.PARKFIELD_MONGO_URI
  if (!uri) throw new Error('Set PARKFIELD_MONGO_URI in the API environment.')
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 })
  await client.connect()
  const db = client.db(process.env.PARKFIELD_DB || 'parkfield_m01136703')
  return { client, db }
}
