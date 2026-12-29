// Prompts for a password and prints its hash. Nothing is echoed or saved, and the
// password is never a command argument, so it cannot end up in shell history.
import { hashPassword } from '../src/password.js'

const { stdin, stderr, stdout } = process

if (!stdin.isTTY) {
  console.error('Run this in an interactive terminal (on Windows use PowerShell or cmd).')
  process.exit(1)
}

stdin.setRawMode(true)
stdin.setEncoding('utf8')
const input = stdin[Symbol.asyncIterator]()
let pending = ''

async function readKey() {
  while (pending === '') {
    const { value, done } = await input.next()
    if (done) process.exit(1)
    pending = value
  }
  const key = pending[0]
  pending = pending.slice(1)
  return key
}

async function ask(prompt) {
  stderr.write(prompt)
  let answer = ''
  for (;;) {
    const key = await readKey()
    if (key === '\r' || key === '\n') break
    if (key === '\u0003') process.exit(130) // Ctrl+C
    if (key === '\u007f' || key === '\b') answer = answer.slice(0, -1)
    else answer += key
  }
  stderr.write('\n')
  return answer
}

const password = await ask('New admin password: ')
const repeat = await ask('Repeat it: ')
stdin.setRawMode(false)

if (password === '' || password !== repeat) {
  console.error(password === '' ? 'The password cannot be empty.' : 'The passwords do not match.')
  process.exit(1)
}

stderr.write('\nSet ADMIN_PASSWORD_HASH to:\n')
stdout.write(`${await hashPassword(password)}\n`)
process.exit(0)
