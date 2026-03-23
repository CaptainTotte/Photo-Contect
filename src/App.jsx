import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CONTACT_FIELD_OPTIONS,
  createEmptyContactValues,
  getPrimaryContactValue,
  getMissingRequiredContactLabels,
  getRequiredFieldsForJoinModal,
  getSelectedDisplayContactKey,
  getSecondaryContactLine,
  normalizeRequiredContactFields,
} from '../contactFields.js'

function wrapIndex(index, total) {
  return ((index % total) + total) % total
}

function signedDistance(index, activeIndex, total) {
  if (total <= 1) return 0
  let diff = index - activeIndex
  const half = total / 2
  if (diff > half) diff -= total
  if (diff < -half) diff += total
  return diff
}

const contactFieldByKey = Object.fromEntries(CONTACT_FIELD_OPTIONS.map((field) => [field.key, field]))

function App({ entries, isLoading, loadError, onCreateEntry, policySettings }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [contactValues, setContactValues] = useState(createEmptyContactValues)
  const [imageFile, setImageFile] = useState(null)
  const [policyAccepted, setPolicyAccepted] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showSuccessPopup, setShowSuccessPopup] = useState(false)
  const approvedEntries = useMemo(() => entries.filter((entry) => entry.approved), [entries])
  const requiredContactFields = useMemo(
    () => normalizeRequiredContactFields(policySettings?.requiredContactFields),
    [policySettings?.requiredContactFields],
  )
  const requiredFieldOptions = useMemo(
    () => getRequiredFieldsForJoinModal(requiredContactFields).map((key) => contactFieldByKey[key]).filter(Boolean),
    [requiredContactFields],
  )
  const selectedDisplayContactKey = useMemo(
    () => getSelectedDisplayContactKey(requiredContactFields),
    [requiredContactFields],
  )

  useEffect(() => {
    if (approvedEntries.length === 0) {
      setActiveIndex(0)
      return
    }

    setActiveIndex((prev) => (prev >= approvedEntries.length ? 0 : prev))
  }, [approvedEntries.length])

  useEffect(() => {
    if (approvedEntries.length < 2 || isPaused) return

    const interval = setInterval(() => {
      setActiveIndex((prev) => wrapIndex(prev + 1, approvedEntries.length))
    }, 6500)

    return () => clearInterval(interval)
  }, [approvedEntries.length, isPaused])

  const goNext = () => {
    if (approvedEntries.length < 2) return
    setActiveIndex((prev) => wrapIndex(prev + 1, approvedEntries.length))
  }

  const goPrev = () => {
    if (approvedEntries.length < 2) return
    setActiveIndex((prev) => wrapIndex(prev - 1, approvedEntries.length))
  }

  const positionedEntries = useMemo(
    () =>
      approvedEntries.map((entry, index) => ({
        entry,
        offset: signedDistance(index, activeIndex, approvedEntries.length),
      })),
    [activeIndex, approvedEntries],
  )

  const currentImage = approvedEntries[activeIndex]?.imageUrl

  const onSubmit = async (event) => {
    event.preventDefault()
    setError('')

    const trimmedContacts = Object.fromEntries(
      Object.entries(contactValues).map(([key, value]) => [key, String(value || '').trim()]),
    )
    const missingContactLabels = getMissingRequiredContactLabels(requiredContactFields, trimmedContacts)

    if (missingContactLabels.length > 0 || !imageFile) {
      const missingParts = []
      if (missingContactLabels.length > 0) {
        missingParts.push(missingContactLabels.join(', '))
      }
      if (!imageFile) {
        missingParts.push('Image')
      }
      setError(`Please provide: ${missingParts.join(' and ')}.`)
      return
    }

    if (!policyAccepted) {
      setError('You must accept the privacy policy before submitting.')
      return
    }

    setIsSubmitting(true)
    try {
      await onCreateEntry({
        contactValues: trimmedContacts,
        imageFile,
      })
      setActiveIndex(0)
      setContactValues(createEmptyContactValues())
      setImageFile(null)
      setPolicyAccepted(false)
      setShowForm(false)
      setShowSuccessPopup(true)
    } catch (submitError) {
      setError(submitError.message || 'Could not submit your entry.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-discord-900 text-discord-text">
      {currentImage && (
        <div
          className="absolute inset-0 bg-cover bg-center blur-2xl brightness-50"
          style={{ backgroundImage: `url(${currentImage})` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/45 to-black/80" />

      {loadError && (
        <div className="absolute left-1/2 top-5 z-[80] w-[min(92vw,640px)] -translate-x-1/2 rounded-lg border border-red-300/40 bg-red-500/20 px-4 py-2 text-center text-sm text-red-100">
          {loadError}
        </div>
      )}

      <section className="absolute inset-0 flex items-center justify-center">
        <div className="relative h-[86vh] w-full max-w-[1800px]">
          {isLoading ? (
            <div className="absolute left-1/2 top-1/2 w-[min(90vw,720px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/15 bg-discord-700/50 p-8 text-center backdrop-blur">
              <h2 className="text-3xl font-extrabold">Loading submissions...</h2>
            </div>
          ) : approvedEntries.length === 0 ? (
            <div className="absolute left-1/2 top-1/2 w-[min(90vw,720px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/15 bg-discord-700/50 p-8 text-center backdrop-blur">
              <h2 className="text-3xl font-extrabold">No approved submissions yet</h2>
              <p className="mt-2 text-discord-muted">Submit through JOIN CONTEST and entries will appear after approval.</p>
            </div>
          ) : (
            positionedEntries.map(({ offset, entry }) => {
              const isVisible = Math.abs(offset) <= 2
              const isCenter = offset === 0
              const distance = Math.abs(offset)
              const scale = isCenter ? 1 : distance === 1 ? 0.82 : 0.68
              const opacity = isCenter ? 1 : distance === 1 ? 0.66 : 0.34
              const rotateY = isCenter ? 0 : offset < 0 ? 10 : -10
              const primaryText = getPrimaryContactValue(entry, selectedDisplayContactKey)
              const secondaryText = getSecondaryContactLine(entry)

              return (
                <article
                  key={entry.id}
                  className="absolute left-1/2 top-1/2 h-[68vh] w-[72vw] max-w-[1200px] min-w-[320px] -translate-y-1/2 overflow-hidden rounded-2xl border border-white/15 bg-discord-700/50 backdrop-blur transition-all duration-700 ease-in-out [transform-style:preserve-3d]"
                  style={{
                    transform: `translate(-50%, -50%) translateX(${offset * 29}vw) rotateY(${rotateY}deg) scale(${scale})`,
                    opacity: isVisible ? opacity : 0,
                    zIndex: isVisible ? 30 - distance : 0,
                    pointerEvents: isVisible ? 'auto' : 'none',
                  }}
                >
                  <img className="h-full w-full object-cover" src={entry.imageUrl} alt={`Entry by ${primaryText}`} />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5">
                    <h2 className="text-2xl font-extrabold text-discord-text drop-shadow">{primaryText}</h2>
                    {secondaryText && <p className="text-sm text-discord-muted">{secondaryText}</p>}
                  </div>
                </article>
              )
            })
          )}
        </div>
      </section>

      <div className="absolute left-1/2 top-5 z-50 flex w-[min(95vw,980px)] -translate-x-1/2 justify-center md:top-7">
        <button
          type="button"
          onClick={() => {
            setError('')
            setPolicyAccepted(false)
            setShowForm(true)
          }}
          className="rounded-xl bg-lime-400 px-5 py-3 text-sm font-extrabold text-black shadow-[0_0_28px_rgba(163,230,53,0.9)] transition hover:bg-lime-300"
        >
          JOIN CONTEST
        </button>
      </div>

      <div className="absolute bottom-5 left-1/2 z-50 flex w-[min(95vw,980px)] -translate-x-1/2 flex-col items-center gap-3 md:bottom-7">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous image"
            className="rounded-lg border border-lime-300/70 bg-lime-400 px-3 py-2 text-lg font-black leading-none text-black shadow-[0_0_18px_rgba(163,230,53,0.9)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={approvedEntries.length < 2}
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => setIsPaused((prev) => !prev)}
            aria-label={isPaused ? 'Play slideshow' : 'Pause slideshow'}
            className="rounded-lg border border-lime-300/70 bg-lime-400 px-4 py-2 text-lg font-black leading-none text-black shadow-[0_0_18px_rgba(163,230,53,0.9)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={approvedEntries.length < 2}
          >
            {isPaused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next image"
            className="rounded-lg border border-lime-300/70 bg-lime-400 px-3 py-2 text-lg font-black leading-none text-black shadow-[0_0_18px_rgba(163,230,53,0.9)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={approvedEntries.length < 2}
          >
            →
          </button>
        </div>
      </div>

      <Link
        to="/admin"
        aria-label="Admin"
        className="absolute bottom-5 right-5 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-lime-300/50 bg-discord-800/90 text-lime-300 shadow-[0_0_14px_rgba(163,230,53,0.45)] transition hover:scale-105 hover:bg-discord-700 hover:text-lime-200 md:bottom-7 md:right-7"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
        </svg>
      </Link>

      {showForm && (
        <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/60 px-4">
          <form
            onSubmit={onSubmit}
            className="relative w-[min(92vw,420px)] rounded-2xl border border-white/15 bg-discord-800/95 p-4 shadow-2xl backdrop-blur"
          >
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                setPolicyAccepted(false)
                setError('')
              }}
              aria-label="Close form"
              className="absolute right-3 top-3 rounded-md px-2 py-1 text-lg font-bold leading-none text-discord-muted transition hover:bg-white/10 hover:text-white"
            >
              ×
            </button>
            <h3 className="mb-3 text-lg font-bold">New submission</h3>
            <p className="mb-4 rounded-lg border border-amber-300/30 bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-100">
              By uploading, you confirm that you have the rights to publish this material. The uploader is fully responsible
              for uploaded content. Illegal or suspected criminal content will be removed and may be reported to law enforcement.
            </p>
            <p className="mb-4 text-xs text-discord-muted">
              Read how your data is handled in the{' '}
              <Link to="/privacy" className="font-semibold text-lime-300 underline decoration-lime-300/70 underline-offset-2">
                privacy policy
              </Link>
              .
            </p>

            {requiredFieldOptions.map((field) => (
              <label key={field.key} className="mb-3 block text-sm text-discord-muted">
                {field.label}
                <input
                  type={field.inputType}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-discord-700 px-3 py-2 text-discord-text outline-none ring-discord-500 transition focus:ring"
                  value={contactValues[field.key] || ''}
                  onChange={(event) =>
                    setContactValues((prev) => ({
                      ...prev,
                      [field.key]: event.target.value,
                    }))
                  }
                  placeholder={field.placeholder}
                  disabled={isSubmitting}
                />
              </label>
            ))}

            <label className="mb-3 block text-sm text-discord-muted">
              Image
              <input
                type="file"
                accept="image/*"
                className="mt-1 block w-full cursor-pointer rounded-lg border border-dashed border-white/25 bg-discord-700/70 p-2 text-sm"
                onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
                disabled={isSubmitting}
              />
            </label>

            {error && <p className="mb-2 text-sm text-red-300">{error}</p>}

            <label className="mb-3 flex items-start gap-2 text-xs text-discord-muted">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border border-white/20 bg-discord-700 accent-lime-400"
                checked={policyAccepted}
                onChange={(event) => setPolicyAccepted(event.target.checked)}
                disabled={isSubmitting}
              />
              <span>
                I accept the privacy policy.
              </span>
            </label>

            <button
              type="submit"
              className="w-full rounded-lg border border-lime-300/70 bg-lime-400 py-2.5 text-sm font-extrabold text-black shadow-[0_0_18px_rgba(163,230,53,0.9)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Submitting...' : 'Submit'}
            </button>
          </form>
        </div>
      )}

      {showSuccessPopup && (
        <div className="absolute inset-0 z-[72] flex items-center justify-center bg-black/55 px-4">
          <div className="w-[min(92vw,420px)] rounded-2xl border border-lime-300/45 bg-discord-800/95 p-6 text-center shadow-[0_0_30px_rgba(163,230,53,0.35)]">
            <h3 className="text-2xl font-extrabold text-lime-300">Thanks for your submission!</h3>
            <p className="mt-2 text-sm text-discord-muted">It will appear in the carousel after organizer approval.</p>
            <button
              type="button"
              onClick={() => setShowSuccessPopup(false)}
              className="mt-5 rounded-lg border border-lime-300/70 bg-lime-400 px-5 py-2 text-sm font-extrabold text-black shadow-[0_0_18px_rgba(163,230,53,0.9)] transition hover:bg-lime-300"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

export default App
