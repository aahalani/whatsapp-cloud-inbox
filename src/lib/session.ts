// Edge Runtime-compatible session utilities (uses Web Crypto API, not Node crypto)

export const SESSION_COOKIE = "__wa_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const MIN_SECRET_LENGTH = 32;

/**
 * Returns AUTH_SECRET, or null when it is missing or too short to be safe.
 * An empty secret would let anyone forge a session cookie, so callers must
 * treat null as "authentication is not configured" and refuse access.
 */
export function getAuthSecret(): string | null {
  const secret = process.env.AUTH_SECRET ?? "";
  return secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

// ── HMAC helpers ──────────────────────────────────────────────────────────────

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function bufToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBuf(hex: string): ArrayBuffer {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2)
    arr[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  return arr.buffer as ArrayBuffer;
}

// ── Token format: base64url( expiry_ms + "." + hmac_hex ) ────────────────────

export async function createSessionToken(secret: string): Promise<string> {
  const expiry = (Date.now() + SESSION_TTL_MS).toString();
  const key = await importKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(expiry));
  const raw = `${expiry}.${bufToHex(sig)}`;
  return Buffer.from(raw).toString("base64url");
}

export async function verifySessionToken(
  token: string,
  secret: string
): Promise<boolean> {
  try {
    const raw = Buffer.from(token, "base64url").toString();
    const dot = raw.lastIndexOf(".");
    if (dot === -1) return false;

    const expiry = raw.slice(0, dot);
    const sigHex = raw.slice(dot + 1);
    if (!/^\d+$/.test(expiry) || !/^[0-9a-f]{64}$/.test(sigHex)) return false;

    // Check expiry first (fast path, before crypto)
    if (Date.now() > parseInt(expiry, 10)) return false;

    const key = await importKey(secret);
    // timingSafeEqual equivalent via SubtleCrypto verify
    return crypto.subtle.verify(
      "HMAC",
      key,
      hexToBuf(sigHex),
      new TextEncoder().encode(expiry)
    );
  } catch {
    return false;
  }
}

// ── Password comparison (timing-safe, runs in Node API route — not Edge) ─────

export async function verifyPassword(
  candidate: string,
  stored: string
): Promise<boolean> {
  // Always do the comparison to prevent timing oracle even on length mismatch
  const { timingSafeEqual, createHash } = await import("crypto");
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(stored).digest();
  return timingSafeEqual(a, b);
}

// ── Cookie options ────────────────────────────────────────────────────────────

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "strict" as const,
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  };
}
