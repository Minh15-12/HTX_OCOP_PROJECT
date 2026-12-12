import { useState, useEffect, useCallback } from 'react';
import { Cooperative } from '@/types/tenant';
import { tokenStorage } from '@/services/tokenStorage';

const TENANT_CONTEXT_EVENT = 'tenant-context-updated';

export function useTenantContextStore() {
  const [activeCooperative, setActiveCooperativeState] = useState<Cooperative | null>(() =>
    tokenStorage.getCooperative()
  );

  useEffect(() => {
    const syncTenant = () => {
      setActiveCooperativeState(tokenStorage.getCooperative());
    };
    window.addEventListener(TENANT_CONTEXT_EVENT, syncTenant);
    window.addEventListener('auth-user-updated', syncTenant);
    window.addEventListener('storage', syncTenant);
    return () => {
      window.removeEventListener(TENANT_CONTEXT_EVENT, syncTenant);
      window.removeEventListener('auth-user-updated', syncTenant);
      window.removeEventListener('storage', syncTenant);
    };
  }, []);

  const setCooperative = useCallback((coop: Cooperative | null) => {
    if (coop) {
      tokenStorage.setCooperative(coop);
    } else {
      tokenStorage.removeCooperative();
    }
    setActiveCooperativeState(coop);
    window.dispatchEvent(new CustomEvent(TENANT_CONTEXT_EVENT, { detail: coop }));
  }, []);

  return {
    activeCooperative,
    activeCooperativeId: activeCooperative?.id || null,
    setCooperative,
  };
}
