import { execFileSync } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'

const packageRoot = path.resolve(import.meta.dirname, '..')

function run (script: string): void {
  execFileSync(process.execPath, [ path.join(packageRoot, 'test', script) ], {
    cwd: packageRoot,
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'inherit',
  })
}

export function setup (): void {
  run('seed.ts')
}

export function teardown (): void {
  run('cleanup.ts')
}
