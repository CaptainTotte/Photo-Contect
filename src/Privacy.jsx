import { Link } from 'react-router-dom'

function Privacy({ policySettings }) {
  const controllerName = policySettings?.controllerName || '[name]'
  const contact = policySettings?.contact || '[contact]'
  const policyTextTemplate = policySettings?.policyText || ''
  const renderedPolicyText = policyTextTemplate
    .replaceAll('[name]', controllerName)
    .replaceAll('[contact]', contact)

  return (
    <main className="min-h-screen bg-discord-900 px-4 py-8 text-discord-text">
      <div className="mx-auto w-full max-w-3xl rounded-2xl border border-white/15 bg-discord-800/90 p-6 shadow-2xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">Privacy Policy</h1>
          <Link
            to="/"
            className="rounded-lg border border-white/20 bg-discord-700 px-4 py-2 text-sm font-semibold text-discord-text transition hover:bg-discord-600"
          >
            Back to home
          </Link>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-discord-muted">
          <p className="whitespace-pre-line">{renderedPolicyText}</p>
        </div>
      </div>
    </main>
  )
}

export default Privacy
