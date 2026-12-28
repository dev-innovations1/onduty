import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { parseEnv } from '@/lib/env';
import { createDb } from './client';

async function runMigrations() {
  const db = createDb(parseEnv(process.env).DATABASE_URL);

  try {
    await migrate(db, { migrationsFolder: 'src/db/migrations' });
    console.log('Migrations applied');
  } finally {
    await db.$client.end();
  }
}

runMigrations();
