import { resolveOrganizationId } from "@/lib/organizationAccess";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export function useOrganizationId() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchOrganizationId = useCallback(async (): Promise<string | null> => {
    if (!user) return null;
    return resolveOrganizationId(user.id,isAdmin);
  }, [user, isAdmin]);

  useEffect(() => {
    if (authLoading || !user) {
      setLoading(authLoading);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchOrganizationId().then((id) => {
      if (!cancelled) {
        setOrganizationId(id);
        setLoading(false);
      }
    }).catch(() => { if (!cancelled) { setOrganizationId(null); setLoading(false); } });
    return () => { cancelled = true; };
  }, [authLoading, user, fetchOrganizationId]);

  return { organizationId, loading: loading || authLoading, user, isAdmin };
}
