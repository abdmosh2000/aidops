// A minimal, in-process stand-in for the Supabase HTTP API, for browser tests.
//
// The app under test talks to http://supabase.test. Playwright intercepts those
// requests and this module answers them by running the REAL queries and the
// REAL database functions on a local Postgres that has the real migration
// applied — as the signed-in user, with row-level security in force, exactly
// like PostgREST does (SET ROLE + request.jwt.claims).
//
// Only authentication is simulated: test users sign in with a fixed password
// and receive an unsigned token carrying their user id. That is the one part
// not under test here.
//
// Supported REST surface (what src/data/queries.js and the adapter use):
//   GET  /rest/v1/<table>?select=a,b&col=eq.x&col=in.(a,b)&order=col.desc
//   POST /rest/v1/rpc/<function>   (named JSON arguments)
//   POST /auth/v1/token?grant_type=password · POST /auth/v1/signup
//   POST /auth/v1/logout · GET /auth/v1/user

import { randomUUID } from 'node:crypto'
import pg from 'pg'

// Return values the way PostgREST does: dates as 'YYYY-MM-DD', bigint as numbers.
pg.types.setTypeParser(1082, (v) => v)
pg.types.setTypeParser(20, (v) => Number(v))

const IDENT = /^[a-z_][a-z0-9_]*$/
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')

