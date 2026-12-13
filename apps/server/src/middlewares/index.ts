import type { Context, Next } from 'koa'
import type { Types } from 'mongoose'
import path from 'node:path'
import { ErrorCode, ErrorCodeValues, LogLevel } from '@putong-oj/shared'
import send from 'koa-send'
import config from '../config/index.ts'
import logService from '../services/log.ts'
import { createErrorResponse } from '../utils/index.ts'
import { createLogger } from '../utils/logger.ts'
import authnMiddleware from './authn.ts'

const logger = createLogger('server.log')

export type LogOptions = {
  actor?: Types.ObjectId
  sessionId?: string
  persist?: boolean
}

export async function parseClientIp (ctx: Context, next: () => Promise<any>) {
  const { reverseProxy } = config
  const remoteIp = ctx.socket.remoteAddress || ctx.ip

  let clientIp = remoteIp
  if (reverseProxy.trust) {
    const forwardedFor = ctx.get(reverseProxy.ipHeader)
    if (forwardedFor) {
      const [ forwardedIp ] = forwardedFor.split(',')
      clientIp = forwardedIp.trim() || remoteIp
    }
  }

  ctx.state.clientIp = clientIp
  await next()
}

export async function setupLog (ctx: Context, next: Next) {
  const getTraceInfo = () => {
    const { requestId, clientIp, sessionId, profile } = ctx.state
    return { requestId, clientIp, sessionId, actor: profile?._id }
  }

  const record = (level: LogLevel, message: string, options?: LogOptions, error?: unknown) => {
    const trace = getTraceInfo()
    const actor = options?.actor ?? trace.actor
    const sessionId = options?.sessionId ?? trace.sessionId

    logger[level]({
      ...trace,
      actor,
      sessionId,
      ...(error !== undefined ? { err: error } : {}),
    }, message)

    if (options?.persist === false) {
      return
    }

    const payload = {
      at: new Date(),
      level,
      actor,
      message,
      clientIp: trace.clientIp,
      sessionId,
      requestId: trace.requestId,
    }
    if (error !== undefined) {
      const reason = (error instanceof Error ? error.message : String(error))
        .replace(/\s+/g, ' ')
        .trim()
      if (reason) {
        payload.message = `${message}: ${reason.slice(0, 200)}`
      }
    }

    logService.enqueue(payload)
  }

  ctx.logger = {
    info (message: string, options?: LogOptions) {
      record(LogLevel.Info, message, options)
    },
    warn (message: string, options?: LogOptions) {
      record(LogLevel.Warn, message, options)
    },
    error (message: string, error?: unknown, options?: LogOptions) {
      record(LogLevel.Error, message, options, error)
    },
  }
  await next()
}

export async function setupRequestContext (ctx: Context, next: Next) {
  ctx.state.requestId = ctx.get('X-Request-ID') || 'unknown'
  await authnMiddleware.checkSession(ctx)
  await next()
}

export async function errorHandler (ctx: Context, next: Next) {
  try {
    await next()
  } catch (err: any) {
    const errorCode = ErrorCodeValues.includes(err.status)
      ? (err.status as ErrorCode)
      : ErrorCode.InternalServerError
    const message: string | undefined = err.expose ? err.message : undefined

    if (errorCode >= ErrorCode.InternalServerError) {
      ctx.logger.error('Failed to handle request', err)
    } else {
      ctx.logger.warn(`Rejected request with HTTP ${errorCode}: ${err.message}`, { persist: false })
    }

    createErrorResponse(ctx, errorCode, message)
  }
}

export async function spaFallback (ctx: Context, next: Next) {
  await next()
  if (ctx.status === 404) {
    return send(ctx, 'index.html', {
      root: path.join(import.meta.dirname, '../../public'),
    })
  }
}
