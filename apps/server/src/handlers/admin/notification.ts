import type Router from '@koa/router'
import type { Context } from 'koa'
import {
  AdminNotificationCreatePayloadSchema,
  ErrorCode,
} from '@putong-oj/shared'
import notificationService from '../../services/notification.ts'
import userService from '../../services/user.ts'
import {
  createEnvelopedResponse,
  createErrorResponse,
  createZodErrorResponse,
} from '../../utils/index.ts'

export async function sendNotificationBroadcast (ctx: Context) {
  const payload = AdminNotificationCreatePayloadSchema.safeParse(ctx.request.body)
  if (!payload.success) {
    return createZodErrorResponse(ctx, payload.error)
  }

  try {
    await notificationService.sendBroadcastNotification(payload.data)
    ctx.logger.info('Broadcast notification')
    return createEnvelopedResponse(ctx, null)
  } catch (err) {
    ctx.logger.error('Failed to broadcast notification', err)
    return createErrorResponse(ctx, ErrorCode.InternalServerError)
  }
}

export async function sendNotificationUser (ctx: Context) {
  const payload = AdminNotificationCreatePayloadSchema.safeParse(ctx.request.body)
  if (!payload.success) {
    return createZodErrorResponse(ctx, payload.error)
  }
  const username = String(ctx.params.username)
  const user = await userService.getUser(username)
  if (!username || !user) {
    return createErrorResponse(ctx, ErrorCode.NotFound)
  }

  try {
    await notificationService.sendUserNotification(user.id, payload.data)
    ctx.logger.info(`Sent notification to user <${username}>`)
    return createEnvelopedResponse(ctx, null)
  } catch (err) {
    ctx.logger.error(`Failed to send notification to user <${username}>`, err)
    return createErrorResponse(ctx, ErrorCode.InternalServerError)
  }
}

function registerAdminNotificationHandlers (router: Router) {
  router.post('/notifications/broadcast', sendNotificationBroadcast)
  router.post('/notifications/users/:username', sendNotificationUser)
}

export default registerAdminNotificationHandlers
