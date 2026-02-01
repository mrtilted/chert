import { getUserById } from './db/queries'
import type { Chat } from './db/schema'
import type { ChatPayload } from './types'

export async function chatToPayload(chat: Chat, authorNickname?: string): Promise<ChatPayload> {
  const nickname = authorNickname ?? (await getUserById(chat.author_id))?.nickname ?? '?'
  return {
    id: chat.id,
    roomId: chat.room_id,
    authorId: chat.author_id,
    authorNickname: nickname,
    message: chat.message,
    createdAt: chat.created_at.toISOString(),
    updatedAt: chat.updated_at.toISOString(),
    replyToId: chat.reply_to_id,
    reactions: (chat.reactions as Record<string, string[]>) ?? {}
  }
}
