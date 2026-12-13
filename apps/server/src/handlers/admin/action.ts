import type Router from '@koa/router'
import type { Context } from 'koa'
import { rootRequire } from '../../middlewares/authn.ts'
import { distributeWork } from '../../services/taskQueue.ts'
import { createEnvelopedResponse } from '../../utils/index.ts'

export async function triggerScanUploadsFolder (ctx: Context) {
  await distributeWork('scanUploadsFolder', '')
  ctx.logger.info('Queued scan of uploads folder')
  return createEnvelopedResponse(ctx, null)
}

function registerAdminActionHandlers (router: Router) {
  router.post('/actions/scan-uploads-folder', rootRequire, triggerScanUploadsFolder)
}

export default registerAdminActionHandlers
