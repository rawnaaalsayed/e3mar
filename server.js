import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import path from 'path'
import { fileURLToPath } from 'url'
import { initDb } from './db.js'
import { initAdmin } from './admin.js'
import apiRoutes from './routes/api.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 3001
const distPath = path.join(__dirname, '..', 'FrontEnd', 'dist')

const app = express()
app.use(cors())
app.use(express.json())
app.use('/api', apiRoutes)
app.use(express.static(distPath))
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next()
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(503).send('الموقع غير مبني. شغّل: npm run build')
  })
})

await initDb()
await initAdmin()

app.listen(PORT, () => {
  console.log(`Server: http://localhost:${PORT}`)
  console.log(`Admin:  http://localhost:${PORT}/admin`)
})
