import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CONTACT_FIELD_OPTIONS,
  getPrimaryContactValue,
  getSelectedDisplayContactKey,
  getSecondaryContactLine,
  normalizeRequiredContactFields,
} from '../contactFields.js'

function isoToDateInput(value) {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  const localDate = new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60 * 1000)
  return localDate.toISOString().slice(0, 10)
}

function dateInputToIsoStartOfDay(value) {
  if (!value) return null
  const parsed = new Date(`${value}T00:00`)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toISOString()
}

function toDateInput(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getMonthStartFromDateInput(value) {
  const parsed = value ? new Date(`${value}T00:00`) : new Date()
  if (Number.isNaN(parsed.getTime())) return new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  return new Date(parsed.getFullYear(), parsed.getMonth(), 1)
}

function addMonths(monthStart, offset) {
  return new Date(monthStart.getFullYear(), monthStart.getMonth() + offset, 1)
}

function getCalendarDays(monthStart) {
  const year = monthStart.getFullYear()
  const month = monthStart.getMonth()
  const firstDayOfMonth = new Date(year, month, 1)
  const mondayFirstOffset = (firstDayOfMonth.getDay() + 6) % 7
  const gridStart = new Date(year, month, 1 - mondayFirstOffset)

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index)
    return {
      date,
      dateInput: toDateInput(date),
      dayNumber: date.getDate(),
      isInCurrentMonth: date.getMonth() === month,
      isWeekend: date.getDay() === 0 || date.getDay() === 6,
    }
  })
}

