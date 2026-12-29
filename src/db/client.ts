import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

export type Db = ReturnType<typeof createDb>;

export function createDb(url: string) {
  return drizzle(url, { schema });
}
