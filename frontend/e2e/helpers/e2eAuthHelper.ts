import { APIRequestContext, Page, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const E2E_API_BASE = process.env.PLAYWRIGHT_API_URL || 'http://localhost:8000/api/v1';

interface CachedSession {
  token: string;
  user: any;
  savedAt: number;
}

const CACHE_FILE = path.join(os.tmpdir(), 'htx_ocop_e2e_auth_cache.json');
const CACHE_TTL_MS = 10 * 60 * 1000;

function readCache(): Record<string, CachedSession> {
  try {
    if (!fs.existsSync(CACHE_FILE)) return {};
    return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, CachedSession>): void {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf8');
  } catch {
    // Best-effort cache write
  }
}

export async function getE2EAuth(
  request: APIRequestContext,
  username = 'admin_htx',
  password = 'password123'
): Promise<{ token: string; user: any }> {
  const key = `${E2E_API_BASE}:${username}`;
  const cache = readCache();
  const entry = cache[key];
  if (entry?.token && Date.now() - entry.savedAt < CACHE_TTL_MS) {
    const meRes = await request.get(`${E2E_API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${entry.token}` },
    });
    if (meRes.ok()) {
      return { token: entry.token, user: entry.user };
    }
  }

  let res = await request.post(`${E2E_API_BASE}/auth/login`, {
    data: { username, password },
  });
  if (res.status() === 429) {
    const retryAfter = Number(res.headers()['retry-after'] || 35);
    await new Promise((r) => setTimeout(r, Math.min(retryAfter + 1, 65) * 1000));
    res = await request.post(`${E2E_API_BASE}/auth/login`, {
      data: { username, password },
    });
  }
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const token = body?.data?.token || body?.token;
  const user = body?.data?.user || body?.user;
  expect(token).toBeTruthy();

  cache[key] = { token, user, savedAt: Date.now() };
  writeCache(cache);
  return { token, user };
}

export async function injectE2EAuth(page: Page, auth: { token: string; user: any }): Promise<void> {
  const baseUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
  const apiOrigin = new URL(E2E_API_BASE).origin;
  const targetUrls = Array.from(new Set([baseUrl, apiOrigin]));

  await page.context().addCookies(
    targetUrls.map((url) => ({
      name: 'htx_ocop_auth',
      value: auth.token,
      url,
      httpOnly: true,
      sameSite: 'Lax' as const,
    }))
  );

  await page.addInitScript(({ user }) => {
    localStorage.removeItem('htx_ocop_token');
    localStorage.setItem('htx_ocop_session_active', '1');
    if (user) {
      localStorage.setItem('htx_ocop_user', JSON.stringify(user));
    }
  }, { user: auth.user });
}
