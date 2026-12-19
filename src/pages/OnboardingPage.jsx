import { useState } from 'react'
import { Copy, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Button, Card, Field, Notice, inputCls } from '../components/ui'
import { messageFor } from '../domain/messages'

// Shown to a signed-in user with no active membership: start an organisation,
// or share your user ID with an admin who can add you.
export default function OnboardingPage() {
  const { user, adapter, refreshMemberships, signOut } = useAuth()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function create(e) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true); setError('')
    const r = await adapter.createOrganisation({ name: name.trim() })
    setBusy(false)
    if (r.ok) refreshMemberships()
    else setError(messageFor(r.code))
  }

  async function copyId() {
    try { await navigator.clipboard.writeText(user.id); setCopied(true) } catch { setCopied(false) }
  }

  return (
    <div className="min-h-screen bg-canvas px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-ink">Welcome to AidOps</h1>
          <Button variant="ghost" onClick={signOut}><LogOut size={14} /> Sign out</Button>
        </div>
        <p className="text-sm text-muted">You're signed in as {user.email}, but you're not part of an organisation yet.</p>

        <div className="grid gap-5 md:grid-cols-2">
          <Card title="Start a new organisation">
            <form onSubmit={create} className="space-y-3">
              <Field label="Organisation name" htmlFor="org-name" hint="You become its admin. Use a test name while trying AidOps.">
                <input id="org-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              {error && <Notice kind="error">{error}</Notice>}
              <Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>Create organisation</Button>
            </form>
          </Card>

          <Card title="Join an existing organisation">
            <p className="text-sm text-muted">Ask your admin to add you on their Team page. They need your user ID:</p>
            <div className="mt-3 flex items-center gap-2">
              <code className="flex-1 truncate rounded-lg bg-canvas px-3 py-2 text-xs text-ink">{user.id}</code>
              <Button onClick={copyId} aria-label="Copy user ID"><Copy size={14} /> {copied ? 'Copied' : 'Copy'}</Button>
            </div>
            <Button variant="secondary" className="mt-4" onClick={refreshMemberships}>I've been added — check again</Button>
          </Card>
        </div>
      </div>
    </div>
  )
}
