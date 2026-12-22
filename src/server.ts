import { z } from 'zod'
import { app } from './app.js'
import { openDatabase } from './db.js'

const port = z.coerce
  .number()
  .int()
  .min(1)
  .max(65535)
  .parse(process.env.PORT ?? 3000)
const db = openDatabase()
const server = app(db).listen(port, () => console.log('Twiggy listening on', port))
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => db.close()))
