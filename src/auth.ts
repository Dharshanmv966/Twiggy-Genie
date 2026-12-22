import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { firstRead, type DB, type SQL } from './db.js'

export class Problem extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export const diet = z.enum(['veg', 'eggetarian', 'jain', 'nonveg'])
export const allergen = z.enum(['peanut', 'tree_nut', 'gluten', 'dairy', 'egg', 'shellfish', 'soy'])
const aliases = new Map([
  ['peanuts', 'peanut'],
  ['tree_nuts', 'tree_nut'],
  ['eggs', 'egg'],
  ['milk', 'dairy'],
])
export const allergens = z
  .array(
    z
      .string()
      .trim()
      .toLowerCase()
      .transform((s) => s.replace(/[ -]/g, '_'))
      .transform((s) => aliases.get(s) ?? s)
      .pipe(allergen),
  )
  .max(32)
export const rupees = z
  .number()
  .nonnegative()
  .max(10000000)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6)
export const profile = z.strictObject({
  diet,
  allergens,
  city: z.string().trim().min(1).max(80),
  budget: rupees,
  address: z.string().trim().min(1).max(300).optional(),
  location: z
    .strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
})
export type Profile = z.infer<typeof profile>
export type User = { id: number; profile: Profile }
export const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(10).max(128),
})
export const signup = credentials.extend({ profile: profile.required({ address: true }) })
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

async function issue(db: SQL, userId: number) {
  const token = randomBytes(32).toString('base64url')
  await db.query('INSERT INTO tokens VALUES ($1,$2,$3)', [
    digest(token),
    userId,
    new Date(Date.now() + 86400000).toISOString(),
  ])
  return token
}
export async function createUser(
  db: DB,
  input: Profile,
  account?: { email: string; salt: string; hash: string },
) {
  const { budget, ...details } = profile.parse(input)
  if (
    !(await firstRead(() => db.query('SELECT 1 FROM restaurants WHERE city=$1 LIMIT 1', [details.city])))
      .rows.length
  )
    throw new Problem('CITY', 'Choose a city from the catalogue')
  return db.transaction(async (tx) => {
    const result = await tx.query(
      'INSERT INTO users(profile,budget_paise) VALUES ($1,$2) RETURNING id',
      [JSON.stringify(details), Math.round(budget * 100)],
    )
    const id = Number(result.rows[0].id)
    if (account) {
      const added = await tx.query(
        'INSERT INTO accounts VALUES ($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING user_id',
        [account.email, id, account.salt, account.hash],
      )
      if (!added.rows.length)
        throw new Problem('ACCOUNT', 'Email already registered. Log in instead.', 409)
    }
    return issue(tx, id)
  })
}
export async function authenticate(db: DB, token: string): Promise<User> {
  const row = (
    await firstRead(() =>
      db.query(
        `SELECT u.id,u.profile,u.budget_paise FROM users u JOIN tokens t ON t.user_id=u.id
    WHERE t.digest=$1 AND t.expires>$2`,
        [digest(token), new Date().toISOString()],
      ),
    )
  ).rows[0] as { id: number; profile: string; budget_paise: number } | undefined
  if (!row) throw new Problem('AUTH', 'Supply a valid bearer token.', 401)
  return {
    id: row.id,
    profile: profile.parse({ ...JSON.parse(row.profile), budget: row.budget_paise / 100 }),
  }
}
// Each scrypt operation uses about 128 MiB. Avoid exhausting a small instance.
let hashing = false
async function hashPassword(password: string, salt: string) {
  if (hashing) throw new Problem('BUSY', 'Please retry login or signup shortly.', 429)
  hashing = true
  try {
    return await new Promise<Buffer>((resolve, reject) =>
      scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 }, (err, key) =>
        err ? reject(err) : resolve(key),
      ),
    )
  } finally {
    hashing = false
  }
}
export async function register(db: DB, input: z.infer<typeof signup>) {
  const salt = randomBytes(16).toString('hex')
  const hash = (await hashPassword(input.password, salt)).toString('hex')
  return createUser(db, input.profile, { email: input.email, salt, hash })
}
export async function login(db: DB, { email, password }: z.infer<typeof credentials>) {
  const row = (await firstRead(() => db.query('SELECT * FROM accounts WHERE email=$1', [email])))
    .rows[0] as { salt: string; password_hash: string; user_id: number } | undefined
  const key = await hashPassword(password, row?.salt ?? '0'.repeat(32))
  if (!row || !timingSafeEqual(key, Buffer.from(row.password_hash, 'hex')))
    throw new Problem('AUTH', 'Check email and password.', 401)
  return issue(db, row.user_id)
}
