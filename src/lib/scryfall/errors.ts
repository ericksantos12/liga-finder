export class ScryfallError extends Error {
  readonly status: number
  readonly code: string | undefined
  readonly details: string | undefined

  constructor(message: string, status: number, code?: string, details?: string) {
    super(message)
    this.name = 'ScryfallError'
    this.status = status
    this.code = code
    this.details = details
  }
}
