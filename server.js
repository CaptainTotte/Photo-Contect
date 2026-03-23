import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import path from 'path'
import express from 'express'
import multer from 'multer'
import { fileURLToPath } from 'url'
import {
  CONTACT_FIELD_KEYS,
  DEFAULT_REQUIRED_CONTACT_FIELDS,
  getEntryContacts,
  getMissingRequiredContactLabels,
  normalizeContacts,
  normalizeRequiredContactFields,
} from './contactFields.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const PORT = Number(process.env.PORT || 4173)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data')
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
const ENTRIES_FILE = path.join(DATA_DIR, 'entries.json')
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json')
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'password'
const SESSION_COOKIE_NAME = 'contest_admin_session'
const REMEMBER_ME_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000
const SCHEDULED_WIPE_INTERVAL_MS = 60 * 1000
const sessionStore = new Map()
const legacyDefaultPolicyTextSv =
  'Vi samlar in Minecraft-namn, Discord-namn och uppladdad bild för att visa tävlingsbidrag på webbplatsen och möjliggöra moderering. Uppgifterna behandlas med stöd av samtycke och lagras i högst 48 timmar efter tävlingens slut. Därefter raderas de automatiskt. Personuppgiftsansvarig är [namn]. För begäran om radering eller frågor: [kontakt]'
const legacyCookiePolicyTextSv =
  'Vi samlar in Minecraft-namn, Discord-namn och uppladdad bild för att visa tävlingsbidrag på webbplatsen och möjliggöra moderering. Uppgifterna behandlas med stöd av samtycke och lagras i högst 48 timmar efter tävlingens slut. Därefter raderas de automatiskt. Vi använder även en nödvändig cookie för admin-inloggning. Den används endast för att hålla administratörer inloggade och sparas i upp till 12 timmar, eller upp till 30 dagar om Kom ihåg mig väljs. Personuppgiftsansvarig är [namn]. För begäran om radering eller frågor: [kontakt]'
const legacyCookiePolicyTextEn48h =
  'We collect Minecraft name, Discord name and uploaded image to display contest entries on the website and enable moderation. The data is processed based on consent and stored for up to 48 hours after the contest ends. It is then automatically deleted. We also use a necessary cookie for admin login. It is only used to keep administrators signed in and is stored for up to 12 hours, or up to 30 days if Remember me is selected. The data controller is [name]. For deletion requests or questions: [contact]'
const legacyDefaultPolicyTextEn14d =
  'We collect Minecraft name, Discord name and uploaded image to display contest entries on the website and enable moderation. The data is processed based on consent and stored for up to 14 days after the contest ends. It is then automatically deleted. We also use a necessary cookie for admin login. It is only used to keep administrators signed in and is stored for up to 12 hours, or up to 30 days if Remember me is selected. The data controller is [name]. For deletion requests or questions: [contact]'
const defaultPolicyText =
  'We collect the contact details you provide (for example Discord, Minecraft, or email) and your uploaded image to display contest entries on the website and enable moderation. The data is processed based on consent and stored for up to 14 days after the contest ends. It is then automatically deleted. We also use a necessary cookie for admin login. It is only used to keep administrators signed in and is stored for up to 12 hours, or up to 30 days if Remember me is selected. The data controller is [name]. For deletion requests or questions: [contact]'
const defaultPolicySettings = {
  controllerName: '[name]',
  contact: '[contact]',
  policyText: defaultPolicyText,
  requiredContactFields: DEFAULT_REQUIRED_CONTACT_FIELDS,
  nextTotalWipeAt: null,
  lastTotalWipeAt: null,
}

const seedEntries = [
  {
    id: 'seed-1',
    minecraftName: 'BlockBuilder77',
    discordName: 'CraftNinja#4521',
    imageUrl: 'https://images.unsplash.com/photo-1762219214808-154d74e0d761?auto=format&fit=crop&w=1600&q=80',
    approved: true,
  },
  {
    id: 'seed-2',
    minecraftName: 'RedstoneRider',
    discordName: 'PixelPanda#9972',
    imageUrl: 'https://images.unsplash.com/photo-1760999896198-b7e780e42500?auto=format&fit=crop&w=1600&q=80',
    approved: true,
  },
  {
    id: 'seed-3',
    minecraftName: 'EnderAce',
    discordName: 'NightCrafter#1200',
    imageUrl: 'https://images.unsplash.com/photo-1762983701995-9e75c4d5a812?auto=format&fit=crop&w=1600&q=80',
    approved: true,
  },
  {
    id: 'seed-4',
    minecraftName: 'SpawnWizard',
    discordName: 'NocturnalFox#6724',
    imageUrl: 'https://images.unsplash.com/photo-1760114333175-0143a2a446da?auto=format&fit=crop&w=1600&q=80',
    approved: true,
  },
  {
    id: 'seed-5',
    minecraftName: 'SkyRealmDev',
    discordName: 'VoxelVibe#8842',
    imageUrl: 'https://images.unsplash.com/photo-1759663175900-5f224551467c?auto=format&fit=crop&w=1600&q=80',
    approved: true,
  },
]

