import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "../utils/api";

const DeveloperAuthContext = createContext(null);

export function DeveloperAuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [developer, setDeveloper]           = useState(null);  // { email, name }
  const [loading, setLoading]               = useState(true);

  useEffect(() => {
    let alive = true;
    apiFetch("/api/auth/me")
      .then((d) => {
        if (!alive) return;
        if (d?.user?.role === "developer") {
          setDeveloper({ email: d.user.email, name: d.user.name });
          setIsAuthenticated(true);
        }
      })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (data.user?.role !== "developer") {
      await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
      throw new Error("Not a developer account");
    }
    setDeveloper({ email: data.user.email, name: data.user.name });
    setIsAuthenticated(true);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setIsAuthenticated(false);
    setDeveloper(null);
  }, []);

  return (
    <DeveloperAuthContext.Provider
      value={{ isAuthenticated, developer, loading, login, logout }}
    >
      {children}
    </DeveloperAuthContext.Provider>
  );
}

export function useDeveloperAuth() {
  const ctx = useContext(DeveloperAuthContext);
  if (!ctx) throw new Error("useDeveloperAuth must be used within DeveloperAuthProvider");
  return ctx;
}