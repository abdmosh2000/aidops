import { useState } from 'react'
import { Copy } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { listTeam } from '../data/queries'
import { can, ROLES } from '../domain/ops'
import { messageFor } from '../domain/messages'
import { Button, Card, Chip, Field, Loading, Notice, Page, Unavailable, inputCls } from '../components/ui'
import { useResource } from '../hooks/useResource'

const ROLE_HELP = {
  admin: 'Everything, including team and opening stock',
  coordinator: 'Shipments, setup and shortage approval',
  storekeeper: 'Create and dispatch from their site',
  receiver: 'Count deliveries at their site',
  reviewer: 'Release or dispose of damaged stock',
  driver: 'View shipments',
}

export default function TeamPage() {
  const { supabase, org, user, memberships, adapter } = useAuth()
  const { activeSites, sitesById } = useOrgData()
  const isAdmin = can(memberships, ['admin'])
  const team = useResource(`team:${org.id}`, () => listTeam(supabase, org.id))
  const [f, setF] = useState({ user: '', role: 'receiver', site: '' })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(null)
  const [copied, setCopied] = useState(false)

  async function save(key, args, okText) {
    setBusy(key); setMsg(null)
    const r = await adapter.setMembership({ org: org.id, ...args })
    setBusy(null)
    setMsg(r.ok ? { kind: 'success', text: okText } : { kind: 'error', text: messageFor(r.code) })
    if (r.ok) team.reload()
    return r.ok
  }

  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(f.user.trim())

  return (
    <Page title="Team" subtitle="Roles are granted here by an admin. Nobody chooses their own role.">
      <Card title="Your user ID">
        <p className="text-sm text-muted">Share this with an admin so they can add you to an organisation.</p>
        <div className="mt-3 flex items-center gap-2">
          <code className="flex-1 truncate rounded-lg bg-canvas px-3 py-2 text-xs">{user.id}</code>
          <Button onClick={async () => { try { await navigator.clipboard.writeText(user.id); setCopied(true) } catch { setCopied(false) } }}>
            <Copy size={14} /> {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </Card>

      <Card title={isAdmin ? 'Members' : 'Your roles'}>
        {team.initialLoading ? <Loading /> : !team.ok ? <Unavailable what="The team list" code={team.code} onRetry={team.reload} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="py-2">User</th><th className="py-2">Role</th><th className="py-2">Site</th><th className="py-2">Status</th>{isAdmin && <th />}
              </tr></thead>
              <tbody className="divide-y divide-line">
                {team.data.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 font-mono text-xs">{m.user_id === user.id ? <strong className="font-sans text-sm">You</strong> : `${m.user_id.slice(0, 8)}…`}</td>
                    <td className="py-2.5 capitalize">{m.role}</td>
                    <td className="py-2.5">{m.site_id ? sitesById[m.site_id]?.name : <span className="text-muted">All sites</span>}</td>
                    <td className="py-2.5">{m.active ? <Chip tone="ack">Active</Chip> : <Chip>Disabled</Chip>}</td>
                    {isAdmin && (
                      <td className="py-2.5 text-right">
                        {!(m.user_id === user.id && m.role === 'admin') && (
                          <Button variant="ghost" className="min-h-[36px]" busy={busy === m.id}
                            onClick={() => save(m.id, { user: m.user_id, role: m.role, site: m.site_id, active: !m.active },
                              m.active ? 'Access disabled.' : 'Access restored.')}>
                            {m.active ? 'Disable' : 'Enable'}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {isAdmin && (
        <Card title="Add a member">
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
            e.preventDefault()
            if (await save('add', { user: f.user.trim(), role: f.role, site: f.site || null, active: true }, 'Member added.')) setF({ ...f, user: '' })
          }}>
            <Field label="Their user ID" htmlFor="m-user" hint="They find it on the Welcome or Team page after signing up.">
              <input id="m-user" className={`${inputCls} font-mono text-xs`} value={f.user} onChange={(e) => setF({ ...f, user: e.target.value })} />
            </Field>
            <Field label="Role" htmlFor="m-role" hint={ROLE_HELP[f.role]}>
              <select id="m-role" className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                {ROLES.map((r) => <option key={r} value={r} className="capitalize">{r}</option>)}
              </select>
            </Field>
            <Field label="Site" htmlFor="m-site" hint="Leave as all sites for organisation-wide roles.">
              <select id="m-site" className={inputCls} value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })}>
                <option value="">All sites</option>{activeSites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <div className="flex items-end"><Button type="submit" variant="primary" busy={busy === 'add'} disabled={!validId}>Add member</Button></div>
          </form>
          <p className="mt-3 text-xs text-muted">Whoever counts a delivery can't approve its shortage or disposal. To try the full flow, add a second account as coordinator or reviewer.</p>
        </Card>
      )}

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </Page>
  )
}
