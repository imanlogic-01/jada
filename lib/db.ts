import 'server-only'
import postgres from 'postgres'

type Sql = postgres.Sql

const options: postgres.Options<Record<string, postgres.PostgresType>> = {
  max: 5,
  idle_timeout: 20,
  connect_timeout: 10,
  // Neon's connection pooler doesn't keep prepared statements between queries.
  prepare: false,
  onnotice: () => {},
  types: {
    // Timestamps come back as ISO strings and plain dates as YYYY-MM-DD, the shapes the app uses.
    date: {
      to: 1184,
      from: [1082, 1114, 1184],
      serialize: (x: unknown) => (x instanceof Date ? x.toISOString() : String(x)),
      parse: (x: string) => (x.length === 10 ? x : new Date(x).toISOString()),
    },
  },
}

const cached = globalThis as unknown as { jadaSql?: Sql | null }

/** The database, or null when no DATABASE_URL is set (local preview: the site shows its built-in copy). */
export function db(): Sql | null {
  if (cached.jadaSql === undefined) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
    cached.jadaSql = url ? postgres(url, options) : null
  }
  return cached.jadaSql
}

/** For the editor and forms, which can't work without a database. */
export function requireDb(): Sql {
  const sql = db()
  if (!sql) throw new Error('The database is not configured: set DATABASE_URL.')
  return sql
}

/** Postgres's code for a unique-constraint violation (e.g. a journal web address already in use). */
export const isUniqueViolation = (error: unknown) => (error as { code?: string } | null)?.code === '23505'
