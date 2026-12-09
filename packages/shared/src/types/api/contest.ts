import { z } from 'zod'
import { JudgeStatus, Language, ParticipationStatus } from '@/consts/index.js'
import { stringToInt } from '../codec.js'
import { ContestModelSchema, ContestParticipationModelSchema } from '../model/contest.js'
import { GroupModelSchema } from '../model/group.js'
import { ProblemModelSchema } from '../model/problem.js'
import { SolutionModelSchema } from '../model/solution.js'
import { UserModelSchema } from '../model/user.js'
import { ContestRanklistSchema } from '../service/contest.js'
import { ObjectIdStringSchema } from '../utils.js'
import { PaginatedSchema, PaginationSchema, SortOptionSchema } from './utils.js'

export const ContestListQuerySchema = z.object({
  page: PaginationSchema.shape.page,
  pageSize: PaginationSchema.shape.pageSize.default(30),
  sort: SortOptionSchema.shape.sort,
  sortBy: z.enum([ 'createdAt', 'startsAt', 'endsAt' ]).default('createdAt'),
  title: z.string().max(30).optional(),
})

export type ContestListQuery = z.infer<typeof ContestListQuerySchema>

export const CourseContestListQuerySchema = ContestListQuerySchema

export type CourseContestListQuery = z.infer<typeof CourseContestListQuerySchema>

export const ContestListQueryResultSchema = PaginatedSchema(z.object({
  contestId: ContestModelSchema.shape.contestId,
  title: ContestModelSchema.shape.title,
  startsAt: ContestModelSchema.shape.startsAt,
  endsAt: ContestModelSchema.shape.endsAt,
  isPublic: ContestModelSchema.shape.isPublic,
  isHidden: ContestModelSchema.shape.isHidden.optional(),
}))

export type ContestListQueryResult = z.input<typeof ContestListQueryResultSchema>

export const ContestParticipationQueryResultSchema = z.object({
  isJury: z.boolean(),
  participation: z.enum(ParticipationStatus),
  canParticipate: z.boolean(),
  canParticipateByPassword: z.boolean(),
  isIpBlocked: z.boolean(),
  hasStarted: z.boolean(),
  hasEnded: z.boolean(),
})

export type ContestParticipationQueryResult = z.input<typeof ContestParticipationQueryResultSchema>

export const ContestParticipatePayloadSchema = z.object({
  password: z.string().optional(),
})

export type ContestParticipatePayload = z.infer<typeof ContestParticipatePayloadSchema>

const ContestParticipationManageableStatusSchema = z.union([
  z.literal(ParticipationStatus.Approved),
  z.literal(ParticipationStatus.Suspended),
  z.literal(ParticipationStatus.EarlyExit),
])

export type ContestParticipationManageableStatus = z.infer<typeof ContestParticipationManageableStatusSchema>

export const ContestParticipantListQuerySchema = z.object({
  page: PaginationSchema.shape.page,
  pageSize: PaginationSchema.shape.pageSize.default(30),
  sort: SortOptionSchema.shape.sort,
  sortBy: z.enum([ 'createdAt', 'updatedAt', 'status' ]).default('updatedAt'),
  user: z.string().max(30).optional(),
  status: stringToInt.pipe(ContestParticipationManageableStatusSchema).optional(),
})

export type ContestParticipantListQuery = z.infer<typeof ContestParticipantListQuerySchema>

export const ContestParticipantListQueryResultSchema = PaginatedSchema(z.object({
  username: UserModelSchema.shape.uid,
  nickname: UserModelSchema.shape.nick,
  status: z.enum(ParticipationStatus),
  createdAt: ContestParticipationModelSchema.shape.createdAt,
  updatedAt: ContestParticipationModelSchema.shape.updatedAt,
}))

export type ContestParticipantListQueryResult = z.input<typeof ContestParticipantListQueryResultSchema>

export const ContestParticipantUpdatePayloadSchema = z.object({
  status: ContestParticipationManageableStatusSchema,
})

