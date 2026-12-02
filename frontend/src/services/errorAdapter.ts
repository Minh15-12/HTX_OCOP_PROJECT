import { ApiErrorResponse } from '@/types/common';
import { tokenStorage } from './tokenStorage';

export interface FormattedError {
  status: number;
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
}

export function parseApiError(error: any): FormattedError {
  if (!error.response) {
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: error?.message || 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng.',
    };
  }

  const { status, data } = error.response;
  const errorData = (data && typeof data === 'object') ? (data as ApiErrorResponse) : undefined;

  // 1. Extract error code
  const code = errorData?.error?.code || (typeof data?.code === 'string' ? data.code : 'UNKNOWN_ERROR');

  // 2. Extract validation field errors (from errors or error.details)
  let fieldErrors: Record<string, string[]> | undefined = undefined;
  if (errorData?.errors && typeof errorData.errors === 'object' && !Array.isArray(errorData.errors)) {
    fieldErrors = errorData.errors;
  } else if (
    errorData?.error?.details &&
    typeof errorData.error.details === 'object' &&
    !Array.isArray(errorData.error.details) &&
    Object.keys(errorData.error.details).length > 0
  ) {
    fieldErrors = errorData.error.details as Record<string, string[]>;
  }

  // 3. Extract validation summary if field errors exist
  let validationSummary: string | undefined = undefined;
  if (fieldErrors && Object.keys(fieldErrors).length > 0) {
    const messages: string[] = [];
    for (const [, errs] of Object.entries(fieldErrors)) {
      if (Array.isArray(errs)) {
        messages.push(...errs.filter(Boolean));
      } else if (typeof errs === 'string') {
        messages.push(errs);
      }
    }
    if (messages.length > 0) {
      validationSummary = messages.slice(0, 2).join('; ');
    }
  }

  // 4. Extract specific server message from ApiResponse or standard Laravel
  const serverMessage =
    (typeof errorData?.error?.message === 'string' && errorData.error.message.trim())
      ? errorData.error.message.trim()
      : (typeof errorData?.message === 'string' && errorData.message.trim())
        ? errorData.message.trim()
        : (typeof data === 'string' && data.trim())
          ? data.trim()
          : undefined;

  // 1. Handle HTTP 401 Unauthorized
  if (status === 401) {
    tokenStorage.clearAll();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/auth/')) {
      window.location.href = '/auth/login?reason=session_expired';
    }
    return {
      status: 401,
      code: 'UNAUTHORIZED',
      message: serverMessage || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  // 2. Handle HTTP 403 Forbidden / Tenant Scoping Violation
  if (status === 403) {
    const isTenantError = code === 'UNAUTHORIZED_TENANT_ACCESS' || code === 'UNAUTHORIZED_ACCESS';
    return {
      status: 403,
      code,
      message: serverMessage || (isTenantError
        ? 'Bạn không có quyền truy cập dữ liệu của Hợp tác xã khác (Tenant Scoping Violation).'
        : 'Bạn không có quyền thực hiện thao tác này.'),
    };
  }

  // Handle HTTP 404 Not Found
  if (status === 404) {
    return {
      status: 404,
      code: code !== 'UNKNOWN_ERROR' ? code : 'NOT_FOUND',
      message: serverMessage || 'Tài nguyên hoặc đường dẫn yêu cầu không tồn tại trong hệ thống.',
    };
  }

  // 3. Handle HTTP 409 Conflict / Concurrency State Invalid / Duplication
  if (status === 409) {
    return {
      status: 409,
      code: code !== 'UNKNOWN_ERROR' ? code : 'CONFLICT',
      message: serverMessage || 'Dữ liệu đã bị trùng lặp hoặc đã bị thay đổi bởi thao tác khác. Vui lòng kiểm tra lại.',
    };
  }

  // 4. Handle HTTP 422 Unprocessable Entity / Validation Errors
  if (status === 422) {
    let finalMessage = validationSummary;
    if (!finalMessage) {
      finalMessage = serverMessage || 'Dữ liệu đầu vào không hợp lệ. Vui lòng kiểm tra lại các trường thông tin.';
    } else if (
      serverMessage &&
      !serverMessage.toLowerCase().includes('không hợp lệ') &&
      !serverMessage.toLowerCase().includes('validation')
    ) {
      finalMessage = `${serverMessage}: ${validationSummary}`;
    }
    return {
      status: 422,
      code: code !== 'UNKNOWN_ERROR' ? code : 'VALIDATION_FAILED',
      message: finalMessage,
      fieldErrors,
    };
  }

  // 5. Handle HTTP 500 Server Errors
  if (status >= 500) {
    return {
      status,
      code: 'INTERNAL_SERVER_ERROR',
      message:
        serverMessage && serverMessage !== 'Server Error' && !serverMessage.includes('SQLSTATE')
          ? serverMessage
          : 'Lỗi hệ thống máy chủ. Vui lòng liên hệ quản trị viên.',
    };
  }

  // Fallback (400 Bad Request, DomainException with 400, etc.)
  return {
    status,
    code,
    message: serverMessage || 'Đã có lỗi xảy ra trong quá trình xử lý.',
    fieldErrors,
  };
}
