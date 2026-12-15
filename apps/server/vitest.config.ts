import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: [ 'test/**/*.test.{js,ts}' ],
    globalSetup: [ './test/global-setup.ts' ],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: [ 'src/**/*.ts' ],
      exclude: [ '**/*.d.ts' ],
      reporter: [ 'text', 'lcovonly' ],
      reportsDirectory: './coverage',
    },
  },
})
