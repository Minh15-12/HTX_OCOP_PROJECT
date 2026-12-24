// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { TwoFactorModal } from '@/features/auth/components/TwoFactorModal';

const { postMock, getTwoFactorStatusMock, setupTwoFactorMock, confirmTwoFactorMock, showToastMock } = vi.hoisted(
  () => ({
    postMock: vi.fn(),
    getTwoFactorStatusMock: vi.fn(),
    setupTwoFactorMock: vi.fn(),
    confirmTwoFactorMock: vi.fn(),
    showToastMock: vi.fn(),
  })
);

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    post: postMock,
    get: vi.fn(),
  },
}));

vi.mock('@/services/authService', () => ({
  authService: {
    getTwoFactorStatus: getTwoFactorStatusMock,
    setupTwoFactor: setupTwoFactorMock,
    confirmTwoFactor: confirmTwoFactorMock,
    disableTwoFactor: vi.fn(),
  },
}));

vi.mock('@/components/ui/ToastNotification', () => ({
  useToast: () => ({ showToast: showToastMock }),
}));

vi.mock('@/features/agriculture/components/QrCodeSvg', () => ({
  QrCodeSvg: ({ value }: { value: string }) => <div data-testid="mock-qr-svg">{value}</div>,
}));

describe('React Component / DOM Tests: LoginPage & TwoFactorModal (Standard #4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('LoginPage renders session_expired banner, validates empty input, and reveals 2FA OTP / recovery step', async () => {
    postMock.mockResolvedValueOnce({
      data: { requires_2fa: true, token: null, user: null },
    });

    render(
      <MemoryRouter initialEntries={['/auth/login?reason=session_expired']}>
        <LoginPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Phiên làm việc của bạn đã hết hạn/i)).toBeInTheDocument();

    // Empty submit triggers truthful client-side validation error
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập ngay/i }));
    expect(screen.getByText(/Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu/i)).toBeInTheDocument();

    // Fill credentials -> API responds requires_2fa = true -> OTP step appears
    fireEvent.change(screen.getByPlaceholderText('admin_htx hoặc user@htx.vn'), {
      target: { value: 'admin_htx' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập ngay/i }));

    await waitFor(() => {
      expect(screen.getByText('Xác thực 2 lớp (2FA)')).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText('123456')).toBeInTheDocument();

    // Toggle to one-time recovery code mode
    fireEvent.click(screen.getByRole('button', { name: /Dùng mã khôi phục/i }));
    expect(screen.getByPlaceholderText('XXXX-XXXX')).toBeInTheDocument();
  });

  it('TwoFactorModal handles Loading, Setup QR, Confirm Recovery Codes, and API Error states truthfully', async () => {
    getTwoFactorStatusMock.mockResolvedValueOnce({
      enabled: false,
      enabled_at: null,
      recovery_codes_remaining: 0,
      recommended_for_role: true,
      issuer: 'HTX-OCOP',
    });
    setupTwoFactorMock.mockResolvedValueOnce({
      secret: 'JBSWY3DPEHPK3PXP',
      otpauth_uri: 'otpauth://totp/HTX-OCOP:admin@htx.vn?secret=JBSWY3DPEHPK3PXP',
      issuer: 'HTX-OCOP',
      account: 'admin@htx.vn',
      digits: 6,
      period: 30,
    });
    confirmTwoFactorMock.mockResolvedValueOnce({
      enabled: true,
      enabled_at: '2026-12-24T15:00:00Z',
      recovery_codes: ['AAAA-1111', 'BBBB-2222'],
    });

    render(<TwoFactorModal isOpen={true} onClose={vi.fn()} />);

    // Loading state renders initially before promise resolves
    expect(screen.getByText(/Đang tải trạng thái bảo mật/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Chưa kích hoạt/i)).toBeInTheDocument();
    });

    // Click Start Setup -> displays QR & secret
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu thiết lập 2FA/i }));
    await waitFor(() => {
      expect(screen.getByTestId('mock-qr-svg')).toHaveTextContent('otpauth://totp/');
      expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    });

    // Confirm with password + 6-digit code -> displays one-time recovery codes
    fireEvent.change(screen.getByPlaceholderText('Nhập mật khẩu'), { target: { value: 'Secret123!' } });
    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận & Kích hoạt 2FA/i }));

    await waitFor(() => {
      expect(screen.getByText('AAAA-1111')).toBeInTheDocument();
      expect(screen.getByText('BBBB-2222')).toBeInTheDocument();
    });
  });

  it('TwoFactorModal displays truthful error banner when backend fails (no silent mock)', async () => {
    getTwoFactorStatusMock.mockRejectedValueOnce({ message: 'Máy chủ tạm thời quá tải (503)' });

    render(<TwoFactorModal isOpen={true} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Máy chủ tạm thời quá tải \(503\)/i)).toBeInTheDocument();
    });
  });
});
