import { test, expect, vi } from 'vitest'
import { firstRead } from '../src/db.js'

test('one retry only for transient first-read failures', async () => {
  const reset = Object.assign(new Error(), { code: 'ECONNRESET' })
  const run = vi.fn().mockRejectedValueOnce(reset).mockResolvedValue('ready')
  expect(await firstRead(run)).toBe('ready')
  expect(run).toHaveBeenCalledTimes(2)
  const down = vi.fn().mockRejectedValue(reset)
  await expect(firstRead(down)).rejects.toBe(reset)
  expect(down).toHaveBeenCalledTimes(2)
  const invalid = vi.fn().mockRejectedValue(new Error('invalid query'))
  await expect(firstRead(invalid)).rejects.toThrow('invalid query')
  expect(invalid).toHaveBeenCalledTimes(1)
})
