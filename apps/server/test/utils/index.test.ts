import { expect, it } from 'vitest'
import { isIpInWhitelist } from '../../src/utils/index.ts'

// ─── isIpInWhitelist ──────────────────────────────────────────────────────────

it('isIpInWhitelist: empty whitelist returns false', () => {
  expect(isIpInWhitelist('192.168.1.1', [])).toBe(false)
})

it('isIpInWhitelist: exact IPv4 match via /32 CIDR', () => {
  expect(isIpInWhitelist('192.168.1.1', [ { cidr: '192.168.1.1/32' } ])).toBe(true)
})

it('isIpInWhitelist: IPv4 inside a /24 subnet', () => {
  expect(isIpInWhitelist('10.0.0.99', [ { cidr: '10.0.0.0/24' } ])).toBe(true)
})

it('isIpInWhitelist: IPv4 outside a /24 subnet', () => {
  expect(isIpInWhitelist('10.0.1.1', [ { cidr: '10.0.0.0/24' } ])).toBe(false)
})

it('isIpInWhitelist: IPv4 loopback in multiple entries', () => {
  expect(isIpInWhitelist('127.0.0.1', [
    { cidr: '10.0.0.0/8' },
    { cidr: '127.0.0.0/8' },
  ])).toBe(true)
})

it('isIpInWhitelist: exact IPv6 match via /128 CIDR', () => {
  expect(isIpInWhitelist('::1', [ { cidr: '::1/128' } ])).toBe(true)
})

it('isIpInWhitelist: IPv6 inside a /48 subnet', () => {
  expect(isIpInWhitelist('2001:db8::1', [ { cidr: '2001:db8::/48' } ])).toBe(true)
})

it('isIpInWhitelist: IPv6 outside a subnet', () => {
  expect(isIpInWhitelist('2001:db9::1', [ { cidr: '2001:db8::/48' } ])).toBe(false)
})

it('isIpInWhitelist: address-only CIDR (no slash) treated as /32 or /128', () => {
  expect(isIpInWhitelist('172.16.0.1', [ { cidr: '172.16.0.1' } ])).toBe(true)
  expect(isIpInWhitelist('172.16.0.2', [ { cidr: '172.16.0.1' } ])).toBe(false)
})

it('isIpInWhitelist: malformed CIDR entry is skipped gracefully', () => {
  // The bad entry should be skipped; only the valid one is used
  expect(isIpInWhitelist('1.2.3.4', [
    { cidr: 'not-a-cidr' },
    { cidr: '1.2.3.4/32' },
  ])).toBe(true)
  // When only the malformed entry is present the result is false
  expect(isIpInWhitelist('1.2.3.4', [ { cidr: 'not-a-cidr' } ])).toBe(false)
})

it('isIpInWhitelist: IPv4 0.0.0.0/0 matches everything', () => {
  expect(isIpInWhitelist('8.8.8.8', [ { cidr: '0.0.0.0/0' } ])).toBe(true)
  expect(isIpInWhitelist('192.168.100.200', [ { cidr: '0.0.0.0/0' } ])).toBe(true)
})
