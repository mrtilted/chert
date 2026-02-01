import { useCallback, useEffect, useRef, useState } from 'react'
import type { RoomWithMeta, ChatPayload, ServerState } from '../types'
import { getPendingMessages, removePendingMessages, type PendingMessage } from '../lib/sync'

const MASTER_URL = import.meta.env.VITE_MASTER_WS_URL ?? 'ws://localhost:3000/ws'
const SLAVE_URLS = (import.meta.env.VITE_SLAVE_WS_URLS ?? '')
  .split(',')
  .map((s: string) => s.trim())
  .filter(Boolean)

const WS_URLS = [MASTER_URL, ...SLAVE_URLS]

type WsMessage =
  | { type: 'auth_success'; token: string }
  | { type: 'auth_fail'; error: string }
  | { type: 'rooms_list_response'; rooms: RoomWithMeta[] }
  | { type: 'chats_response'; roomId: string; chats: ChatPayload[] }
  | { type: 'chat_sent'; chat: ChatPayload; tempId?: string }
  | { type: 'chat_new'; chat: ChatPayload }
  | { type: 'chat_edited'; chat: ChatPayload }
  | { type: 'chat_reacted'; chat: ChatPayload }
  | { type: 'sync_response'; accepted: string[]; chats?: ChatPayload[] }
  | { type: 'error'; error: string }

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected'
export type ServerRole = 'master' | 'slave' | 'unknown'

export function useWs() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('chert_token'))
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected')
  const [serverState, setServerState] = useState<ServerState>('reconnecting')
  const [serverRole, setServerRole] = useState<ServerRole>('unknown')
  const [currentUrlIndex, setCurrentUrlIndex] = useState(0)
  const wsRef = useRef<WebSocket | null>(null)
  const handlersRef = useRef<{
    onRooms?: (rooms: RoomWithMeta[]) => void
    onChats?: (roomId: string, chats: ChatPayload[]) => void
    onChatSent?: (chat: ChatPayload, tempId?: string) => void
    onChatNew?: (chat: ChatPayload) => void
    onChatEdited?: (chat: ChatPayload) => void
    onChatReacted?: (chat: ChatPayload) => void
    onSyncResponse?: (accepted: string[], chats?: ChatPayload[]) => void
    onError?: (err: string) => void
  }>({})
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout>>()
  const authSentRef = useRef(false)

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return
    setConnectionStatus('connecting')
    const url = WS_URLS[currentUrlIndex % WS_URLS.length]
    const isFirstUrl = currentUrlIndex === 0
    const ws = new WebSocket(url.startsWith('ws') ? url : `ws://${url}`)
    wsRef.current = ws

    ws.onopen = () => {
      setConnectionStatus('connected')
      setServerState(isFirstUrl ? 'live' : 'slave')
      setServerRole(isFirstUrl ? 'master' : 'slave')
      if (token) {
        ws.send(JSON.stringify({ type: 'auth', token }))
        authSentRef.current = true
      }
    }

    ws.onmessage = (event) => {
      let msg: WsMessage
      try {
        msg = JSON.parse(event.data as string) as WsMessage
      } catch {
        return
      }
      if (msg.type === 'auth_success') {
        setToken(msg.token)
        localStorage.setItem('chert_token', msg.token)
        return
      }
      if (msg.type === 'auth_fail') {
        setToken(null)
        localStorage.removeItem('chert_token')
        handlersRef.current.onError?.(msg.error)
        return
      }
      if (msg.type === 'rooms_list_response') {
        handlersRef.current.onRooms?.(msg.rooms)
        return
      }
      if (msg.type === 'chats_response') {
        handlersRef.current.onChats?.(msg.roomId, msg.chats)
        return
      }
      if (msg.type === 'chat_sent') {
        handlersRef.current.onChatSent?.(msg.chat, msg.tempId)
        return
      }
      if (msg.type === 'chat_new') {
        handlersRef.current.onChatNew?.(msg.chat)
        return
      }
      if (msg.type === 'chat_edited') {
        handlersRef.current.onChatEdited?.(msg.chat)
        return
      }
      if (msg.type === 'chat_reacted') {
        handlersRef.current.onChatReacted?.(msg.chat)
        return
      }
      if (msg.type === 'sync_response') {
        handlersRef.current.onSyncResponse?.(msg.accepted, msg.chats)
        return
      }
      if (msg.type === 'error') {
        handlersRef.current.onError?.(msg.error)
        return
      }
    }

    ws.onclose = () => {
      wsRef.current = null
      authSentRef.current = false
      setConnectionStatus('disconnected')
      setServerState('reconnecting')
      const next = currentUrlIndex + 1
      if (next < WS_URLS.length) {
        setCurrentUrlIndex(next)
        reconnectTimeoutRef.current = setTimeout(() => connect(), 1000)
      } else {
        setCurrentUrlIndex(0)
        reconnectTimeoutRef.current = setTimeout(() => connect(), 3000)
      }
    }

    ws.onerror = () => {}
  }, [token, currentUrlIndex])

  useEffect(() => {
    connect()
    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [connect])

  const send = useCallback((msg: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg))
    }
  }, [])

  const login = useCallback((username: string, password: string) => {
    send({ type: 'login', username, password })
  }, [send])

  const setHandlers = useCallback((handlers: typeof handlersRef.current) => {
    handlersRef.current = handlers
  }, [])

  const requestRooms = useCallback(() => {
    if (token) send({ type: 'rooms_list' })
  }, [token, send])

  const enterRoom = useCallback((roomId: string) => {
    send({ type: 'room_enter', roomId })
  }, [send])

  const leaveRoom = useCallback((roomId: string) => {
    send({ type: 'room_leave', roomId })
  }, [send])

  const requestChats = useCallback((roomId: string, limit?: number, before?: string) => {
    send({ type: 'chats', roomId, limit, before })
  }, [send])

  const sendMessage = useCallback((roomId: string, message: string, replyToId?: string, tempId?: string) => {
    send({ type: 'chat_send', roomId, message, replyToId, tempId })
  }, [send])

  const markRead = useCallback((roomId: string) => {
    send({ type: 'mark_read', roomId })
  }, [send])

  const syncPush = useCallback(async () => {
    const pending = await getPendingMessages()
    if (pending.length === 0) return
    send({ type: 'sync_push', events: pending })
  }, [send])

  const pushSubscribe = useCallback((subscription: PushSubscription) => {
    const sub = subscription.toJSON()
    if (sub.endpoint && sub.keys) {
      send({
        type: 'push_subscribe',
        subscription: {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.keys.p256dh ?? '', auth: sub.keys.auth ?? '' }
        }
      })
    }
  }, [send])

  return {
    token,
    connectionStatus,
    serverState,
    serverRole,
    send,
    login,
    setHandlers,
    requestRooms,
    enterRoom,
    leaveRoom,
    requestChats,
    sendMessage,
    markRead,
    syncPush,
    pushSubscribe,
    isConnected: connectionStatus === 'connected'
  }
}
