export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    pagination?: PaginationMeta;
    timestamp?: string;
  };
}

export interface ApiErrorResponse {
  success: false;
  message?: string;
  error?: {
    code: string;
    message?: string;
    details?: any;
    trace_id?: string;
    timestamp?: string;
  };
  errors?: Record<string, string[]>;
}

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export type StatusVariant = 'DRAFT' | 'SUBMITTED' | 'IN_PROGRESS' | 'COMPLETED' | 'APPROVED' | 'REJECTED' | 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'PENDING' | 'CANCELLED';