export function makeToken(payload) {
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.local-test-signature`
}

function readToken(header) {
  const token = (header || '').replace(/^Bearer\s+/i, '')
  const part = token.split('.')[1]
  if (!part) return null
  try { return JSON.parse(Buffer.from(part, 'base64url').toString()) } catch { return null }
}

export const ANON_KEY = makeToken({ role: 'anon', iss: 'supabase-test', exp: 4102444800 })

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'access-control-expose-headers': '*',
}

export function createSupabaseInProcess(pool, { password = 'test-password-123' } = {}) {
  const users = new Map() // email -> { id, email }
  const log = [] // every REST call, for assertions

  async function addUser(email) {
    const id = randomUUID()
    await pool.query('insert into auth.users (id, email) values ($1, $2)', [id, email])
    users.set(email, { id, email })
    return id
  }

  function session(user) {
    const exp = Math.floor(Date.now() / 1000) + 24 * 3600
    const access_token = makeToken({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', exp })
    return {
      access_token, token_type: 'bearer', expires_in: 24 * 3600, expires_at: exp, refresh_token: `refresh-${user.id}`,
      user: { id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    }
  }

  // Run SQL as the caller, the way PostgREST does.
  async function asCaller(claims, sql, params) {
    const client = await pool.connect()
    try {
      await client.query('begin')
      await client.query(`set local role ${claims?.role === 'authenticated' ? 'authenticated' : 'anon'}`)
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims || { role: 'anon' })])
      const r = await client.query(sql, params)
      await client.query('commit')
      return r
    } catch (err) {
      await client.query('rollback').catch(() => {})
      throw err
    } finally {
      client.release()
    }
  }

  function parseList(raw) {
    // in.("a","b") or in.(a,b)
    const inner = raw.replace(/^\(/, '').replace(/\)$/, '')
    return inner.split(',').map((s) => s.trim().replace(/^"(.*)"$/, '$1'))
  }

  async function restSelect(table, url, claims) {
    if (!IDENT.test(table)) throw Object.assign(new Error(`bad table ${table}`), { status: 400 })
    const where = []
    const params = []
    let cols = '*'
    let order = ''
    for (const [key, value] of url.searchParams) {
      if (key === 'select') {
        if (value !== '*') {
          const list = value.split(',').map((c) => c.trim())
          if (!list.every((c) => IDENT.test(c))) throw Object.assign(new Error(`unsupported select: ${value}`), { status: 400 })
          cols = list.map((c) => `"${c}"`).join(', ')
        }
      } else if (key === 'order') {
        const [col, dir] = value.split('.')
        if (!IDENT.test(col)) throw Object.assign(new Error(`bad order ${value}`), { status: 400 })
        order = ` order by "${col}" ${dir === 'desc' ? 'desc' : 'asc'}`
      } else {
        if (!IDENT.test(key)) throw Object.assign(new Error(`bad column ${key}`), { status: 400 })
        if (value.startsWith('eq.')) {
          params.push(value.slice(3))
          where.push(`"${key}" = $${params.length}`)
        } else if (value.startsWith('in.')) {
          const items = parseList(value.slice(3))
          const ph = items.map((v) => { params.push(v); return `$${params.length}` })
          where.push(ph.length ? `"${key}" in (${ph.join(', ')})` : 'false')
        } else {
          throw Object.assign(new Error(`unsupported filter ${key}=${value}`), { status: 400 })
        }
      }
    }
    const sql = `select ${cols} from public."${table}"${where.length ? ` where ${where.join(' and ')}` : ''}${order}`
    const r = await asCaller(claims, sql, params)
    return r.rows
  }

  async function restRpc(fn, body, claims) {
    if (!IDENT.test(fn)) throw Object.assign(new Error(`bad function ${fn}`), { status: 400 })
    const keys = Object.keys(body || {})
    if (!keys.every((k) => IDENT.test(k))) throw Object.assign(new Error('bad argument name'), { status: 400 })
    const params = keys.map((k) => {
      const v = body[k]
      return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
    })
    const sql = `select public."${fn}"(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`
    const r = await asCaller(claims, sql, params)
    return r.rows[0].r
  }

  function pgErrorResponse(err) {
    const status = err.status || (err.code === '42501' ? 403 : 400)
    return { status, body: { code: err.code || 'PGRST', message: err.message, details: err.detail ?? null, hint: null } }
  }

  // Playwright route handler.
  async function handle(route) {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    const reply = (status, body) =>
      route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) })

    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })

    try {
      if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
        const { email, password: pw } = req.postDataJSON()
        const user = users.get(email)
        if (!user || pw !== password) return reply(400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' })
        return reply(200, session(user))
      }
      if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') {
        const { refresh_token } = req.postDataJSON()
        const user = [...users.values()].find((u) => `refresh-${u.id}` === refresh_token)
        return user ? reply(200, session(user)) : reply(400, { error: 'invalid_grant', msg: 'Invalid Refresh Token' })
      }
      if (url.pathname === '/auth/v1/signup') {
        const { email } = req.postDataJSON()
        if (users.has(email)) return reply(422, { msg: 'User already registered', error_code: 'user_already_exists' })
        await addUser(email)
        return reply(200, session(users.get(email)))
      }
      if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: CORS })
      if (url.pathname === '/auth/v1/user') {
        const claims = readToken(req.headers().authorization)
        const user = claims && [...users.values()].find((u) => u.id === claims.sub)
        return user ? reply(200, session(user).user) : reply(401, { msg: 'invalid JWT' })
      }

      const claims = readToken(req.headers().authorization)
      if (url.pathname.startsWith('/rest/v1/rpc/') && method === 'POST') {
        const fn = url.pathname.slice('/rest/v1/rpc/'.length)
        log.push({ kind: 'rpc', fn, user: claims?.sub ?? null })
        return reply(200, await restRpc(fn, req.postDataJSON(), claims))
      }
      if (url.pathname.startsWith('/rest/v1/') && method === 'GET') {
        const table = url.pathname.slice('/rest/v1/'.length)
        log.push({ kind: 'select', table, user: claims?.sub ?? null })
        return reply(200, await restSelect(table, url, claims))
      }
      return reply(404, { message: `not handled: ${method} ${url.pathname}` })
    } catch (err) {
      const { status, body } = pgErrorResponse(err)
      return reply(status, body)
    }
  }

  return { handle, addUser, users, log, password }
}
