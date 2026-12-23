import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { base, issue } from './shared.js'

export type Step = [string, Record<string, unknown>?, string?]
type Data = Record<string, any>
export type Scenario = Generator<Step, void, Data>
// Yield one action at a time. Deliberately send malformed inputs in negative cases.
export async function run(profile: object, scenario: Scenario | AsyncGenerator<Step, void, Data>) {
  const token = await issue({
    diet: 'nonveg',
    allergens: [],
    city: 'Bengaluru',
    address: 'Test office',
    ...profile,
  })
  const client = new Client({ name: 'independent-simulator', version: '1' })
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL('/mcp', base), {
        requestInit: { redirect: 'error', headers: { authorization: 'Bearer ' + token } },
      }),
    )
    const { tools } = await client.listTools()
    let step = await scenario.next()
    while (!step.done) {
      const [name, args = {}, code] = step.value
      const tool = tools.find((t) => t.name === name)
      assert(tool?.inputSchema.properties && tool.outputSchema)
      if (code !== 'INPUT')
        for (const field of tool.inputSchema.required ?? []) assert(field in args)
      const r = await client.callTool({ name, arguments: args })
      const data = r.structuredContent as Data
      assert(
        data && !!r.isError === !!code && data.code === code,
        name + ' expected ' + (code ?? 'success') + ' got ' + (data?.code ?? 'success'),
      )
      if (code) assert(data.next_step && !data.order_id)
      step = await scenario.next(data)
    }
  } finally {
    await client.close()
  }
}
