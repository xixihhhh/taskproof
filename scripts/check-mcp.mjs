import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import Ajv from 'ajv'

const read = path => JSON.parse(readFileSync(path,'utf8'))
const server = read('server.json')
const pkg = read('package.json')
const schema = read(process.argv[2])
const ajv = new Ajv({strict:false,formats:{uri:value=>URL.canParse(value)}})
assert.equal(schema.$id,'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json')
assert.equal(server.$schema,schema.$id)
assert.equal(ajv.validate(schema,server),true,ajv.errorsText())
assert.equal(server.name,pkg.mcpName)
assert.equal(server.version,pkg.version)
assert.equal(server.websiteUrl,'https://github.com/xixihhhh/taskproof/blob/v'+pkg.version+'/README.md#agent-interface')
console.log('MCP metadata matches the official schema and TaskProof',pkg.version)
