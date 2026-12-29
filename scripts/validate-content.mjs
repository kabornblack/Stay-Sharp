// Fails the build on invalid content. The rules live in src/content/schema.ts.
import { existsSync, readFileSync } from 'node:fs'
import { checkEntries } from '../src/content/schema.ts'

const content = new URL('../src/content/', import.meta.url)
const files = [
  { name: 'entries.json', required: true },
  { name: 'private.local.json', required: false },
]
const errors = []

for (const { name, required } of files) {
  const url = new URL(name, content)
  if (!required && !existsSync(url)) continue

  try {
    const data = JSON.parse(readFileSync(url, 'utf8'))
    const result = checkEntries(data, name)
    errors.push(...result.errors)
    if (result.errors.length === 0) console.log(`${name}: ${result.entries.length} entries OK`)
  } catch (error) {
    errors.push(`${name}: ${error.message}`)
  }
}

if (errors.length > 0) {
  console.error(`\nContent validation failed:\n${errors.map((e) => `  ${e}`).join('\n')}\n`)
  process.exit(1)
}
