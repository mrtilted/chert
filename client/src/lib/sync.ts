const DB_NAME = 'chert-sync'
const STORE_PENDING = 'pending_messages'
const STORE_CACHE = 'room_cache'

export type PendingMessage = {
  tempId: string
  roomId: string
  message: string
  replyToId?: string
  createdAt: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_PENDING)) db.createObjectStore(STORE_PENDING, { keyPath: 'tempId' })
      if (!db.objectStoreNames.contains(STORE_CACHE)) db.createObjectStore(STORE_CACHE, { keyPath: 'roomId' })
    }
  })
}

export async function getPendingMessages(): Promise<PendingMessage[]> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING, 'readonly')
    const req = tx.objectStore(STORE_PENDING).getAll()
    req.onsuccess = () => resolve(req.result ?? [])
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => db.close()
  })
}

export async function addPendingMessage(msg: PendingMessage): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING, 'readwrite')
    tx.objectStore(STORE_PENDING).put(msg)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  })
}

export async function removePendingMessages(tempIds: string[]): Promise<void> {
  if (tempIds.length === 0) return
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING, 'readwrite')
    const store = tx.objectStore(STORE_PENDING)
    for (const id of tempIds) store.delete(id)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  })
}

export async function cacheRoomMessages(roomId: string, chats: { id: string; message: string; createdAt: string }[]): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readwrite')
    tx.objectStore(STORE_CACHE).put({ roomId, chats: chats.slice(-100), updatedAt: Date.now() })
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  })
}

export async function getCachedRoomMessages(roomId: string): Promise<{ id: string; message: string; createdAt: string }[] | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readonly')
    const req = tx.objectStore(STORE_CACHE).get(roomId)
    req.onsuccess = () => resolve(req.result?.chats ?? null)
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => db.close()
  })
}
