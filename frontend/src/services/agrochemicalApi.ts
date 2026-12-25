import { apiClient } from './apiClient';
import type {
  AgrochemicalIngredient,
  CatalogVersion,
  IcsPolicyConfig,
  TankMixRecipe,
  TankMixRecipeItem,
  TankMixRule,
} from '@/types/agriculture';

export async function fetchCatalogVersions(): Promise<CatalogVersion[]> {
  const res: any = await apiClient.get('/agrochemical-catalog/versions');
  return res?.data?.data ?? res?.data ?? [];
}

export interface ImportPreviewResult {
  base_version: { id: string; version_code: string; legal_document_no?: string | null } | null;
  current_version_code?: string | null;
  total_incoming?: number;
  new_additions_count: number;
  added_allowed_count?: number;
  added_banned_count?: number;
  newly_banned_from_allowed_count: number;
  newly_banned: Array<{ canonical_name: string; affected_materials_count: number }>;
  affected_materials_count: number;
  affected_materials: Array<{ id: string; sku: string; name: string; matched_banned_ingredient?: string }>;
  updated_count: number;
}

export async function importPreviewCatalogVersion(payload: {
  ingredients: Array<Partial<AgrochemicalIngredient> & { canonical_name: string; regulatory_status: 'ALLOWED' | 'BANNED' | 'RESTRICTED' }>;
  rules?: Array<Partial<TankMixRule>>;
}): Promise<ImportPreviewResult> {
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
  schedule_auto_publish?: boolean;
  inherit_current?: boolean;
  confirm_zero_banned?: boolean;
  ingredients?: Array<Partial<AgrochemicalIngredient> & { canonical_name: string; regulatory_status: 'ALLOWED' | 'BANNED' | 'RESTRICTED' }>;
  rules?: Array<Partial<TankMixRule>>;
}): Promise<CatalogVersion> {
  const res: any = await apiClient.post('/agrochemical-catalog/versions', payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function updateCatalogVersion(
  id: string,
  payload: {
    name?: string;
    legal_document_no?: string | null;
    source_url?: string | null;
    effective_from?: string;
    effective_to?: string | null;
    status?: 'DRAFT' | 'SCHEDULED';
  }
): Promise<CatalogVersion> {
  const res: any = await apiClient.patch(`/agrochemical-catalog/versions/${id}`, payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function deleteDraftCatalogVersion(id: string): Promise<{ id: string; version_code: string; deleted: boolean }> {
  const res: any = await apiClient.delete(`/agrochemical-catalog/versions/${id}`);
  return res?.data?.data ?? res?.data ?? res;
}

export async function upsertDraftVersionIngredient(
  versionId: string,
  payload: {
    ingredient_id?: string;
    canonical_name: string;
    aliases?: string[];
    regulatory_status: 'ALLOWED' | 'RESTRICTED' | 'BANNED';
    category?: 'BIO' | 'CHEMICAL' | 'MINERAL' | 'FERTILIZER' | 'ADJUVANT';
    resistance_group?: string | null;
    formulation?: string | null;
    compatibility_tags?: string[];
    default_phi_days?: number;
    recommended_dose_min?: number | null;
    recommended_dose_max?: number | null;
    dose_unit?: string | null;
    crop_scopes?: string[];
    safety_notes?: string | null;
  }
): Promise<AgrochemicalIngredient> {
  const res: any = await apiClient.post(`/agrochemical-catalog/versions/${versionId}/ingredients`, payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function deleteDraftVersionIngredient(
  versionId: string,
  ingredientId: string
): Promise<{ id: string; canonical_name: string; deleted: boolean }> {
  const res: any = await apiClient.delete(`/agrochemical-catalog/versions/${versionId}/ingredients/${ingredientId}`);
  return res?.data?.data ?? res?.data ?? res;
}

export async function publishCatalogVersion(id: string): Promise<CatalogVersion> {
  const res: any = await apiClient.post(`/agrochemical-catalog/versions/${id}/publish`, {});
  return res?.data?.data ?? res?.data ?? res;
}

export async function uploadCatalogVersionDocument(id: string, file: File): Promise<CatalogVersion> {
  const formData = new FormData();
  formData.append('document', file);
  const res: any = await apiClient.post(`/agrochemical-catalog/versions/${id}/document`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res?.data?.data ?? res?.data ?? res;
}

export async function downloadCatalogVersionDocument(id: string, fallbackName = 'thong-tu-bvtv.pdf'): Promise<void> {
  const blob: any = await apiClient.get(`/agrochemical-catalog/versions/${id}/document`, {
    responseType: 'blob',
  });
  const fileBlob = blob instanceof Blob ? blob : new Blob([blob], { type: 'application/pdf' });
  const url = URL.createObjectURL(fileBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function fetchCatalogIngredientsWithMeta(params?: {
  date?: string;
  version_id?: string;
  regulatory_status?: 'ALLOWED' | 'BANNED' | 'RESTRICTED';
  national_only?: boolean;
}): Promise<{ ingredients: AgrochemicalIngredient[]; catalogVersion: CatalogVersion | null }> {
  const res: any = await apiClient.get('/agrochemical-catalog/ingredients', { params });
  const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
  const catalogVersion: CatalogVersion | null = res?.meta?.catalog_version ?? null;
  return { ingredients: list, catalogVersion };
}

export async function fetchCatalogIngredients(params?: {
  date?: string;
  version_id?: string;
  regulatory_status?: 'ALLOWED' | 'BANNED' | 'RESTRICTED';
  national_only?: boolean;
}): Promise<AgrochemicalIngredient[]> {
  const { ingredients } = await fetchCatalogIngredientsWithMeta(params);
  return ingredients;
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

export async function updateCompatibilityRule(
  id: string,
  payload: {
    is_active?: boolean;
    match_type?: 'TAG_PAIR' | 'FORMULATION_PAIR' | 'INGREDIENT_PAIR' | 'TEMPORAL_WINDOW';
    left_key?: string;
    right_key?: string;
    window_days?: number | null;
    severity?: 'CAUTION' | 'CRITICAL_CONFLICT';
    reason?: string;
    recommendation?: string | null;
    source_reference?: string | null;
  }
): Promise<TankMixRule> {
  const res: any = await apiClient.patch(`/agrochemical-catalog/rules/${id}`, payload);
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

export interface IcsPolicyHistoryChange {
  field: string;
  label: string;
  unit: string;
  before: any;
  after: any;
}

export interface IcsPolicyHistoryItem {
  id: string;
  action: string;
  actor_id?: string | null;
  actor_name: string;
  created_at: string;
  current_hash?: string | null;
  changes: IcsPolicyHistoryChange[];
}

export async function fetchIcsPolicyHistory(limit = 20): Promise<IcsPolicyHistoryItem[]> {
  const res: any = await apiClient.get('/agriculture/ics-policy/history', { params: { limit } });
  return Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
}

export interface WarehouseCatalogAuditData {
  linked_materials_by_ingredient: Record<
    string,
    Array<{
      id: string;
      sku: string;
      name: string;
      category: string;
      unit: string;
      usage_unit?: string | null;
      regulatory_status: string;
    }>
  >;
  unlinked_pesticide_materials: Array<{
    id: string;
    sku: string;
    name: string;
    unit: string;
    active_ingredient_text?: string | null;
    phi_days?: number | null;
    suggested_ingredient_id?: string | null;
    suggested_ingredient_name?: string | null;
  }>;
  unlinked_count: number;
  linked_materials_count: number;
  restricted_materials_count: number;
  expiring_or_expired_batches_count: number;
}

export async function fetchWarehouseCatalogAudit(): Promise<WarehouseCatalogAuditData> {
  const res: any = await apiClient.get('/agrochemical-catalog/warehouse-audit');
  return res?.data?.data ?? res?.data ?? {
    linked_materials_by_ingredient: {},
    unlinked_pesticide_materials: [],
    unlinked_count: 0,
    linked_materials_count: 0,
    restricted_materials_count: 0,
    expiring_or_expired_batches_count: 0,
  };
}

export interface CatalogVersionDiffResult {
  target_version: {
    id: string;
    version_code: string;
    legal_document_no?: string | null;
    name: string;
    effective_from?: string | null;
    status: string;
    total_ingredients: number;
  };
  base_version: {
    id: string;
    version_code: string;
    legal_document_no?: string | null;
    name: string;
    effective_from?: string | null;
    status: string;
    total_ingredients: number;
  } | null;
  added: Array<{ canonical_name: string; regulatory_status: string; default_phi_days: number; category: string }>;
  removed: Array<{ canonical_name: string; regulatory_status: string }>;
  status_changed: Array<{ canonical_name: string; from_status: string; to_status: string; is_newly_banned: boolean }>;
  phi_changed: Array<{ canonical_name: string; from_phi: number; to_phi: number }>;
  summary: {
    added_count: number;
    removed_count: number;
    status_changed_count: number;
    newly_banned_count: number;
    phi_changed_count: number;
  };
}

export async function fetchCatalogVersionDiff(
  versionId: string,
  compareToId?: string
): Promise<CatalogVersionDiffResult> {
  const res: any = await apiClient.get(`/agrochemical-catalog/versions/${versionId}/diff`, {
    params: compareToId ? { compare_to: compareToId } : undefined,
  });
  return res?.data?.data ?? res?.data ?? res;
}

export async function updateCooperativeIngredient(
  id: string,
  payload: {
    canonical_name?: string;
    aliases?: string[];
    regulatory_status?: 'ALLOWED' | 'RESTRICTED';
    category?: 'BIO' | 'CHEMICAL' | 'MINERAL' | 'FERTILIZER' | 'ADJUVANT';
    resistance_group?: string | null;
    formulation?: string | null;
    compatibility_tags?: string[];
    default_phi_days?: number;
    recommended_dose_min?: number | null;
    recommended_dose_max?: number | null;
    dose_unit?: string | null;
    crop_scopes?: string[];
    safety_notes?: string | null;
    is_active?: boolean;
  }
): Promise<AgrochemicalIngredient> {
  const res: any = await apiClient.patch(`/agrochemical-catalog/ingredients/${id}`, payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function deactivateCooperativeIngredient(id: string): Promise<AgrochemicalIngredient> {
  const res: any = await apiClient.delete(`/agrochemical-catalog/ingredients/${id}`);
  return res?.data?.data ?? res?.data ?? res;
}

export async function fetchTankMixRecipes(params?: {
  status?: 'ACTIVE' | 'ARCHIVED';
  search?: string;
}): Promise<TankMixRecipe[]> {
  const res: any = await apiClient.get('/agrochemical-catalog/recipes', { params });
  return Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
}

export async function createTankMixRecipe(payload: {
  recipe_code?: string;
  name: string;
  target_pest?: string;
  crop_name?: string;
  tank_capacity_liters?: number;
  notes?: string;
  items: TankMixRecipeItem[];
}): Promise<TankMixRecipe> {
  const res: any = await apiClient.post('/agrochemical-catalog/recipes', payload);
  return res?.data?.data ?? res?.data ?? res;
}

export async function archiveTankMixRecipe(id: string): Promise<TankMixRecipe> {
  const res: any = await apiClient.patch(`/agrochemical-catalog/recipes/${id}/archive`, {});
  return res?.data?.data ?? res?.data ?? res;
}

export async function restoreTankMixRecipe(id: string): Promise<TankMixRecipe> {
  const res: any = await apiClient.patch(`/agrochemical-catalog/recipes/${id}/restore`, {});
  return res?.data?.data ?? res?.data ?? res;
}
