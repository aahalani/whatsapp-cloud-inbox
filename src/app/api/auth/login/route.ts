import { NextRequest, NextResponse } from "next/server";
import {
  verifyPassword,
  createSessionToken,
  getAuthSecret,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/session";

// Brute-force mitigation: track failed attempts per IP in memory.
// For production at scale, use Redis or Upstash — this covers the common case.
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || now > entry.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_ATTEMPTS) return false;
  entry.count++;
  return true;
}

function clearRateLimit(ip: string) {
  attempts.delete(ip);
}

export async function POST(req: NextRequest) {
  const ip = getIp(req);

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in 15 minutes." },
      { status: 429 }
    );
  }

  let password: string;
  try {
    const body = await req.json();
    password = body?.password ?? "";
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const stored = process.env.DASHBOARD_PASSWORD ?? "";
  const secret = getAuthSecret();

  if (!stored || !secret) {
    return NextResponse.json(
      {
        error:
          "Server misconfiguration: set DASHBOARD_PASSWORD and AUTH_SECRET (32+ characters)",
      },
      { status: 500 }
    );
  }

  const ok = await verifyPassword(password, stored);
  if (!ok) {
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
  }

  clearRateLimit(ip);

  const token = await createSessionToken(secret);
  const isSecure = req.url.startsWith("https://");
  const opts = sessionCookieOptions(isSecure);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, opts);
  return res;
}
