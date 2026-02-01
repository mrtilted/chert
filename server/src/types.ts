export type WsMessage =
  | { type: 'auth'; token: string }
  | { type: 'login'; username: string; password: string }
  | { type: 'auth_success'; token: string }
  | { type: 'auth_fail'; error: string }
  | { type: 'push_subscribe'; subscription: PushSubscriptionPayload }
  | { type: 'rooms_list' }
  | { type: 'rooms_list_response'; rooms: RoomWithMeta[] }
  | { type: 'room_enter'; roomId: string }
  | { type: 'room_leave'; roomId: string }
  | { type: 'chats'; roomId: string; limit?: number; before?: string }
  | { type: 'chats_response'; roomId: string; chats: ChatPayload[] }
  | { type: 'chat_send'; roomId: string; message: string; replyToId?: string; tempId?: string; userId?: string }
  | { type: 'chat_sent'; chat: ChatPayload; tempId?: string }
  | { type: 'chat_new'; chat: ChatPayload }
  | { type: 'chat_edit'; chatId: string; message: string }
  | { type: 'chat_edited'; chat: ChatPayload }
  | { type: 'chat_reaction'; chatId: string; emoji: string; add: boolean }
  | { type: 'chat_reacted'; chat: ChatPayload }
  | { type: 'mark_read'; roomId: string }
  | { type: 'sync_push'; events: ClientSyncEvent[] }
  | { type: 'sync_response'; accepted: string[]; chats?: ChatPayload[] }
  | { type: 'slave_hello'; secret: string }
  | { type: 'slave_ack' }
  | { type: 'slave_sync_events'; events: SyncEventPayload[] }
  | { type: 'slave_chat_sent'; tempId?: string; chat: ChatPayload }
  | { type: 'master_broadcast'; events: SyncEventPayload[] }
  | { type: 'error'; error: string }

export type PushSubscriptionPayload = {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export type RoomWithMeta = {
  id: string
  title: string
  avatar: string | null
  lastMessage: string | null
  lastMessageAt: string | null
  unreadCount: number
}

export type ChatPayload = {
  id: string
  roomId: string
  authorId: string
  authorNickname?: string
  message: string
  createdAt: string
  updatedAt: string
  replyToId: string | null
  reactions: Record<string, string[]>
}

export type ClientSyncEvent = {
  tempId: string
  roomId: string
  message: string
  replyToId?: string
  createdAt: string
}

export type SyncEventPayload = {
  id: string
  entity: string
  entityId: string
  action: string
  payload: Record<string, unknown>
  createdAt: string
}
