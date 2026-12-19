import { useCallback, useEffect, useRef, useState } from 'react'

// Load data for a key. Keeps showing the last result while refreshing, so
// forms on the page are not reset by a reload.
//   const r = useResource(`transfer:${id}`, () => loadTransfer(sb, id))
//   r.initialLoading · r.refreshing · r.ok · r.data · r.code · r.reload()
export function useResource(key, loader) {
  const loaderRef = useRef(loader)
  useEffect(() => { loaderRef.current = loader })
  const [nonce, setNonce] = useState(0)
  const [res, setRes] = useState({ tag: null })

  useEffect(() => {
    let active = true
    const tag = `${key}#${nonce}`
    Promise.resolve()
      .then(() => loaderRef.current())
      .then(
        (r) => { if (active) setRes({ tag, key, ...r }) },
        () => { if (active) setRes({ tag, key, ok: false, code: 'UNEXPECTED' }) },
      )
    return () => { active = false }
  }, [key, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const initialLoading = res.key !== key
  return {
    initialLoading,
    refreshing: !initialLoading && res.tag !== `${key}#${nonce}`,
    ok: !initialLoading && res.ok === true,
    data: initialLoading ? undefined : res.data,
    code: initialLoading ? undefined : res.code,
    reload,
  }
}
