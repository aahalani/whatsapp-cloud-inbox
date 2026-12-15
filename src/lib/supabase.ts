import { createClient, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/**
 * Server-side Supabase client using the service role key — never import this
 * from client components. Created lazily so `next build` works without env vars.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  }
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

export type WhatsAppMessage = {
  id: string;
  wa_message_id: string;
  from_number: string;
  from_name: string | null;
  message_type: string;
  body: string | null;
  media_url: string | null;
  media_mime_type: string | null;
  phone_number_id: string;
  direction: "inbound" | "outbound";
  timestamp: string;
  raw_payload: object;
  created_at: string;
};
