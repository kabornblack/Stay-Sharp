import { CHANGED, HttpError } from './errors.js'

const API = 'https://api.github.com'

export function createGitHub(token) {
  async function request(url, options = {}) {
    try {
      return await fetch(`${API}${url}`, {
        ...options,
        signal: AbortSignal.timeout(15_000),
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'stay-sharp-server',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      })
    } catch (error) {
      console.error(`GitHub unreachable: ${error.message}`)
      throw new HttpError(502, 'Could not reach GitHub.')
    }
  }

  async function fail(action, response) {
    const body = await response.json().catch(() => ({}))
    console.error(`GitHub ${action} failed: ${response.status} ${body.message ?? ''}`)
    throw new HttpError(502, `GitHub ${action} failed with status ${response.status}.`)
  }

  const contentsUrl = ({ repo, path }) =>
    `/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`

  return {
    async read(file) {
      const ref = file.branch ? `?ref=${encodeURIComponent(file.branch)}` : ''
      const response = await request(contentsUrl(file) + ref)
      // A missing file is an error, not an empty list: it is usually a wrong setting.
      if (!response.ok) await fail('read', response)

      let { content, encoding, sha } = await response.json()
      // The contents API leaves files over 1 MB empty; the blob API has them.
      if (encoding !== 'base64') {
        const blob = await request(`/repos/${file.repo}/git/blobs/${sha}`)
        if (!blob.ok) await fail('read', blob)
        content = (await blob.json()).content
      }
      return { text: Buffer.from(content, 'base64').toString('utf8'), sha }
    },

    async write(file, text, sha, message) {
      const response = await request(contentsUrl(file), {
        method: 'PUT',
        body: JSON.stringify({
          message,
          sha,
          branch: file.branch,
          content: Buffer.from(text, 'utf8').toString('base64'),
        }),
      })
      if (response.status === 409) {
        throw new HttpError(409, CHANGED)
      }
      // A 403 here is nearly always a token without write access. GitHub also uses
      // 403 for rate limits, which keep the general message.
      const rateLimited =
        response.headers.get('retry-after') !== null ||
        response.headers.get('x-ratelimit-remaining') === '0'
      if (response.status === 403 && !rateLimited) {
        console.error(`GitHub write refused: 403, no write access to ${file.repo}`)
        throw new HttpError(
          502,
          `The GitHub token does not have write access to ${file.repo}. Give it "Contents: Read and write" on that repository.`,
        )
      }
      if (!response.ok) await fail('write', response)
      const { commit, content } = await response.json()
      return { commit: commit.sha, sha: content.sha }
    },
  }
}
