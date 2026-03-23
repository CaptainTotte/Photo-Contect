export const CONTACT_FIELD_OPTIONS = [
  { key: 'email', label: 'Mail', placeholder: 'e.g. name@example.com', inputType: 'email' },
  { key: 'discord', label: 'Discord', placeholder: 'e.g. player#1234', inputType: 'text' },
  { key: 'nickname', label: 'Nickname', placeholder: 'e.g. NoScopeNinja', inputType: 'text' },
  { key: 'minecraft', label: 'Minecraft', placeholder: 'e.g. SteveMaster', inputType: 'text' },
  { key: 'lol', label: 'League of Legends', placeholder: 'e.g. SummonerName', inputType: 'text' },
  { key: 'wow', label: 'World of Warcraft', placeholder: 'e.g. Character-Realm', inputType: 'text' },
  { key: 'overwatch', label: 'Overwatch', placeholder: 'e.g. Player#12345', inputType: 'text' },
  { key: 'counterStrike', label: 'Counter-Strike', placeholder: 'e.g. Steam profile or nickname', inputType: 'text' },
]

export const CONTACT_FIELD_KEYS = CONTACT_FIELD_OPTIONS.map((field) => field.key)
export const CONTACT_FIELD_LABEL_BY_KEY = Object.fromEntries(CONTACT_FIELD_OPTIONS.map((field) => [field.key, field.label]))
export const DEFAULT_REQUIRED_CONTACT_FIELDS = ['discord']
export const DISPLAY_CONTACT_KEYS = ['discord', 'nickname']
export const DEFAULT_DISPLAY_CONTACT_KEY = 'discord'
export const GAME_CONTACT_KEYS = ['minecraft', 'lol', 'wow', 'overwatch', 'counterStrike']

const LEGACY_CONTACT_KEY_MAP = {
  email: ['email', 'mail'],
  discord: ['discord', 'discordName'],
  nickname: ['nickname', 'nick', 'displayName'],
  minecraft: ['minecraft', 'minecraftName'],
  lol: ['lol', 'leagueOfLegends', 'leagueOfLegendsName', 'lolName'],
  wow: ['wow', 'worldOfWarcraft', 'worldOfWarcraftName', 'wowName'],
  overwatch: ['overwatch', 'overwatchName'],
  counterStrike: ['counterStrike', 'cs', 'counterStrikeName', 'counterStrikeNickname'],
}

function normalizeText(value) {
  if (typeof value !== 'string') return ''
  return value.trim()
}

export function normalizeRequiredContactFields(input) {
  const rawFields = Array.isArray(input) ? input : DEFAULT_REQUIRED_CONTACT_FIELDS

  const deduped = []
  const seen = new Set()

  for (const raw of rawFields) {
    const key = String(raw || '').trim()
    if (!CONTACT_FIELD_KEYS.includes(key) || seen.has(key)) continue
    seen.add(key)
    deduped.push(key)
  }

  if (deduped.length === 0) {
    deduped.push(...DEFAULT_REQUIRED_CONTACT_FIELDS)
  }

  const selectedDisplayKey = deduped.find((key) => DISPLAY_CONTACT_KEYS.includes(key)) || DEFAULT_DISPLAY_CONTACT_KEY
  const otherKeys = deduped.filter((key) => !DISPLAY_CONTACT_KEYS.includes(key))
  return [selectedDisplayKey, ...otherKeys]
}

export function normalizeContacts(input) {
  const contacts = {}

  for (const key of CONTACT_FIELD_KEYS) {
    const value = normalizeText(input?.[key])
    if (value) {
      contacts[key] = value
    }
  }

  return contacts
}

function getLegacyContactValue(entry, key) {
  const aliases = LEGACY_CONTACT_KEY_MAP[key] || []
  for (const alias of aliases) {
    const value = normalizeText(entry?.[alias])
    if (value) return value
  }
  return ''
}

export function getEntryContacts(entry) {
  const contacts = normalizeContacts(entry?.contacts)

  for (const key of CONTACT_FIELD_KEYS) {
    if (contacts[key]) continue
    const legacyValue = getLegacyContactValue(entry, key)
    if (legacyValue) {
      contacts[key] = legacyValue
    }
  }

  return contacts
}

export function getContactEntries(entry) {
  const contacts = getEntryContacts(entry)

  return CONTACT_FIELD_OPTIONS.map((field) => ({
    ...field,
    value: contacts[field.key] || '',
  })).filter((field) => field.value)
}

export function getMissingRequiredContactLabels(requiredFields, contactsInput) {
  const required = normalizeRequiredContactFields(requiredFields)
  const contacts = normalizeContacts(contactsInput)
  return required
    .filter((key) => !contacts[key])
    .map((key) => CONTACT_FIELD_LABEL_BY_KEY[key] || key)
}

export function getRequiredFieldsForJoinModal(requiredFields) {
  const normalizedRequired = normalizeRequiredContactFields(requiredFields)
  const selectedDisplayKey = getSelectedDisplayContactKey(normalizedRequired)
  const rest = normalizedRequired.filter((key) => key !== 'discord' && key !== 'nickname')
  return [selectedDisplayKey, ...rest]
}

export function getSelectedDisplayContactKey(requiredFields) {
  const normalizedRequired = normalizeRequiredContactFields(requiredFields)
  const selected = normalizedRequired.find((key) => DISPLAY_CONTACT_KEYS.includes(key))
  return selected || DEFAULT_DISPLAY_CONTACT_KEY
}

export function getPrimaryContactValue(entry, selectedDisplayKey) {
  const contacts = getEntryContacts(entry)
  const preferredKey = DISPLAY_CONTACT_KEYS.includes(selectedDisplayKey) ? selectedDisplayKey : DEFAULT_DISPLAY_CONTACT_KEY

  if (contacts[preferredKey]) return contacts[preferredKey]
  const fallbackKey = preferredKey === 'discord' ? 'nickname' : 'discord'
  if (contacts[fallbackKey]) return contacts[fallbackKey]

  const first = getContactEntries(entry)[0]
  return first?.value || 'Anonymous'
}

export function getSecondaryContactLine(entry) {
  const contacts = getEntryContacts(entry)

  for (const key of GAME_CONTACT_KEYS) {
    if (contacts[key]) {
      return `${CONTACT_FIELD_LABEL_BY_KEY[key]}: ${contacts[key]}`
    }
  }

  return ''
}

export function createEmptyContactValues() {
  return Object.fromEntries(CONTACT_FIELD_KEYS.map((key) => [key, '']))
}
