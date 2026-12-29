/** An error whose message is safe to send to the client. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
