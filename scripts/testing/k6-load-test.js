/**
 * HTX-OCOP k6 Load & Stress Testing Script
 *
 * Run against local/staging environment (NEVER public production without approval):
 *   k6 run -e BASE_URL=http://127.0.0.1:8000/api/v1 scripts/testing/k6-load-test.js
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 5 },  // Warm-up
    { duration: '30s', target: 20 }, // Peak cooperative workday concurrency
    { duration: '15s', target: 0 },  // Cool-down
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],     // < 1% error rate
    http_req_duration: ['p(95)<500'],   // 95% of API requests under 500ms
    'http_req_duration{group:::PublicTrace}': ['p(95)<300'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000/api/v1';
const USERNAME = __ENV.K6_USERNAME || 'admin_htx';
const PASSWORD = __ENV.K6_PASSWORD || 'password123';

export function setup() {
  const loginRes = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ username: USERNAME, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }
  );

  check(loginRes, { 'setup login HTTP 200': (r) => r.status === 200 });
  const body = loginRes.json();
  return { token: body?.data?.token || '' };
}

export default function (data) {
  const authHeaders = {
    Authorization: `Bearer ${data.token}`,
    Accept: 'application/json',
  };

  group('PublicTrace', () => {
    const res = http.get(`${BASE_URL}/health`, { headers: { Accept: 'application/json' } });
    check(res, { 'health 200': (r) => r.status === 200 });
  });

  group('CoreOperationalReads', () => {
    const me = http.get(`${BASE_URL}/auth/me`, { headers: authHeaders });
    check(me, { 'auth/me 200': (r) => r.status === 200 });

    const members = http.get(`${BASE_URL}/members?per_page=20`, { headers: authHeaders });
    check(members, { 'members 200': (r) => r.status === 200 });

    const materials = http.get(`${BASE_URL}/materials?per_page=20`, { headers: authHeaders });
    check(materials, { 'materials 200': (r) => r.status === 200 });

    const dossiers = http.get(`${BASE_URL}/ocop/applications?per_page=20`, { headers: authHeaders });
    check(dossiers, { 'ocop dossiers 200': (r) => r.status === 200 });
  });

  sleep(0.5);
}
