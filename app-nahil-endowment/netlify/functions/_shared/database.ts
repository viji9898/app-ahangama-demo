import { neon } from '@neondatabase/serverless'

export function createDatabase(databaseUrl: string) {
  return neon(databaseUrl)
}
