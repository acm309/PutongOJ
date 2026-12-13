import { z } from 'zod'
import { LogLevel } from '@/consts/index.js'
import { isoDatetimeToDate } from '../../codec.js'
import { PaginatedSchema, PaginationSchema } from '../utils.js'

export const AdminLogListQuerySchema = z.object({
  page: PaginationSchema.shape.page,
  pageSize: PaginationSchema.shape.pageSize.default(30),
  level: z.enum(LogLevel).optional(),
  actor: z.string().max(30).optional(),
  message: z.string().max(200).optional(),
  clientIp: z.string().max(64).optional(),
  sessionId: z.string().max(128).optional(),
  requestId: z.string().max(128).optional(),
})

export type AdminLogListQuery = z.infer<typeof AdminLogListQuerySchema>

export const AdminLogListQueryResultSchema = PaginatedSchema(z.object({
  at: isoDatetimeToDate,
  level: z.enum(LogLevel),
  actor: z.object({ uid: z.string() }).nullish(),
  message: z.string(),
  clientIp: z.string().nullish(),
  sessionId: z.string().nullish(),
  requestId: z.string().nullish(),
}))

export type AdminLogListQueryResult = z.input<typeof AdminLogListQueryResultSchema>
