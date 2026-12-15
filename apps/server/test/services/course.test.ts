import type { CourseDocument } from '@putong-oj/db'
import type { CourseEntityEditable } from '@putong-oj/shared'
import { User } from '@putong-oj/db'
import { expect, it } from 'vitest'
import courseService from '../../src/services/course.ts'
import { userSeeds } from '../seeds/user.ts'
import '../../src/config/db.ts'

const testCourse: Pick<CourseEntityEditable, 'name' | 'description' | 'encrypt'> = {
  name: 'C Programming',
  description: 'A course about C programming',
  encrypt: 1,
}
const testUser = userSeeds.ScourseCstu as { uid: string }
const adminUser = userSeeds.admin as { uid: string }
const testContext = {
  course: undefined as CourseDocument | undefined,
}

const { courseRoleNone, courseRoleEntire } = courseService
const courseRoleBasic = Object.freeze({
  ...courseRoleNone,
  basic: true,
})

it('findCourses', async () => {
  const result = await courseService.findCourses({
    page: 1,
    pageSize: 1,
  })

  expect(result).toBeTruthy()
  expect(result.docs.length).toBe(1)
  expect(result.pages > 1).toBe(true)
  expect(Object.keys(result.docs[0]).sort()).toEqual([ 'id', 'name', 'description', 'encrypt' ].sort())
  expect(typeof result.docs[0].id).toBe('string')
  expect(typeof result.docs[0].name).toBe('string')
  expect(typeof result.docs[0].description).toBe('string')
  expect(typeof result.docs[0].encrypt).toBe('number')
})

it('findCourses (keyword)', async () => {
  const result = await courseService.findCourses({
    page: 1,
    pageSize: 10,
    keyword: 'java',
  })

  expect(result).toBeTruthy()
  expect(result.docs.length > 0).toBe(true)
  expect(result.docs.every(course => course.name.toLowerCase().includes('java'))).toBe(true)
})

it('createCourse (name too short)', async () => {
  const course = { ...testCourse, name: 'CP' }
  await expect(courseService.createCourse(course)).rejects.toThrow()
})

it('createCourse (name too long)', async () => {
  const course = { ...testCourse, name: 'C'.repeat(31) }
  await expect(courseService.createCourse(course)).rejects.toThrow()
})

it('createCourse (description too long)', async () => {
  const course = { ...testCourse, description: 'A'.repeat(101) }
  await expect(courseService.createCourse(course)).rejects.toThrow()
})

it('createCourse (serial)', async () => {
  const course = await courseService.createCourse(testCourse)

  expect(course).toBeTruthy()
  expect(typeof course.id).toBe('string')
  expect(course.name).toBe(testCourse.name)
  expect(course.description).toBe(testCourse.description)
  expect(course.encrypt).toBe(testCourse.encrypt)

  testContext.course = course
})

it('getCourse (non-existent course)', async () => {
  const course = await courseService.getCourse('000000000000000000000000')
  expect(course).toBe(null)
})

