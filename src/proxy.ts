import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, getAuthSecret, verifySessionToken } from "@/lib/session";

// Routes that must always be publicly accessible
const PUBLIC_PREFIXES = [
  "/api/webhook/whatsapp", // Meta webhook — verified by X-Hub-Signature-256
  "/api/inngest",          // Inngest sync/invoke — verified by the Inngest signing key
  "/api/auth/",            // login / logout endpoints themselves
  "/login",                // login page
  "/_next/",               // Next.js internals
  "/favicon.ico",
];

function isPublic(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

function isApiRoute(pathname: string): boolean {
  return pathname.startsWith("/api/");
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isPublic(pathname)) return NextResponse.next();

  // Fail closed: without a strong AUTH_SECRET no session can be trusted.
  const secret = getAuthSecret();
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const valid = secret && token ? await verifySessionToken(token, secret) : false;

  if (valid) return NextResponse.next();

  // API routes return 401 JSON — never redirect, so client-side fetch
  // errors are handled cleanly and no data leaks in the response body
  if (isApiRoute(pathname)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Page routes redirect to login, preserving the intended destination
  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Run on every route except static files
  matcher: ["/((?!_next/static|_next/image).*)"],
};
