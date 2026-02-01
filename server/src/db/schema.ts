export type User = {
  id: string
  username: string
  password_hash: string
  nickname: string
  avatar: string | null
  role: 'member' | 'admin'
  last_seen_at: Date | null
  created_at: Date
  updated_at: Date
}

export type Room = {
  id: string
  title: string
  avatar: string | null
  created_at: Date
  updated_at: Date
}

export type RoomMember = {
  room_id: string
  user_id: string
  role: string
  joined_at: Date
  last_read_at: Date | null
}

export type Chat = {
  id: string
  room_id: string
  author_id: string
  message: string
  created_at: Date
  updated_at: Date
  reply_to_id: string | null
  reactions: Record<string, string[]>
}

export type PushSubscriptionRow = {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  device_label: string | null
  created_at: Date
}

export type SyncEvent = {
  id: string
  entity: 'chat' | 'user' | 'room' | 'room_member'
  entity_id: string
  action: 'insert' | 'update' | 'delete'
  payload: Record<string, unknown>
  created_at: Date
}
