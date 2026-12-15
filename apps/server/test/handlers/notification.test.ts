import type { NotificationMessage } from '@putong-oj/shared'
import type { AddressInfo } from 'node:net'
import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { NOTIFICATION_CHANNEL, NotificationBroadcastDispatchSchema, NotificationDispatchType, NotificationMessageType } from '@putong-oj/shared'
import { afterAll, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import app from '../../src/app.ts'
import redis from '../../src/config/redis.ts'
import notificationService, { runNotificationHeartbeat } from '../../src/services/notification.ts'
import sessionService from '../../src/services/session.ts'

const server = app.listen()
const port = (server.address() as AddressInfo).port

notificationService.startNotificationGateway(server)

function streamUrl (token: string): string {
  return `ws://127.0.0.1:${port}/ws?token=${token}`
}

function nextMessage (socket: WebSocket): Promise<NotificationMessage> {
  return new Promise((resolve, reject) => {
    socket.once('message', data => resolve(JSON.parse(data.toString()) as NotificationMessage))
    socket.once('error', reject)
  })
}

function closedWith (socket: WebSocket): Promise<number> {
  return new Promise((resolve) => {
    socket.once('close', code => resolve(code))
  })
}

function uniqueObjectId (): string {
  return randomUUID().replace(/-/g, '').slice(0, 24)
}

function issueToken (userId: string): Promise<string> {
  return notificationService.createNotificationToken(userId, randomUUID())
}

afterAll(async () => {
  await notificationService.stopNotificationGateway()
  server.close()
})

it('rejects a stream connection without a valid token', async () => {
  const socket = new WebSocket(streamUrl('not-a-token'))
  expect(await closedWith(socket)).toBe(1008)
})

it('delivers a user notification to the authenticated user', async () => {
  const userId = uniqueObjectId()
  const token = await issueToken(userId)
  const socket = new WebSocket(streamUrl(token))

  expect(await nextMessage(socket)).toEqual({
    type: NotificationMessageType.Connect,
    data: { userId, message: 'Ciallo!' },
  })

  const received = nextMessage(socket)
  await redis.publish(NOTIFICATION_CHANNEL, JSON.stringify({
    type: NotificationDispatchType.User,
    userId,
    message: {
      type: NotificationMessageType.Notification,
      data: { title: 'Hello', content: 'World', severity: 'info', life: 1000 },
    },
  }))

  expect(await received).toEqual({
    type: NotificationMessageType.Notification,
    data: { title: 'Hello', content: 'World', severity: 'info', life: 1000 },
  })
  socket.close()
})

it('broadcasts a notification to every connection', async () => {
  const firstSocket = new WebSocket(streamUrl(await issueToken(uniqueObjectId())))
  const secondSocket = new WebSocket(streamUrl(await issueToken(uniqueObjectId())))
  await Promise.all([ nextMessage(firstSocket), nextMessage(secondSocket) ])

  const firstReceived = nextMessage(firstSocket)
  const secondReceived = nextMessage(secondSocket)
  await redis.publish(NOTIFICATION_CHANNEL, JSON.stringify({
    type: NotificationDispatchType.Broadcast,
    message: {
      type: NotificationMessageType.Notification,
      data: { title: 'Maintenance', content: 'Soon', severity: 'warn', life: null },
    },
  }))

  const expected: NotificationMessage = {
    type: NotificationMessageType.Notification,
    data: { title: 'Maintenance', content: 'Soon', severity: 'warn', life: null },
  }
  expect(await firstReceived).toEqual(expected)
  expect(await secondReceived).toEqual(expected)
  firstSocket.close()
  secondSocket.close()
})

it('rejects a malformed notification dispatch', () => {
  const result = NotificationBroadcastDispatchSchema.safeParse({
    type: NotificationDispatchType.Broadcast,
    message: { type: NotificationMessageType.Notification, data: { title: 'missing fields' } },
  })
  expect(result.success).toBe(false)
})

it('consumes a token atomically across concurrent attempts', async () => {
  const connection = { userId: uniqueObjectId(), sessionId: randomUUID() }
  const token = await notificationService.createNotificationToken(connection.userId, connection.sessionId)
  const results = await Promise.all([
    notificationService.consumeNotificationToken(token),
    notificationService.consumeNotificationToken(token),
  ])

  expect(results.filter(result => result !== null)).toEqual([ connection ])
  expect(results.filter(result => result === null).length).toBe(1)
})

it('closes a stream that sends application data', async () => {
  const socket = new WebSocket(streamUrl(await issueToken(uniqueObjectId())))
  await nextMessage(socket)

  socket.send('unexpected')
  expect(await closedWith(socket)).toBe(1003)
})

it('closes a stream that sends a frame over the payload limit', async () => {
  const socket = new WebSocket(streamUrl(await issueToken(uniqueObjectId())))
  await nextMessage(socket)

  socket.send(Buffer.alloc(4096))
  expect(await closedWith(socket)).toBe(1009)
})

it('consumes the one-time token after a successful connection', async () => {
  const token = await issueToken(uniqueObjectId())
  const firstSocket = new WebSocket(streamUrl(token))
  await nextMessage(firstSocket)

  const secondSocket = new WebSocket(streamUrl(token))
  expect(await closedWith(secondSocket)).toBe(1008)
  firstSocket.close()
})

it('closes a stream whose session is no longer valid', async () => {
  const userId = uniqueObjectId()
  const sessionId = await sessionService.createSession(userId, '127.0.0.1', 'ava')
  const token = await notificationService.createNotificationToken(userId, sessionId)
  const socket = new WebSocket(streamUrl(token))
  await nextMessage(socket)

  await sessionService.revokeSession(userId, sessionId)
  const closed = closedWith(socket)
  await runNotificationHeartbeat()
  expect(await closed).toBe(1000)
})

it('keeps a stream whose session is still valid', async () => {
  const userId = uniqueObjectId()
  const sessionId = await sessionService.createSession(userId, '127.0.0.1', 'ava')
  const token = await notificationService.createNotificationToken(userId, sessionId)
  const socket = new WebSocket(streamUrl(token))
  await nextMessage(socket)

  await runNotificationHeartbeat()
  expect(socket.readyState).toBe(WebSocket.OPEN)
  socket.close()
})
