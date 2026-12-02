import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, clearToken, setToken, token } from "./api";
import type { AuthUser, LoginResponse, Role } from "./types";
import { useQueryClient } from "@tanstack/react-query";
import { LoadingState } from "../components/ui";

type AuthContextValue = {
  user: AuthUser | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();

  const refresh = useCallback(async () => {
    if (!token()) {
      setUser(null);
      return;
    }
    try {
      setUser(await api.get<AuthUser>("/auth/me"));
    } catch {
      clearToken();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void refresh().finally(() => setReady(true));
  }, [refresh]);

  // The background sync poller signals an expired session. Drop local auth
  // state without reloading the page; route guards handle the redirect.
  useEffect(() => {
    const onExpired = () => {
      clearToken();
      setUser(null);
      qc.clear();
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [qc]);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await api.post<LoginResponse>("/auth/login", { email, password });
      setToken(result.access_token);
      setUser(result.user);
      qc.clear();
      return result.user;
    },
    [qc],
  );

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    qc.clear();
  }, [qc]);

  const value = useMemo(() => ({ user, ready, login, logout, refresh }), [user, ready, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

export function RequireAuth({ roles, children, fallback }: { roles?: Role[]; children: ReactNode; fallback?: string }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <LoadingState message="Checking your session…" fullPage />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={fallback ?? (user.role === "client" ? "/client/dashboard" : "/admin/dashboard")} replace />;
  }
  return <>{children}</>;
}
