const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '') + '/admin'

function getToken(): string | null {
  return localStorage.getItem('chert_admin_token')
}

export async function login(username: string, password: string): Promise<{ token: string }> {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error ?? res.statusText)
  }
  return res.json()
}

async function authFetch(url: string, opts: RequestInit = {}): Promise<Response> {
  const token = getToken()
  if (!token) throw new Error('Not logged in')
  const res = await fetch(url, {
    ...opts,
    headers: { ...opts.headers, Authorization: `Bearer ${token}` }
  })
  if (res.status === 401) {
    localStorage.removeItem('chert_admin_token')
    window.location.reload()
  }
  return res
}

export type UserRow = { id: string; username: string; nickname: string; avatar: string | null; role: string; created_at: string }
export async function listUsers(): Promise<UserRow[]> {
  const res = await authFetch(`${BASE}/users`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function createUser(data: { username: string; password: string; nickname: string; avatar?: string }): Promise<UserRow> {
  const res = await authFetch(`${BASE}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function updateUser(id: string, data: { username?: string; password?: string; nickname?: string; avatar?: string }): Promise<UserRow> {
  const res = await authFetch(`${BASE}/users/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function deleteUser(id: string): Promise<void> {
  const res = await authFetch(`${BASE}/users/${id}`, { method: 'DELETE' })
  if (res.status !== 204 && !res.ok) throw new Error(await res.text())
}

export type RoomRow = { id: string; title: string; avatar: string | null; created_at: string; updated_at: string }
export async function listRooms(): Promise<RoomRow[]> {
  const res = await authFetch(`${BASE}/rooms`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function createRoom(data: { title: string; avatar?: string }): Promise<RoomRow> {
  const res = await authFetch(`${BASE}/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function updateRoom(id: string, data: { title?: string; avatar?: string }): Promise<RoomRow> {
  const res = await authFetch(`${BASE}/rooms/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function deleteRoom(id: string): Promise<void> {
  const res = await authFetch(`${BASE}/rooms/${id}`, { method: 'DELETE' })
  if (res.status !== 204 && !res.ok) throw new Error(await res.text())
}

export type MemberRow = { user_id: string; username: string; nickname: string }
export async function listRoomMembers(roomId: string): Promise<MemberRow[]> {
  const res = await authFetch(`${BASE}/rooms/${roomId}/members`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function addRoomMember(roomId: string, userId: string): Promise<void> {
  const res = await authFetch(`${BASE}/rooms/${roomId}/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId })
  })
  if (res.status !== 204 && !res.ok) throw new Error(await res.text())
}

export async function removeRoomMember(roomId: string, userId: string): Promise<void> {
  const res = await authFetch(`${BASE}/rooms/${roomId}/members?user_id=${encodeURIComponent(userId)}`, { method: 'DELETE' })
  if (res.status !== 204 && !res.ok) throw new Error(await res.text())
}
