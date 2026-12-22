import { openDatabase } from '../src/db.js'
import { seed } from './migrate.js'

const db = openDatabase()
try {
  await seed(db)
  console.log('Verified 120 restaurants and 3000 dishes')
} catch {
  console.error('Seed failed. Check DATABASE_URL, migration and catalogue.')
  process.exitCode = 1
} finally {
  await db.close()
}
