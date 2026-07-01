import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ADMIN_FILE = path.join(__dirname, 'data', 'admin.json')

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':')
  const verify = crypto.scryptSync(password, salt, 64).toString('hex')
  return hash === verify
}

function readAdmin() {
  return JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'))
}

function writeAdmin(data) {
  fs.writeFileSync(ADMIN_FILE, JSON.stringify(data, null, 2))
}

export function initAdmin() {
  const dir = path.dirname(ADMIN_FILE)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })

  if (!fs.existsSync(ADMIN_FILE)) {
    const username = process.env.ADMIN_USER || 'admin'
    const password = process.env.ADMIN_PASS || 'admin123'
    writeAdmin({ username, passwordHash: hashPassword(password) })
  }
}

export function verifyAdmin(username, password) {
  const admin = readAdmin()
  return admin.username === username && verifyPassword(password, admin.passwordHash)
}

export function changeAdminPassword(username, currentPassword, newPassword) {
  const admin = readAdmin()

  if (admin.username !== username) {
    return { ok: false, error: 'بيانات غير صحيحة' }
  }

  if (!verifyPassword(currentPassword, admin.passwordHash)) {
    return { ok: false, error: 'كلمة المرور الحالية غير صحيحة' }
  }

  if (!newPassword || newPassword.length < 6) {
    return { ok: false, error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل' }
  }

  if (currentPassword === newPassword) {
    return { ok: false, error: 'كلمة المرور الجديدة يجب أن تختلف عن الحالية' }
  }

  writeAdmin({ ...admin, passwordHash: hashPassword(newPassword) })
  return { ok: true }
}

export function getAdminUsername() {
  return readAdmin().username
}
