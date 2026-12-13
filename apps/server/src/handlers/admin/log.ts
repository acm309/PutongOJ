import type Router from '@koa/router'
import type { Context } from 'koa'
import {
  AdminLogListQueryResultSchema,
  AdminLogListQuerySchema,
} from '@putong-oj/shared'
import logService from '../../services/log.ts'
import { createEnvelopedResponse, createZodErrorResponse } from '../../utils/index.ts'

export async function findLogs (ctx: Context) {
  const query = AdminLogListQuerySchema.safeParse(ctx.request.query)
  if (!query.success) {
    return createZodErrorResponse(ctx, query.error)
  }

  const result = await logService.findLogs(query.data)
  return createEnvelopedResponse(ctx, AdminLogListQueryResultSchema.encode(result))
}

function registerAdminLogHandlers (router: Router) {
  router.get('/logs', findLogs)
}

export default registerAdminLogHandlers
