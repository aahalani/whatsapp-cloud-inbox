import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

// One row per conversation, newest first. See get_contacts() in supabase/schema.sql.
export async function GET() {
  const { data, error } = await getSupabase().rpc("get_contacts");

  if (error) {
    console.error("Failed to load contacts:", error);
    return NextResponse.json({ error: "Failed to load contacts" }, { status: 500 });
  }

  return NextResponse.json({ contacts: data });
}
