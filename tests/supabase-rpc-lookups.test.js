import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('category and account lookup use authenticated SQL RPCs instead of downloading whole tables', async () => {
  const [server, edge, android] = await Promise.all([
    read('../server/supabase.js'),
    read('../supabase/functions/finance-management-write/index.ts'),
    read('../src/lib/supabase.js'),
  ])
  assert.match(server, /rpc\('get_or_create_category'/)
  assert.match(server, /rpc\('get_or_create_account'/)
  assert.doesNotMatch(server, /from\('categories'\)[\s\S]{0,500}order\('created_at'/)
  assert.match(edge, /rpc\("get_or_create_category"/)
  assert.match(edge, /rpc\("get_or_create_account"/)
  assert.match(android, /ANDROID_MANAGEMENT_WRITE_PATHS/)
  assert.match(android, /finance-management-write/)
  assert.doesNotMatch(android, /get_or_create_category/)
})

test('category RPC preserves direction reconciliation and account RPC serializes concurrent creates', async () => {
  const migration = await read('../supabase/migrations/20261203005835_rpc_category_account_lookup.sql')
  assert.match(migration, /security invoker/)
  assert.match(migration, /auth\.uid\(\)/)
  assert.match(migration, /on conflict[\s\S]*do nothing/)
  assert.match(migration, /set direction = 'both'/)
  assert.match(migration, /pg_advisory_xact_lock/)
  assert.match(migration, /accounts_user_normalized_name_idx/)
  assert.match(migration, /grant execute on function public\.get_or_create_category/)
  assert.match(migration, /grant execute on function public\.get_or_create_account/)
})
