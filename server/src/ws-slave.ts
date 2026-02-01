import type { ServerWebSocket } from 'bun'
import {
  getUserByUsername,
  getUserById,
  verifyPassword,
  updateLastSeen,
  getRoomsForUser,
  getRoomById,
  isMember,
  getChats,
  getLastChat,
  insertChat,
  getChatById,
  getUnreadCount,
  markRoomRead,
  upsertPushSubscription,
  updateChatMessage,
  toggleChatReaction
} from './db/queries'
import { chatToPayload } from './handlers'
import { sendPushToRoom } from './push'
import { applySyncEvents } from './sync/apply'
import type {
  WsMessage,
  RoomWithMeta,
  ChatPayload,
  PushSubscriptionPayload,
  SyncEventPayload
} from './types'

const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-secret-min-32-characters-long'
const MASTER_WS_URL = process.env.MASTER_WS_URL

type ClientData = {
  userId?: string
  roomSubs?: Set<string>
}

const clients = new Map<ServerWebSocket<ClientData>, ClientData>()
const pendingTempIds = new Map<string, ServerWebSocket<ClientData>>()
let masterWs: WebSocket | null = null
let masterConnected = false
const pendingSyncEvents: SyncEventPayload[] = []

function signJwt(payload: { userId: string }): string {
  return Bun.jwt.sign({ userId: payload.userId, exp: Math.floor(Date.now() / 1000) + 7 * 24 * 3600 }, JWT_SECRET)
}

function verifyJwt(token: string): { userId: string } | null {
  try {
    const decoded = Bun.jwt.verify(token, JWT_SECRET) as { userId: string }
    return decoded
  } catch {
    return null
  }
}

function broadcastToRoom(roomId: string, msg: WsMessage, excludeWs?: ServerWebSocket<ClientData>): void {
  const msgStr = JSON.stringify(msg)
  for (const [ws, data] of clients) {
    if (data.roomSubs?.has(roomId) && ws !== excludeWs) {
      ws.send(msgStr)
    }
  }
}

function forwardToMaster(msg: WsMessage): void {
  if (masterWs && masterWs.readyState === WebSocket.OPEN) {
    masterWs.send(JSON.stringify(msg))
  }
}

function connectToMaster(onOpen: () => void, onClose: () => void): void {
  if (!MASTER_WS_URL) {
    console.warn('MASTER_WS_URL not set, running without master')
    return
  }
  const secret = process.env.SLAVE_SECRET ?? 'slave-secret'
  const ws = new WebSocket(MASTER_WS_URL)
  masterWs = ws
  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'slave_hello', secret }))
  }
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data as string) as WsMessage
      if (msg.type === 'slave_ack') {
        masterConnected = true
        onOpen()
        if (pendingSyncEvents.length > 0) {
          ws.send(JSON.stringify({ type: 'slave_sync_events', events: pendingSyncEvents }))
          pendingSyncEvents.length = 0
        }
        return
      }
      if (msg.type === 'slave_chat_sent') {
        if (msg.tempId) {
          const senderWs = pendingTempIds.get(msg.tempId)
          if (senderWs) {
            senderWs.send(JSON.stringify({ type: 'chat_sent', chat: msg.chat, tempId: msg.tempId }))
            pendingTempIds.delete(msg.tempId)
          }
        }
        broadcastToRoom(msg.chat.roomId, { type: 'chat_new', chat: msg.chat })
        return
      }
      if (msg.type === 'master_broadcast') {
        applySyncEvents(msg.events).then(() => {
          for (const ev of msg.events) {
            if (ev.entity === 'chat' && ev.action === 'insert') {
              const p = ev.payload as { roomId: string }
              if (p.roomId) broadcastToRoom(p.roomId, { type: 'chat_new', chat: ev.payload as ChatPayload })
            }
          }
        }).catch(console.error)
        return
      }
    } catch (e) {
      console.error('Master message parse error', e)
    }
  }
  ws.onclose = () => {
    masterConnected = false
    onClose()
    setTimeout(() => connectToMaster(onOpen, onClose), 5000)
  }
  ws.onerror = () => {
    masterConnected = false
  }
}

