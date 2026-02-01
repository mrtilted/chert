import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import EmojiPicker, { type Theme } from 'emoji-picker-react'
import { useWs } from '../hooks/useWs'
import { addPendingMessage, removePendingMessages } from '../lib/sync'
import type { ChatPayload } from '../types'

export default function ChatRoom() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const roomTitle = (location.state as { title?: string })?.title ?? 'Room'
  const [chats, setChats] = useState<ChatPayload[]>([])
  const [input, setInput] = useState('')
  const [replyTo, setReplyTo] = useState<ChatPayload | null>(null)
  const [showEmoji, setShowEmoji] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const {
    enterRoom,
    leaveRoom,
    requestChats,
    sendMessage,
    markRead,
    setHandlers,
    isConnected
  } = useWs()

  useEffect(() => {
    if (!roomId) return
    enterRoom(roomId)
    requestChats(roomId)
    markRead(roomId)
    return () => leaveRoom(roomId)
  }, [roomId, enterRoom, leaveRoom, requestChats, markRead])

  useEffect(() => {
    setHandlers({
      onChats: (rid, list) => {
        if (rid === roomId) setChats(list)
      },
      onChatSent: (chat, tempId) => {
        if (chat.roomId !== roomId) return
        setChats((prev) => {
          const i = prev.findIndex((c) => c.id === tempId)
          if (i >= 0) {
            const next = [...prev]
            next[i] = chat
            return next
          }
          return [...prev, chat]
        })
        if (tempId) removePendingMessages([tempId])
      },
      onChatNew: (chat) => {
        if (chat.roomId === roomId) setChats((prev) => [...prev, chat])
      },
      onChatEdited: (chat) => {
        if (chat.roomId !== roomId) return
        setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)))
      },
      onChatReacted: (chat) => {
        if (chat.roomId !== roomId) return
        setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)))
      },
      onSyncResponse: (accepted, newChats) => {
        if (accepted.length && newChats?.length) {
          setChats((prev) => {
            const ids = new Set(prev.map((c) => c.id))
            const added = newChats.filter((c) => !ids.has(c.id))
            return [...prev, ...added].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
          })
          removePendingMessages(accepted)
        }
      }
    })
  }, [roomId, setHandlers])

  useEffect(() => {
    listRef.current?.scrollTo(0, listRef.current.scrollHeight)
  }, [chats])

  const handleSend = () => {
    const text = input.trim()
    if (!text || !roomId) return
    setInput('')
    setReplyTo(null)
    const tempId = `t-${Date.now()}-${Math.random().toString(36).slice(2)}`
    if (isConnected) {
      sendMessage(roomId, text, replyTo?.id, tempId)
      setChats((prev) => [
        ...prev,
        {
          id: tempId,
          roomId,
          authorId: '',
          authorNickname: '…',
          message: text,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          replyToId: replyTo?.id ?? null,
          reactions: {}
        } as ChatPayload
      ])
    } else {
      addPendingMessage({
        tempId,
        roomId,
        message: text,
        replyToId: replyTo?.id,
        createdAt: new Date().toISOString()
      })
      setChats((prev) => [
        ...prev,
        {
          id: tempId,
          roomId,
          authorId: '',
          authorNickname: '…',
          message: text,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          replyToId: replyTo?.id ?? null,
          reactions: {}
        } as ChatPayload
      ])
    }
  }

  const formatTime = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100dvh - 40px)' }}>
      <header
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: 'var(--bg2)'
        }}
      >
        <button type="button" className="secondary" onClick={() => navigate('/')} style={{ padding: '6px 10px' }}>
          Back
        </button>
        <span style={{ fontWeight: 600 }}>{roomTitle}</span>
      </header>

      <div ref={listRef} style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {chats.map((c) => (
          <div
            key={c.id}
            style={{
              marginBottom: 12,
              padding: 8,
              background: 'var(--bg2)',
              borderRadius: 8,
              maxWidth: '85%'
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 4 }}>
              {c.authorNickname ?? '?'} · {formatTime(c.createdAt)}
            </div>
            {c.replyToId && (
              <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 4, paddingLeft: 8, borderLeft: '2px solid var(--border)' }}>
                Reply to message
              </div>
            )}
            <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.message}</div>
            {Object.keys(c.reactions ?? {}).length > 0 && (
              <div style={{ marginTop: 4, fontSize: 14 }}>
                {Object.entries(c.reactions ?? {}).map(([emoji, ids]) => (
                  <span key={emoji} title={ids.length.toString()}>
                    {emoji}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {replyTo && (
        <div
          style={{
            padding: '8px 16px',
            background: 'var(--bg3)',
            fontSize: 12,
            color: 'var(--text2)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span>Replying to: {replyTo.message.slice(0, 40)}{replyTo.message.length > 40 ? '…' : ''}</span>
          <button type="button" className="secondary" onClick={() => setReplyTo(null)} style={{ padding: 4 }}>
            Cancel
          </button>
        </div>
      )}

      <div style={{ padding: 12, borderTop: '1px solid var(--border)', background: 'var(--bg2)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <button
          type="button"
          onClick={() => setShowEmoji((s) => !s)}
          style={{ padding: 8, minWidth: 40 }}
          title="Emoji"
        >
          😀
        </button>
        {showEmoji && (
          <div style={{ position: 'absolute', bottom: 70, left: 12, right: 12, zIndex: 10 }}>
            <EmojiPicker
              theme={undefined as Theme}
              onEmojiClick={(e) => {
                setInput((prev) => prev + e.emoji)
                setShowEmoji(false)
              }}
            />
          </div>
        )}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSend()
            }
          }}
          placeholder="Message…"
          style={{ flex: 1, padding: '10px 12px' }}
        />
        <button type="button" onClick={handleSend} style={{ padding: '10px 16px' }}>
          Send
        </button>
      </div>
    </div>
  )
}
