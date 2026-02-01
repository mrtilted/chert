import { useState, useEffect } from 'react'
import { useWs } from '../hooks/useWs'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const { login, setHandlers, connectionStatus } = useWs()

  useEffect(() => {
    setHandlers({ onError: (err) => setError(err) })
  }, [setHandlers])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password) {
      setError('Username and password required')
      return
    }
    login(username.trim(), password)
  }

  return (
    <div style={{ padding: 24, maxWidth: 320, margin: '40px auto' }}>
      <h1 style={{ marginBottom: 24, fontSize: 24 }}>Chert Chat</h1>
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', marginBottom: 6, fontSize: 14, color: 'var(--text2)' }}>Username</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            style={{ width: '100%' }}
          />
        </div>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', marginBottom: 6, fontSize: 14, color: 'var(--text2)' }}>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            style={{ width: '100%' }}
          />
        </div>
        {error && <p style={{ color: 'var(--danger)', fontSize: 14, marginBottom: 12 }}>{error}</p>}
        <button type="submit" style={{ width: '100%' }} disabled={connectionStatus !== 'connected'}>
          Log in
        </button>
      </form>
    </div>
  )
}
