import { expect, it } from 'vitest'
import redis from '../../src/config/redis.ts'
import cryptoService from '../../src/services/crypto.ts'

it('encryptData (empty string)', async () => {
  await expect(cryptoService.encryptData('')).rejects.toThrow('Encryption failed: Input data is empty')
})

it('revokeServerKeyPair', async () => {
  await cryptoService.revokeServerKeyPair()
  const value = await redis.get(cryptoService.REDIS_KEY)
  expect(value).toBe(null)
})

it('decryptData (server key not generated)', async () => {
  const fakeEncryptedData = 'fakeEncryptedData'
  await expect(cryptoService.decryptData(fakeEncryptedData)).rejects.toThrow('Decryption failed: Server key pair not found')
})

it('getServerPublicKey', async () => {
  const publicKey = await cryptoService.getServerPublicKey()
  const value = await redis.get(cryptoService.REDIS_KEY)
  const keyPairInRedis = value ? JSON.parse(value) : null

  expect(typeof publicKey).toBe('string')
  expect(keyPairInRedis).toBeTruthy()
  expect(publicKey).toBe(keyPairInRedis.publicKey)
})

it('encryptData and decryptData', async () => {
  const testData = 'This is a test string for encryption'
  const encryptedData = await cryptoService.encryptData(testData)
  expect(typeof encryptedData).toBe('string')
  expect(encryptedData).not.toBe(testData)
  const decryptedData = await cryptoService.decryptData(encryptedData)
  expect(decryptedData).toBe(testData)
})

it('decryptData (invalid data)', async () => {
  const invalidData = 'invalidBase64String$$$'
  await expect(cryptoService.decryptData(invalidData)).rejects.toThrow('Decryption failed: Invalid input data')
})