it('getCourse (serial)', async () => {
  const courseId = testContext.course?.id
  if (!courseId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const course = await courseService.getCourse(courseId)

  expect(course).toBeTruthy()
  expect(course?.id).toBe(courseId)
  expect(course?.name).toBe(testCourse.name)
  expect(course?.description).toBe(testCourse.description)
  expect(course?.encrypt).toBe(testCourse.encrypt)
  expect(course?.isPublic).toBe(true)
  expect(course?.isPrivate).toBe(false)
})

it('updateCourse (non-existent course)', async () => {
  const result = await courseService.updateCourse('000000000000000000000000', {})
  expect(result).toBe(null)
})

it('updateCourse (serial)', async () => {
  const courseId = testContext.course?.id
  if (!courseId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const updatedCourse = await courseService.updateCourse(
    courseId,
    {
      name: 'Advanced C Programming',
      description: 'An advanced course about C programming',
    })

  expect(updatedCourse).toBeTruthy()
  expect(updatedCourse?.id).toBe(courseId)
  expect(updatedCourse?.name).toBe('Advanced C Programming')
  expect(updatedCourse?.description).toBe('An advanced course about C programming')
})

it('findCourses (sort by updatedAt desc)', async () => {
  const courseId = testContext.course?.id
  if (!courseId) {
    return expect.fail('Previous test did not create a course successfully')
  }

  const result = await courseService.findCourses({
    page: 1,
    pageSize: 10,
  })

  expect(result).toBeTruthy()
  expect(result.docs[0]?.id).toBe(courseId)
})

it('updateCourseMember (serial)', async () => {
  const courseObjectId = testContext.course?._id
  const user = await User.findOne({ uid: testUser.uid })
  if (!user) {
    return expect.fail('Test user does not exist')
  }
  const testUserObjectId = user._id
  if (!courseObjectId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const result = await courseService.updateCourseMember(
    courseObjectId,
    testUserObjectId,
    courseRoleEntire,
  )

  expect(result).toBe(true)
})

it('getCourseMember (non-existent user)', async () => {
  const courseObjectId = testContext.course?._id
  if (!courseObjectId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const result = await courseService.getCourseMember(
    courseObjectId,
    'ScourseNonExist',
  )

  expect(result).toBe(null)
})

it('getCourseMember (serial)', async () => {
  const courseObjectId = testContext.course?._id
  if (!courseObjectId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const result = await courseService.getCourseMember(
    courseObjectId,
    testUser.uid as string,
  )
  if (!result) {
    return expect.fail('Failed to retrieve course member')
  }

  expect(result).toBeTruthy()
  expect(result.user.uid).toBe(testUser.uid)
  expect(result.role).toEqual(courseRoleEntire)
})

it('getCourseMember (non-member user)', async () => {
  const courseObjectId = testContext.course?._id
  if (!courseObjectId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const result = await courseService.getCourseMember(
    courseObjectId,
    adminUser.uid,
  )
  if (!result) {
    return expect.fail('Failed to retrieve course member for admin user')
  }

  expect(result).toBeTruthy()
  expect(result.user.uid).toBe(adminUser.uid)
  expect(result.role).toEqual(courseRoleNone)
})

it('findCourseMembers (serial)', async () => {
  const courseId = testContext.course?._id
  if (!courseId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const members = await courseService.findCourseMembers(courseId, {
    page: 1,
    pageSize: 1,
  })

  expect(members).toBeTruthy()
  expect(members.limit).toBe(1)
  expect(members.page).toBe(1)
  expect(members.pages).toBe(1)
  expect(members.total).toBe(1)
  expect(members.docs.length).toBe(1)
  expect(members.docs[0].user.uid).toBe(testUser.uid)
  expect(members.docs[0].role).toEqual(courseRoleEntire)
  expect(typeof members.docs[0].createdAt).toBe('number')
  expect(typeof members.docs[0].updatedAt).toBe('number')
})

it('removeCourseMember (non-existent user)', async () => {
  const courseObjectId = testContext.course?._id
  if (!courseObjectId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const result = await courseService.removeCourseMember(
    courseObjectId,
    'ScourseNonExist',
  )

  expect(result).toBe(false)
})

it('getUserRole (entire)', async () => {
  const user = await User.findOne({ uid: testUser.uid })
  if (!user) {
    return expect.fail('Test user does not exist')
  }
  if (!testContext.course) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const role = await courseService.getUserRole(user, testContext.course)

  expect(role).toEqual(courseRoleEntire)
})

it('removeCourseMember (serial)', async () => {
  const courseObjectId = testContext.course?._id
  if (!courseObjectId) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const result = await courseService.removeCourseMember(
    courseObjectId,
    testUser.uid,
  )

  expect(result).toBe(true)
})

it('getUserRole (basic)', async () => {
  const user = await User.findOne({ uid: testUser.uid })
  if (!user) {
    return expect.fail('Test user does not exist')
  }
  if (!testContext.course) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const role = await courseService.getUserRole(user, testContext.course)

  expect(role).toEqual(courseRoleBasic)
})

it('getUserRole (admin has entire)', async () => {
  const user = await User.findOne({ uid: adminUser.uid })
  if (!user) {
    return expect.fail('Admin user does not exist')
  }
  if (!testContext.course) {
    return expect.fail('Previous test did not create a course successfully')
  }
  const role = await courseService.getUserRole(user, testContext.course)

  expect(role).toEqual(courseRoleEntire)
})
