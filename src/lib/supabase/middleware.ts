import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/env";

const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/auth/callback"];

function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

function isPublicIntakePath(pathname: string): boolean {
  return pathname === "/intake" || pathname.startsWith("/intake/") || pathname.startsWith("/api/intake/");
}

function isProtectedPath(pathname: string): boolean {
  if (isPublicIntakePath(pathname)) return false;
  // /(app) route group URLs — Phase 1 home shell; Phase 2+ onboarding / w/*
  if (pathname === "/home" || pathname.startsWith("/home/")) return true;
  if (pathname === "/onboarding" || pathname.startsWith("/onboarding/"))
    return true;
  if (pathname === "/w" || pathname.startsWith("/w/")) return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return true;
  if (pathname === "/account" || pathname.startsWith("/account/")) return true;
  return false;
}

/**
 * Refresh the Supabase session cookie, then:
 * - redirect unauthenticated users away from protected /(app) routes
 * - redirect authenticated users away from login, signup, and forgot-password
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();

  // Without env, skip auth guards so local builds / misconfig don't hard-crash proxy.
  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  // Verify the JWT locally when the project uses asymmetric signing keys.
  // getUser() would call the Auth server on every click, prefetch, and action.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  let signedIn = Boolean(!claimsError && claimsData?.claims?.sub);
  if (claimsError) {
    const {
      data: { user: verified },
    } = await supabase.auth.getUser();
    signedIn = Boolean(verified);
  }

  const { pathname } = request.nextUrl;

  if (!signedIn && isProtectedPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // Recovery links land here only after the callback creates a session.
  // Keep this off AUTH_PATHS so a signed-in person can choose a new password.
  if (!signedIn && pathname === "/reset-password") {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/forgot-password";
    redirectUrl.search = "";
    redirectUrl.searchParams.set("error", "link");
    return NextResponse.redirect(redirectUrl);
  }

  if (
    signedIn &&
    isAuthPath(pathname) &&
    pathname !== "/auth/callback" &&
    !pathname.startsWith("/auth/callback/")
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/home";
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}
