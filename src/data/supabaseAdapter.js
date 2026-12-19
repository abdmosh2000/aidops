// Supabase adapter — intended contract only. NOT IMPLEMENTED in this build.
//
// Implementing this is Phase 2 and is blocked on a disposable local Supabase
// stack (migrations, RLS, atomic transfer functions). It must:
//   - authenticate the session and resolve organisation/site/role;
//   - submit each command to an authorised, transactional server boundary
//     (Edge Function or scoped RPC) that locks rows, rechecks version, and
//     commits movement + projection + acknowledgement together;
//   - map DB/HTTP errors to the same codes the domain uses
//     (VERSION_CONFLICT, OVER_RECEIPT, ...);
//   - return a fresh server snapshot after every write;
//   - never fall back to fake data when a call fails.
//
// It deliberately throws so nothing silently ships against an unverified backend.

export function createSupabaseAdapter() {
  throw new Error(
    'supabaseAdapter is not implemented in this build (Phase 2 — requires a verified local Supabase stack).',
  )
}
