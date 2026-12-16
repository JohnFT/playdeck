import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: '@bla/adventure-config/questions', replacement: r('./packages/adventure-config/src/questions.ts') },
      { find: '@bla/adventure-config', replacement: r('./packages/adventure-config/src/index.ts') },
      { find: '@bla/game-models', replacement: r('./packages/game-models/src/index.ts') },
      { find: '@bla/game-rules', replacement: r('./packages/game-rules/src/index.ts') },
      { find: '@bla/contracts', replacement: r('./packages/contracts/src/index.ts') },
    ],
  },
  test: { include: ['packages/**/*.spec.ts', 'apps/web/src/app/game-engine/**/*.spec.ts', 'apps/web/src/app/features/mini-games/**/*.engine.spec.ts'] },
});
