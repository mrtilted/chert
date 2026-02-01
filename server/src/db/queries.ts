import { sql } from './client'
import type { User, Room, Chat, PushSubscriptionRow } from './schema'

export async function getUserByUsername(username: string): Promise<User | null> {
  const rows = await sql`SELECT * FROM users WHERE username = ${username} LIMIT 1`
  return (rows[0] as User) ?? null
}

export async function getUserById(id: string): Promise<User | null> {
  const rows = await sql`SELECT * FROM users WHERE id = ${id} LIMIT 1`
  return (rows[0] as User) ?? null
}

export async function verifyPassword(user: User, password: string): Promise<boolean> {
  return Bun.password.verify(password, user.password_hash, 'bcrypt')
}

export async function updateLastSeen(userId: string): Promise<void> {
  await sql`UPDATE users SET last_seen_at = now(), updated_at = now() WHERE id = ${userId}`
}

export async function getRoomsForUser(userId: string): Promise<Room[]> {
  const rows = await sql`
    SELECT r.* FROM rooms r
    INNER JOIN room_members rm ON rm.room_id = r.id
    WHERE rm.user_id = ${userId}
    ORDER BY r.updated_at DESC
  `
  return rows as Room[]
}

export async function getRoomById(roomId: string): Promise<Room | null> {
  const rows = await sql`SELECT * FROM rooms WHERE id = ${roomId} LIMIT 1`
  return (rows[0] as Room) ?? null
}

export async function isMember(roomId: string, userId: string): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM room_members WHERE room_id = ${roomId} AND user_id = ${userId} LIMIT 1
  `
  return rows.length > 0
}

export async function getChats(roomId: string, limit: number, before?: string): Promise<Chat[]> {
  if (before) {
    const rows = await sql`
      SELECT * FROM chats WHERE room_id = ${roomId} AND created_at < (SELECT created_at FROM chats WHERE id = ${before})
      ORDER BY created_at DESC LIMIT ${limit}
    `
    return (rows as Chat[]).reverse()
  }
  const rows = await sql`
    SELECT * FROM chats WHERE room_id = ${roomId} ORDER BY created_at DESC LIMIT ${limit}
  `
  return (rows as Chat[]).reverse()
}

export async function getLastChat(roomId: string): Promise<Chat | null> {
  const rows = await sql`
    SELECT * FROM chats WHERE room_id = ${roomId} ORDER BY created_at DESC LIMIT 1
  `
  return (rows[0] as Chat) ?? null
}

export async function insertChat(
  roomId: string,
  authorId: string,
  message: string,
  replyToId: string | null = null
): Promise<Chat> {
  const rows = await sql`
    INSERT INTO chats (room_id, author_id, message, reply_to_id)
    VALUES (${roomId}, ${authorId}, ${message}, ${replyToId})
    RETURNING *
  `
  return rows[0] as Chat
}

export async function getChatById(chatId: string): Promise<Chat | null> {
  const rows = await sql`SELECT * FROM chats WHERE id = ${chatId} LIMIT 1`
  return (rows[0] as Chat) ?? null
}

export async function updateChatMessage(chatId: string, message: string): Promise<Chat | null> {
  const rows = await sql`
    UPDATE chats SET message = ${message}, updated_at = now() WHERE id = ${chatId} RETURNING *
  `
  return (rows[0] as Chat) ?? null
}

export async function toggleChatReaction(chatId: string, emoji: string, userId: string, add: boolean): Promise<Chat | null> {
  const [row] = await sql`SELECT reactions FROM chats WHERE id = ${chatId} LIMIT 1`
  if (!row) return null
  const reactions = (row.reactions as Record<string, string[]>) ?? {}
  let list = reactions[emoji] ?? []
  if (add) {
    if (!list.includes(userId)) list = [...list, userId]
  } else {
    list = list.filter((id) => id !== userId)
  }
  if (list.length === 0) delete reactions[emoji]
  else reactions[emoji] = list
  const updated = await sql`
    UPDATE chats SET reactions = ${JSON.stringify(reactions)}::jsonb, updated_at = now() WHERE id = ${chatId} RETURNING *
  `
  return (updated[0] as Chat) ?? null
}

export async function getPushSubscriptionsForUser(userId: string): Promise<PushSubscriptionRow[]> {
  const rows = await sql`
    SELECT * FROM push_subscriptions WHERE user_id = ${userId}
  `
  return rows as PushSubscriptionRow[]
}

export async function getPushSubscriptionsForRoom(roomId: string, excludeUserId: string): Promise<PushSubscriptionRow[]> {
  const rows = await sql`
    SELECT ps.* FROM push_subscriptions ps
    INNER JOIN room_members rm ON rm.user_id = ps.user_id
    WHERE rm.room_id = ${roomId} AND ps.user_id != ${excludeUserId}
  `
  return rows as PushSubscriptionRow[]
}

export async function upsertPushSubscription(
  userId: string,
  endpoint: string,
  p256dh: string,
  auth: string,
  deviceLabel: string | null
): Promise<void> {
  await sql`
    INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, device_label)
    VALUES (${userId}, ${endpoint}, ${p256dh}, ${auth}, ${deviceLabel})
    ON CONFLICT (user_id, endpoint) DO UPDATE SET p256dh = ${p256dh}, auth = ${auth}, device_label = ${deviceLabel}
  `
}

export async function getRoomMembers(roomId: string): Promise<{ user_id: string }[]> {
  return sql`SELECT user_id FROM room_members WHERE room_id = ${roomId}` as Promise<{ user_id: string }[]>
}

export async function getUnreadCount(roomId: string, userId: string): Promise<number> {
  const rows = await sql`
    SELECT COUNT(*)::int as c FROM chats c
    WHERE c.room_id = ${roomId} AND c.author_id != ${userId}
    AND c.created_at > COALESCE(
      (SELECT last_read_at FROM room_members WHERE room_id = ${roomId} AND user_id = ${userId} LIMIT 1),
      '1970-01-01'
    )
  `
  return (rows[0] as { c: number })?.c ?? 0
}

export async function markRoomRead(roomId: string, userId: string): Promise<void> {
  await sql`
    UPDATE room_members SET last_read_at = now() WHERE room_id = ${roomId} AND user_id = ${userId}
  `
}
