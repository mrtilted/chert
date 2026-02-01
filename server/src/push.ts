import webpush from 'web-push'
import { getPushSubscriptionsForRoom } from './db/queries'
import type { PushSubscriptionRow } from './db/schema'

const vapidPublic = process.env.VAPID_PUBLIC_KEY
const vapidPrivate = process.env.VAPID_PRIVATE_KEY

if (vapidPublic && vapidPrivate) {
  webpush.setVapidDetails('mailto:admin@chert.local', vapidPublic, vapidPrivate)
}

export function canSendPush(): boolean {
  return Boolean(vapidPublic && vapidPrivate)
}

export async function sendPushToRoom(
  roomId: string,
  excludeUserId: string,
  payload: { title: string; body: string; tag: string; data: { roomId: string; chatId: string } }
): Promise<void> {
  if (!canSendPush()) return
  const subs = await getPushSubscriptionsForRoom(roomId, excludeUserId)
  const body = JSON.stringify(payload)
  await Promise.allSettled(
    subs.map((sub) => sendOne(sub, body))
  )
}

async function sendOne(sub: PushSubscriptionRow, body: string): Promise<void> {
  try {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth }
      },
      body,
      { TTL: 60 }
    )
  } catch (_) {
    // Subscription may be invalid; ignore
  }
}
