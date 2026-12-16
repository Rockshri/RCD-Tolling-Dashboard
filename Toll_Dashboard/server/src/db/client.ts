import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

const { Pool } = pg;

// Per-query budgets. A runaway SELECT cannot tie up a pooled connection for
// longer than STATEMENT_TIMEOUT_MS; a leaked transaction is reaped after
// IDLE_TX_TIMEOUT_MS. Both are set on every new pg client via `on('connect')`
// below so Postgres enforces the deadline, not just the Node side.
const STATEMENT_TIMEOUT_MS = Number(process.env.STATEMENT_TIMEOUT_MS ?? 10_000);
const IDLE_TX_TIMEOUT_MS = Number(process.env.IDLE_TX_TIMEOUT_MS ?? 30_000);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  keepAlive: true,
});

pool.on('connect', (client) => {
  // Setting these per session (not globally in postgresql.conf) keeps dev
  // easy — no DBA change needed. Values can be overridden via env for load
  // tests. Both are integers in milliseconds for Postgres.
  client
    .query(`SET statement_timeout = ${STATEMENT_TIMEOUT_MS}; SET idle_in_transaction_session_timeout = ${IDLE_TX_TIMEOUT_MS};`)
    .catch((err) => console.error('[pg pool] failed to set per-connection timeouts:', err.message));
});

pool.on('error', (err) => {
  // An idle client dropped (ECONNRESET, server-side close, network blip).
  // The pool recovers; log and keep running so the process does not crash.
  console.error('[pg pool] idle client error:', err.message);
});

export const db = drizzle(pool, { schema });
