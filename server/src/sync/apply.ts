import { sql } from '../db/client'
import type { SyncEventPayload } from '../types'

export async function applySyncEvent(ev: SyncEventPayload): Promise<void> {
  if (ev.entity === 'chat' && ev.action === 'insert') {
    const p = ev.payload as {
      id: string
      roomId: string
      authorId: string
      message: string
      createdAt: string
      updatedAt: string
      replyToId: string | null
      reactions: Record<string, string[]>
    }
    await sql`
      INSERT INTO chats (id, room_id, author_id, message, created_at, updated_at, reply_to_id, reactions)
      VALUES (${p.id}, ${p.roomId}, ${p.authorId}, ${p.message}, ${p.createdAt}::timestamptz, ${p.updatedAt}::timestamptz, ${p.replyToId}, ${JSON.stringify(p.reactions ?? {})}::jsonb)
      ON CONFLICT (id) DO UPDATE SET
        message = EXCLUDED.message,
        updated_at = EXCLUDED.updated_at,
        reactions = EXCLUDED.reactions
    `
  }
  if (ev.entity === 'chat' && ev.action === 'update') {
    const p = ev.payload as { message?: string; updatedAt: string; reactions?: Record<string, string[]> }
    if (p.message !== undefined) {
      await sql`UPDATE chats SET message = ${p.message}, updated_at = ${p.updatedAt}::timestamptz WHERE id = ${ev.entityId}`
    }
    if (p.reactions !== undefined) {
      await sql`UPDATE chats SET reactions = ${JSON.stringify(p.reactions)}::jsonb, updated_at = ${p.updatedAt}::timestamptz WHERE id = ${ev.entityId}`
    }
  }
}

export async function applySyncEvents(events: SyncEventPayload[]): Promise<void> {
  for (const ev of events) {
    await applySyncEvent(ev)
  }
}
