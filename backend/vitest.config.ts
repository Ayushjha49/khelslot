import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Tests get .env.test (separate database), never your dev .env.
    env: parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>,
    setupFiles: ['src/test/setup.ts'],
    // All test files share one database and wipe it between tests, so run files one at a time.
    fileParallelism: false,
  },
});
