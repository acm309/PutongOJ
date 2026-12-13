import type Router from '@koa/router'
import type { Context } from 'koa'
import {
  AdminTagCreatePayloadSchema,
  AdminTagListQueryResultSchema,
  AdminTagUpdatePayloadSchema,
  ErrorCode,
  ObjectIdStringSchema,
} from '@putong-oj/shared'
import tagService from '../../services/tag.ts'
import {
  createEnvelopedResponse,
  createErrorResponse,
  createZodErrorResponse,
} from '../../utils/index.ts'

export async function findTags (ctx: Context) {
  const tags = await tagService.getTags()
  const result = AdminTagListQueryResultSchema.encode(tags)
  return createEnvelopedResponse(ctx, result)
}

export async function createTag (ctx: Context) {
  const payload = AdminTagCreatePayloadSchema.safeParse(ctx.request.body)
  if (!payload.success) {
    return createZodErrorResponse(ctx, payload.error)
  }

  try {
    const tag = await tagService.createTag(payload.data)
    ctx.logger.info(`Created tag <${tag.id}>`)
    return createEnvelopedResponse(ctx, null)
  } catch (err) {
    ctx.logger.error('Failed to create tag', err)
    return createErrorResponse(ctx, ErrorCode.InternalServerError)
  }
}

export async function updateTag (ctx: Context) {
  const tagId = ObjectIdStringSchema.safeParse(ctx.params.tagId)
  if (!tagId.success) {
    return createErrorResponse(ctx, ErrorCode.BadRequest, 'Invalid tag ID')
  }

  const payload = AdminTagUpdatePayloadSchema.safeParse(ctx.request.body)
  if (!payload.success) {
    return createZodErrorResponse(ctx, payload.error)
  }

  try {
    const success = await tagService.updateTag(tagId.data, payload.data)
    if (!success) {
      return createErrorResponse(ctx, ErrorCode.NotFound)
    }
    ctx.logger.info(`Updated tag <${tagId.data}>`)
    return createEnvelopedResponse(ctx, null)
  } catch (err) {
    ctx.logger.error(`Failed to update tag <${tagId.data}>`, err)
    return createErrorResponse(ctx, ErrorCode.InternalServerError)
  }
}

function registerAdminTagHandlers (router: Router) {
  router.get('/tags', findTags)
  router.post('/tags', createTag)
  router.put('/tags/:tagId', updateTag)
}

export default registerAdminTagHandlers
