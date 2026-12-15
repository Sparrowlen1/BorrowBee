import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "../utils/api";

const UserAuthContext = createContext(null);

export function UserAuthProvider({ children }) {
  const [borrower, setBorrower] = useState(null);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    let alive = true;
    apiFetch("/api/auth/me")
      .then((d) => {
        if (!alive) return;
        if (d?.user?.role === "borrower") setBorrower(d.user);
      })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  // `identifier` is either an email or an ID number.
  // If it contains "@" we send it as `email`; otherwise as `id_number`.
  const signIn = useCallback(async (identifier, password) => {
    const id = (identifier || "").trim();
    const body = id.includes("@")
      ? { email: id, password }
      : { id_number: id, password };

    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (data.user?.role !== "borrower") {
      await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
      throw new Error("This is not a borrower account");
    }
    setBorrower(data.user);
    return data.user;
  }, []);

  const signOut = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setBorrower(null);
  }, []);

  const updateProfile = useCallback(async (newData) => {
    const data = await apiFetch("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(newData),
    });
    setBorrower(data.user);
    return data.user;
  }, []);

  return (
    <UserAuthContext.Provider
      value={{ borrower, loading, signIn, signOut, updateProfile }}
    >
      {children}
    </UserAuthContext.Provider>
  );
}

export function useUserAuth() {
  const ctx = useContext(UserAuthContext);
  if (!ctx) throw new Error("useUserAuth must be used within UserAuthProvider");
  return ctx;
}