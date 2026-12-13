import { connectRedis } from '@putong-oj/infra'
import { createLogger } from '../utils/logger.ts'
import config from './index.ts'

const logger = createLogger('server.redis')
const redis = connectRedis({
  url: config.redisURL,
  onConnected: () => logger.info('Redis server is connected'),
  onReconnecting: () => logger.warn('Redis is reconnecting...'),
  onError: err => logger.error({ err }, 'Redis error'),
})

export default redis
