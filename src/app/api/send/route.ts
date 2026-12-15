import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { graphUrl, isDigits } from "@/lib/whatsapp";

const MAX_TEXT_LENGTH = 4096; // WhatsApp's limit for a text message body

export async function POST(req: NextRequest) {
  let to: unknown, message: unknown;
  try {
    ({ to, message } = await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (typeof to !== "string" || !isDigits(to, 20)) {
    return NextResponse.json(
      { error: "`to` must be a phone number in international format, digits only" },
      { status: 400 }
    );
  }
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      { error: `message must be 1–${MAX_TEXT_LENGTH} characters` },
      { status: 400 }
    );
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    return NextResponse.json(
      { error: "WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID must be set" },
      { status: 500 }
    );
  }

  // Send via WhatsApp Cloud API. Note: free-form text only delivers inside the
  // 24-hour customer service window; outside it Meta requires a template message.
  const metaRes = await fetch(graphUrl(`${phoneNumberId}/messages`), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    }),
  });

  const metaBody = await metaRes.json().catch(() => null);

  if (!metaRes.ok) {
    return NextResponse.json(
      { error: metaBody?.error?.message ?? "Meta API error" },
      { status: metaRes.status }
    );
  }

  const waMessageId = metaBody?.messages?.[0]?.id ?? `out_${Date.now()}`;

  // Store the sent message so it shows in the conversation
  const { data, error } = await getSupabase()
    .from("whatsapp_messages")
    .insert({
      wa_message_id: waMessageId,
      from_number: to,
      from_name: null,
      message_type: "text",
      body: text,
      direction: "outbound",
      phone_number_id: phoneNumberId,
      timestamp: new Date().toISOString(),
      raw_payload: metaBody,
    })
    .select()
    .single();

  if (error) {
    // Message was sent but we couldn't save it — not a hard failure
    console.error("Failed to save sent message:", error);
  }

  return NextResponse.json({ success: true, message: data });
}
