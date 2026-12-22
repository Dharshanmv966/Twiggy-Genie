import { app } from '../src/app.js'
import { openDatabase } from '../src/db.js'

export default app(openDatabase(), true)
