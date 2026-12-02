import { apiClient } from './apiClient';
import { tokenStorage } from './tokenStorage';

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
  new_password_confirmation: string;
}

export interface ResetPasswordPayload {
  email: string;
  token: string;
  password: string;
  password_confirmation: string;
}

export const authService = {
  async changePassword(payload: ChangePasswordPayload): Promise<boolean> {
    await apiClient.post('/auth/change-password', payload);
    return true;
  },

  async forgotPassword(identifier: string): Promise<{ message: string; delivery_mode?: string }> {
    const res: any = await apiClient.post('/auth/forgot-password', { identifier });
    return {
      message:
        res?.message ||
        'Nếu thông tin tài khoản hợp lệ tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi hoặc chuyển tới Quản trị viên HTX.',
      delivery_mode: res?.data?.delivery_mode || 'AUTO',
    };
  },

  async resetPassword(payload: ResetPasswordPayload): Promise<{ message: string }> {
    const res: any = await apiClient.post('/auth/reset-password', payload);
    return {
      message: res?.message || 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.',
    };
  },

  async getMe(): Promise<any> {
    const res: any = await apiClient.get('/auth/me');
    return res.data?.data || res.data || res;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      tokenStorage.clearAll();
    }
  },
};
