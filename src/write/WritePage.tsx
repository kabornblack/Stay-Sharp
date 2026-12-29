import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, apiConfigured, wakeServer, type Scope } from '../api'
import ThemeToggle from '../components/ThemeToggle'
import Editor from './Editor'
import './write.css'

type Phase = 'waking' | 'login' | 'editor' | 'unreachable'

export default function WritePage({ scope = 'public' }: { scope?: Scope }) {
  const [phase, setPhase] = useState<Phase>('waking')
  const [problem, setProblem] = useState('')

  const connect = useCallback(async () => {
    setPhase('waking')
    try {
      await wakeServer()
      const { authenticated } = await api.me()
      setPhase(authenticated ? 'editor' : 'login')
    } catch (error) {
      setProblem((error as Error).message)
      setPhase('unreachable')
    }
  }, [])

  useEffect(() => {
    if (apiConfigured) void connect()
  }, [connect])

  const loggedOut = useCallback(() => setPhase('login'), [])

  async function logout() {
    try {
      await api.logout()
      setPhase('login')
    } catch {
      setProblem('Logout was not confirmed, so you may still be logged in. Try again.')
    }
  }

  return (
    <div className="page write">
      <header className="page-header">
        <div className="page-title-row">
          <h1>Write</h1>
          <div className="header-tools">
            {phase === 'editor' && (
              <button type="button" className="theme-toggle" onClick={logout}>
                Log out
              </button>
            )}
            <ThemeToggle />
          </div>
        </div>
        {phase === 'editor' && problem && <p role="alert">{problem}</p>}
      </header>

      <main>
        {!apiConfigured ? (
          <p role="alert">The editor is not configured: VITE_API_URL was not set when the site was built.</p>
        ) : phase === 'waking' ? (
          <Waking />
        ) : phase === 'unreachable' ? (
          <div className="notice notice-warning" role="alert">
            <p>
              Could not reach the server. {problem} It may still be starting; if this keeps
              happening, check the API address and that this site is in ALLOWED_ORIGINS.
            </p>
            <button type="button" onClick={() => void connect()}>
              Try again
            </button>
          </div>
        ) : phase === 'login' ? (
          <LoginForm
            onLoggedIn={() => {
              setProblem('')
              setPhase('editor')
            }}
          />
        ) : (
          <Editor scope={scope} onLoggedOut={loggedOut} />
        )}
      </main>
    </div>
  )
}

function Waking() {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="waking" role="status">
      <p>Waking the server, this can take up to a minute.</p>
      <progress max={60} value={Math.min(seconds, 58)} aria-label="Waking the server" />
      <p aria-hidden="true">
        <small>
          {seconds} s{seconds > 60 && ' — longer than usual, still trying'}
        </small>
      </p>
    </div>
  )
}

function LoginForm({ onLoggedIn }: { onLoggedIn: () => void }) {
  // Uncontrolled on purpose: the password is never put into component state.
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const password = input.current?.value ?? ''
    if (!password) return
    if (input.current) input.current.value = ''
    setBusy(true)
    setError('')
    try {
      await wakeServer()
      await api.login(password)
      const { authenticated } = await api.me()
      if (authenticated) return onLoggedIn()
      setError(
        'The password was accepted, but this browser did not keep the session cookie. It is probably blocking third-party cookies.',
      )
    } catch (caught) {
      setError((caught as ApiError).message)
    }
    setBusy(false)
  }

  return (
    <form className="login" onSubmit={submit}>
      <label className="field">
        Password
        <input ref={input} type="password" autoComplete="current-password" required />
      </label>
      {error && (
        <p className="problems" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Logging in…' : 'Log in'}
      </button>
    </form>
  )
}
