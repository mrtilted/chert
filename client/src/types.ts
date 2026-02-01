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

export type ServerState = 'live' | 'slave' | 'out_of_sync' | 'reconnecting'
