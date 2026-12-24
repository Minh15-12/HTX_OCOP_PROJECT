import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['src/__tests__/**/*.test.{ts,tsx}'],
      exclude: ['e2e/**', 'node_modules/**'],
      environment: 'node',
      coverage: {
        provider: 'v8',
        reporter: ['text', 'text-summary', 'json-summary', 'html'],
        reportsDirectory: './coverage',
        include: [
          'src/services/tokenStorage.ts',
          'src/services/errorAdapter.ts',
          'src/utils/formatters.ts',
          'src/features/ocop/utils/**/*.ts',
        ],
        exclude: ['src/**/*.d.ts', 'src/__tests__/**'],
        thresholds: {
          lines: 70,
          branches: 75,
          functions: 75,
        },
      },
    },
  })
);
