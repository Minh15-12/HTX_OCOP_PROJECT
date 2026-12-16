import { apiClient } from './apiClient';
import type {
  AgrochemicalIngredient,
  CatalogVersion,
  IcsPolicyConfig,
  TankMixRule,
} from '@/types/agriculture';

export async function fetchCatalogVersions(): Promise<CatalogVersion[]> {
  const res: any = await apiClient.get('/agrochemical-catalog/versions');
  return res?.data?.data ?? res?.data ?? [];
}

export async function importPreviewCatalogVersion(payload: {
  ingredients: Array<Partial<AgrochemicalIngredient> & { canonical_name: string; regulatory_status: 'ALLOWED' | 'BANNED' | 'RESTRICTED' }>;
  rules?: Array<Partial<TankMixRule>>;
}): Promise<{
  base_version: { id: string; version_code: string; legal_document_no?: string | null } | null;
  newly_banned_from_allowed_count: number;
  newly_banned: Array<{ canonical_name: string; affected_materials_count: number }>;
  affected_materials_count: number;
  affected_materials: Array<{ id: string; sku: string; name: string }>;
  new_additions_count: number;
  updated_count: number;
}> {
  const res: any = await apiClient.post('/agrochemical-catalog/versions/import-preview', payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function createCatalogVersion(payload: {
  version_code: string;
  name: string;
  legal_document_no?: string;
  source_url?: string;
  effective_from: string;
  effective_to?: string | null;
  status?: 'DRAFT' | 'SCHEDULED';
  inherit_current?: boolean;
  ingredients?: Array<Partial<AgrochemicalIngredient> & { canonical_name: string; regulatory_status: 'ALLOWED' | 'BANNED' | 'RESTRICTED' }>;
  rules?: Array<Partial<TankMixRule>>;
}): Promise<CatalogVersion> {
  const res: any = await apiClient.post('/agrochemical-catalog/versions', payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function publishCatalogVersion(id: string): Promise<CatalogVersion> {
  const res: any = await apiClient.post(`/agrochemical-catalog/versions/${id}/publish`, {});
  return res?.data?.data ?? res?.data ?? res;
}

export async function fetchCatalogIngredients(params?: {
  date?: string;
  regulatory_status?: 'ALLOWED' | 'BANNED' | 'RESTRICTED';
}): Promise<AgrochemicalIngredient[]> {
  const res: any = await apiClient.get('/agrochemical-catalog/ingredients', { params });
  return res?.data?.data ?? res?.data ?? [];
}

export async function promoteIngredientToCoopDictionary(payload: {
  existing_ingredient_id?: string;
  canonical_name?: string;
  aliases?: string[];
  regulatory_status?: 'ALLOWED' | 'RESTRICTED' | 'BANNED';
  category?: 'CHEMICAL' | 'BIO' | 'MINERAL' | 'FERTILIZER' | 'ADJUVANT';
  resistance_group?: string;
  formulation?: string;
  compatibility_tags?: string[];
  default_phi_days?: number;
  recommended_dose_min?: number | null;
  recommended_dose_max?: number | null;
  dose_unit?: string;
  safety_notes?: string;
  farming_log_item_id?: string;
  create_material?: boolean;
  material_sku?: string;
  material_name?: string;
  material_unit?: string;
}): Promise<{
  ingredient?: AgrochemicalIngredient;
  resolved_material?: any;
  resolved_farming_log?: { id: string; phi_days: number; compatibility_status: string; ics_risk_tier: string };
}> {
  const res: any = await apiClient.post('/agrochemical-catalog/ingredients/promote', payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function fetchCompatibilityRules(): Promise<TankMixRule[]> {
  const res: any = await apiClient.get('/agrochemical-catalog/rules');
  return res?.data?.data ?? res?.data ?? [];
}

export async function createCompatibilityRule(payload: {
  rule_code?: string;
  match_type: 'TAG_PAIR' | 'FORMULATION_PAIR' | 'INGREDIENT_PAIR' | 'TEMPORAL_WINDOW';
  left_key: string;
  right_key: string;
  window_days?: number | null;
  severity: 'CAUTION' | 'CRITICAL_CONFLICT';
  reason: string;
  recommendation?: string;
  source_reference?: string;
}): Promise<TankMixRule> {
  const res: any = await apiClient.post('/agrochemical-catalog/rules', payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function toggleCompatibilityRule(id: string, is_active?: boolean): Promise<TankMixRule> {
  const res: any = await apiClient.patch(`/agrochemical-catalog/rules/${id}`, is_active === undefined ? {} : { is_active });
  return res?.data?.data ?? res?.data ?? res;
}

export async function fetchIcsPolicy(): Promise<IcsPolicyConfig> {
  const res: any = await apiClient.get('/agriculture/ics-policy');
  return res?.data?.data ?? res?.data ?? res;
}

export async function updateIcsPolicy(payload: Partial<IcsPolicyConfig>): Promise<IcsPolicyConfig> {
  const res: any = await apiClient.put('/agriculture/ics-policy', payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function recalculatePendingIcs(): Promise<{
  recalculated_count: number;
  tier_counts: { GREEN: number; YELLOW: number; RED: number };
}> {
  const res: any = await apiClient.post('/agriculture/ics-policy/recalculate-pending', {});
  return res?.data?.data ?? res?.data ?? res;
}
