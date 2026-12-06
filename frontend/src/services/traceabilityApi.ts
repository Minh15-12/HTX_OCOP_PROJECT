import axios from 'axios';
import type { PublicTraceabilityData } from '@/types/agriculture';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

const publicApiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    Accept: 'application/json',
  },
  timeout: 15000,
});

/**
 * Fetch Public Traceability data without requiring authentication
 * and without triggering private auth 401 redirects.
 */
export async function fetchPublicTraceability(lotId: string): Promise<PublicTraceabilityData> {
  const cleanLotId = lotId?.trim();
  if (!cleanLotId) {
    const emptyError: any = new Error('Mã lô truy xuất không hợp lệ hoặc để trống');
    emptyError.status = 404;
    emptyError.code = 'LOT_NOT_FOUND';
    throw emptyError;
  }

  try {
    const response = await publicApiClient.get<{ success?: boolean; data?: PublicTraceabilityData }>(
      `/public/trace/${encodeURIComponent(cleanLotId)}`
    );
    const payload = response.data?.data ?? (response.data as unknown as PublicTraceabilityData);
    if (!payload || !payload.lot_code) {
      const notFoundError: any = new Error(`Không tìm thấy mã lô truy xuất [${cleanLotId}] trong hệ thống`);
      notFoundError.status = 404;
      notFoundError.code = 'LOT_NOT_FOUND';
      throw notFoundError;
    }
    return payload;
  } catch (err: any) {
    const status = err?.response?.status ?? err?.status ?? 500;
    const message =
      err?.response?.data?.message ||
      err?.message ||
      `Không tìm thấy mã lô truy xuất [${cleanLotId}] trong hệ thống`;
    const wrappedError: any = new Error(message);
    wrappedError.status = status;
    wrappedError.code = err?.response?.data?.code || (status === 404 ? 'LOT_NOT_FOUND' : 'TRACEABILITY_ERROR');
    throw wrappedError;
  }
}
