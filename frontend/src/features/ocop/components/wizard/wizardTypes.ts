export interface UploadedEvidence {
  id: string;
  title: string;
  criterionCode: string;
  category: string;
  fileName: string;
  fileSize: string;
  sha256: string;
  status: 'Hợp lệ' | 'Chờ duyệt';
  previewUrl?: string;
  sourceType?: 'UPLOAD' | 'AUTO_EXTRACTED' | 'VAULT_PICK';
  extractedType?: 'FARM_PLOT' | 'MEMBER_LIST' | 'MEMBER_CHAIN' | 'PHI_JOURNAL' | 'CAPITAL_EQUITY';
  extractedData?: any;
  downloadUrl?: string;
  mimeType?: string;
  uploadedAt?: string;
  file?: File;
}


export interface WizardFormData {
  dossierCode: string;
  criteriaVersionId?: string;
  evalYear: string;
  evalBatch: string;
  createdDate: string;
  status: string;
  evalLevel: string;
  creatorName: string;
  creatorRole: string;
  creatorPhone?: string;

  subjectName: string;
  subjectCode: string;
  subjectType: string;
  address: string;
  phone: string;
  email: string;

  repName: string;
  repRole: string;
  repPhone: string;
  repEmail: string;

  memberCount: string;
  laborCount: string;
  establishedDate: string;
  notes: string;

  // Step 2: Product info (Chuẩn Quyết định 148/QĐ-TTg, Biểu mẫu 01 & Biểu mẫu 02)
  selectedProductId?: string;
  submitImmediately?: boolean;
  productName: string;
  productCode: string;
  productGroupCode?: string;
  category: string;
  subCategory?: string;
  rawLocation: string;
  area: string;
  yield: string;

  // Trường chuẩn bổ sung theo Biểu số 01 & Biểu số 02 (QĐ 148/QĐ-TTg)
  registrationType?: 'FIRST_TIME' | 'UPGRADE' | 'RE_EVALUATION' | string;
  targetStar?: '3' | '4' | '5' | string;
  packagingSpec?: string;
  qualityStandard?: string;
  brandName?: string;
  gtinCode?: string;
  productStorySummary?: string;

  // Step 2: Vùng trồng & Thửa đất liên kết
  selectedProductionUnitIds?: string[];
  selectedPlotIds?: string[];
  selectedPlots?: any[];
  syncPlotsToProduct?: boolean;

  // Optional extraction scope settings
  extractCropSeasonId?: string;
  extractDateFrom?: string;
  extractDateTo?: string;
}
