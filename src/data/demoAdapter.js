// In-memory adapter for the public demo. No network, no credentials, no Supabase.
// Holds one transfer state and processes commands through the pure domain model.
// Transport concerns (offline, failed upload, retry) are simulated in the demo
// layer, not here — this adapter is the "server" that only ever sees a submit.

import { opening, post } from '../domain/transfer.js'

export function createDemoAdapter(initial = opening()) {
  let state = initial

  return {
    snapshot() {
      return state
    },
    submit(command) {
      try {
        state = post(state, command)
        return { ok: true, state }
      } catch (err) {
        return { ok: false, code: err.message }
      }
    },
    reset() {
      state = opening()
      return state
    },
  }
}