export function createSlaveWebSocket() {
  connectToMaster(
    () => console.log('Connected to Master'),
    () => console.log('Disconnected from Master')
  )

  return {
    open(ws: ServerWebSocket<ClientData>) {
      ws.data = { roomSubs: new Set() }
      clients.set(ws, ws.data)
    },

    async message(ws: ServerWebSocket<ClientData>, raw: string | Buffer) {
      const text = typeof raw === 'string' ? raw : raw.toString()
      let msg: WsMessage
      try {
        msg = JSON.parse(text) as WsMessage
      } catch {
        ws.send(JSON.stringify({ type: 'error', error: 'Invalid JSON' }))
        return
      }

      const data = ws.data

      if (msg.type === 'login') {
        const user = await getUserByUsername(msg.username)
        if (!user || !(await verifyPassword(user, msg.password))) {
          ws.send(JSON.stringify({ type: 'auth_fail', error: 'Invalid credentials' }))
          return
        }
        const token = signJwt({ userId: user.id })
        data.userId = user.id
        ws.send(JSON.stringify({ type: 'auth_success', token }))
        return
      }

      if (msg.type === 'auth') {
        const decoded = verifyJwt(msg.token)
        if (!decoded) {
          ws.send(JSON.stringify({ type: 'auth_fail', error: 'Invalid token' }))
          return
        }
        data.userId = decoded.userId
        await updateLastSeen(decoded.userId)
        return
      }

      if (!data.userId) {
        ws.send(JSON.stringify({ type: 'error', error: 'Not authenticated' }))
        return
      }

      const userId = data.userId

      if (msg.type === 'push_subscribe') {
        const sub = msg.subscription as PushSubscriptionPayload
        await upsertPushSubscription(userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, null)
        return
      }

      if (msg.type === 'rooms_list') {
        const rooms = await getRoomsForUser(userId)
        const withMeta: RoomWithMeta[] = await Promise.all(
          rooms.map(async (r) => {
            const last = await getLastChat(r.id)
            const lastChat = last ? await chatToPayload(last) : null
            const unread = await getUnreadCount(r.id, userId)
            return {
              id: r.id,
              title: r.title,
              avatar: r.avatar,
              lastMessage: lastChat?.message ?? null,
              lastMessageAt: lastChat?.createdAt ?? null,
              unreadCount: unread
            }
          })
        )
        ws.send(JSON.stringify({ type: 'rooms_list_response', rooms: withMeta }))
        return
      }

      if (msg.type === 'room_enter') {
        if (!data.roomSubs) data.roomSubs = new Set()
        const ok = await isMember(msg.roomId, userId)
        if (ok) data.roomSubs.add(msg.roomId)
        return
      }

      if (msg.type === 'room_leave') {
        data.roomSubs?.delete(msg.roomId)
        return
      }

      if (msg.type === 'chats') {
        const ok = await isMember(msg.roomId, userId)
        if (!ok) {
          ws.send(JSON.stringify({ type: 'error', error: 'Not a member' }))
          return
        }
        const limit = msg.limit ?? 50
        const chats = await getChats(msg.roomId, limit, msg.before)
        const payloads: ChatPayload[] = await Promise.all(chats.map((c) => chatToPayload(c)))
        ws.send(JSON.stringify({ type: 'chats_response', roomId: msg.roomId, chats: payloads }))
        return
      }

      if (msg.type === 'chat_send') {
        const ok = await isMember(msg.roomId, userId)
        if (!ok) {
          ws.send(JSON.stringify({ type: 'error', error: 'Not a member' }))
          return
        }
        if (masterConnected && masterWs && masterWs.readyState === WebSocket.OPEN) {
          if (msg.tempId) pendingTempIds.set(msg.tempId, ws)
          forwardToMaster({ ...msg, userId })
          return
        }
        const chat = await insertChat(msg.roomId, userId, msg.message, msg.replyToId ?? null)
        const payload = await chatToPayload(chat)
        pendingSyncEvents.push({
          id: chat.id,
          entity: 'chat',
          entityId: chat.id,
          action: 'insert',
          payload: payload as unknown as Record<string, unknown>,
          createdAt: payload.createdAt
        })
        ws.send(JSON.stringify({ type: 'chat_sent', chat: payload, tempId: msg.tempId }))
        broadcastToRoom(msg.roomId, { type: 'chat_new', chat: payload }, ws)
        await sendPushToRoom(msg.roomId, userId, {
          title: (await getRoomById(msg.roomId))?.title ?? 'Chat',
          body: payload.message.slice(0, 100),
          tag: msg.roomId,
          data: { roomId: msg.roomId, chatId: chat.id }
        })
        return
      }

      if (msg.type === 'chat_edit') {
        const chat = await getChatById(msg.chatId)
        if (!chat || chat.author_id !== userId) {
          ws.send(JSON.stringify({ type: 'error', error: 'Forbidden' }))
          return
        }
        if (masterConnected) {
          forwardToMaster(msg)
          return
        }
        const updated = await updateChatMessage(msg.chatId, msg.message)
        if (!updated) return
        const payload = await chatToPayload(updated)
        ws.send(JSON.stringify({ type: 'chat_edited', chat: payload }))
        broadcastToRoom(chat.room_id, { type: 'chat_edited', chat: payload })
        return
      }

      if (msg.type === 'chat_reaction') {
        const chat = await getChatById(msg.chatId)
        if (!chat) return
        const ok = await isMember(chat.room_id, userId)
        if (!ok) {
          ws.send(JSON.stringify({ type: 'error', error: 'Not a member' }))
          return
        }
        if (masterConnected) {
          forwardToMaster(msg)
          return
        }
        const updated = await toggleChatReaction(msg.chatId, msg.emoji, userId, msg.add)
        if (!updated) return
        const payload = await chatToPayload(updated)
        ws.send(JSON.stringify({ type: 'chat_reacted', chat: payload }))
        broadcastToRoom(chat.room_id, { type: 'chat_reacted', chat: payload })
        return
      }

      if (msg.type === 'mark_read') {
        const ok = await isMember(msg.roomId, userId)
        if (ok) await markRoomRead(msg.roomId, userId)
        return
      }

      if (msg.type === 'sync_push') {
        const accepted: string[] = []
        const newChats: ChatPayload[] = []
        for (const ev of msg.events) {
          const ok = await isMember(ev.roomId, userId)
          if (!ok) continue
          const chat = await insertChat(ev.roomId, userId, ev.message, ev.replyToId ?? null)
          accepted.push(ev.tempId)
          newChats.push(await chatToPayload(chat))
          pendingSyncEvents.push({
            id: chat.id,
            entity: 'chat',
            entityId: chat.id,
            action: 'insert',
            payload: (await chatToPayload(chat)) as unknown as Record<string, unknown>,
            createdAt: chat.created_at.toISOString()
          })
        }
        ws.send(JSON.stringify({ type: 'sync_response', accepted, chats: newChats }))
        return
      }

      ws.send(JSON.stringify({ type: 'error', error: 'Unknown message type' }))
    },

    close(ws: ServerWebSocket<ClientData>) {
      clients.delete(ws)
    }
  }
}
