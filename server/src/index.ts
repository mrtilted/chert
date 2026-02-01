import { createMasterWebSocket } from './ws-master'
import { createSlaveWebSocket } from './ws-slave'

const PORT = parseInt(process.env.PORT ?? '3000', 10)
const MODE = process.env.MODE ?? 'master'

function serve() {
  const handlers = MODE === 'slave' ? createSlaveWebSocket() : createMasterWebSocket()
  Bun.serve({
    port: PORT,
    async fetch(req, server) {
      const url = new URL(req.url)
      if (url.pathname === '/ws') {
        const ok = server.upgrade(req)
        if (ok) return undefined
      }
      if (url.pathname.startsWith('/admin')) {
        if (req.method === 'OPTIONS') return new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' } })
        const res = await handleAdminApi(req, url)
        return cors(res)
      }
      return new Response('Not Found', { status: 404 })
    },
    websocket: handlers
  })
  console.log(`${MODE} server listening on http://localhost:${PORT} (ws at /ws, admin at /admin)`)
}

function cors(res: Response): Response {
  const r = new Response(res.body, { status: res.status, headers: res.headers })
  r.headers.set('Access-Control-Allow-Origin', '*')
  r.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  r.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  return r
}

async function handleAdminApi(req: Request, url: URL): Promise<Response> {
  const path = url.pathname.replace(/^\/admin/, '') || '/'
  const method = req.method

  if (path === '/login' && method === 'POST') {
    try {
      const body = (await req.json()) as { username: string; password: string }
      const { getUserByUsername, verifyPassword } = await import('./db/queries')
      const user = await getUserByUsername(body.username)
      if (!user || !(await verifyPassword(user, body.password))) {
        return Response.json({ error: 'Invalid credentials' }, { status: 401 })
      }
      if (user.role !== 'admin') {
        return Response.json({ error: 'Not admin' }, { status: 403 })
      }
      const token = Bun.jwt.sign(
        { userId: user.id, exp: Math.floor(Date.now() / 1000) + 24 * 3600 },
        process.env.JWT_SECRET ?? 'dev-secret-min-32-characters-long'
      )
      return Response.json({ token })
    } catch (e) {
      return Response.json({ error: String(e) }, { status: 400 })
    }
  }

  const auth = req.headers.get('Authorization')
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null
  if (!token) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  let userId: string
  try {
    const decoded = Bun.jwt.verify(token, process.env.JWT_SECRET ?? 'dev-secret-min-32-characters-long') as { userId: string }
    userId = decoded.userId
  } catch {
    return Response.json({ error: 'Invalid token' }, { status: 401 })
  }
  const { getUserById } = await import('./db/queries')
  const user = await getUserById(userId)
  if (!user || user.role !== 'admin') {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { sql } = await import('./db/client')

  if (path === '/users' && method === 'GET') {
    const rows = await sql`SELECT id, username, nickname, avatar, role, last_seen_at, created_at FROM users ORDER BY created_at DESC`
    return Response.json(rows)
  }
  if (path === '/users' && method === 'POST') {
    const body = (await req.json()) as { username: string; password: string; nickname: string; avatar?: string }
    const hash = await Bun.password.hash(body.password, { algorithm: 'bcrypt', cost: 10 })
    const [row] = await sql`
      INSERT INTO users (username, password_hash, nickname, avatar, role)
      VALUES (${body.username}, ${hash}, ${body.nickname}, ${body.avatar ?? null}, 'member')
      RETURNING id, username, nickname, avatar, role, created_at
    `
    return Response.json(row)
  }
  if (path.startsWith('/users/') && method === 'PUT') {
    const id = path.replace('/users/', '').replace(/\/$/, '')
    const body = (await req.json()) as { username?: string; password?: string; nickname?: string; avatar?: string }
    if (body.password) {
      const hash = await Bun.password.hash(body.password, { algorithm: 'bcrypt', cost: 10 })
      await sql`UPDATE users SET password_hash = ${hash}, updated_at = now() WHERE id = ${id}`
    }
    if (body.username !== undefined) await sql`UPDATE users SET username = ${body.username}, updated_at = now() WHERE id = ${id}`
    if (body.nickname !== undefined) await sql`UPDATE users SET nickname = ${body.nickname}, updated_at = now() WHERE id = ${id}`
    if (body.avatar !== undefined) await sql`UPDATE users SET avatar = ${body.avatar}, updated_at = now() WHERE id = ${id}`
    const [row] = await sql`SELECT id, username, nickname, avatar, role, created_at FROM users WHERE id = ${id}`
    return Response.json(row ?? { error: 'Not found' }, row ? { status: 200 } : { status: 404 })
  }
  if (path.startsWith('/users/') && method === 'DELETE') {
    const id = path.replace('/users/', '').replace(/\/$/, '')
    await sql`DELETE FROM users WHERE id = ${id}`
    return new Response(null, { status: 204 })
  }

  if (path === '/rooms' && method === 'GET') {
    const rows = await sql`SELECT * FROM rooms ORDER BY updated_at DESC`
    return Response.json(rows)
  }
  if (path === '/rooms' && method === 'POST') {
    const body = (await req.json()) as { title: string; avatar?: string }
    const [row] = await sql`
      INSERT INTO rooms (title, avatar) VALUES (${body.title}, ${body.avatar ?? null})
      RETURNING *
    `
    return Response.json(row)
  }
  if (path.startsWith('/rooms/') && !path.includes('/members')) {
    const id = path.replace('/rooms/', '').replace(/\/$/, '')
    if (method === 'PUT') {
      const body = (await req.json()) as { title?: string; avatar?: string }
      if (body.title !== undefined) await sql`UPDATE rooms SET title = ${body.title}, updated_at = now() WHERE id = ${id}`
      if (body.avatar !== undefined) await sql`UPDATE rooms SET avatar = ${body.avatar}, updated_at = now() WHERE id = ${id}`
    }
    if (method === 'DELETE') {
      await sql`DELETE FROM rooms WHERE id = ${id}`
      return new Response(null, { status: 204 })
    }
    const [row] = await sql`SELECT * FROM rooms WHERE id = ${id}`
    return Response.json(row ?? { error: 'Not found' }, row ? { status: 200 } : { status: 404 })
  }
  if (path.match(/^\/rooms\/[^/]+\/members$/)) {
    const roomId = path.split('/')[2]
    if (method === 'GET') {
      const rows = await sql`
        SELECT rm.user_id, u.username, u.nickname FROM room_members rm
        JOIN users u ON u.id = rm.user_id WHERE rm.room_id = ${roomId}
      `
      return Response.json(rows)
    }
    if (method === 'POST') {
      const body = (await req.json()) as { user_id: string }
      await sql`
        INSERT INTO room_members (room_id, user_id) VALUES (${roomId}, ${body.user_id})
        ON CONFLICT (room_id, user_id) DO NOTHING
      `
      return new Response(null, { status: 204 })
    }
    if (method === 'DELETE') {
      const userId = url.searchParams.get('user_id')
      if (!userId) return Response.json({ error: 'user_id required' }, { status: 400 })
      await sql`DELETE FROM room_members WHERE room_id = ${roomId} AND user_id = ${userId}`
      return new Response(null, { status: 204 })
    }
  }

  return Response.json({ error: 'Not Found' }, { status: 404 })
}

serve()
