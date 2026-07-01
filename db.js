import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { seedProperties } from './seed.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
const DB_FILE = path.join(DATA_DIR, 'db.json')

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
}

function toProperty(id, row) {
  return {
    id: Number(id),
    title: row.title,
    regionId: row.region_id,
    type: row.type,
    price: row.price,
    area: row.area,
    rooms: row.rooms,
    bathrooms: row.bathrooms,
    lat: row.lat,
    lng: row.lng,
    image: row.image,
    description: row.description,
    features: row.features,
    yearBuilt: row.year_built,
    status: row.status,
  }
}

function readDb() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
}
function rowToProperty(row) {
  return toProperty(row.id, {
    title: row.title,
    region_id: row.region_id,
    type: row.type,
    price: Number(row.price),
    area: Number(row.area),
    rooms: Number(row.rooms),
    bathrooms: Number(row.bathrooms),
    lat: Number(row.lat),
    lng: Number(row.lng),
    image: row.image,
    description: row.description || '',
    features: Array.isArray(row.features) ? row.features : [],
    year_built: Number(row.year_built),
    status: row.status || 'available',
  })
}

function propertyToRow(p) {
  return {
    title: p.title,
    region_id: p.regionId,
    type: p.type,
    price: Number(p.price),
    area: Number(p.area),
    rooms: Number(p.rooms) || 0,
    bathrooms: Number(p.bathrooms) || 0,
    lat: Number(p.lat),
    lng: Number(p.lng),
    image: p.image,
    description: p.description || '',
    features: Array.isArray(p.features) ? p.features : [],
    year_built: Number(p.yearBuilt) || new Date().getFullYear(),
    status: p.status || 'available',
  }
}

export async function initDb() {
  if (process.env.DATABASE_URL) {
    return initPostgres()
  }
  return initJson()
}

async function initJson() {
  ensureDir()
  if (!fs.existsSync(DB_FILE)) {
    const properties = seedProperties.map((p, i) => ({ id: i + 1, ...p }))
    fs.writeFileSync(DB_FILE, JSON.stringify({ properties, nextId: properties.length + 1 }, null, 2))
  }
  return { type: 'json' }
}

async function initPostgres() {
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
  })

  await pool.query(`
    CREATE TABLE IF NOT EXISTS properties (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      region_id TEXT NOT NULL,
      type TEXT NOT NULL,
      price INTEGER NOT NULL,
      area INTEGER NOT NULL,
      rooms INTEGER DEFAULT 0,
      bathrooms INTEGER DEFAULT 0,
      lat DOUBLE PRECISION NOT NULL,
      lng DOUBLE PRECISION NOT NULL,
      image TEXT NOT NULL,
      description TEXT DEFAULT '',
      features JSONB DEFAULT '[]',
      year_built INTEGER DEFAULT 2023,
      status TEXT DEFAULT 'available',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `)

  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM properties')
  if (rows[0].count === 0) {
    for (const p of seedProperties) {
      const row = propertyToRow(p)
      await pool.query(
        `INSERT INTO properties (title, region_id, type, price, area, rooms, bathrooms, lat, lng, image, description, features, year_built, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [row.title, row.region_id, row.type, row.price, row.area, row.rooms, row.bathrooms, row.lat, row.lng, row.image, row.description, JSON.stringify(row.features), row.year_built, row.status]
      )
    }
  }

  global.pgPool = pool
  return { type: 'postgres' }
}

export async function getAllProperties() {
  if (global.pgPool) {
    const { rows } = await global.pgPool.query('SELECT * FROM properties ORDER BY id DESC')
    return rows.map(rowToProperty)
  }

  return readDb().properties
}

export async function createProperty(data) {
  const row = propertyToRow(data)

  if (global.pgPool) {
    const { rows } = await global.pgPool.query(
      `INSERT INTO properties (title, region_id, type, price, area, rooms, bathrooms, lat, lng, image, description, features, year_built, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [row.title, row.region_id, row.type, row.price, row.area, row.rooms, row.bathrooms, row.lat, row.lng, row.image, row.description, JSON.stringify(row.features), row.year_built, row.status]
    )
    return rowToProperty(rows[0])
  }

  const db = readDb()
  const property = toProperty(db.nextId, row)
  db.properties.unshift(property)
  db.nextId += 1
  writeDb(db)
  return property
}

export async function updateProperty(id, data) {
  const row = propertyToRow({ ...data })

  if (global.pgPool) {
    const { rows } = await global.pgPool.query(
      `UPDATE properties SET title=$1, region_id=$2, type=$3, price=$4, area=$5, rooms=$6, bathrooms=$7, lat=$8, lng=$9, image=$10, description=$11, features=$12, year_built=$13, status=$14
       WHERE id=$15 RETURNING *`,
      [row.title, row.region_id, row.type, row.price, row.area, row.rooms, row.bathrooms, row.lat, row.lng, row.image, row.description, JSON.stringify(row.features), row.year_built, row.status, id]
    )
    if (!rows[0]) return null
    return rowToProperty(rows[0])
  }

  const db = readDb()
  const index = db.properties.findIndex((p) => p.id === Number(id))
  if (index === -1) return null
  db.properties[index] = toProperty(id, row)
  writeDb(db)
  return db.properties[index]
}

export async function deleteProperty(id) {
  if (global.pgPool) {
    const { rowCount } = await global.pgPool.query('DELETE FROM properties WHERE id=$1', [id])
    return rowCount > 0
  }

  const db = readDb()
  const before = db.properties.length
  db.properties = db.properties.filter((p) => p.id !== Number(id))
  if (db.properties.length === before) return false
  writeDb(db)
  return true
}
