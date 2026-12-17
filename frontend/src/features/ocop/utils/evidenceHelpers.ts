import { EvidenceItem } from '@/services/ocopService';

/**
 * Returns true if the evidence was auto-extracted from internal HTX live database
 * (SHA-256 tamper-evident snapshot) rather than an external uploaded scan.
 */
export function isSystemVerifiedEvidence(ev: EvidenceItem): boolean {
  return ev.sourceType === 'AUTO_EXTRACTED' || ev.sourceType === 'SYSTEM_VERIFIED_SNAPSHOT';
}

/**
 * Checks whether an evidence item is valid for satisfying mandatory (*) OCOP criteria:
 * must not be REJECTED/INVALID and must not be EXPIRED.
 */
export function isEvidenceValidForMandatory(ev: EvidenceItem): boolean {
  if (ev.status === 'INVALID' || ev.verificationStatus === 'REJECTED') {
    return false;
  }
  if (ev.expiryStatus === 'EXPIRED') {
    return false;
  }
  if (ev.validTo) {
    const today = new Date().toISOString().slice(0, 10);
    if (ev.validTo < today) {
      return false;
    }
  }
  return true;
}

export function isEvidenceExpiringSoon(ev: EvidenceItem): boolean {
  return ev.expiryStatus === 'EXPIRING_SOON';
}

export function matchesIndicatorCode(ev: EvidenceItem, indicatorCode: string): boolean {
  if (ev.rawModel?.indicator_code === indicatorCode) return true;
  if (!ev.criterionCode) return false;
  return ev.criterionCode
    .split(',')
    .map((c) => c.trim())
    .includes(indicatorCode);
}

export function getEvidenceExpiryLabel(ev: EvidenceItem): {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
} | null {
  if (ev.expiryStatus === 'EXPIRED') {
    return {
      label: ev.validTo ? `Hết hạn (${ev.validTo})` : 'Đã hết hạn',
      tone: 'rose',
    };
  }
  if (ev.expiryStatus === 'EXPIRING_SOON') {
    return {
      label: ev.validTo ? `Sắp hết hạn (${ev.validTo})` : 'Sắp hết hạn',
      tone: 'amber',
    };
  }
  if (ev.validTo) {
    return {
      label: `Hiệu lực đến ${ev.validTo}`,
      tone: 'emerald',
    };
  }
  return null;
}
