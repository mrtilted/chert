import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWs } from '../hooks/useWs'
import type { RoomWithMeta } from '../types'

export default function RoomList() {
  const [rooms, setRooms] = useState<RoomWithMeta[]>([])
  const { requestRooms, setHandlers } = useWs()
  const navigate = useNavigate()

  useEffect(() => {
    setHandlers({ onRooms: setRooms })
  }, [setHandlers])

  useEffect(() => {
    requestRooms()
    const id = setInterval(requestRooms, 10000)
    return () => clearInterval(id)
  }, [requestRooms])

  const formatTime = (iso: string | null) => {
    if (!iso) return ''
    const d = new Date(iso)
    const now = new Date()
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  }

  return (
    <div style={{ paddingBottom: 16 }}>
      <h1 style={{ padding: 16, margin: 0, fontSize: 20 }}>Rooms</h1>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {rooms.map((r) => (
          <li
            key={r.id}
            onClick={() => navigate(`/room/${r.id}`, { state: { title: r.title } })}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '12px 16px',
              borderBottom: '1px solid var(--border)',
              cursor: 'pointer',
              background: 'var(--bg)'
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: 'var(--bg3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                flexShrink: 0
              }}
            >
              {r.avatar ? <img src={r.avatar} alt="" style={{ width: '100%', height: '100%', borderRadius: 12, objectFit: 'cover' }} /> : '#'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</span>
                <span style={{ fontSize: 12, color: 'var(--text2)', flexShrink: 0 }}>{formatTime(r.lastMessageAt)}</span>
              </div>
              <div style={{ fontSize: 14, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.lastMessage ?? 'No messages'}
              </div>
            </div>
            {r.unreadCount > 0 && (
              <span
                style={{
                  background: 'var(--accent)',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                  minWidth: 20,
                  height: 20,
                  borderRadius: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {r.unreadCount > 99 ? '99+' : r.unreadCount}
              </span>
            )}
          </li>
        ))}
      </ul>
      {rooms.length === 0 && (
        <p style={{ padding: 24, textAlign: 'center', color: 'var(--text2)' }}>No rooms. Ask an admin to add you.</p>
      )}
    </div>
  )
}
