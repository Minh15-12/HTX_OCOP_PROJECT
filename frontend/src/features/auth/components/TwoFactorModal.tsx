import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert, Copy, Check, Loader2, KeyRound, Lock } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { authService, TwoFactorSetupData, TwoFactorStatus } from '@/services/authService';
import { useAuthStore } from '@/stores/authStore';
import { QrCodeSvg } from '@/features/agriculture/components/QrCodeSvg';

interface TwoFactorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TwoFactorModal: React.FC<TwoFactorModalProps> = ({ isOpen, onClose }) => {
  const { user, updateUser } = useAuthStore();
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [setupData, setSetupData] = useState<TwoFactorSetupData | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [disableRecoveryCode, setDisableRecoveryCode] = useState('');
  const [useRecoveryToDisable, setUseRecoveryToDisable] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setSetupData(null);
    setRecoveryCodes(null);
    setCurrentPassword('');
    setTotpCode('');
    setDisableRecoveryCode('');
    setUseRecoveryToDisable(false);

    authService
      .getTwoFactorStatus()
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch((err: any) => {
        if (active) setErrorMessage(err?.message || 'Không thể tải trạng thái bảo mật 2FA.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStartSetup = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const data = await authService.setupTwoFactor();
      setSetupData(data);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Không thể khởi tạo mã bí mật 2FA.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!currentPassword.trim() || totpCode.trim().length !== 6) {
      setErrorMessage('Vui lòng nhập mật khẩu hiện tại và mã 6 chữ số từ ứng dụng Authenticator.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authService.confirmTwoFactor({
        current_password: currentPassword,
        code: totpCode.trim(),
      });
      setRecoveryCodes(res.recovery_codes);
      setSetupData(null);
      setCurrentPassword('');
      setTotpCode('');
      setStatus((prev) => ({
        enabled: true,
        enabled_at: res.enabled_at,
        recovery_codes_remaining: res.recovery_codes.length,
        recommended_for_role: prev?.recommended_for_role ?? false,
        issuer: prev?.issuer ?? 'HTX-OCOP',
      }));
      if (user) {
        updateUser({ ...user, two_factor_enabled: true });
      }
      setSuccessMessage('Đã bật xác thực 2 lớp (2FA) thành công! Hãy lưu các mã khôi phục bên dưới.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Xác nhận 2FA thất bại. Kiểm tra lại mật khẩu hoặc mã 6 số.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!currentPassword.trim()) {
      setErrorMessage('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (!useRecoveryToDisable && totpCode.trim().length !== 6) {
      setErrorMessage('Vui lòng nhập mã 6 chữ số từ ứng dụng Authenticator.');
      return;
    }
    if (useRecoveryToDisable && !disableRecoveryCode.trim()) {
      setErrorMessage('Vui lòng nhập mã khôi phục 1 lần.');
      return;
    }

    setIsSubmitting(true);
    try {
      await authService.disableTwoFactor({
        current_password: currentPassword,
        totp_code: useRecoveryToDisable ? undefined : totpCode.trim(),
        recovery_code: useRecoveryToDisable ? disableRecoveryCode.trim() : undefined,
      });
      setCurrentPassword('');
      setTotpCode('');
      setDisableRecoveryCode('');
      setRecoveryCodes(null);
      setStatus((prev) => ({
        enabled: false,
        enabled_at: null,
        recovery_codes_remaining: 0,
        recommended_for_role: prev?.recommended_for_role ?? false,
        issuer: prev?.issuer ?? 'HTX-OCOP',
      }));
      if (user) {
        updateUser({ ...user, two_factor_enabled: false });
      }
      setSuccessMessage('Đã tắt xác thực 2 lớp (2FA) cho tài khoản.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Không thể tắt 2FA. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopySecret = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      // Ignore clipboard API failure
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Bảo Mật Xác Thực 2 Lớp (2FA - TOTP)" size="md">
      <div className="space-y-4 text-xs text-slate-700">
        {isLoading && (
          <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang tải trạng thái bảo mật...</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span className="break-words">{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span className="break-words">{successMessage}</span>
          </div>
        )}

        {!isLoading && status && (
          <>
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-bold text-slate-900">
                  Trạng thái hiện tại:{' '}
                  <span className={status.enabled ? 'text-emerald-700' : 'text-amber-700'}>
                    {status.enabled ? 'Đang bật (An toàn cao)' : 'Chưa kích hoạt'}
                  </span>
                </p>
                {status.enabled ? (
                  <p className="text-[11px] text-slate-500">
                    Số mã khôi phục dự phòng còn lại: <strong>{status.recovery_codes_remaining}</strong>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    {status.recommended_for_role
                      ? 'Khuyến nghị bắt buộc cho vai trò quản trị / chủ nhiệm / kế toán theo OWASP ASVS V2.8.'
                      : 'Bảo vệ tài khoản bằng mã 6 chữ số (Google Authenticator / Microsoft Authenticator).'}
                  </p>
                )}
              </div>
              {status.enabled ? (
                <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
              ) : (
                <ShieldAlert className="w-7 h-7 text-amber-500 shrink-0" />
              )}
            </div>

            {/* One-time recovery codes shown immediately after enabling */}
            {recoveryCodes && recoveryCodes.length > 0 && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-amber-900">Mã khôi phục dự phòng (chỉ hiển thị 1 lần):</p>
                  <button
                    type="button"
                    onClick={() => handleCopySecret(recoveryCodes.join('\n'))}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-amber-300 rounded-md text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSecret ? 'Đã chép' : 'Sao chép'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[12px] font-bold text-slate-800">
                  {recoveryCodes.map((code) => (
                    <div key={code} className="px-2.5 py-1.5 bg-white border border-amber-200 rounded text-center">
                      {code}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Case 1: Not enabled & not yet initialized */}
            {!status.enabled && !setupData && (
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleStartSetup}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>Bắt đầu thiết lập 2FA</span>
                </button>
              </div>
            )}

            {/* Case 2: QR code & confirmation form */}
            {!status.enabled && setupData && (
              <form onSubmit={handleConfirmSetup} className="space-y-3 border-t border-slate-200 pt-3">
                <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-white border border-slate-200 rounded-xl">
                  <div className="p-2 bg-white border border-slate-200 rounded-lg shrink-0">
                    <QrCodeSvg value={setupData.otpauth_uri} size={140} />
                  </div>
                  <div className="space-y-2 min-w-0 flex-1">
                    <p className="font-semibold text-slate-800">
                      Bước 1: Quét mã QR bằng Google Authenticator hoặc nhập thủ công khóa bí mật:
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="px-2.5 py-1.5 bg-slate-100 rounded border border-slate-200 font-mono text-[11px] font-bold break-all">
                        {setupData.secret}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopySecret(setupData.secret)}
                        className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer shrink-0"
                        title="Sao chép khóa bí mật"
                      >
                        {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mật khẩu hiện tại *</label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        placeholder="Nhập mật khẩu"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mã 6 chữ số (TOTP) *</label>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        placeholder="123456"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSetupData(null)}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Xác nhận & Kích hoạt 2FA</span>
                  </button>
                </div>
              </form>
            )}

            {/* Case 3: Enabled -> Disable form */}
            {status.enabled && (
              <form onSubmit={handleDisable} className="space-y-3 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-800">Tắt xác thực 2 lớp (yêu cầu xác minh)</p>
                  <button
                    type="button"
                    onClick={() => setUseRecoveryToDisable((prev) => !prev)}
                    className="text-[11px] font-semibold text-cop-600 hover:underline cursor-pointer"
                  >
                    {useRecoveryToDisable ? 'Dùng mã 6 số TOTP' : 'Dùng mã khôi phục'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mật khẩu hiện tại *</label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
                      placeholder="Nhập mật khẩu"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {useRecoveryToDisable ? 'Mã khôi phục 1 lần *' : 'Mã 6 chữ số (TOTP) *'}
                    </label>
                    {useRecoveryToDisable ? (
                      <input
                        type="text"
                        value={disableRecoveryCode}
                        onChange={(e) => setDisableRecoveryCode(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
                        placeholder="XXXX-XXXX"
                        required
                      />
                    ) : (
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-rose-500"
                        placeholder="123456"
                        required
                      />
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Tắt 2FA</span>
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};
