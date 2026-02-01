import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import * as api from './api'
import type { UserRow } from './api'
import type { MemberRow } from './api'

export default function RoomMembers() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const [members, setMembers] = useState<MemberRow[]>([])
  const [users, setUsers] = useState<UserRow[]>([])
  const [error, setError] = useState('')
  const [roomTitle, setRoomTitle] = useState('')

  const loadMembers = () => {
    if (!roomId) return
    api.listRoomMembers(roomId).then(setMembers).catch((e) => setError(e.message))
  }

  useEffect(() => {
    if (!roomId) return
    api.listRooms().then((rooms) => {
      const r = rooms.find((x) => x.id === roomId)
      setRoomTitle(r?.title ?? 'Room')
    })
    loadMembers()
    api.listUsers().then(setUsers)
  }, [roomId])

  const memberIds = new Set(members.map((m) => m.user_id))

  const handleAdd = async (userId: string) => {
    if (!roomId) return
    setError('')
    try {
      await api.addRoomMember(roomId, userId)
      loadMembers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleRemove = async (userId: string) => {
    if (!roomId) return
    setError('')
    try {
      await api.removeRoomMember(roomId, userId)
      loadMembers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const available = users.filter((u) => !memberIds.has(u.id))

  return (
    <div>
      <nav style={{ marginBottom: 24 }}>
        <Link to="/users" style={{ color: 'var(--text2)' }}>Users</Link>
        <Link to="/rooms" style={{ marginLeft: 16, color: 'var(--text2)' }}>Rooms</Link>
        <span style={{ marginLeft: 16 }}>{roomTitle} – Members</span>
      </nav>
      <button type="button" className="secondary" style={{ marginBottom: 16 }} onClick={() => navigate('/rooms')}>Back to rooms</button>
      <h2 style={{ marginBottom: 16 }}>Members</h2>
      {error && <p style={{ color: '#e74c3c', marginBottom: 12 }}>{error}</p>}
      <table>
        <thead>
          <tr><th>Username</th><th>Nickname</th><th>Actions</th></tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.user_id}>
              <td>{m.username}</td>
              <td>{m.nickname}</td>
              <td>
                <button type="button" className="secondary" onClick={() => handleRemove(m.user_id)}>Remove</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 style={{ marginTop: 24, marginBottom: 12 }}>Add member</h3>
      {available.length === 0 ? (
        <p style={{ color: 'var(--text2)' }}>All users are already members.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {available.map((u) => (
            <li key={u.id} style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>{u.username} ({u.nickname})</span>
              <button type="button" onClick={() => handleAdd(u.id)}>Add</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
