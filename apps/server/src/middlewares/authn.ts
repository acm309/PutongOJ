import type { UserDocument } from '@putong-oj/db'
import type { Context, Middleware } from 'koa'
import { User } from '@putong-oj/db'
import sessionService from '../services/session.ts'
import { ERR_LOGIN_REQUIRE, ERR_PERM_DENIED } from '../utils/constants.ts'

export async function checkSession (ctx: Context): Promise<UserDocument | undefined> {
  if (ctx.state.authnChecked) {
    return ctx.state.profile
  }
  ctx.state.authnChecked = true

  const { userId, sessionId } = ctx.session
  if (!userId || !sessionId) {
    return
  }

  const sessionInfo = await sessionService.accessSession(userId, sessionId)
  if (!sessionInfo) {
    delete ctx.session.userId
    delete ctx.session.sessionId
    ctx.logger.warn(`Cleared cookies of missing session <${sessionId}>`)
    return
  }

  const user = await User.findById(userId)
  if (!user) {
    await sessionService.revokeSession(userId, sessionId)
    delete ctx.session.userId
    delete ctx.session.sessionId
    ctx.logger.warn(`Revoked session <${sessionId}> of missing user <${userId}>`)
    return
  }
  if (user.isBanned) {
    await sessionService.revokeSession(userId, sessionId)
    delete ctx.session.userId
    delete ctx.session.sessionId
    ctx.logger.warn(`Revoked session <${sessionId}> of banned user <${user.uid}>`)
    return
  }

  if ((user.lastVisitedAt?.getTime() ?? 0) < Date.now() - 5 * 1000) {
    user.lastRequestId = ctx.state.requestId
    user.lastVisitedAt = new Date()
    await user.save()
  }

  ctx.state.profile = user
  ctx.state.sessionId = sessionId
  return user
}

export async function loadProfile (ctx: Context): Promise<UserDocument> {
  const profile = await checkSession(ctx)
  if (!profile) {
    return ctx.throw(...ERR_LOGIN_REQUIRE)
  }
  return profile
}

export const loginRequire: Middleware = async (ctx, next) => {
  await loadProfile(ctx)
  await next()
}

export const adminRequire: Middleware = async (ctx, next) => {
  const profile = await loadProfile(ctx)
  if (!profile.isAdmin) {
    return ctx.throw(...ERR_PERM_DENIED)
  }
  await next()
}

export const rootRequire: Middleware = async (ctx, next) => {
  const profile = await loadProfile(ctx)
  if (!profile.isRoot) {
    return ctx.throw(...ERR_PERM_DENIED)
  }
  await next()
}

const authnMiddleware = {
  checkSession,
  loadProfile,
  loginRequire,
  adminRequire,
  rootRequire,
}

export default authnMiddleware