export type ContestParticipantUpdatePayload = z.infer<typeof ContestParticipantUpdatePayloadSchema>

export const ContestDetailQueryResultSchema = z.object({
  contestId: ContestModelSchema.shape.contestId,
  title: ContestModelSchema.shape.title,
  startsAt: ContestModelSchema.shape.startsAt,
  endsAt: ContestModelSchema.shape.endsAt,
  isPublic: ContestModelSchema.shape.isPublic,
  isHidden: ContestModelSchema.shape.isHidden,
  isJury: z.boolean(),
  allowedLanguages: ContestModelSchema.shape.allowedLanguages,
  allowEarlyExit: ContestModelSchema.shape.allowEarlyExit,
  problems: z.array(z.object({
    index: z.number().positive(),
    problemId: ProblemModelSchema.shape.pid,
    title: ProblemModelSchema.shape.title,
    submit: z.number().nonnegative(),
    solve: z.number().nonnegative(),
    isAttempted: z.boolean(),
    isSolved: z.boolean(),
  })),
  labelingStyle: ContestModelSchema.shape.labelingStyle,
  course: z.object({
    id: ObjectIdStringSchema,
    name: z.string(),
  }).nullable(),
})

export type ContestDetailQueryResult = z.input<typeof ContestDetailQueryResultSchema>

export const ContestCreatePayloadSchema = z.object({
  title: ContestModelSchema.shape.title,
  startsAt: ContestModelSchema.shape.startsAt,
  endsAt: ContestModelSchema.shape.endsAt,
  isHidden: ContestModelSchema.shape.isHidden,
  isPublic: ContestModelSchema.shape.isPublic,
  course: ObjectIdStringSchema.nullable().optional(),
})

export type ContestCreatePayload = z.infer<typeof ContestCreatePayloadSchema>

export const ContestConfigQueryResultSchema = z.object({
  contestId: ContestModelSchema.shape.contestId,
  title: ContestModelSchema.shape.title,
  startsAt: ContestModelSchema.shape.startsAt,
  endsAt: ContestModelSchema.shape.endsAt,
  scoreboardFrozenAt: ContestModelSchema.shape.scoreboardFrozenAt,
  scoreboardUnfrozenAt: ContestModelSchema.shape.scoreboardUnfrozenAt,
  isHidden: ContestModelSchema.shape.isHidden,
  isLocked: ContestModelSchema.shape.isLocked,
  isPublic: ContestModelSchema.shape.isPublic,
  allowEarlyExit: ContestModelSchema.shape.allowEarlyExit,
  password: ContestModelSchema.shape.password,
  allowedUsers: z.array(z.object({
    username: UserModelSchema.shape.uid,
    nickname: UserModelSchema.shape.nick,
  })),
  allowedGroups: z.array(z.object({
    id: GroupModelSchema.shape.id,
    name: GroupModelSchema.shape.title,
  })),
  ipWhitelist: ContestModelSchema.shape.ipWhitelist,
  ipWhitelistEnabled: ContestModelSchema.shape.ipWhitelistEnabled,
  problems: z.array(z.object({
    problemId: ProblemModelSchema.shape.pid,
    title: ProblemModelSchema.shape.title,
  })),
  allowedLanguages: ContestModelSchema.shape.allowedLanguages,
  labelingStyle: ContestModelSchema.shape.labelingStyle,
  course: z.object({
    id: ObjectIdStringSchema,
    name: z.string(),
  }).nullable(),
})

export type ContestConfigQueryResult = z.input<typeof ContestConfigQueryResultSchema>

