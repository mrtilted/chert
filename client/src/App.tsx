import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useWs } from './hooks/useWs'

function registerPush(pushSubscribe: (sub: PushSubscription) => void) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
  navigator.serviceWorker.ready.then((reg) => {
    if (!reg.pushManager) return
    reg.pushManager.getSubscription().then((sub) => {
      if (sub) {
        pushSubscribe(sub)
        return
      }
      Notification.requestPermission().then((p) => {
        if (p !== 'granted') return
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: import.meta.env.VITE_VAPID_PUBLIC_KEY }).then(pushSubscribe)
      })
    })
  })
}
import Login from './components/Login'
import RoomList from './components/RoomList'
import ChatRoom from './components/ChatRoom'
import type { ServerState } from './types'

function StatusBar({ serverState }: { serverState: ServerState }) {
  const labels: Record<ServerState, string> = {
    live: 'Live',
    slave: 'Slave',
    out_of_sync: 'Out of sync',
    reconnecting: 'Reconnecting…'
  }
  return (
    <div style={{ padding: '4px 12px', fontSize: 12, color: 'var(--text2)', background: 'var(--bg2)', textAlign: 'center' }}>
      {labels[serverState]}
    </div>
  )
}

export default function App() {
  const { token, connectionStatus, serverState, requestRooms, syncPush, setHandlers } = useWs()

  useEffect(() => {
    if (!token) return
    setHandlers({
      onSyncResponse: async (accepted) => {
        const { removePendingMessages } = await import('./lib/sync')
        if (accepted.length) await removePendingMessages(accepted)
      }
    })
  }, [token, setHandlers])

  useEffect(() => {
    if (token && connectionStatus === 'connected') {
      requestRooms()
      syncPush()
    }
  }, [token, connectionStatus, requestRooms, syncPush])

  useEffect(() => {
    if (token) registerPush(pushSubscribe)
  }, [token, pushSubscribe])

  if (!token) {
    return (
      <>
        <StatusBar serverState={connectionStatus === 'connected' ? 'live' : 'reconnecting'} />
        <Login />
      </>
    )
  }

  return (
    <>
      <StatusBar serverState={serverState} />
      <Routes>
        <Route path="/" element={<RoomList />} />
        <Route path="/room/:roomId" element={<ChatRoom />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
