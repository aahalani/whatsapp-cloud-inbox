import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { inngest } from "@/inngest/client";

// Meta sends a GET request to verify the webhook endpoint
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === "subscribe" && expected && token === expected) {
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

function hasValidSignature(rawBody: string, signature: string | null, appSecret: string) {
  if (!signature) return false;
  const expected = `sha256=${crypto
    .createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex")}`;
  const sigBuffer = Buffer.from(signature);
  const expBuffer = Buffer.from(expected);
  return sigBuffer.length === expBuffer.length && crypto.timingSafeEqual(sigBuffer, expBuffer);
}

// Meta sends a POST request for each incoming event
export async function POST(req: NextRequest) {
  // Fail closed: without the app secret we cannot tell Meta's requests from forgeries.
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) {
    console.error("WHATSAPP_APP_SECRET is not set; rejecting webhook");
    return new NextResponse("Webhook not configured", { status: 500 });
  }

  const rawBody = await req.text();
  if (!hasValidSignature(rawBody, req.headers.get("x-hub-signature-256"), appSecret)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let body: { object?: string; entry?: unknown };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  }

  if (body.object !== "whatsapp_business_account" || !Array.isArray(body.entry)) {
    return new NextResponse("Not a WhatsApp event", { status: 400 });
  }

  // Fan out one Inngest event per entry so each is processed independently
  const events = (body.entry as Array<{ id: string; changes: unknown[] }>).map((entry) => ({
    name: "whatsapp/message.received" as const,
    data: { entry, raw_payload: body },
  }));

  if (events.length > 0) {
    await inngest.send(events);
  }

  // Meta expects a 200 quickly; we've handed off to Inngest
  return new NextResponse("OK", { status: 200 });
}
