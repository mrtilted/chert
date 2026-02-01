import { useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import * as api from './api'
import Login from './Login'
import Users from './Users'
import Rooms from './Rooms'
import RoomMembers from './RoomMembers'

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('chert_admin_token'))

  const handleLogin = async (username: string, password: string) => {
    const { token: t } = await api.login(username, password)
    localStorage.setItem('chert_admin_token', t)
    setToken(t)
  }

  const handleLogout = () => {
    localStorage.removeItem('chert_admin_token')
    setToken(null)
  }

  if (!token) {
    return <Login onLogin={handleLogin} />
  }

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ margin: 0 }}>Chert Admin</h1>
        <button type="button" className="secondary" onClick={handleLogout}>Log out</button>
      </header>
      <Routes>
        <Route path="/" element={<Navigate to="/users" replace />} />
        <Route path="/users" element={<Users />} />
        <Route path="/rooms" element={<Rooms />} />
        <Route path="/rooms/:roomId/members" element={<RoomMembers />} />
        <Route path="*" element={<Navigate to="/users" replace />} />
      </Routes>
    </div>
  )
}
