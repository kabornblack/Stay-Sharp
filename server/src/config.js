import path from 'node:path'

const REPO = /^[\w.-]+\/[\w.-]+$/

/** Reads configuration from the environment. Error messages name variables, never values. */
export function loadConfig(env = process.env) {
  const read = (name) => env[name]?.trim() || undefined
  const problems = []

  for (const name of ['GITHUB_TOKEN', 'CONTENT_REPO', 'SESSION_SECRET']) {
    if (!read(name)) problems.push(`${name} is not set`)
  }
  for (const name of ['CONTENT_REPO', 'PRIVATE_REPO']) {
    if (read(name) && !REPO.test(read(name))) problems.push(`${name} must look like owner/repo`)
  }
  if (read('SESSION_SECRET') && read('SESSION_SECRET').length < 32) {
    problems.push('SESSION_SECRET must be at least 32 characters')
  }
  if (problems.length > 0) throw new Error(`Configuration error: ${problems.join('; ')}`)

  const scope = (repo, filePath, branch) => ({
    repo,
    path: filePath,
    branch,
    name: path.posix.basename(filePath),
  })

  return {
    token: read('GITHUB_TOKEN'),
    scopes: {
      public: scope(
        read('CONTENT_REPO'),
        read('CONTENT_PATH') ?? 'src/content/entries.json',
        read('CONTENT_BRANCH'),
      ),
      private: read('PRIVATE_REPO')
        ? scope(read('PRIVATE_REPO'), read('PRIVATE_PATH') ?? 'private.json')
        : null,
    },
    // Optional here so that a missing hash looks exactly like a wrong password.
    passwordHash: read('ADMIN_PASSWORD_HASH'),
    sessionSecret: read('SESSION_SECRET'),
    allowedOrigins: (read('ALLOWED_ORIGINS') ?? '')
      .split(',')
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter((origin) => origin && origin !== '*'),
    trustProxyHops: Number(read('TRUST_PROXY_HOPS') ?? (env.RENDER ? 1 : 0)),
    port: Number(read('PORT') ?? 3000),
  }
}
