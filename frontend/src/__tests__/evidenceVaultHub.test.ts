import { describe, it, expect } from 'vitest';
import { mapApiEvidenceToRecord } from '@/features/ocop/hooks/useEvidencesVaultData';
import { formatStorageBytes } from '@/features/ocop/components/evidences/evidenceTypes';

describe('Policy-Agnostic Evidence Vault Hub mapping & helpers', () => {
  it('maps real uploader, mime format, multi-indicators, semantic_tag, legal_reference, metadata, and reused_count without silent TC-A.1.1 fallback', () => {
    const rec = mapApiEvidenceToRecord(
      {
        id: 'evi-01',
        title: 'Chứng nhận VietGAP 2026',
        evidence_type: 'CERTIFICATE',
        semantic_tag: 'VIETGAP_CERTIFICATE',
        legal_reference: 'TCVN 11892-1:2017',
        metadata: { document_number: 'VG-2026-09' },
        source_type: 'UPLOAD',
        status: 'VERIFIED',
        application_id: null,
        is_shared_vault: true,
        reused_count: 3,
        valid_from: '2026-01-01',
        valid_to: '2026-12-30',
        expiry_status: 'EXPIRING_SOON',
        days_until_expiry: 10,
        file_name: 'vietgap.png',
        mime_type: 'image/png',
        file_size: '512 KB',
        file_size_bytes: 524288,
        checksum: 'c'.repeat(64),
        uploaded_by_name: 'Nguyễn Văn Phú',
        uploaded_by_username: 'admin_htx',
        indicators: [],
      },
      0
    );

    expect(rec.format).toBe('PNG');
    expect(rec.criterionCode).toBeNull();
    expect(rec.indicators).toEqual([]);
    expect(rec.semanticTag).toBe('VIETGAP_CERTIFICATE');
    expect(rec.legalReference).toBe('TCVN 11892-1:2017');
    expect(rec.metadata?.document_number).toBe('VG-2026-09');
    expect(rec.uploader).toBe('Nguyễn Văn Phú');
    expect(rec.reusedCount).toBe(3);
    expect(rec.daysUntilExpiry).toBe(10);
    expect(rec.isSharedVault).toBe(true);
    expect(rec.isAutoExtracted).toBe(false);
  });

  it('detects auto-extracted HTX evidence and DOCX format accurately', () => {
    const rec = mapApiEvidenceToRecord(
      {
        id: 'evi-02',
        title: 'Báo cáo Nhật ký PHI',
        source_type: 'PHI_JOURNAL',
        status: 'ACTIVE',
        application_id: 'app-1',
        application: { id: 'app-1', application_number: 'OCOP-2026-01', status: 'DRAFT', product_name: 'Ớt chuông' },
        file_name: 'nhat_ky.docx',
        mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        indicators: [
          { id: 'ind-1', code: 'TC-C.2.2', name: 'Kiểm soát dư lượng' },
          { id: 'ind-2', code: 'TC-A.1.1', name: 'Nguyên liệu' },
        ],
      },
      1
    );

    expect(rec.isAutoExtracted).toBe(true);
    expect(rec.format).toBe('DOCX');
    expect(rec.indicators).toHaveLength(2);
    expect(rec.productName).toBe('Ớt chuông');
  });

  it('formats storage sizes cleanly', () => {
    expect(formatStorageBytes(0)).toBe('0 KB');
    expect(formatStorageBytes(524288)).toBe('512 KB');
    expect(formatStorageBytes(2.5 * 1024 * 1024)).toBe('2.5 MB');
  });
});
