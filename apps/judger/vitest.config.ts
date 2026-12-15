import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: [ 'test/**/*.test.{js,ts}' ],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
    coverage: {
      provider: 'v8',
      include: [ 'src/**/*.ts' ],
      exclude: [ '**/*.d.ts' ],
      reporter: [ 'text', 'lcovonly' ],
      reportsDirectory: './coverage',
    },
  },
})
