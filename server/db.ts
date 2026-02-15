import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@shared/schema";

const { Pool } = pg;

export let DB_AVAILABLE = true;
export let pool = null;
export let db = null;

if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL not set — running without database. Using in-memory fallback for dev.");
  DB_AVAILABLE = false;
} else {
  try {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    db = drizzle(pool, { schema });
    DB_AVAILABLE = true;
  } catch (e) {
    console.warn("Could not connect to DATABASE_URL — running without database.", e.message || e);
    DB_AVAILABLE = false;
    pool = null;
    db = null;
  }
}
