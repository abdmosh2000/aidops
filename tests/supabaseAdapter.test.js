// Supabase adapter contract — with a fake client, no network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createSupabaseAdapter, mapError } from '../src/data/supabaseAdapter.js'

function fakeClient(responses) {
  const calls = []
  return {
    calls,
    rpc: async (fn, args) => {
      calls.push({ fn, args })
      return responses.shift()
    },
  }
}

test('database error codes map through unchanged; unknown errors never pass as success', () => {
  assert.equal(mapError({ message: 'VERSION_CONFLICT' }), 'VERSION_CONFLICT')
  assert.equal(mapError({ message: 'permission denied for table transfer', code: '42501' }), 'FORBIDDEN')
  assert.equal(mapError({ message: 'TypeError: Failed to fetch' }), 'NETWORK')
  assert.equal(mapError({ message: 'something odd' }), 'UNEXPECTED')
})

test('a failed receipt is retried with the same operation id and payload', async () => {
  const client = fakeClient([
    { data: null, error: { message: 'TypeError: Failed to fetch' } },
    { data: { replayed: true, lines: [] }, error: null },
  ])
  const a = createSupabaseAdapter(client)
  const first = await a.receive({ transferId: 't1', version: 1, eventAt: '2026-12-19T14:10:00Z', lines: [{ lineId: 'l1', accepted: 112, held: 5 }] })
  assert.equal(first.ok, false)
  assert.equal(first.retryable, true)
  const second = await a.retry(first)
  assert.equal(second.ok, true)
  assert.equal(second.replayed, true)
  assert.equal(client.calls[0].args.p_operation_id, client.calls[1].args.p_operation_id)
  assert.deepEqual(client.calls[0].args, client.calls[1].args)
  assert.deepEqual(client.calls[0].args.p_lines, [{ line_id: 'l1', accepted: 112, held: 5 }])
})

test('each new command gets a fresh operation id and the expected version', async () => {
  const client = fakeClient([{ data: {}, error: null }, { data: {}, error: null }])
  const a = createSupabaseAdapter(client)
  await a.dispatch({ transferId: 't1', version: 0 })
  await a.dispatch({ transferId: 't2', version: 0 })
  assert.notEqual(client.calls[0].args.p_operation_id, client.calls[1].args.p_operation_id)
  assert.equal(client.calls[0].args.p_expected_version, 0)
})

test('the adapter refuses to run without a real client', () => {
  assert.throws(() => createSupabaseAdapter(null))
})