async function ensureStorage() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true })

  try {
    await fs.access(ENTRIES_FILE)
  } catch {
    await writeEntries(seedEntries)
  }

  try {
    await fs.access(SETTINGS_FILE)
  } catch {
    await writeSettings(defaultPolicySettings)
  }
}

async function readEntries() {
  try {
    const raw = await fs.readFile(ENTRIES_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map((entry) => {
      const contacts = getEntryContacts(entry)
      return {
        ...entry,
        contacts,
        minecraftName: contacts.minecraft || '',
        discordName: contacts.discord || '',
        approved: entry.approved !== false,
      }
    })
  } catch {
    return []
  }
}

async function writeEntries(entries) {
  await fs.writeFile(ENTRIES_FILE, JSON.stringify(entries, null, 2), 'utf8')
}

function normalizePolicySettings(input) {
  const controllerName = String(input?.controllerName ?? '').trim() || defaultPolicySettings.controllerName
  const contact = String(input?.contact ?? '').trim() || defaultPolicySettings.contact
  let policyText = String(input?.policyText ?? '').trim() || defaultPolicySettings.policyText
  const requiredContactFields = normalizeRequiredContactFields(input?.requiredContactFields)
  const nextTotalWipeAt = parseOptionalIsoDate(input?.nextTotalWipeAt)
  const lastTotalWipeAt = parseOptionalIsoDate(input?.lastTotalWipeAt)
  if (
    policyText === legacyDefaultPolicyTextSv ||
    policyText === legacyCookiePolicyTextSv ||
    policyText === legacyCookiePolicyTextEn48h ||
    policyText === legacyDefaultPolicyTextEn14d
  ) {
    policyText = defaultPolicyText
  }
  return { controllerName, contact, policyText, requiredContactFields, nextTotalWipeAt, lastTotalWipeAt }
}

async function readSettings() {
  try {
    const raw = await fs.readFile(SETTINGS_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    return normalizePolicySettings(parsed)
  } catch {
    return defaultPolicySettings
  }
}

async function writeSettings(settings) {
  const normalized = normalizePolicySettings(settings)
  await fs.writeFile(SETTINGS_FILE, JSON.stringify(normalized, null, 2), 'utf8')
  return normalized
}

function parseOptionalIsoDate(value) {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  if (!normalized) return null
  const timestamp = Date.parse(normalized)
  if (Number.isNaN(timestamp)) return null
  return new Date(timestamp).toISOString()
}

function isLocalUpload(imageUrl) {
  return typeof imageUrl === 'string' && imageUrl.startsWith('/uploads/')
}

async function removeUploadedFile(imageUrl) {
  if (!isLocalUpload(imageUrl)) return

  const fileName = path.basename(imageUrl)
  if (!fileName) return

  const filePath = path.join(UPLOAD_DIR, fileName)
  try {
    await fs.unlink(filePath)
  } catch {
    // Ignore missing file errors during cleanup.
  }
}

async function wipeAllEntries() {
  const entries = await readEntries()
  await Promise.all(entries.map((entry) => removeUploadedFile(entry.imageUrl)))
  await writeEntries([])
}

async function runScheduledWipeIfDue() {
  const settings = await readSettings()
  const nextWipeTimestamp = settings.nextTotalWipeAt ? Date.parse(settings.nextTotalWipeAt) : NaN
  if (Number.isNaN(nextWipeTimestamp) || nextWipeTimestamp > Date.now()) return

  await wipeAllEntries()
  await writeSettings({
    ...settings,
    nextTotalWipeAt: null,
    lastTotalWipeAt: new Date().toISOString(),
  })
}

function requireAdmin(req, res, next) {
  const session = getValidSession(req)

  if (!session) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  req.adminSession = session
  next()
}

function parseCookies(req) {
  const header = req.headers.cookie || ''
  const cookies = {}

  for (const chunk of header.split(';')) {
    const [rawName, ...rest] = chunk.trim().split('=')
    if (!rawName) continue
    cookies[rawName] = decodeURIComponent(rest.join('=') || '')
  }

  return cookies
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`]

  if (options.path) parts.push(`Path=${options.path}`)
  if (options.httpOnly) parts.push('HttpOnly')
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`)
  if (options.secure) parts.push('Secure')
  if (typeof options.maxAge === 'number') parts.push(`Max-Age=${Math.floor(options.maxAge / 1000)}`)
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`)

  return parts.join('; ')
}

function getValidSession(req) {
  const cookies = parseCookies(req)
  const sessionId = cookies[SESSION_COOKIE_NAME]
  if (!sessionId) return null

  const session = sessionStore.get(sessionId)
  if (!session) return null

  if (session.expiresAt && session.expiresAt <= Date.now()) {
    sessionStore.delete(sessionId)
    return null
  }

  return { sessionId, ...session }
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, UPLOAD_DIR),
    filename: (_req, file, callback) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg'
      callback(null, `${Date.now()}-${randomUUID()}${ext}`)
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype.startsWith('image/')) {
      callback(null, true)
      return
    }
    callback(new Error('Only image files are allowed.'))
  },
})

const app = express()

app.use(express.json())
app.use('/uploads', express.static(UPLOAD_DIR))

app.post('/api/admin/session', (req, res) => {
  const username = String(req.body?.username ?? '').trim()
  const password = String(req.body?.password ?? '').trim()
  const rememberMe = Boolean(req.body?.rememberMe)

  if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  const sessionId = randomUUID()
  const now = Date.now()
  const expiresAt = now + (rememberMe ? REMEMBER_ME_MAX_AGE_MS : SESSION_MAX_AGE_MS)

  sessionStore.set(sessionId, {
    username,
    rememberMe,
    createdAt: now,
    expiresAt,
  })

  const cookie = serializeCookie(SESSION_COOKIE_NAME, sessionId, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: rememberMe ? REMEMBER_ME_MAX_AGE_MS : undefined,
  })

  res.setHeader('Set-Cookie', cookie)
  res.json({ ok: true })
})

app.get('/api/admin/session', requireAdmin, (_req, res) => {
  res.json({ ok: true })
})

app.delete('/api/admin/session', (req, res) => {
  const session = getValidSession(req)
  if (session?.sessionId) {
    sessionStore.delete(session.sessionId)
  }

  const clearCookie = serializeCookie(SESSION_COOKIE_NAME, '', {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 0,
    expires: new Date(0),
  })
  res.setHeader('Set-Cookie', clearCookie)
  res.json({ ok: true })
})

app.get('/api/entries', async (_req, res) => {
  const entries = await readEntries()
  res.json(entries.filter((entry) => entry.approved))
})

app.get('/api/admin/entries', requireAdmin, async (_req, res) => {
  const entries = await readEntries()
  res.json(entries)
})

app.get('/api/settings', async (_req, res) => {
  const settings = await readSettings()
  res.json(settings)
})

app.post('/api/entries', upload.single('image'), async (req, res) => {
  const settings = await readSettings()
  const requiredContactFields = normalizeRequiredContactFields(settings.requiredContactFields)
  const submittedContacts = normalizeContacts(
    Object.fromEntries(CONTACT_FIELD_KEYS.map((key) => [key, req.body?.[key]])),
  )
  const missingFieldLabels = getMissingRequiredContactLabels(requiredContactFields, submittedContacts)

  if (missingFieldLabels.length > 0 || !req.file) {
    if (req.file?.filename) {
      await removeUploadedFile(`/uploads/${req.file.filename}`)
    }
    const requiredParts = []
    if (missingFieldLabels.length > 0) {
      requiredParts.push(`required fields (${missingFieldLabels.join(', ')})`)
    }
    if (!req.file) {
      requiredParts.push('image')
    }
    res.status(400).json({ error: `Missing ${requiredParts.join(' and ')}.` })
    return
  }

  const newEntry = {
    id: randomUUID(),
    contacts: submittedContacts,
    minecraftName: submittedContacts.minecraft || '',
    discordName: submittedContacts.discord || '',
    imageUrl: `/uploads/${req.file.filename}`,
    createdAt: new Date().toISOString(),
    approved: false,
  }

  try {
    const entries = await readEntries()
    entries.unshift(newEntry)
    await writeEntries(entries)
    res.status(201).json(newEntry)
  } catch {
    await removeUploadedFile(newEntry.imageUrl)
    res.status(500).json({ error: 'Could not save the submission.' })
  }
})

app.delete('/api/entries/:id', requireAdmin, async (req, res) => {
  const id = req.params.id
  const entries = await readEntries()
  const index = entries.findIndex((entry) => entry.id === id)

  if (index === -1) {
    res.status(404).json({ error: 'Submission not found.' })
    return
  }

  const [removed] = entries.splice(index, 1)
  await removeUploadedFile(removed.imageUrl)
  await writeEntries(entries)
  res.json({ ok: true })
})

app.patch('/api/entries/:id/approve', requireAdmin, async (req, res) => {
  const id = req.params.id
  const entries = await readEntries()
  const entry = entries.find((item) => item.id === id)

  if (!entry) {
    res.status(404).json({ error: 'Submission not found.' })
    return
  }

  entry.approved = true
  entry.approvedAt = new Date().toISOString()
  await writeEntries(entries)
  res.json(entry)
})

app.delete('/api/entries', requireAdmin, async (_req, res) => {
  await wipeAllEntries()
  res.json({ ok: true })
})

app.put('/api/settings', requireAdmin, async (req, res) => {
  const controllerName = String(req.body?.controllerName ?? '').trim()
  const contact = String(req.body?.contact ?? '').trim()
  const policyText = String(req.body?.policyText ?? '').trim()
  const requiredContactFieldsInput = req.body?.requiredContactFields
  const nextTotalWipeAtInput = req.body?.nextTotalWipeAt

  if (!controllerName || !contact || !policyText) {
    res.status(400).json({ error: 'Name, contact and policy text are required.' })
    return
  }

  if (!Array.isArray(requiredContactFieldsInput) || requiredContactFieldsInput.length === 0) {
    res.status(400).json({ error: 'Select at least one required participant field.' })
    return
  }

  const requiredContactFields = normalizeRequiredContactFields(requiredContactFieldsInput)
  if (requiredContactFields.length === 0) {
    res.status(400).json({ error: 'Select at least one valid participant field.' })
    return
  }

  if (controllerName.length > 200 || contact.length > 300 || policyText.length > 5000) {
    res.status(400).json({ error: 'One or more fields are too long.' })
    return
  }

  const existingSettings = await readSettings()
  const parsedNextTotalWipeAt = parseOptionalIsoDate(nextTotalWipeAtInput)
  if (nextTotalWipeAtInput !== null && typeof nextTotalWipeAtInput !== 'undefined' && !parsedNextTotalWipeAt) {
    res.status(400).json({ error: 'Invalid date for scheduled total wipe.' })
    return
  }

  const nextTotalWipeAt =
    typeof nextTotalWipeAtInput === 'undefined' ? existingSettings.nextTotalWipeAt : parsedNextTotalWipeAt

  const saved = await writeSettings({
    controllerName,
    contact,
    policyText,
    requiredContactFields,
    nextTotalWipeAt,
    lastTotalWipeAt: existingSettings.lastTotalWipeAt,
  })
  await runScheduledWipeIfDue()
  if (saved.nextTotalWipeAt && Date.parse(saved.nextTotalWipeAt) <= Date.now()) {
    const refreshedSettings = await readSettings()
    res.json(refreshedSettings)
    return
  }

  res.json(saved)
})

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({ error: 'The image is too large (max 10 MB).' })
    return
  }

  if (error?.message) {
    res.status(400).json({ error: error.message })
    return
  }

  res.status(500).json({ error: 'Something went wrong.' })
})

const distDir = path.join(__dirname, 'dist')
app.use(express.static(distDir))
app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'))
})

await ensureStorage()
await runScheduledWipeIfDue()
setInterval(() => {
  runScheduledWipeIfDue().catch((error) => {
    console.error('Scheduled wipe failed:', error)
  })
}, SCHEDULED_WIPE_INTERVAL_MS)

app.listen(PORT, () => {
  console.log(`Simple Pic Contest listening on port ${PORT}`)
})
