import type { UserDocument } from '@putong-oj/db'
import { User } from '@putong-oj/db'
import { beforeAll, expect, it } from 'vitest'
import authnMiddleware from '../../src/middlewares/authn.ts'
import sessionService from '../../src/services/session.ts'
import { ERR_LOGIN_REQUIRE, ERR_PERM_DENIED } from '../../src/utils/constants.ts'
import { userSeeds } from '../seeds/user.ts'
import '../../src/config/db.ts'

const noopLog = { info () {}, warn () {}, error () {} }
const nonExistUserId = '000000000000000000000000'

// Resolved in beforeAll, populated with real Mongo _id strings
const testUsers: Record<string, { _id: string, user: UserDocument }> = {} as any

beforeAll(async () => {
  for (const key of [ 'MauthnBanned', 'MauthnNormal', 'MauthnAdmin', 'MauthnRoot' ] as const) {
    const user = await User.findOne({ uid: userSeeds[key].uid })
    if (!user) { throw new Error(`Seed user ${key} not found`) }
    testUsers[key] = { _id: user._id.toString(), user }
  }
})

const parseError = (code: number, message: string): string => {
  return `Error ${code}: ${message}`
}

const throwError = (code: number, message: string) => {
  throw new Error(parseError(code, message))
}

// ─── checkSession ──────────────────────────────────────────────────────────

it('checkSession (no session)', async () => {
  const ctx = { state: {}, session: {}, logger: noopLog } as any

  const result = await authnMiddleware.checkSession(ctx)
  expect(result).toBe(undefined)
  expect(ctx.state.profile).toBe(undefined)
})

it('checkSession (already checked)', async () => {
  const fakeProfile = { uid: 'already' } as any
  const ctx = {
    state: { authnChecked: true, profile: fakeProfile },
    logger: noopLog,
  } as any

  const result = await authnMiddleware.checkSession(ctx)
  expect(result).toBe(fakeProfile)
  expect(ctx.state.authnChecked).toBe(true)
})

it('checkSession (session not in Redis)', async () => {
  const { _id } = testUsers.MauthnNormal
  const ctx = {
    state: {},
    session: { userId: _id, sessionId: 'nonexistent_session_id' },
    logger: noopLog,
  } as any

  const result = await authnMiddleware.checkSession(ctx)
  expect(result).toBe(undefined)
  expect(ctx.state.profile).toBe(undefined)
  expect(ctx.session.userId).toBe(undefined)
  expect(ctx.session.sessionId).toBe(undefined)
})

it('checkSession (non-existent user)', async () => {
  // Create a session for a userId that doesn't exist in MongoDB
  const sessionId = await sessionService.createSession(nonExistUserId, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: nonExistUserId, sessionId },
    logger: noopLog,
  } as any

  const result = await authnMiddleware.checkSession(ctx)
  expect(result).toBe(undefined)
  expect(ctx.state.profile).toBe(undefined)
  expect(ctx.session.userId).toBe(undefined)
  expect(ctx.session.sessionId).toBe(undefined)
})

it('checkSession (banned user)', async () => {
  const { _id } = testUsers.MauthnBanned
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    logger: noopLog,
  } as any

  const result = await authnMiddleware.checkSession(ctx)
  expect(result).toBe(undefined)
  expect(ctx.state.profile).toBe(undefined)
  expect(ctx.session.userId).toBe(undefined)
  expect(ctx.session.sessionId).toBe(undefined)
})

it('checkSession (normal user)', async () => {
  const { _id } = testUsers.MauthnNormal
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    logger: noopLog,
  } as any

  const result = await authnMiddleware.checkSession(ctx)
  expect(result).toBeTruthy()
  expect(result?.uid).toBe(userSeeds.MauthnNormal.uid)
  expect(ctx.state.profile?.uid).toBe(userSeeds.MauthnNormal.uid)
  expect(ctx.state.sessionId).toBe(sessionId)
})

// ─── loginRequire ──────────────────────────────────────────────────────────

it('loginRequire (no session)', async () => {
  const ctx = { state: {}, session: {}, throw: throwError, logger: noopLog } as any

  await expect(authnMiddleware.loginRequire(ctx, async () => { })).rejects.toThrow(parseError(...ERR_LOGIN_REQUIRE))
})

it('loginRequire (banned user)', async () => {
  const { _id } = testUsers.MauthnBanned
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    throw: throwError,
    logger: noopLog,
  } as any

  await expect(authnMiddleware.loginRequire(ctx, async () => { })).rejects.toThrow(parseError(...ERR_LOGIN_REQUIRE))
})

it('loginRequire (valid user)', async () => {
  const { _id } = testUsers.MauthnNormal
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    logger: noopLog,
  } as any

  let nextCalled = false
  await authnMiddleware.loginRequire(ctx, async () => { nextCalled = true })
  expect(nextCalled).toBe(true)
})

// ─── adminRequire ──────────────────────────────────────────────────────────

it('adminRequire (no session)', async () => {
  const ctx = { state: {}, session: {}, throw: throwError, logger: noopLog } as any

  await expect(async () => authnMiddleware.adminRequire(ctx, async () => { })).rejects.toThrow(parseError(...ERR_LOGIN_REQUIRE))
})

it('adminRequire (normal user)', async () => {
  const { _id } = testUsers.MauthnNormal
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    throw: throwError,
    logger: noopLog,
  } as any

  await expect(async () => authnMiddleware.adminRequire(ctx, async () => { })).rejects.toThrow(parseError(...ERR_PERM_DENIED))
})

it('adminRequire (admin user)', async () => {
  const { _id } = testUsers.MauthnAdmin
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    logger: noopLog,
  } as any

  let nextCalled = false
  await authnMiddleware.adminRequire(ctx, async () => { nextCalled = true })
  expect(nextCalled).toBe(true)
})

it('adminRequire (root user)', async () => {
  const { _id } = testUsers.MauthnRoot
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    logger: noopLog,
  } as any

  let nextCalled = false
  await authnMiddleware.adminRequire(ctx, async () => { nextCalled = true })
  expect(nextCalled).toBe(true)
})

// ─── rootRequire ───────────────────────────────────────────────────────────

it('rootRequire (no session)', async () => {
  const ctx = { state: {}, session: {}, throw: throwError, logger: noopLog } as any

  await expect(async () => authnMiddleware.rootRequire(ctx, async () => { })).rejects.toThrow(parseError(...ERR_LOGIN_REQUIRE))
})

it('rootRequire (normal user)', async () => {
  const { _id } = testUsers.MauthnNormal
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    throw: throwError,
    logger: noopLog,
  } as any

  await expect(async () => authnMiddleware.rootRequire(ctx, async () => { })).rejects.toThrow(parseError(...ERR_PERM_DENIED))
})

it('rootRequire (admin user)', async () => {
  const { _id } = testUsers.MauthnAdmin
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    throw: throwError,
    logger: noopLog,
  } as any

  await expect(async () => authnMiddleware.rootRequire(ctx, async () => { })).rejects.toThrow(parseError(...ERR_PERM_DENIED))
})

it('rootRequire (root user)', async () => {
  const { _id } = testUsers.MauthnRoot
  const sessionId = await sessionService.createSession(_id, '127.0.0.1', 'test')
  const ctx = {
    state: {},
    session: { userId: _id, sessionId },
    logger: noopLog,
  } as any

  let nextCalled = false
  await authnMiddleware.rootRequire(ctx, async () => { nextCalled = true })
  expect(nextCalled).toBe(true)
})
