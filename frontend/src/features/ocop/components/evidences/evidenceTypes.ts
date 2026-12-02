export interface EvidenceRecord {
  stt: number;
  id: string;
  name: string;
  category: string;
  dossierCode: string;
  size: string;
  format: 'PDF' | 'JPG' | 'PNG' | 'DOCX';
  checksum: string;
  status: 'VALID' | 'PENDING' | 'EXPIRING' | 'REJECTED';
  statusLabel: string;
  uploadDate: string;
  uploader: string;
  sourceType?: string;
  criterionCode?: string;
  rawModel?: any;
  extractedSnapshot?: any;
  downloadUrl?: string;
  fileName?: string;
  evidenceType?: string;
  isSharedVault?: boolean;
  applicationId?: string | null;
  applicationStatus?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  expiryStatus?: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_EXPIRY';
  rejectionReason?: string | null;
  versionsCount?: number;
  versions?: Array<{
    id: string;
    version_number: number;
    file_name: string;
    file_size?: number;
    checksum?: string;
    status?: string;
    uploaded_by?: string;
    uploaded_at?: string;
    replacement_reason?: string | null;
  }>;
}

