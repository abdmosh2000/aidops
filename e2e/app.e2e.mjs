// End-to-end browser test of the signed-in app.
//
//   PGHOST=... PGPORT=... PGUSER=postgres [PGPASSWORD=...] npm run test:e2e
//
// Builds the app, applies the real migration to a throwaway Postgres database,
// and drives Chromium through the full workflow as three different users. API
// calls are answered in-process by e2e/supabaseInProcess.mjs against that
// database, with row-level security in force. Screenshots go to E2E_SHOTS
// (default: e2e/.shots).

import assert from 'node:assert/strict'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'
import pg from 'pg'
import { createSupabaseInProcess, ANON_KEY } from './supabaseInProcess.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const ROOT = new URL('..', import.meta.url).pathname
const DIST = join(ROOT, 'e2e/.dist')
const SHOTS = process.env.E2E_SHOTS || join(ROOT, 'e2e/.shots')
const APP = 'http://aidops.test'
const DB = `aidops_e2e_${process.pid}`
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.html': 'text/html', '.png': 'image/png' }

let step = 0
const say = (msg) => console.log(`  ${String(++step).padStart(2, '0')}. ${msg}`)

async function main() {
  mkdirSync(SHOTS, { recursive: true })

  // 1. Build the app pointed at the in-process API.
  const build = spawnSync('npx', ['vite', 'build', '--outDir', DIST, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: ROOT, stdio: 'inherit', env: { ...process.env, VITE_SUPABASE_URL: 'http://supabase.test', VITE_SUPABASE_ANON_KEY: ANON_KEY },
  })
  assert.equal(build.status, 0, 'vite build failed')

  // 2. Throwaway database with the real migration.
  const root = new pg.Client({ database: process.env.PGDATABASE || 'postgres' })
  await root.connect()
  await root.query(`create database ${DB}`)
  await root.end()
  const pool = new pg.Pool({ database: DB, max: 8 })
  await pool.query(readFileSync(join(ROOT, 'supabase/tests/supabase_stub.sql'), 'utf8'))
  const migration = readFileSync(join(ROOT, 'supabase/migrations/20261219014519_operations_core.sql'), 'utf8')
  await pool.query(migration)

  const api = createSupabaseInProcess(pool)
  const admin = await api.addUser('admin@test.local')
  const coord = await api.addUser('coord@test.local')
  await api.addUser('outsider@test.local')

  const browser = await chromium.launch()
  const errors = []

  async function newPage(viewport = { width: 1366, height: 900 }) {
    const ctx = await browser.newContext({ viewport })
    await ctx.route(`${APP}/**`, (route) => {
      const path = new URL(route.request().url()).pathname
      const file = join(DIST, path)
      if (extname(path) && existsSync(file)) {
        return route.fulfill({ status: 200, contentType: TYPES[extname(path)] || 'application/octet-stream', body: readFileSync(file) })
      }
      return route.fulfill({ status: 200, contentType: 'text/html', body: readFileSync(join(DIST, 'index.html')) })
    })
    await ctx.route('http://supabase.test/**', api.handle)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    return page
  }

  async function signIn(page, email) {
    await page.goto(`${APP}/login`)
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(api.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  }

  // Wait for text; on failure, report what the screen actually showed.
  async function text(page, t) {
    try {
      await page.getByText(t, { exact: false }).first().waitFor({ timeout: 10000 })
    } catch (err) {
      const body = await page.innerText('body').catch(() => '(no body)')
      await page.screenshot({ path: join(SHOTS, 'failure.png'), fullPage: true }).catch(() => {})
      throw new Error(`Expected "${t}" on ${page.url()}\n--- screen ---\n${body.slice(0, 1500)}\n--- recent API calls ---\n${JSON.stringify(api.log.slice(-6))}`)
    }
  }

  try {
    // ---- Public landing page: no login, no database ----
    const visitor = await newPage()
    const apiCalls = []
    visitor.on('request', (r) => { if (r.url().startsWith('http://supabase.test')) apiCalls.push(r.url()) })
    await visitor.goto(`${APP}/`)
    await text(visitor, 'How many can the clinic actually use?')
    await text(visitor, 'Every kit accounted for: 112 + 5 + 3 = 120')
    await visitor.screenshot({ path: join(SHOTS, '0-landing.png'), fullPage: true })
    assert.deepEqual(apiCalls, [], 'landing page must not call the API')
    say('Landing page explains AidOps without a login and makes no database calls')
    await visitor.getByRole('link', { name: /Try the 2-minute demo/ }).click()
    await visitor.waitForURL(`${APP}/demo`)
    await text(visitor, 'Receive shipment')
    await visitor.screenshot({ path: join(SHOTS, '0-demo.png') })
    say('"Try the demo" opens the public demo')
    const phoneVisitor = await newPage({ width: 390, height: 844 })
    await phoneVisitor.goto(`${APP}/`)
    await text(phoneVisitor, 'How many can the clinic actually use?')
    assert.equal(await phoneVisitor.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false, 'landing scrolls sideways on a phone')
    await phoneVisitor.screenshot({ path: join(SHOTS, '0-landing-phone.png'), fullPage: true })
    say('Landing page fits a 390px phone with no sideways scroll')

    // ---- Admin: onboarding and setup ----
    const a = await newPage()
    await a.goto(`${APP}/login`)
    await a.getByLabel('Email').waitFor()
    await a.screenshot({ path: join(SHOTS, '0-login.png') })
    await signIn(a, 'admin@test.local')
    await text(a, 'Welcome to AidOps')
    say('New user with no membership lands on onboarding')
    await a.getByLabel('Organisation name').fill('Test Relief Org')
    await a.getByRole('button', { name: 'Create organisation' }).click()
    await text(a, 'Set up your organisation')
    say('Created an organisation; dashboard asks for setup')

    await a.getByRole('link', { name: /Go to setup/ }).click()
    await a.getByRole('button', { name: 'Add sample setup' }).click()
    await text(a, 'Sample setup added')
    say('Sample setup: Central store 300 kits, Cedar clinic 40 kits')

    // ---- Admin: create, dispatch, receive ----
    await a.goto(`${APP}/shipments/new`)
    await a.getByLabel('From').selectOption({ label: 'Central store' })
    await a.getByLabel('To').selectOption({ label: 'Cedar clinic' })
    await a.getByLabel('Lot 1').selectOption({ index: 1 })
    await a.getByLabel(/^Quantity/).fill('120')
    await a.getByLabel('Reference').fill('SHP-0120')
    await a.getByRole('button', { name: 'Create shipment' }).click()
    await a.waitForURL(/\/shipments\/[0-9a-f-]{36}$/)
    await text(a, 'Awaiting dispatch')
    const shipmentUrl = a.url()
    say('Created shipment SHP-0120 for 120 kits')

    await a.getByRole('button', { name: 'Dispatch now' }).click()
    await text(a, 'Dispatch: saved.')
    await text(a, 'In transit')
    say('Dispatched: store usable drops to 180, 120 in transit')

    await a.getByLabel('Accepted for use (kit)').fill('١١٢') // Arabic-Indic digits are accepted
    await a.getByLabel('Damaged · on hold (kit)').fill('5')
    await text(a, '3 kits unconfirmed')
    await a.getByRole('button', { name: 'Confirm receipt' }).click()
    await text(a, 'Receipt: saved.')
    await text(a, 'Receiving · open items')
    say('Received 112 usable (typed in Arabic digits) + 5 damaged; preview showed 3 unconfirmed')

    await text(a, 'a different person must approve')
    say('Admin who counted it is blocked from approving its decisions (segregation of duties)')
    await a.screenshot({ path: join(SHOTS, '1-shipment-after-receipt.png'), fullPage: true })

    // ---- Admin: add the coordinator ----
    await a.goto(`${APP}/team`)
    await a.getByLabel('Their user ID').fill(coord)
    await a.getByLabel('Role').selectOption('coordinator')
    await a.getByRole('button', { name: 'Add member' }).click()
    await text(a, 'Member added.')
    say('Admin added a coordinator by user ID')

    // ---- Coordinator: decide the open cases ----
    const b = await newPage()
    await signIn(b, 'coord@test.local')
    await text(b, 'Needs a decision')
    await text(b, 'Damaged on hold')
    say('Coordinator signs in; dashboard lists both open cases')
    await b.goto(shipmentUrl)
    await b.getByRole('button', { name: 'Approve as shortage' }).click()
    await b.getByLabel('Reason (required)').fill('Waybill checked with driver; 3 kits never loaded')
    await text(b, 'Before')
    await b.getByRole('button', { name: 'Confirm: Approve shortage' }).click()
    await text(b, 'Shortage approval: saved.')
    say('Coordinator previewed and approved a 3-kit shortage')

    await b.getByRole('button', { name: 'Dispose' }).click()
    await b.getByLabel('Reason (required)').fill('Water damaged, not usable')
    await b.getByRole('button', { name: 'Confirm: Dispose' }).click()
    await text(b, 'Disposal: saved.')
    await text(b, 'Closed')
    say('Coordinator disposed of 5 damaged kits; shipment closed')
    await b.screenshot({ path: join(SHOTS, '2-shipment-closed.png'), fullPage: true })

    // ---- Inventory, including a failed read that must not look like "no stock" ----
    await b.route('http://supabase.test/rest/v1/stock_balance**', (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"simulated outage"}' }), { times: 1 })
    await b.goto(`${APP}/inventory`)
    await text(b, 'Inventory is unavailable right now')
    say('A failed stock read shows "unavailable", not an empty list')
    await b.getByRole('button', { name: 'Retry' }).click()
    await text(b, '152 kits')
    say('Retry: Cedar clinic shows 152 usable kits')

    const bal = await pool.query(`
      select s.name, b.usable, b.held from public.stock_balance b join public.site s on s.id = b.site_id order by s.name`)
    assert.deepEqual(bal.rows.map((r) => [r.name, r.usable, r.held]), [['Cedar clinic', 152, 0], ['Central store', 180, 0]])
    const acc = await pool.query(`
      select (select sum(usable + held) from public.stock_balance) +
             (select sum(in_transit + outstanding + shortage + disposed) from public.transfer_line) as total`)
    assert.equal(Number(acc.rows[0].total), 340)
    say('Database agrees: store 180, clinic 152, 340 kits accounted for')

    // ---- Stale screen: two tabs, one dispatches first ----
    await a.goto(`${APP}/shipments/new`)
    await a.getByLabel('From').selectOption({ label: 'Central store' })
    await a.getByLabel('To').selectOption({ label: 'Cedar clinic' })
    await a.getByLabel('Lot 1').selectOption({ index: 1 })
    await a.getByLabel(/^Quantity/).fill('10')
    await a.getByRole('button', { name: 'Create shipment' }).click()
    await a.waitForURL(/\/shipments\/[0-9a-f-]{36}$/)
    const second = a.url()
    const a2 = await a.context().newPage()
    await a2.goto(second)
    await text(a2, 'Awaiting dispatch')
    await a.getByRole('button', { name: 'Dispatch now' }).click()
    await text(a, 'Dispatch: saved.')
    await a2.getByRole('button', { name: 'Dispatch now' }).click()
    await text(a2, 'Someone else updated this shipment')
    await text(a2, 'In transit')
    const moved = await pool.query("select count(*)::int n from public.stock_movement where kind = 'dispatch'")
    assert.equal(moved.rows[0].n, 2)
    say('A stale tab gets a version conflict and reloads; the second dispatch never happens')

    // ---- Phone layout ----
    const phone = await newPage({ width: 390, height: 844 })
    await signIn(phone, 'coord@test.local')
    await text(phone, 'Needs a decision')
    await phone.goto(shipmentUrl)
    await text(phone, 'Closed')
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    assert.equal(overflow, false, 'page scrolls horizontally on a phone')
    await phone.screenshot({ path: join(SHOTS, '3-phone-shipment.png'), fullPage: true })
    say('Phone width (390px): no sideways page scroll')

    // ---- Outsider ----
    const c = await newPage()
    await signIn(c, 'outsider@test.local')
    await text(c, 'Welcome to AidOps')
    await c.goto(shipmentUrl)
    await text(c, 'Welcome to AidOps')
    const seen = api.log.filter((l) => l.kind === 'select' && l.table === 'transfer' && l.user === [...api.users.values()].find((u) => u.email === 'outsider@test.local').id)
    assert.equal(seen.length, 0)
    say('Someone outside the organisation only sees onboarding, never the shipment')

    const unexpected = errors.filter((e) => !/status of (4|5)\d\d|simulated outage|Failed to load resource/.test(e))
    assert.deepEqual(unexpected, [], `browser errors: ${unexpected.join('\n')}`)
    say('No unexpected browser errors')
    console.log(`\nE2E PASSED (${step} checks). Screenshots in ${SHOTS}`)
  } finally {
    await browser.close()
    await pool.end()
    const r2 = new pg.Client({ database: process.env.PGDATABASE || 'postgres' })
    await r2.connect()
    await r2.query(`drop database if exists ${DB} with (force)`)
    await r2.end()
  }
}

main().catch((err) => { console.error('\nE2E FAILED:', err.message); process.exit(1) })
