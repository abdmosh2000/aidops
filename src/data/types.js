// Documented shapes for the data boundary. Both the demo adapter and a future
// Supabase adapter implement the same Adapter interface, so the UI and domain
// never depend on where state lives.
//
// @typedef {Object} Command
//   One of the transfer commands. Exact fields are whitelisted by the domain:
//     { id, version, type:'dispatch', at }
//     { id, version, type:'receive', at, accepted, held }
//     { id, version, type:'shortage'|'release'|'dispose', at, quantity, reason }
//
// @typedef {Object} SubmitResult
//   { ok: true, state: TransferState } on success, or
//   { ok: false, code: string } with a domain error code (e.g. 'VERSION_CONFLICT').
//
// @typedef {Object} Adapter
//   snapshot(): TransferState        — current state, no mutation
//   submit(command: Command): Promise<SubmitResult> | SubmitResult
//   reset(): TransferState           — demo only; a real adapter omits this
//
// A real Supabase adapter maps HTTP/DB errors to the same codes, returns a fresh
// snapshot after every write, and never falls back to fake data on failure.

export const COMMAND_TYPES = ['dispatch', 'receive', 'shortage', 'release', 'dispose']
