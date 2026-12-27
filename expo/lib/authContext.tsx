import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  isBiometricEnabled,
  promptBiometricUnlock,
} from "@/lib/biometrics";
import {
  flushOfflineQueue,
  loadOfflineQueue,
} from "@/lib/offlineQueue";
import {
  configureForegroundNotifications,
  registerDevicePushToken,
} from "@/lib/pushNotifications";
import { checkOrganizationMobileAccess } from "@/lib/storeCompliance";

export type UserProfile = {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone_number?: string | null;
  avatar_url?: string | null;
};

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  role: "admin" | "user" | null;
  isAdmin: boolean;
  organizationId: string | null;
  orgAccessActive: boolean;
  loading: boolean;
  biometricLocked: boolean;
  pendingOfflineCount: number;
  syncingOffline: boolean;
  viewAsEmployee: boolean;
  setViewAsEmployee: (value: boolean) => void;
  unlockWithBiometrics: () => Promise<boolean>;
  refreshProfile: () => Promise<void>;
  refreshOfflineCount: () => Promise<void>;
  syncOfflineNow: () => Promise<{ syncedCount: number; rejectedCount: number; remainingCount: number }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function resolveOrgId(userId: string, admin: boolean): Promise<string | null> {
  if (admin) {
    const { data } = await supabase
      .from("organizations")
      .select("id")
      .eq("owner_id", userId)
      .order("created_at", { ascending: true })
      .limit(1);
    if (data && data.length > 0) return data[0].id as string;
  }
  const { data } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userId)
    .eq("status", "accepted")
    .order("created_at", { ascending: true })
    .limit(1);
  return (data?.[0]?.organization_id as string | undefined) ?? null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<"admin" | "user" | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [orgAccessActive, setOrgAccessActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [biometricLocked, setBiometricLocked] = useState(false);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [viewAsEmployee, setViewAsEmployee] = useState(false);

  const refreshOfflineCount = useCallback(async () => {
    const q = await loadOfflineQueue();
    setPendingOfflineCount(q.length);
  }, []);

  const syncOfflineNow = useCallback(async () => {
    setSyncingOffline(true);
    try {
      const res = await flushOfflineQueue();
      setPendingOfflineCount(res.remainingCount);
      return res;
    } finally {
      setSyncingOffline(false);
    }
  }, []);

  const hydrateUser = useCallback(async (u: User) => {
    try {
      const [{ data: prof }, { data: roleRow }] = await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", u.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.id).maybeSingle(),
      ]);

      const resolvedRole: "admin" | "user" = roleRow?.role === "admin" ? "admin" : "user";
      setProfile((prof as UserProfile | null) ?? null);
      setRole(resolvedRole);

      const orgId = await resolveOrgId(u.id, resolvedRole === "admin");
      setOrganizationId(orgId);

      if (orgId) {
        const active = await checkOrganizationMobileAccess(orgId);
        setOrgAccessActive(active);
      } else {
        setOrgAccessActive(true);
      }

      registerDevicePushToken(u.id, orgId).catch(() => undefined);
    } catch {
      // Keep app usable even if offline during cold boot
      setOrgAccessActive(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    configureForegroundNotifications();
    refreshOfflineCount();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        setTimeout(() => {
          hydrateUser(nextSession.user);
        }, 0);
      } else {
        setProfile(null);
        setRole(null);
        setOrganizationId(null);
        setOrgAccessActive(true);
        setBiometricLocked(false);
        setViewAsEmployee(false);
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(async ({ data: { session: initial } }) => {
      setSession(initial);
      setUser(initial?.user ?? null);
      if (initial?.user) {
        const bioOn = await isBiometricEnabled();
        if (bioOn) {
          setBiometricLocked(true);
        }
        await hydrateUser(initial.user);
        syncOfflineNow().catch(() => undefined);
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [hydrateUser, refreshOfflineCount, syncOfflineNow]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && user) {
        syncOfflineNow().catch(() => undefined);
      }
    });
    const interval = setInterval(() => {
      if (user && pendingOfflineCount > 0) {
        syncOfflineNow().catch(() => undefined);
      }
    }, 20_000);
    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [user, pendingOfflineCount, syncOfflineNow]);

  const unlockWithBiometrics = useCallback(async () => {
    const ok = await promptBiometricUnlock();
    if (ok) setBiometricLocked(false);
    return ok;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await hydrateUser(user);
  }, [user, hydrateUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { error: error.message || "Email o contraseña incorrectos." };
    }
    setBiometricLocked(false);
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    setBiometricLocked(false);
    setViewAsEmployee(false);
    await supabase.auth.signOut().catch(() => undefined);
    setSession(null);
    setUser(null);
    setProfile(null);
    setRole(null);
    setOrganizationId(null);
    setOrgAccessActive(true);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        role,
        isAdmin: role === "admin",
        organizationId,
        orgAccessActive,
        loading,
        biometricLocked,
        pendingOfflineCount,
        syncingOffline,
        viewAsEmployee,
        setViewAsEmployee,
        unlockWithBiometrics,
        refreshProfile,
        refreshOfflineCount,
        syncOfflineNow,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
