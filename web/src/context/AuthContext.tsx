"use client";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ModuleKey, Organization, PermissionAction, PublicUser } from "@shared/types";
import { hasPermission } from "@shared/rbac";
import { apiFetch, getStoredToken, setStoredToken } from "@/lib/api";

interface AuthContextValue {
  user: PublicUser | null;
  organization: Organization | null;
  loading: boolean;
  login: (email: string, password: string, totpCode?: string) => Promise<{ mfaRequired?: boolean }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  can: (module: ModuleKey, action: PermissionAction) => boolean;
}

const USER_CACHE_KEY = "nexora_user_cache";
const ORG_CACHE_KEY = "nexora_org_cache";

const AuthContext = createContext<AuthContextValue>({
  user: null,
  organization: null,
  loading: true,
  login: async () => ({}),
  logout: () => {},
  refreshUser: async () => {},
  can: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);

  const hydrateOfflineUser = useCallback(() => {
    try {
      const u = localStorage.getItem(USER_CACHE_KEY);
      const o = localStorage.getItem(ORG_CACHE_KEY);
      if (u) setUser(JSON.parse(u) as PublicUser);
      if (o) setOrganization(JSON.parse(o) as Organization);
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setOrganization(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: PublicUser; organization: Organization }>("/auth/me");
      setUser(data.user);
      setOrganization(data.organization);
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(data.user));
      localStorage.setItem(ORG_CACHE_KEY, JSON.stringify(data.organization));
    } catch {
      // If offline, keep cached user session so offline PWA continues seamlessly
      hydrateOfflineUser();
    } finally {
      setLoading(false);
    }
  }, [hydrateOfflineUser]);

  useEffect(() => {
    hydrateOfflineUser();
    refreshUser();
  }, [hydrateOfflineUser, refreshUser]);

  const login = useCallback(async (email: string, password: string, totpCode?: string) => {
    const res = await apiFetch<{
      mfaRequired?: boolean;
      token?: string;
      user?: PublicUser;
      organization?: Organization;
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, totpCode }),
    });
    if (res.mfaRequired) return { mfaRequired: true };
    if (res.token && res.user && res.organization) {
      setStoredToken(res.token);
      setUser(res.user);
      setOrganization(res.organization);
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.user));
      localStorage.setItem(ORG_CACHE_KEY, JSON.stringify(res.organization));
    }
    return {};
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setOrganization(null);
    localStorage.removeItem(USER_CACHE_KEY);
    localStorage.removeItem(ORG_CACHE_KEY);
  }, []);

  const can = useCallback(
    (module: ModuleKey, action: PermissionAction) => {
      if (!user) return false;
      return hasPermission(user.role, module, action);
    },
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, organization, loading, login, logout, refreshUser, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
