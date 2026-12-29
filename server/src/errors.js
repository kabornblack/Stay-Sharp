export const CHANGED = 'This changed on GitHub. Reload to get the latest version.'

/** An error whose message is safe to send to the client. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
