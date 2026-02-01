import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import * as api from './api'
import type { UserRow } from './api'

export default function Users() {
  const [users, setUsers] = useState<UserRow[]>([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<UserRow | null>(null)
  const [form, setForm] = useState({ username: '', password: '', nickname: '', avatar: '' })

  const load = () => api.listUsers().then(setUsers).catch((e) => setError(e.message))

  useEffect(() => {
    load()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await api.createUser({ username: form.username, password: form.password, nickname: form.nickname, avatar: form.avatar || undefined })
      setForm({ username: '', password: '', nickname: '', avatar: '' })
      setShowForm(false)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setError('')
    try {
      await api.updateUser(editing.id, {
        username: form.username,
        password: form.password || undefined,
        nickname: form.nickname,
        avatar: form.avatar || undefined
      })
      setEditing(null)
      setForm({ username: '', password: '', nickname: '', avatar: '' })
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this user?')) return
    setError('')
    try {
      await api.deleteUser(id)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const startEdit = (u: UserRow) => {
    setEditing(u)
    setForm({ username: u.username, password: '', nickname: u.nickname, avatar: u.avatar ?? '' })
  }

  return (
    <div>
      <nav style={{ marginBottom: 24 }}>
        <Link to="/users" style={{ marginRight: 16, fontWeight: 600 }}>Users</Link>
        <Link to="/rooms" style={{ color: 'var(--text2)' }}>Rooms</Link>
      </nav>
      <h2 style={{ marginBottom: 16 }}>Users</h2>
      {error && <p style={{ color: '#e74c3c', marginBottom: 12 }}>{error}</p>}
      <table>
        <thead>
          <tr><th>Username</th><th>Nickname</th><th>Role</th><th>Actions</th></tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.username}</td>
              <td>{u.nickname}</td>
              <td>{u.role}</td>
              <td>
                <button type="button" className="secondary" style={{ marginRight: 8 }} onClick={() => startEdit(u)}>Edit</button>
                <button type="button" className="secondary" onClick={() => handleDelete(u.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!showForm && !editing && (
        <button type="button" style={{ marginTop: 16 }} onClick={() => setShowForm(true)}>Add user</button>
      )}
      {(showForm || editing) && (
        <form onSubmit={editing ? handleUpdate : handleCreate} style={{ marginTop: 24, maxWidth: 400 }}>
          <h3>{editing ? 'Edit user' : 'New user'}</h3>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Username</label>
            <input value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} required style={{ width: '100%' }} />
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Nickname</label>
            <input value={form.nickname} onChange={(e) => setForm((f) => ({ ...f, nickname: e.target.value }))} required style={{ width: '100%' }} />
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Password {editing && '(leave blank to keep)'}</label>
            <input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required={!editing} style={{ width: '100%' }} />
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Avatar URL</label>
            <input value={form.avatar} onChange={(e) => setForm((f) => ({ ...f, avatar: e.target.value }))} style={{ width: '100%' }} />
          </div>
          <button type="submit" style={{ marginRight: 8 }}>{editing ? 'Save' : 'Create'}</button>
          <button type="button" className="secondary" onClick={() => { setShowForm(false); setEditing(null); setForm({ username: '', password: '', nickname: '', avatar: '' }) }}>Cancel</button>
        </form>
      )}
    </div>
  )
}
