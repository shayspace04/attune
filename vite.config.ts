import { execSync } from 'node:child_process'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { handleExtractContextHttp } from './api/extract-context.ts'

function resolveCommitSha(): string {
  const vercelSha = process.env.VERCEL_GIT_COMMIT_SHA?.trim()
  if (vercelSha) return vercelSha.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString('utf8')
      .trim()
  } catch {
    return 'local'
  }
}

function localApiMiddlewarePlugin(): Plugin {
  return {
    name: 'attune-local-api-middleware',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      server.middlewares.use('/api/extract-context', (req, res, next) => {
        if (req.url && req.url !== '/' && req.url !== '') {
          next();
          return;
        }

        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', async () => {
          try {
            const rawText = Buffer.concat(chunks).toString('utf8');
            const parsedBody = rawText ? JSON.parse(rawText) : undefined;
            const { statusCode, payload } = await handleExtractContextHttp(
              req.method,
              parsedBody,
              {
                LLM_API_KEY: env.LLM_API_KEY || process.env.LLM_API_KEY,
                LLM_BASE_URL: env.LLM_BASE_URL || process.env.LLM_BASE_URL,
                LLM_MODEL: env.LLM_MODEL || process.env.LLM_MODEL,
                LIVE_AI_ENABLED: env.LIVE_AI_ENABLED || process.env.LIVE_AI_ENABLED,
                UPSTASH_REDIS_REST_URL:
                  env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_URL,
                UPSTASH_REDIS_REST_TOKEN:
                  env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
                ALLOW_UNSHARED_PUBLIC_LIVE_AI:
                  env.ALLOW_UNSHARED_PUBLIC_LIVE_AI || process.env.ALLOW_UNSHARED_PUBLIC_LIVE_AI,
              },
              req.socket?.remoteAddress ?? 'vite-dev-client',
            );
            res.statusCode = statusCode;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(payload));
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
          }
        });
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_COMMIT__: JSON.stringify(resolveCommitSha()),
  },
  plugins: [react(), tailwindcss(), localApiMiddlewarePlugin()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    exclude: ['tests/e2e/**'],
  },
})
