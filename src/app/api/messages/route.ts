import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const cursor = searchParams.get("cursor");
  const requested = parseInt(searchParams.get("limit") ?? "50", 10);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 100) : 50;
  const search = searchParams.get("q");
  const from = searchParams.get("from");

  let query = getSupabase()
    .from("whatsapp_messages")
    .select("*")
    .order("timestamp", { ascending: false })
    .limit(limit);

  if (cursor) {
    if (Number.isNaN(Date.parse(cursor))) {
      return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
    }
    query = query.lt("timestamp", cursor);
  }
  if (search) {
    // Escape LIKE wildcards so the search is a plain substring match
    const escaped = search.replace(/[\\%_]/g, (c) => `\\${c}`);
    query = query.ilike("body", `%${escaped}%`);
  }
  if (from) {
    query = query.eq("from_number", from);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to load messages:", error);
    return NextResponse.json({ error: "Failed to load messages" }, { status: 500 });
  }

  return NextResponse.json({
    messages: data,
    nextCursor: data.length === limit ? data[data.length - 1].timestamp : null,
  });
}
