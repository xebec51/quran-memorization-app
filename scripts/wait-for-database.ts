import { Client } from "pg";
import "../lib/env";

/**
 * Runs before `prisma migrate deploy` in vercel-build. Neon suspends an
 * idle database, and waking it can take longer than Prisma's fixed
 * connection timeout, which failed the whole deployment with P1001 even
 * though nothing was wrong. Connecting here first wakes it up.
 *
 * Only connection problems are retried. A wrong password, role or
 * database name cannot fix itself, so those fail right away.
 */
const TOTAL_WAIT_MS = 90_000;
const CONNECT_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 2_000;

// PostgreSQL error classes: 28 = authorization, 3D = unknown database.
const PERMANENT_ERROR = /^(28|3D)/;

async function main() {
  // Same precedence as prisma.config.ts, so this checks the exact
  // database the migration is about to use.
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");

  const deadline = Date.now() + TOTAL_WAIT_MS;
  for (let attempt = 1; ; attempt += 1) {
    const client = new Client({
      connectionString,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS
    });
    // A connection dropped mid-handshake also emits "error"; without a
    // listener that would crash the process instead of being retried.
    client.on("error", () => {});
    try {
      await client.connect();
      await client.query("SELECT 1");
      console.log(`Database is ready (attempt ${attempt}).`);
      return;
    } catch (error) {
      const { code = "", message = String(error) } = error as {
        code?: string;
        message?: string;
      };
      if (PERMANENT_ERROR.test(code) || Date.now() >= deadline) throw error;
      console.log(
        `Database not ready (attempt ${attempt}): ${code || message}. Retrying...`
      );
    } finally {
      await client.end().catch(() => {});
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }
}

main().catch((error: unknown) => {
  console.error("Database is not reachable:", error);
  process.exitCode = 1;
});
