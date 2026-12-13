import type { LogEvent } from '@putong-oj/db'
import type { AdminLogListQuery } from '@putong-oj/shared'
import type { QueryFilter } from 'mongoose'
import { Log } from '@putong-oj/db'
import escapeRegExp from 'lodash/escapeRegExp.js'
import { createLogger } from '../utils/logger.ts'
import userService from './user.ts'

const logger = createLogger('server.log.writer')

const FLUSH_INTERVAL_MS = 1000
const FLUSH_THRESHOLD = 10

class LogService {
  private buffer: LogEvent[] = []
  private timer: NodeJS.Timeout | null = null
  private pending: Promise<void> = Promise.resolve()

  enqueue (event: LogEvent) {
    this.buffer.push(event)
    if (this.buffer.length >= FLUSH_THRESHOLD) {
      this.flush()
      return
    }
    if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = null
        this.flush()
      }, FLUSH_INTERVAL_MS)
      this.timer.unref()
    }
  }

  flush () {
    const events = this.buffer.splice(0)
    if (events.length === 0) {
      return this.pending
    }
    this.pending = this.pending.then(async () => {
      try {
        const inserted = await Log.insertMany(events, { ordered: false })
        if (inserted.length < events.length) {
          logger.warn(
            { attempted: events.length, inserted: inserted.length },
            'Failed to persist part of log batch, failed events remain in stdout log only',
          )
        }
      } catch (err) {
        logger.error(
          { err, count: events.length },
          'Failed to persist log batch, events remain in stdout log only',
        )
      }
    })
    return this.pending
  }

  async stop () {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    await this.flush()
  }

  async findLogs (opt: AdminLogListQuery) {
    const { page, pageSize, level, actor, message, clientIp, sessionId, requestId } = opt

    const filter: QueryFilter<LogEvent> = {}
    if (actor) {
      const user = await userService.getUser(actor)
      if (!user) {
        return { docs: [], limit: pageSize, page, pages: 0, total: 0 }
      }
      filter.actor = user._id
    }
    if (level) {
      filter.level = level
    }
    if (message) {
      filter.message = { $regex: escapeRegExp(message), $options: 'i' }
    }
    if (clientIp) {
      filter.clientIp = clientIp
    }
    if (sessionId) {
      filter.sessionId = sessionId
    }
    if (requestId) {
      filter.requestId = requestId
    }

    const [ docs, total ] = await Promise.all([
      Log.find(filter)
        .populate<{ actor: { uid: string } | null }>('actor', 'uid')
        .sort({ at: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Log.countDocuments(filter),
    ])

    return {
      docs,
      limit: pageSize,
      page,
      pages: Math.ceil(total / pageSize),
      total,
    }
  }
}

export default new LogService()