function Admin({
  entries,
  isLoading,
  loadError,
  onDeleteEntry,
  onDeleteAll,
  onApproveEntry,
  onLoadAdminEntries,
  onLoginAdmin,
  onCheckAdminSession,
  onLogoutAdmin,
  policySettings,
  onUpdatePolicySettings,
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [isWorking, setIsWorking] = useState(false)
  const [controllerName, setControllerName] = useState(policySettings.controllerName)
  const [contact, setContact] = useState(policySettings.contact)
  const [policyText, setPolicyText] = useState(policySettings.policyText)
  const [requiredContactFields, setRequiredContactFields] = useState(
    normalizeRequiredContactFields(policySettings.requiredContactFields),
  )
  const [displayContactKey, setDisplayContactKey] = useState(
    getSelectedDisplayContactKey(policySettings.requiredContactFields),
  )
  const [nextTotalWipeAt, setNextTotalWipeAt] = useState(isoToDateInput(policySettings.nextTotalWipeAt))
  const [calendarMonthStart, setCalendarMonthStart] = useState(getMonthStartFromDateInput(isoToDateInput(policySettings.nextTotalWipeAt)))
  const [settingsMessage, setSettingsMessage] = useState('')
  const [isSavingSettings, setIsSavingSettings] = useState(false)
  const [activeTab, setActiveTab] = useState('settings')

  const loginFormRef = useRef(null)

  const pendingEntries = useMemo(() => entries.filter((entry) => !entry.approved), [entries])
  const approvedEntries = useMemo(() => entries.filter((entry) => entry.approved), [entries])
  const todayDateInput = useMemo(() => toDateInput(new Date()), [])
  const calendarDays = useMemo(() => getCalendarDays(calendarMonthStart), [calendarMonthStart])
  const calendarMonthLabel = useMemo(
    () => calendarMonthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    [calendarMonthStart],
  )

  useEffect(() => {
    const normalizedRequiredFields = normalizeRequiredContactFields(policySettings.requiredContactFields)
    setControllerName(policySettings.controllerName)
    setContact(policySettings.contact)
    setPolicyText(policySettings.policyText)
    setRequiredContactFields(normalizedRequiredFields)
    setDisplayContactKey(getSelectedDisplayContactKey(normalizedRequiredFields))
    const nextWipeDateInput = isoToDateInput(policySettings.nextTotalWipeAt)
    setNextTotalWipeAt(nextWipeDateInput)
    setCalendarMonthStart(getMonthStartFromDateInput(nextWipeDateInput))
  }, [policySettings.controllerName, policySettings.contact, policySettings.policyText, policySettings.requiredContactFields, policySettings.nextTotalWipeAt])

  useEffect(() => {
    let isMounted = true

    const checkSession = async () => {
      try {
        await onCheckAdminSession()
        await onLoadAdminEntries()
        if (isMounted) {
          setIsLoggedIn(true)
        }
      } catch {
        if (isMounted) {
          setIsLoggedIn(false)
        }
      } finally {
        if (isMounted) {
          setIsCheckingSession(false)
        }
      }
    }

    checkSession()

    return () => {
      isMounted = false
    }
  }, [])

  const handleLoginEnter = (event) => {
    if (event.key !== 'Enter' || isWorking) return
    event.preventDefault()
    loginFormRef.current?.requestSubmit()
  }

  const onLogin = async (event) => {
    event.preventDefault()

    if (!username.trim() || !password.trim()) {
      setError('Enter username and password.')
      return
    }

    setError('')
    setActionError('')
    setIsWorking(true)
    try {
      await onLoginAdmin({
        username: username.trim(),
        password: password.trim(),
        rememberMe,
      })
      await onLoadAdminEntries()
      setIsLoggedIn(true)
      setActiveTab('settings')
    } catch (loginError) {
      if (loginError.message === 'Unauthorized') {
        setError('Incorrect username or password.')
      } else {
        setError(loginError.message || 'Could not sign in.')
      }
    } finally {
      setIsWorking(false)
    }
  }

  const onLogout = async () => {
    setIsWorking(true)
    try {
      await onLogoutAdmin()
      setIsLoggedIn(false)
      setPassword('')
      setRememberMe(false)
      setActiveTab('settings')
      setError('')
      setActionError('')
    } finally {
      setIsWorking(false)
    }
  }

  const removeEntry = async (id) => {
    const accepted = window.confirm('Do you really want to remove this submission?')
    if (!accepted) return

    setActionError('')
    setIsWorking(true)
    try {
      await onDeleteEntry(id)
    } catch (deleteError) {
      setActionError(deleteError.message || 'Could not remove the submission.')
    } finally {
      setIsWorking(false)
    }
  }

  const deleteAllData = async () => {
    const accepted = window.confirm('This will delete all saved submissions. Do you want to continue?')
    if (!accepted) return

    setActionError('')
    setIsWorking(true)
    try {
      await onDeleteAll()
    } catch (deleteError) {
      setActionError(deleteError.message || 'Could not delete all data.')
    } finally {
      setIsWorking(false)
    }
  }

  const approveEntry = async (id) => {
    setActionError('')
    setIsWorking(true)
    try {
      await onApproveEntry(id)
    } catch (approveError) {
      setActionError(approveError.message || 'Could not approve the submission.')
    } finally {
      setIsWorking(false)
    }
  }

  const buildSettingsPayload = (wipeDateInput) => {
    const nextControllerName = controllerName.trim()
    const nextContact = contact.trim()
    const nextPolicyText = policyText.trim()
    const nextScheduledWipeAtIso = dateInputToIsoStartOfDay(wipeDateInput)
    const nextRequiredContactFields = normalizeRequiredContactFields(
      [displayContactKey, ...requiredContactFields.filter((key) => key !== 'discord' && key !== 'nickname')],
    )

    if (!nextControllerName || !nextContact || !nextPolicyText) {
      return { error: 'Name, contact and policy text are required.' }
    }

    if (nextRequiredContactFields.length === 0) {
      return { error: 'Select at least one required participant field.' }
    }

    if (wipeDateInput && !nextScheduledWipeAtIso) {
      return { error: 'Invalid date for next total wipe.' }
    }

    return {
      payload: {
        controllerName: nextControllerName,
        contact: nextContact,
        policyText: nextPolicyText,
        requiredContactFields: nextRequiredContactFields,
        nextTotalWipeAt: nextScheduledWipeAtIso,
      },
    }
  }

  const savePolicySettings = async (event) => {
    event.preventDefault()
    const { payload, error: payloadError } = buildSettingsPayload(nextTotalWipeAt)
    if (!payload) {
      setActionError(payloadError || 'Could not save settings.')
      return
    }

    setActionError('')
    setSettingsMessage('')
    setIsSavingSettings(true)
    try {
      await onUpdatePolicySettings(payload)
      setSettingsMessage('Settings updated.')
    } catch (saveError) {
      setActionError(saveError.message || 'Could not save settings.')
    } finally {
      setIsSavingSettings(false)
    }
  }

  const onSelectWipeDate = async (selectedDateInput, selectedDate) => {
    setNextTotalWipeAt(selectedDateInput)
    setCalendarMonthStart(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1))
    const { payload, error: payloadError } = buildSettingsPayload(selectedDateInput)
    if (!payload) {
      setActionError(payloadError || 'Could not save settings.')
      return
    }

    setActionError('')
    setSettingsMessage('')
    setIsSavingSettings(true)
    try {
      await onUpdatePolicySettings(payload)
      setSettingsMessage('Wipe date saved.')
    } catch (saveError) {
      setActionError(saveError.message || 'Could not save wipe date.')
    } finally {
      setIsSavingSettings(false)
    }
  }

  const onClearWipeDate = () => {
    setNextTotalWipeAt('')
  }

  return (
    <main className="min-h-screen bg-discord-900 px-4 py-8 text-discord-text">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold">Admin</h1>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="rounded-lg border border-white/20 bg-discord-700 px-4 py-2 text-sm font-semibold text-discord-text transition hover:bg-discord-600"
            >
              Back to home
            </Link>
          </div>
        </div>

        {!isLoggedIn ? (
          isCheckingSession ? (
            <div className="mx-auto w-full max-w-md rounded-2xl border border-white/15 bg-discord-800/90 p-5 text-center shadow-2xl">
              <p className="text-sm text-discord-muted">Checking login status...</p>
            </div>
          ) : (
            <form
              ref={loginFormRef}
              onSubmit={onLogin}
              className="mx-auto w-full max-w-md rounded-2xl border border-lime-300/30 bg-discord-800/90 p-5 shadow-[0_0_30px_rgba(163,230,53,0.2)]"
            >
              <h2 className="mb-4 text-lg font-extrabold text-lime-300">Sign in</h2>

              <label className="mb-3 block text-sm text-discord-muted">
                Username
                <input
                  className="mt-1 w-full rounded-lg border border-lime-300/20 bg-discord-700 px-3 py-2 text-discord-text outline-none ring-lime-400 transition focus:ring"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  onKeyDown={handleLoginEnter}
                  disabled={isWorking}
                />
              </label>

              <label className="mb-3 block text-sm text-discord-muted">
                Password
                <input
                  type="password"
                  className="mt-1 w-full rounded-lg border border-lime-300/20 bg-discord-700 px-3 py-2 text-discord-text outline-none ring-lime-400 transition focus:ring"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={handleLoginEnter}
                  disabled={isWorking}
                />
              </label>

              <label className="mb-3 flex items-center gap-2 text-sm text-discord-muted">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border border-lime-300/30 bg-discord-700 accent-lime-400"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  disabled={isWorking}
                />
                <span>Remember me</span>
              </label>

              {error && <p className="mb-3 text-sm text-red-300">{error}</p>}
              <button
                type="submit"
                className="w-full rounded-lg border border-lime-300/70 bg-lime-400 py-2.5 text-sm font-extrabold text-black shadow-[0_0_20px_rgba(163,230,53,0.8)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isWorking}
              >
                {isWorking ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          )
        ) : (
          <>
            <div className="mb-4 flex items-center justify-center">
              <div className="relative inline-grid w-[260px] grid-cols-2 rounded-xl border border-lime-300/40 bg-discord-800/90 p-1 shadow-[0_0_20px_rgba(163,230,53,0.15)]">
                <span
                  className={`pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-lime-400 shadow-[0_0_16px_rgba(163,230,53,0.8)] transition-transform duration-300 ease-out ${
                    activeTab === 'settings' ? 'translate-x-0' : 'translate-x-full'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={`relative z-10 rounded-lg px-4 py-2 text-sm font-bold transition ${
                    activeTab === 'settings' ? 'text-black' : 'text-discord-muted hover:text-discord-text'
                  }`}
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('entries')}
                  className={`relative z-10 rounded-lg px-4 py-2 text-sm font-bold transition ${
                    activeTab === 'entries' ? 'text-black' : 'text-discord-muted hover:text-discord-text'
                  }`}
                >
                  Submissions
                </button>
              </div>
            </div>

            {actionError && <p className="mb-3 text-sm text-red-300">{actionError}</p>}

            {activeTab === 'settings' ? (
              <form onSubmit={savePolicySettings} className="rounded-2xl border border-white/15 bg-discord-800/90 p-4 shadow-2xl">
                <h2 className="mb-3 text-lg font-bold">Settings</h2>

                <fieldset className="mb-4 rounded-lg border border-white/10 bg-discord-700/40 p-3">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wide text-discord-muted">Display name</legend>
                  <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {['discord', 'nickname'].map((key) => {
                      const option = CONTACT_FIELD_OPTIONS.find((field) => field.key === key)
                      if (!option) return null

                      return (
                        <label key={option.key} className="flex items-center gap-2 text-sm text-discord-muted">
                          <input
                            type="radio"
                            name="displayContactKey"
                            className="h-4 w-4 border border-lime-300/30 bg-discord-700 accent-lime-400"
                            checked={displayContactKey === option.key}
                            onChange={() => setDisplayContactKey(option.key)}
                            disabled={isSavingSettings}
                          />
                          <span>{option.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                <fieldset className="mb-4 rounded-lg border border-white/10 bg-discord-700/40 p-3">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wide text-discord-muted">Contact type</legend>
                  <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {CONTACT_FIELD_OPTIONS.filter((field) => field.key !== 'discord' && field.key !== 'nickname').map((field) => (
                      <label key={field.key} className="flex items-center gap-2 text-sm text-discord-muted">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border border-lime-300/30 bg-discord-700 accent-lime-400"
                          checked={requiredContactFields.includes(field.key)}
                          onChange={(event) => {
                            setRequiredContactFields((prev) => {
                              if (event.target.checked) {
                                return [...prev, field.key]
                              }
                              return prev.filter((key) => key !== field.key)
                            })
                          }}
                          disabled={isSavingSettings}
                        />
                        <span>{field.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="mb-4 rounded-lg border border-white/10 bg-discord-700/40 p-3">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wide text-discord-muted">Privacy policy</legend>

                  <label className="mb-3 block text-sm text-discord-muted">
                    Data controller (name)
                    <input
                      className="mt-1 w-full rounded-lg border border-white/10 bg-discord-700 px-3 py-2 text-discord-text outline-none ring-discord-500 transition focus:ring"
                      value={controllerName}
                      onChange={(event) => setControllerName(event.target.value)}
                      disabled={isSavingSettings}
                    />
                  </label>

                  <label className="mb-3 block text-sm text-discord-muted">
                    Contact
                    <input
                      className="mt-1 w-full rounded-lg border border-white/10 bg-discord-700 px-3 py-2 text-discord-text outline-none ring-discord-500 transition focus:ring"
                      value={contact}
                      onChange={(event) => setContact(event.target.value)}
                      disabled={isSavingSettings}
                    />
                  </label>

                  <label className="mb-0 block text-sm text-discord-muted">
                    Policy text
                    <textarea
                      className="mt-1 min-h-[140px] w-full rounded-lg border border-white/10 bg-discord-700 px-3 py-2 text-discord-text outline-none ring-discord-500 transition focus:ring"
                      value={policyText}
                      onChange={(event) => setPolicyText(event.target.value)}
                      disabled={isSavingSettings}
                    />
                  </label>

                  <p className="mt-3 mb-0 text-xs text-discord-muted">
                    Tip: use <code>[name]</code> and <code>[contact]</code> in the text for dynamic values.
                  </p>
                </fieldset>

                <fieldset className="mb-4 rounded-lg border border-white/10 bg-discord-700/40 p-3">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wide text-discord-muted">Next total wipe</legend>

                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-discord-text">{calendarMonthLabel}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCalendarMonthStart((prev) => addMonths(prev, -1))}
                        className="h-8 w-8 rounded-md border border-white/15 bg-discord-700 text-lg leading-none text-discord-text transition hover:border-lime-300/40 hover:text-lime-200"
                        disabled={isSavingSettings}
                        aria-label="Previous month"
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalendarMonthStart((prev) => addMonths(prev, 1))}
                        className="h-8 w-8 rounded-md border border-white/15 bg-discord-700 text-lg leading-none text-discord-text transition hover:border-lime-300/40 hover:text-lime-200"
                        disabled={isSavingSettings}
                        aria-label="Next month"
                      >
                        ›
                      </button>
                    </div>
                  </div>

                  <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase tracking-wide text-discord-muted">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                      <span key={day} className={day === 'Sat' || day === 'Sun' ? 'text-lime-300/80' : ''}>
                        {day}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {calendarDays.map((day) => {
                      const isSelected = nextTotalWipeAt === day.dateInput
                      const isToday = todayDateInput === day.dateInput

                      return (
                        <button
                          key={day.dateInput}
                          type="button"
                          onClick={() => onSelectWipeDate(day.dateInput, day.date)}
                          disabled={isSavingSettings}
                          className={`h-10 rounded-md border text-sm font-semibold transition ${
                            isSelected
                              ? 'border-lime-200 bg-lime-300 text-black shadow-[0_0_12px_rgba(163,230,53,0.45)]'
                              : day.isInCurrentMonth
                                ? 'border-white/10 bg-discord-700 text-discord-text hover:border-lime-300/40 hover:text-lime-200'
                                : 'border-white/5 bg-discord-800/70 text-discord-muted/70 hover:border-lime-300/25'
                          } ${isToday && !isSelected ? 'ring-1 ring-lime-300/60' : ''} ${day.isWeekend && !isSelected ? 'text-lime-200/80' : ''}`}
                        >
                          {day.dayNumber}
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <p className="text-xs text-discord-muted">
                      Selected: {nextTotalWipeAt || 'No date selected'} (runs at 00:00)
                    </p>
                    <button
                      type="button"
                      onClick={onClearWipeDate}
                      className="rounded-md border border-white/15 bg-discord-700 px-2.5 py-1 text-xs font-semibold text-discord-muted transition hover:border-red-300/40 hover:text-red-200"
                      disabled={isSavingSettings || !nextTotalWipeAt}
                    >
                      Clear
                    </button>
                  </div>

                  {policySettings.lastTotalWipeAt && (
                    <p className="mt-2 mb-0 text-xs text-discord-muted">
                      Last total wipe: {new Date(policySettings.lastTotalWipeAt).toLocaleString()}
                    </p>
                  )}
                </fieldset>

                {settingsMessage && <p className="mb-3 text-sm text-lime-300">{settingsMessage}</p>}

                <button
                  type="submit"
                  className="rounded-lg border border-lime-300/70 bg-lime-400 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-black shadow-[0_0_20px_rgba(163,230,53,0.8)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isSavingSettings}
                >
                  {isSavingSettings ? 'Saving...' : 'Save settings'}
                </button>
              </form>
            ) : (
              <>
                <div className="rounded-2xl border border-white/15 bg-discord-800/90 p-4 shadow-2xl">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <h2 className="text-lg font-bold">Submissions ({entries.length})</h2>
                  </div>

                  {loadError && <p className="mb-3 text-sm text-red-300">{loadError}</p>}

                  {isLoading ? (
                    <p className="text-sm text-discord-muted">Loading submissions...</p>
                  ) : entries.length === 0 ? (
                    <p className="text-sm text-discord-muted">No submissions to display.</p>
                  ) : (
                    <div className="space-y-6">
                      <section>
                        <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-amber-300">
                          Pending approval ({pendingEntries.length})
                        </h3>
                        {pendingEntries.length === 0 ? (
                          <p className="text-sm text-discord-muted">No pending submissions.</p>
                        ) : (
                          <ul className="space-y-3">
                            {pendingEntries.map((entry) => {
                              const primary = getPrimaryContactValue(entry, displayContactKey)
                              const secondary = getSecondaryContactLine(entry)

                              return (
                                <li key={entry.id} className="flex items-center justify-between gap-3 rounded-lg border border-amber-300/20 bg-discord-700/70 p-3">
                                  <div className="flex min-w-0 items-center gap-3">
                                    <img
                                      src={entry.imageUrl}
                                      alt={`Thumbnail ${primary}`}
                                      className="h-12 w-12 shrink-0 rounded-md border border-white/20 object-cover"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-base font-semibold">{primary}</p>
                                      {secondary && <p className="truncate text-sm text-discord-muted">{secondary}</p>}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => approveEntry(entry.id)}
                                      className="rounded-lg border border-lime-300/70 bg-lime-400 px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-black shadow-[0_0_16px_rgba(163,230,53,0.75)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-60"
                                      disabled={isWorking}
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removeEntry(entry.id)}
                                      className="rounded-lg border border-red-300/40 bg-red-500/20 px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/35 disabled:cursor-not-allowed disabled:opacity-60"
                                      disabled={isWorking}
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </section>

                      <section>
                        <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-lime-300">Approved ({approvedEntries.length})</h3>
                        {approvedEntries.length === 0 ? (
                          <p className="text-sm text-discord-muted">No approved submissions yet.</p>
                        ) : (
                          <ul className="space-y-3">
                            {approvedEntries.map((entry) => {
                              const primary = getPrimaryContactValue(entry, displayContactKey)
                              const secondary = getSecondaryContactLine(entry)

                              return (
                                <li key={entry.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-discord-700/70 p-3">
                                  <div className="flex min-w-0 items-center gap-3">
                                    <img
                                      src={entry.imageUrl}
                                      alt={`Thumbnail ${primary}`}
                                      className="h-12 w-12 shrink-0 rounded-md border border-white/20 object-cover"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-base font-semibold">{primary}</p>
                                      {secondary && <p className="truncate text-sm text-discord-muted">{secondary}</p>}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeEntry(entry.id)}
                                    className="rounded-lg border border-red-300/40 bg-red-500/20 px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/35 disabled:cursor-not-allowed disabled:opacity-60"
                                    disabled={isWorking}
                                  >
                                    Remove
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </section>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={deleteAllData}
                    className="rounded-lg border border-red-400/80 bg-red-500 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white shadow-[0_0_20px_rgba(239,68,68,0.9)] transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isWorking || isLoading || entries.length === 0}
                  >
                    Delete All Data
                  </button>
                </div>
              </>
            )}

            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={onLogout}
                className="rounded-lg border border-red-400/80 bg-red-500 px-5 py-2 text-sm font-extrabold text-white shadow-[0_0_20px_rgba(239,68,68,0.9)] transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isWorking || isSavingSettings}
              >
                Sign out
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}

export default Admin
