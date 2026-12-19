import { createContext, useContext, useMemo } from 'react'
import { useAuth } from './AuthContext'
import { loadReference } from '../data/queries'
import { indexBy } from '../domain/ops'
import {Loading, Unavailable, Page } from '../components/ui'
import { useResource } from '../hooks/useResource'

// Reference data for the current organisation (sites, products, lots), loaded
// once and shared by every screen. Screens call refreshReference() after setup.

const OrgDataContext = createContext(null)

export function OrgDataProvider({ children }) {
  const { org, supabase } = useAuth()
  const ref = useResource(`ref:${org.id}`, () => loadReference(supabase, org.id))

  const value = useMemo(() => {
    if (!ref.ok) return null
    const { sites, products, lots } = ref.data
    return {
      sites,
      activeSites: sites.filter((s) => !s.archived),
      products,
      lots,
      sitesById: indexBy(sites),
      productsById: indexBy(products),
      lotsById: indexBy(lots),
      refreshReference: ref.reload,
    }
  }, [ref.ok, ref.data, ref.reload])

  if (ref.initialLoading) return <Page title="Loading"><Loading /></Page>
  if (!value) {
    return (
      <Page title="AidOps">
        <Unavailable what="Your organisation's sites and products" code={ref.code} onRetry={ref.reload} />
      </Page>
    )
  }
  return <OrgDataContext.Provider value={value}>{children}</OrgDataContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOrgData() {
  const ctx = useContext(OrgDataContext)
  if (!ctx) throw new Error('useOrgData must be used inside OrgDataProvider')
  return ctx
}
