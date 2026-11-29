// Brings the database up to date before each build: applies new files in db/migrations once,
// in order, then loads db/seed.sql (starting copy for anything missing; existing rows are kept).
// Runs automatically from `npm run build`. Without a database URL it does nothing.
import { readdir, readFile } from 'node:fs/promises'
import postgres from 'postgres'

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL
if (!url) {
  console.log('migrate: no DATABASE_URL set, skipping (the site will show its built-in copy).')
  process.exit(0)
}

const dir = new URL('../db/', import.meta.url)
const sql = postgres(url, { max: 1, onnotice: () => {} })

try {
  await sql.begin(async (tx) => {
    // One build at a time, so two deployments can't apply the same migration.
    await tx`select pg_advisory_xact_lock(hashtext('jada_migrations'))`
    await tx`create table if not exists jada_migrations (name text primary key, applied_at timestamptz not null default now())`
    const done = new Set((await tx`select name from jada_migrations`).map((r) => r.name))
    const files = (await readdir(new URL('migrations/', dir))).filter((f) => f.endsWith('.sql')).sort()
    for (const file of files) {
      if (done.has(file)) continue
      await tx.unsafe(await readFile(new URL(`migrations/${file}`, dir), 'utf8'))
      await tx`insert into jada_migrations (name) values (${file})`
      console.log(`migrate: applied ${file}`)
    }
    await tx.unsafe(await readFile(new URL('seed.sql', dir), 'utf8'))
  })
  console.log('migrate: database is up to date.')
} finally {
  await sql.end()
}
