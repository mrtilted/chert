import type { ServerWebSocket } from 'bun'
import { sql } from './db/client'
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
import type { Chat } from './db/schema'
import { chatToPayload } from './handlers'
import { sendPushToRoom } from './push'
import type {
  WsMessage,
  RoomWithMeta,
  ChatPayload,
  PushSubscriptionPayload,
  SyncEventPayload
} from './types'

const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-secret-min-32-characters-long'
const SLAVE_SECRET = process.env.SLAVE_SECRET ?? 'slave-secret'

type ClientData = {
  userId?: string
  isSlave?: boolean
  roomSubs?: Set<string>
}

const clients = new Map<ServerWebSocket<ClientData>, ClientData>()
const slaves = new Set<ServerWebSocket<ClientData>>()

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
    if (data.isSlave) continue
    if (data.roomSubs?.has(roomId) && ws !== excludeWs) {
      ws.send(msgStr)
    }
  }
}

function broadcastToSlaves(msg: WsMessage): void {
  const msgStr = JSON.stringify(msg)
  for (const ws of slaves) {
    ws.send(msgStr)
  }
}

export function createMasterWebSocket() {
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

      if (msg.type === 'slave_hello') {
        if (msg.secret !== SLAVE_SECRET) {
          ws.send(JSON.stringify({ type: 'error', error: 'Invalid slave secret' }))
          ws.close()
          return
        }
        data.isSlave = true
        slaves.add(ws)
        ws.send(JSON.stringify({ type: 'slave_ack' }))
        return
      }

      if (data.isSlave) {
        return
      }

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
        await upsertPushSubscription(
          userId,
          sub.endpoint,
          sub.keys.p256dh,
          sub.keys.auth,
          null
        )
        return
      }

      if (msg.type === 'rooms_list') {
        const rooms = await getRoomsForUser(userId)
        const withMeta: RoomWithMeta[] = await Promise.all(
          rooms.map(async (r) => {
            const last = await getLastChat(r.id)
            const lastChat = last
              ? await chatToPayload(last)
              : null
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
        const authorId = data.isSlave ? (msg.userId ?? userId) : userId
        const ok = await isMember(msg.roomId, authorId)
        if (!ok) {
          ws.send(JSON.stringify({ type: 'error', error: 'Not a member' }))
          return
        }
        const chat = await insertChat(msg.roomId, authorId, msg.message, msg.replyToId ?? null)
        const payload = await chatToPayload(chat)
        if (data.isSlave) {
          broadcastToSlaves({ type: 'slave_chat_sent', tempId: msg.tempId, chat: payload })
        } else {
          ws.send(JSON.stringify({ type: 'chat_sent', chat: payload, tempId: msg.tempId }))
          broadcastToRoom(msg.roomId, { type: 'chat_new', chat: payload }, ws)
        }
        broadcastToSlaves({
          type: 'master_broadcast',
          events: [
            {
              id: chat.id,
              entity: 'chat',
              entityId: chat.id,
              action: 'insert',
              payload: payload as unknown as Record<string, unknown>,
              createdAt: payload.createdAt
            }
          ]
        })
        await sendPushToRoom(msg.roomId, authorId, {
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
        const updated = await updateChatMessage(msg.chatId, msg.message)
        if (!updated) return
        const payload = await chatToPayload(updated)
        ws.send(JSON.stringify({ type: 'chat_edited', chat: payload }))
        broadcastToRoom(chat.room_id, { type: 'chat_edited', chat: payload })
        broadcastToSlaves({
          type: 'master_broadcast',
          events: [
            { id: updated.id, entity: 'chat', entityId: updated.id, action: 'update', payload: payload as unknown as Record<string, unknown>, createdAt: payload.updatedAt }
          ]
        })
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
        const updated = await toggleChatReaction(msg.chatId, msg.emoji, userId, msg.add)
        if (!updated) return
        const payload = await chatToPayload(updated)
        ws.send(JSON.stringify({ type: 'chat_reacted', chat: payload }))
        broadcastToRoom(chat.room_id, { type: 'chat_reacted', chat: payload })
        broadcastToSlaves({
          type: 'master_broadcast',
          events: [
            { id: updated.id, entity: 'chat', entityId: updated.id, action: 'update', payload: payload as unknown as Record<string, unknown>, createdAt: payload.updatedAt }
          ]
        })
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
        }
        ws.send(JSON.stringify({ type: 'sync_response', accepted, chats: newChats }))
        return
      }

      ws.send(JSON.stringify({ type: 'error', error: 'Unknown message type' }))
    },

    close(ws: ServerWebSocket<ClientData>) {
      if (ws.data?.isSlave) slaves.delete(ws)
      clients.delete(ws)
    }
  }
}
