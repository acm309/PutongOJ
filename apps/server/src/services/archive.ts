import type { Types } from '@putong-oj/db'
import type { ContestModel, WithId } from '@putong-oj/shared'
import { Readable } from 'node:stream'
import { Problem, Solution, User } from '@putong-oj/db'
import { JudgeStatus, Language, LanguageFileExtensions } from '@putong-oj/shared'
import { TextReader, ZipWriter } from '@zip.js/zip.js'
import { stringify } from 'csv-stringify/sync'

export const SOLUTION_ARCHIVE_MAX = 50_000

const CSV_COLUMNS = [
  'sid', 'uid', 'nick', 'pid', 'problem_title', 'language', 'judge',
  'time_ms', 'memory_kb', 'code_length', 'created_at', 'path',
] as const

export type SolutionArchiveGroupBy = 'problem' | 'user'

type ArchiveNames = {
  problems: Map<string, { pid: number, title: string }>
  users: Map<string, { uid: string, nick: string }>
}

type SolutionMetaRow = {
  sid: number
  problem: Types.ObjectId
  user: Types.ObjectId
  language: number
  judge: number
  time: number
  memory: number
  length: number
  createdAt: Date
}

type SolutionCodeRow = SolutionMetaRow & { code: string }

export type SolutionArchiveOptions = {
  contest: WithId<ContestModel>
  groupBy: SolutionArchiveGroupBy
  onError?: (error: Error) => void
}

async function collectArchiveNames (
  contest: WithId<ContestModel>,
): Promise<ArchiveNames> {
  const [ problems, userIds ] = await Promise.all([
    Problem
      .find({ _id: { $in: contest.problems } })
      .select({ pid: 1, title: 1 })
      .lean(),
    Solution.distinct('user', { contest: contest._id }) as Promise<Types.ObjectId[]>,
  ])
  const users = await User
    .find({ _id: { $in: userIds } })
    .select({ uid: 1, nick: 1 })
    .lean()
  return {
    problems: new Map(problems.map(problem => [ String(problem._id), { pid: problem.pid, title: problem.title } ])),
    users: new Map(users.map(user => [ String(user._id), { uid: user.uid, nick: user.nick } ])),
  }
}

function safeSegment (value: string, fallback: string): string {
  const cleaned = [ ...value ]
    .map(char => (char.charCodeAt(0) < 0x20 || '\\/:*?"<>|'.includes(char) ? '_' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  return cleaned || fallback
}

function enumName (source: Record<string, string | number>, value: number): string {
  for (const [ key, candidate ] of Object.entries(source)) {
    if (candidate === value) {
      return key.toLowerCase()
    }
  }
  return String(value)
}

function buildEntryPath (
  row: Pick<SolutionMetaRow, 'sid' | 'problem' | 'user' | 'language'>,
  names: ArchiveNames,
  groupBy: SolutionArchiveGroupBy,
): string {
  const problem = names.problems.get(String(row.problem))
  const user = names.users.get(String(row.user))
  const pid = problem?.pid ?? 0
  const uid = safeSegment(user?.uid ?? String(row.user), 'unknown')
  const extension = LanguageFileExtensions[row.language as Language] ?? 'txt'
  if (groupBy === 'user') {
    return `${uid}/${pid}-${row.sid}.${extension}`
  }
  const directory = `${pid}-${safeSegment(problem?.title ?? '', 'problem')}`
  return `${directory}/${row.sid}-${uid}.${extension}`
}

function buildCsvRow (
  raw: SolutionMetaRow,
  names: ArchiveNames,
  groupBy: SolutionArchiveGroupBy,
): (string | number)[] {
  const problem = names.problems.get(String(raw.problem))
  const user = names.users.get(String(raw.user))
  return [
    raw.sid,
    user?.uid ?? String(raw.user),
    user?.nick ?? '',
    problem?.pid ?? 0,
    problem?.title ?? '',
    enumName(Language, raw.language),
    enumName(JudgeStatus, raw.judge),
    raw.time,
    raw.memory,
    raw.length,
    raw.createdAt.toISOString(),
    buildEntryPath(raw, names, groupBy),
  ]
}

/**
 * Streams every solution of the contest as a zip archive: source files
 * grouped into directories (by problem or user) plus a solutions.csv
 * holding the metadata of every entry.
 */
export async function createContestSolutionArchive (
  options: SolutionArchiveOptions,
): Promise<Readable> {
  const { contest, groupBy, onError } = options
  const names = await collectArchiveNames(contest)

  const metaCursor = Solution
    .find({ contest: contest._id })
    .sort({ problem: 1, sid: 1 })
    .select({
      _id: 0, sid: 1, problem: 1, user: 1, language: 1, judge: 1,
      time: 1, memory: 1, length: 1, createdAt: 1,
    })
    .lean()
    .cursor()

  const csvRows: (string | number)[][] = []
  for await (const raw of metaCursor as AsyncIterable<SolutionMetaRow>) {
    csvRows.push(buildCsvRow(raw, names, groupBy))
  }

  const solutionsCsv = stringify(csvRows, {
    bom: true,
    columns: [ ...CSV_COLUMNS ],
    header: true,
    record_delimiter: '\r\n',
  })

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
  const zipWriter = new ZipWriter(writable, { bufferedWrite: false, level: 6 })

  // The consumer (Koa) only starts draining the returned stream once the
  // handler has returned, so the producer runs on its own instead of
  // being awaited here.
  void (async () => {
    try {
      await zipWriter.add('solutions.csv', new TextReader(solutionsCsv), {
        lastModDate: new Date(),
      })

      const codeCursor = Solution
        .find({ contest: contest._id })
        .sort({ problem: 1, sid: 1 })
        .select({
          _id: 0, sid: 1, problem: 1, user: 1, language: 1, createdAt: 1, code: 1,
        })
        .lean()
        .cursor()

      for await (const raw of codeCursor as AsyncIterable<SolutionCodeRow>) {
        await zipWriter.add(
          buildEntryPath(raw, names, groupBy),
          new TextReader(raw.code),
          { lastModDate: raw.createdAt },
        )
      }

      await zipWriter.close()
    } catch (error) {
      onError?.(error as Error)
      await zipWriter.close().catch(() => undefined)
      await readable.cancel().catch(() => undefined)
    }
  })()

  return Readable.fromWeb(readable as Parameters<typeof Readable.fromWeb>[0])
}

const archiveService = {
  createContestSolutionArchive,
} as const

export default archiveService
