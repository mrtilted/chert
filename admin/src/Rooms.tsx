import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as api from './api'
import type { RoomRow } from './api'

export default function Rooms() {
  const [rooms, setRooms] = useState<RoomRow[]>([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<RoomRow | null>(null)
  const [form, setForm] = useState({ title: '', avatar: '' })
  const navigate = useNavigate()

  const load = () => api.listRooms().then(setRooms).catch((e) => setError(e.message))

  useEffect(() => {
    load()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await api.createRoom({ title: form.title, avatar: form.avatar || undefined })
      setForm({ title: '', avatar: '' })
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
      await api.updateRoom(editing.id, { title: form.title, avatar: form.avatar || undefined })
      setEditing(null)
      setForm({ title: '', avatar: '' })
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this room?')) return
    setError('')
    try {
      await api.deleteRoom(id)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const startEdit = (r: RoomRow) => {
    setEditing(r)
    setForm({ title: r.title, avatar: r.avatar ?? '' })
  }

  return (
    <div>
      <nav style={{ marginBottom: 24 }}>
        <Link to="/users" style={{ color: 'var(--text2)' }}>Users</Link>
        <Link to="/rooms" style={{ marginLeft: 16, fontWeight: 600 }}>Rooms</Link>
      </nav>
      <h2 style={{ marginBottom: 16 }}>Rooms</h2>
      {error && <p style={{ color: '#e74c3c', marginBottom: 12 }}>{error}</p>}
      <table>
        <thead>
          <tr><th>Title</th><th>Actions</th></tr>
        </thead>
        <tbody>
          {rooms.map((r) => (
            <tr key={r.id}>
              <td>{r.title}</td>
              <td>
                <button type="button" className="secondary" style={{ marginRight: 8 }} onClick={() => navigate(`/rooms/${r.id}/members`)}>Members</button>
                <button type="button" className="secondary" style={{ marginRight: 8 }} onClick={() => startEdit(r)}>Edit</button>
                <button type="button" className="secondary" onClick={() => handleDelete(r.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!showForm && !editing && (
        <button type="button" style={{ marginTop: 16 }} onClick={() => setShowForm(true)}>Add room</button>
      )}
      {(showForm || editing) && (
        <form onSubmit={editing ? handleUpdate : handleCreate} style={{ marginTop: 24, maxWidth: 400 }}>
          <h3>{editing ? 'Edit room' : 'New room'}</h3>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Title</label>
            <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required style={{ width: '100%' }} />
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Avatar URL</label>
            <input value={form.avatar} onChange={(e) => setForm((f) => ({ ...f, avatar: e.target.value }))} style={{ width: '100%' }} />
          </div>
          <button type="submit" style={{ marginRight: 8 }}>{editing ? 'Save' : 'Create'}</button>
          <button type="button" className="secondary" onClick={() => { setShowForm(false); setEditing(null); setForm({ title: '', avatar: '' }) }}>Cancel</button>
        </form>
      )}
    </div>
  )
}
