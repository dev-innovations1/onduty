import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { parseEnv } from '@/lib/env';
import { createDb } from './client';

export async function createTestDatabase() {
  const name = `onduty_test_${randomUUID().replaceAll('-', '')}`;
  const admin = createDb(urlFor('postgres'));
  const url = urlFor(name);
  await admin.execute(sql`create database ${sql.identifier(name)}`);
  const db = createDb(url);

  async function drop() {
    await db.$client.end();
    await admin.execute(sql`drop database if exists ${sql.identifier(name)}`);
    await admin.$client.end();
  }

  return { db, url, drop };
}

export function runMigrations(url: string) {
  execFileSync('npm', ['run', 'db:migrate'], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}

function urlFor(name: string) {
  const url = new URL(parseEnv(process.env).DATABASE_URL);
  url.pathname = `/${name}`;
  return url.toString();
}
