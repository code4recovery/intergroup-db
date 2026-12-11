import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.db");

function open() {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL"); // required by Litestream
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  try {
    migrate(db, { migrationsFolder });
  } catch {
    // Several processes can open a new database at once (`next build` collects page data in parallel
    // workers). Drizzle checks which migrations are applied before it takes the write lock, so a process
    // can lose the race and fail on "table already exists" once the winner commits. Running again sees
    // the winner's migrations and has nothing left to apply; a real migration error fails again here.
    migrate(db, { migrationsFolder });
  }
  return db;
}

// Reuse one connection across hot reloads in development.
const g = globalThis as unknown as { __db?: ReturnType<typeof open> };
export const db = g.__db ?? (g.__db = open());
export { schema };
