import { describe, expect, it } from 'vitest';
import {
  evaluateHasPermission,
  evaluateHasRole,
  SYSTEM_ADMIN_FORBIDDEN_BUSINESS_PERMISSIONS,
} from '../stores/authStore';
import { parseApiError } from '../services/errorAdapter';
import { resolveSafeRedirectPath } from '../features/auth/pages/LoginPage';
import type { User } from '../types/auth';

const makeUser = (overrides: Partial<User>): User => ({
  id: 'u-1',
  username: 'tester',
  full_name: 'Tester',
  email: 'tester@test.local',
  status: 'ACTIVE',
  roles: [],
  permissions: [],
  ...overrides,
});

describe('authStore SoD permission evaluation (H11)', () => {
  it('denies SYSTEM_ADMIN all business approval and OCOP scoring permissions', () => {
    const sysAdmin = makeUser({
      roles: ['SYSTEM_ADMIN'],
      permissions: ['USER.MANAGE', 'ROLE.MANAGE'],
    });

    for (const forbidden of SYSTEM_ADMIN_FORBIDDEN_BUSINESS_PERMISSIONS) {
      expect(evaluateHasPermission(sysAdmin, forbidden)).toBe(false);
    }
    expect(evaluateHasPermission(sysAdmin, 'SYSTEM.SETTINGS.MANAGE')).toBe(true);
    expect(
      evaluateHasPermission(sysAdmin, ['FINANCE.TRANSACTION.APPROVE', 'FINANCE.READ'])
    ).toBe(true);
  });

  it('handles both string and object role shapes cleanly', () => {
    const userObjRoles = makeUser({
      roles: [{ code: 'htx_owner' } as unknown as string],
      permissions: ['MEMBER.READ'],
    });

    expect(evaluateHasRole(userObjRoles, ['HTX_OWNER'])).toBe(true);
    expect(evaluateHasRole(userObjRoles, ['SYSTEM_ADMIN'])).toBe(false);
    expect(evaluateHasPermission(userObjRoles, 'MEMBER.READ')).toBe(true);
    expect(evaluateHasPermission(userObjRoles, 'ROLE.MANAGE')).toBe(false);
  });

  it('returns false when user is null', () => {
    expect(evaluateHasRole(null, ['HTX_OWNER'])).toBe(false);
    expect(evaluateHasPermission(null, 'MEMBER.READ')).toBe(false);
  });
});

describe('errorAdapter parseApiError (H13)', () => {
  it('normalizes network errors with status 0', () => {
    const err = parseApiError({ message: 'Network Error' });
    expect(err.status).toBe(0);
    expect(err.code).toBe('NETWORK_ERROR');
    expect(err.message).toBeTruthy();
  });

  it('masks raw SQLSTATE leaks on 500 server responses', () => {
    const err = parseApiError({
      response: {
        status: 500,
        data: {
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'SQLSTATE[23505]: Unique violation: duplicate key value violates unique constraint',
          },
        },
      },
    });
    expect(err.status).toBe(500);
    expect(err.message).not.toContain('SQLSTATE');
  });

  it('preserves 422 validation fieldErrors from error.details', () => {
    const err = parseApiError({
      response: {
        status: 422,
        data: {
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Dữ liệu không hợp lệ',
            details: {
              display_name: ['Tên hiển thị không hợp lệ'],
            },
          },
        },
      },
    });
    expect(err.status).toBe(422);
    expect(err.code).toBe('VALIDATION_FAILED');
    expect(err.fieldErrors?.display_name).toContain('Tên hiển thị không hợp lệ');
  });
});

describe('resolveSafeRedirectPath', () => {
  it('preserves safe internal routes from query or router state', () => {
    expect(resolveSafeRedirectPath('/reports?tab=ocop', null)).toBe('/reports?tab=ocop');
    expect(resolveSafeRedirectPath(null, { pathname: '/ocop/dossiers', search: '?status=DRAFT' })).toBe(
      '/ocop/dossiers?status=DRAFT'
    );
  });

  it('rejects open redirects and auth loops back to /dashboard', () => {
    expect(resolveSafeRedirectPath('https://evil.example', null)).toBe('/dashboard');
    expect(resolveSafeRedirectPath('//evil.example/phish', null)).toBe('/dashboard');
    expect(resolveSafeRedirectPath('/auth/login', null)).toBe('/dashboard');
    expect(resolveSafeRedirectPath('/login', null)).toBe('/dashboard');
    expect(resolveSafeRedirectPath(null, null)).toBe('/dashboard');
  });
});
