import { useAuth } from "@/hooks/use-auth";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  // ONE preloader rule: while auth resolves, render NOTHING — no
  // full-screen spinner. The MERIDIAN Ignition preloader in index.html
  // is the only loading screen in the product, and it covers the
  // initial document load. Auth resolution is fast; showing a second
  // loading screen here would be noise. Unauthenticated users are
  // redirected to /auth with a returnTo param, exactly as before.
  if (isLoading) {
    return null;
  }

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`/auth?returnTo=${encodeURIComponent(returnTo)}`}
        replace
      />
    );
  }

  return children;
}
