import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { loadMemberships } from '../data/queries'
import { createSupabaseAdapter } from '../data/supabaseAdapter'

// Session + organisation context for the signed-in app.
//
// status:
//   'loading'      — checking the session or loading memberships
//   'signedOut'    — no session
//   'unavailable'  — signed in, but memberships could not be loaded (retry)
//   'noMembership' — signed in with no active membership (onboarding)
//   'ready'        — signed in with an organisation selected
//
// Roles come only from memberships an admin granted. Sign-up never sets a role.

const AuthContext = createContext(null)
const ORG_KEY = 'aidops.currentOrg'

function readStoredOrg() {
  try { return localStorage.getItem(ORG_KEY) } catch { return null }
}
function storeOrg(id) {
  try { localStorage.setItem(ORG_KEY, id) } catch { /* storage unavailable: fine */ }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = not checked yet
  const [membershipState, setMembershipState] = useState({ userId: null, status: 'loading' })
  const [orgId, setOrgId] = useState(readStoredOrg)
  const [nonce, setNonce] = useState(0)

  const adapter = useMemo(() => createSupabaseAdapter(supabase), [])

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => { if (active) setSession(data.session ?? null) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (active) setSession(next ?? null)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  const userId = session?.user?.id ?? null

  // Load memberships for the current identity. Results are tagged with the user
  // id they belong to, so a previous user's memberships are never shown.
  useEffect(() => {
    if (!userId) return
    let active = true
    loadMemberships(supabase, userId).then((r) => {
      if (!active) return
      if (!r.ok) setMembershipState({ userId, status: 'unavailable', code: r.code })
      else setMembershipState({ userId, status: 'loaded', ...r.data })
    })
    return () => { active = false }
  }, [userId, nonce])

  const refreshMemberships = useCallback(() => setNonce((n) => n + 1), [])

  const value = useMemo(() => {
    let status
    let orgs = []
    let memberships = []
    if (session === undefined) status = 'loading'
    else if (!session) status = 'signedOut'
    else if (membershipState.userId !== userId) status = 'loading'
    else if (membershipState.status === 'unavailable') status = 'unavailable'
    else if (membershipState.status !== 'loaded') status = 'loading'
    else {
      orgs = membershipState.orgs
      status = orgs.length ? 'ready' : 'noMembership'
    }
    const currentOrg = orgs.find((o) => o.id === orgId) || orgs[0] || null
    if (currentOrg) memberships = membershipState.memberships.filter((m) => m.org_id === currentOrg.id)

    return {
      status,
      session,
      user: session?.user ?? null,
      orgs,
      org: currentOrg,
      memberships,
      membershipError: membershipState.status === 'unavailable' ? membershipState.code : null,
      adapter,
      supabase,
      refreshMemberships,
      selectOrg(id) { storeOrg(id); setOrgId(id) },
      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return { error }
      },
      async signUp(email, password, fullName) {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { data: { full_name: fullName || null } },
        })
        return { error, needsConfirmation: !error && !data.session }
      },
      async signOut() {
        setMembershipState({ userId: null, status: 'loading' })
        await supabase.auth.signOut()
      },
    }
  }, [session, userId, membershipState, orgId, adapter, refreshMemberships])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// Hook lives beside its provider by convention; fast-refresh rule is advisory here.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