export const ContestConfigEditPayloadSchema = z.object({
  title: ContestModelSchema.shape.title,
  startsAt: ContestModelSchema.shape.startsAt,
  endsAt: ContestModelSchema.shape.endsAt,
  scoreboardFrozenAt: ContestModelSchema.shape.scoreboardFrozenAt,
  scoreboardUnfrozenAt: ContestModelSchema.shape.scoreboardUnfrozenAt,
  isHidden: ContestModelSchema.shape.isHidden,
  isLocked: ContestModelSchema.shape.isLocked,
  isPublic: ContestModelSchema.shape.isPublic,
  allowEarlyExit: ContestModelSchema.shape.allowEarlyExit,
  password: ContestModelSchema.shape.password,
  allowedUsers: z.array(UserModelSchema.shape.uid),
  allowedGroups: z.array(ObjectIdStringSchema),
  ipWhitelist: ContestModelSchema.shape.ipWhitelist,
  ipWhitelistEnabled: ContestModelSchema.shape.ipWhitelistEnabled,
  problems: z.array(ProblemModelSchema.shape.pid),
  allowedLanguages: ContestModelSchema.shape.allowedLanguages,
  labelingStyle: ContestModelSchema.shape.labelingStyle,
  course: ObjectIdStringSchema.nullable(),
}).partial()

export type ContestConfigEditPayload = z.infer<typeof ContestConfigEditPayloadSchema>

export const ContestSolutionListQuerySchema = z.object({
  page: PaginationSchema.shape.page,
  pageSize: PaginationSchema.shape.pageSize.default(30),
  sort: SortOptionSchema.shape.sort,
  sortBy: z.enum([ 'createdAt', 'time', 'memory' ]).default('createdAt'),
  user: z.string().max(30).optional(),
  problem: stringToInt.pipe(z.int().nonnegative()).optional(),
  judge: stringToInt.pipe(z.enum(JudgeStatus)).optional(),
  language: stringToInt.pipe(z.enum(Language)).optional(),
})

export type ContestSolutionListQuery = z.infer<typeof ContestSolutionListQuerySchema>

export const ContestSolutionListQueryResultSchema = PaginatedSchema(z.object({
  sid: SolutionModelSchema.shape.sid,
  problem: z.object({
    pid: ProblemModelSchema.shape.pid,
  }),
  user: z.object({
    uid: UserModelSchema.shape.uid,
  }),
  language: SolutionModelSchema.shape.language,
  judge: SolutionModelSchema.shape.judge,
  time: SolutionModelSchema.shape.time,
  memory: SolutionModelSchema.shape.memory,
  similarity: SolutionModelSchema.shape.similarity,
  createdAt: SolutionModelSchema.shape.createdAt,
}))

export type ContestSolutionListQueryResult = z.input<typeof ContestSolutionListQueryResultSchema>

export const ContestSolutionListExportQuerySchema = z.object({
  sort: SortOptionSchema.shape.sort,
  sortBy: z.enum([ 'createdAt', 'time', 'memory' ]).default('createdAt'),
  user: z.string().max(30).optional(),
  problem: stringToInt.pipe(z.int().nonnegative()).optional(),
  judge: stringToInt.pipe(z.enum(JudgeStatus)).optional(),
  language: stringToInt.pipe(z.enum(Language)).optional(),
})

export type ContestSolutionListExportQuery = z.infer<typeof ContestSolutionListExportQuerySchema>

export const ContestSolutionListExportQueryResultSchema = z.array(z.object({
  sid: SolutionModelSchema.shape.sid,
  pid: ProblemModelSchema.shape.pid,
  uid: UserModelSchema.shape.uid,
  language: SolutionModelSchema.shape.language,
  judge: SolutionModelSchema.shape.judge,
  time: SolutionModelSchema.shape.time,
  memory: SolutionModelSchema.shape.memory,
  similarity: SolutionModelSchema.shape.similarity,
  createdAt: SolutionModelSchema.shape.createdAt,
}))

export type ContestSolutionListExportQueryResult = z.input<typeof ContestSolutionListExportQueryResultSchema>

export const ContestSolutionArchiveQuerySchema = z.object({
  groupBy: z.enum([ 'problem', 'user' ]).default('problem'),
})

export type ContestSolutionArchiveQuery = z.infer<typeof ContestSolutionArchiveQuerySchema>

export const ContestRanklistQueryResultSchema = ContestRanklistSchema

export type ContestRanklistQueryResult = z.input<typeof ContestRanklistQueryResultSchema>
