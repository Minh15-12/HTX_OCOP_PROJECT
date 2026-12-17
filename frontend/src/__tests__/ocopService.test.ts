import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { getMock, postMock, patchMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  patchMock: vi.fn(),
}));

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    get: getMock,
    post: postMock,
    patch: patchMock,
  },
}));

import { ocopServiceFull as ocopService } from '@/services/ocopService';

describe('ocopService binary export & unwrapped response handling', () => {
  let createObjectUrlMock: ReturnType<typeof vi.fn>;
  let revokeObjectUrlMock: ReturnType<typeof vi.fn>;
  let clickedDownloads: string[];

  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    patchMock.mockReset();
    clickedDownloads = [];

    createObjectUrlMock = vi.fn().mockReturnValue('blob:mock-ocop-url');
    revokeObjectUrlMock = vi.fn();

    vi.stubGlobal('window', {
      URL: {
        createObjectURL: createObjectUrlMock,
        revokeObjectURL: revokeObjectUrlMock,
      },
    });

    vi.stubGlobal('document', {
      createElement: vi.fn().mockImplementation(() => {
        const el: Record<string, any> = {
          href: '',
          download: '',
          click: () => clickedDownloads.push(el.download),
          remove: vi.fn(),
        };
        return el;
      }),
      body: {
        appendChild: vi.fn(),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('handles unwrapped Blob directly from apiClient interceptor without 9-byte undefined corruption', async () => {
    const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
    const serverBlob = new Blob([pdfBytes], { type: 'application/pdf' });
    getMock.mockResolvedValueOnce(serverBlob);

    await ocopService.exportDossierDocument('12345678-aaaa-bbbb-cccc-111111111111', 'FORM_01', 'pdf');

    expect(getMock).toHaveBeenCalledWith(
      '/ocop/applications/12345678-aaaa-bbbb-cccc-111111111111/documents/export',
      expect.objectContaining({
        params: { type: 'FORM_01', format: 'pdf' },
        responseType: 'blob',
      })
    );
    expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    const passedBlob = createObjectUrlMock.mock.calls[0][0] as Blob;
    expect(passedBlob).toBe(serverBlob);
    expect(passedBlob.size).toBeGreaterThan(20);
    expect(clickedDownloads).toEqual(['OCOP_FORM_01_12345678.pdf']);
    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:mock-ocop-url');
  });

  it('supports FULL_BUNDLE zip download and handles nested { data: Blob } shape safely', async () => {
    const zipHeader = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x00, 0x00, 0xaa, 0xbb]);
    const zipBlob = new Blob([zipHeader], { type: 'application/zip' });
    getMock.mockResolvedValueOnce({ data: zipBlob });

    await ocopService.exportDossierDocument('abcdef01-2222-3333-4444-555555555555', 'FULL_BUNDLE', 'zip');

    const passedBlob = createObjectUrlMock.mock.calls[0][0] as Blob;
    expect(passedBlob.size).toBe(12);
    expect(clickedDownloads).toEqual(['OCOP_FULL_BUNDLE_abcdef01.zip']);
  });

  it('correctly unwraps getScoreSuggestions, saveSelfAssessment, and updateDossierChecklist payloads', async () => {
    getMock.mockResolvedValueOnce({ success: true, data: { total_suggested_score: 78.5, predicted_star: '4_STAR' } });
    postMock.mockResolvedValueOnce({ success: true, data: { id: 'sa-1', score: 9 } });
    patchMock.mockResolvedValueOnce({ success: true, data: { id: 'app-1', checklist_state: { MC_01_BUSINESS_REG: { status: 'COMPLETED' } } } });

    const sug = await ocopService.getScoreSuggestions('app-1');
    const sa = await ocopService.saveSelfAssessment('app-1', { indicator_id: 'ind-1', score: 9 });
    const chk = await ocopService.updateDossierChecklist('app-1', { MC_01_BUSINESS_REG: { status: 'COMPLETED' } });

    expect(sug).toEqual({ total_suggested_score: 78.5, predicted_star: '4_STAR' });
    expect(sa).toEqual({ id: 'sa-1', score: 9 });
    expect(chk.checklist_state.MC_01_BUSINESS_REG.status).toBe('COMPLETED');
  });
});
