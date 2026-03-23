import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import App from './App'
import Admin from './Admin'
import Privacy from './Privacy'
import { CONTACT_FIELD_KEYS, DEFAULT_REQUIRED_CONTACT_FIELDS, normalizeRequiredContactFields } from '../contactFields.js'
import './index.css'

const DEFAULT_POLICY_SETTINGS = {
  controllerName: '[name]',
  contact: '[contact]',
  policyText:
    'We collect the contact details you provide (for example Discord, Minecraft, or email) and your uploaded image to display contest entries on the website and enable moderation. The data is processed based on consent and stored for up to 14 days after the contest ends. It is then automatically deleted. We also use a necessary cookie for admin login. It is only used to keep administrators signed in and is stored for up to 12 hours, or up to 30 days if Remember me is selected. The data controller is [name]. For deletion requests or questions: [contact]',
  requiredContactFields: DEFAULT_REQUIRED_CONTACT_FIELDS,
  nextTotalWipeAt: null,
  lastTotalWipeAt: null,
}

function normalizePolicySettings(input) {
  const nextTotalWipeAtRaw = typeof input?.nextTotalWipeAt === 'string' ? input.nextTotalWipeAt : ''
  const lastTotalWipeAtRaw = typeof input?.lastTotalWipeAt === 'string' ? input.lastTotalWipeAt : ''
  const nextTotalWipeAt = nextTotalWipeAtRaw && !Number.isNaN(Date.parse(nextTotalWipeAtRaw)) ? nextTotalWipeAtRaw : null
  const lastTotalWipeAt = lastTotalWipeAtRaw && !Number.isNaN(Date.parse(lastTotalWipeAtRaw)) ? lastTotalWipeAtRaw : null

  return {
    controllerName: String(input?.controllerName ?? '').trim() || DEFAULT_POLICY_SETTINGS.controllerName,
    contact: String(input?.contact ?? '').trim() || DEFAULT_POLICY_SETTINGS.contact,
    policyText: String(input?.policyText ?? '').trim() || DEFAULT_POLICY_SETTINGS.policyText,
    requiredContactFields: normalizeRequiredContactFields(input?.requiredContactFields),
    nextTotalWipeAt,
    lastTotalWipeAt,
  }
}

async function parseError(response) {
  try {
    const data = await response.json()
    return data?.error || 'Something went wrong.'
  } catch {
    return 'Something went wrong.'
  }
}

async function fetchEntries() {
  const response = await fetch('/api/entries')
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return response.json()
}

async function fetchAdminEntries() {
  const response = await fetch('/api/admin/entries', { credentials: 'include' })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }

  return response.json()
}

async function fetchPolicySettings() {
  const response = await fetch('/api/settings')
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return response.json()
}

async function createEntry(payload) {
  const formData = new FormData()
  for (const key of CONTACT_FIELD_KEYS) {
    formData.append(key, payload.contactValues?.[key] || '')
  }
  formData.append('image', payload.imageFile)

  const response = await fetch('/api/entries', {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }

  return response.json()
}

async function deleteEntry(id) {
  const response = await fetch(`/api/entries/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
}

async function deleteAllEntries() {
  const response = await fetch('/api/entries', {
    method: 'DELETE',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
}

async function approveEntry(id) {
  const response = await fetch(`/api/entries/${id}/approve`, {
    method: 'PATCH',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }

  return response.json()
}

async function updatePolicySettings(values) {
  const response = await fetch('/api/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(values),
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }

  return response.json()
}

async function loginAdmin(values) {
  const response = await fetch('/api/admin/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(values),
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
}

async function checkAdminSession() {
  const response = await fetch('/api/admin/session', { credentials: 'include' })
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
}

async function logoutAdmin() {
  const response = await fetch('/api/admin/session', {
    method: 'DELETE',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
}

function Root() {
  const [entries, setEntries] = useState([])
  const [policySettings, setPolicySettings] = useState(DEFAULT_POLICY_SETTINGS)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let isMounted = true

    const load = async () => {
      setIsLoading(true)
      setLoadError('')
      const [entriesResult, settingsResult] = await Promise.allSettled([fetchEntries(), fetchPolicySettings()])

      if (!isMounted) return

      if (entriesResult.status === 'fulfilled') {
        setEntries(Array.isArray(entriesResult.value) ? entriesResult.value : [])
      } else {
        setLoadError(entriesResult.reason?.message || 'Could not load submissions.')
      }

      if (settingsResult.status === 'fulfilled') {
        setPolicySettings(normalizePolicySettings(settingsResult.value))
      }

      if (entriesResult.status === 'rejected' && settingsResult.status === 'rejected') {
        setLoadError('Could not load data from the server.')
      }

      setIsLoading(false)
    }

    load()

    return () => {
      isMounted = false
    }
  }, [])

  const onCreateEntry = async (payload) => {
    const created = await createEntry(payload)
    setEntries((prev) => [created, ...prev])
  }

  const onDeleteEntry = async (id) => {
    await deleteEntry(id)
    setEntries((prev) => prev.filter((entry) => entry.id !== id))
  }

  const onDeleteAll = async () => {
    await deleteAllEntries()
    setEntries([])
  }

  const onApproveEntry = async (id) => {
    const updated = await approveEntry(id)
    setEntries((prev) => prev.map((entry) => (entry.id === id ? updated : entry)))
  }

  const onLoadAdminEntries = async () => {
    const adminEntries = await fetchAdminEntries()
    setEntries(Array.isArray(adminEntries) ? adminEntries : [])
  }

  const onUpdatePolicySettings = async (values) => {
    const updated = await updatePolicySettings(values)
    const normalized = normalizePolicySettings(updated)
    setPolicySettings(normalized)
    return normalized
  }

  const onLoginAdmin = async (values) => {
    await loginAdmin(values)
  }

  const onCheckAdminSession = async () => {
    await checkAdminSession()
  }

  const onLogoutAdmin = async () => {
    await logoutAdmin()
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={<App entries={entries} isLoading={isLoading} loadError={loadError} onCreateEntry={onCreateEntry} policySettings={policySettings} />}
        />
        <Route
          path="/admin"
          element={
            <Admin
              entries={entries}
              isLoading={isLoading}
              loadError={loadError}
              onDeleteEntry={onDeleteEntry}
              onDeleteAll={onDeleteAll}
              onApproveEntry={onApproveEntry}
              onLoadAdminEntries={onLoadAdminEntries}
              onLoginAdmin={onLoginAdmin}
              onCheckAdminSession={onCheckAdminSession}
              onLogoutAdmin={onLogoutAdmin}
              policySettings={policySettings}
              onUpdatePolicySettings={onUpdatePolicySettings}
            />
          }
        />
        <Route path="/privacy" element={<Privacy policySettings={policySettings} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
)
