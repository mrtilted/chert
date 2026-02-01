import { readdir, readFile } from 'fs/promises'
import { join } from 'path'
import { sql } from './client'

const MIGRATIONS_DIR = join(import.meta.dir, 'migrations')

async function getCurrentVersion(): Promise<number> {
  try {
    const rows = await sql`SELECT version FROM schema_version ORDER BY version DESC LIMIT 1`
    const row = rows[0] as { version: number } | undefined
    return row?.version ?? 0
  } catch {
    return 0
  }
}

async function run() {
  const files = await readdir(MIGRATIONS_DIR)
  const migrations = files
    .filter((f) => f.endsWith('.sql'))
    .sort()
  let current = await getCurrentVersion()
  for (const file of migrations) {
    const version = parseInt(file.split('_')[0]!, 10)
    if (version <= current) continue
    const path = join(MIGRATIONS_DIR, file)
    const content = await readFile(path, 'utf-8')
    await sql.unsafe(content)
    await sql`INSERT INTO schema_version (version) VALUES (${version}) ON CONFLICT (version) DO NOTHING`
    current = version
    console.log('Applied migration:', file)
  }
  console.log('Migrations complete. Current version:', current)
  process.exit(0)
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
