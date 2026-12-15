import { NextRequest, NextResponse } from "next/server";
import { graphUrl, isDigits } from "@/lib/whatsapp";

// Fetches media from Meta's Graph API and streams it back to the browser.
// Meta media URLs require an Authorization header — they cannot be used directly in <img> or <audio> src.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isDigits(id)) {
    return new NextResponse("Invalid media id", { status: 400 });
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!token) {
    return new NextResponse("WHATSAPP_ACCESS_TOKEN not configured", { status: 500 });
  }

  // Step 1: resolve the media ID to a temporary download URL
  const metaRes = await fetch(graphUrl(id), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!metaRes.ok) {
    return new NextResponse("Failed to resolve media URL from Meta", {
      status: metaRes.status,
    });
  }

  const { url } = (await metaRes.json()) as { url?: string };

  // Only send the access token to Meta-owned hosts
  let host = "";
  try {
    const parsed = new URL(url ?? "");
    host = parsed.protocol === "https:" ? parsed.hostname : "";
  } catch {}
  if (!host.endsWith(".fbsbx.com") && !host.endsWith(".facebook.com")) {
    return new NextResponse("Unexpected media host from Meta", { status: 502 });
  }

  // Step 2: download the actual file
  const fileRes = await fetch(url!, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!fileRes.ok) {
    return new NextResponse("Failed to download media from Meta", {
      status: fileRes.status,
    });
  }

  const contentType = fileRes.headers.get("content-type") ?? "application/octet-stream";

  return new NextResponse(fileRes.body, {
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      // Cache for 1 hour — Meta temp URLs expire but our proxy URL stays stable
      "Cache-Control": "private, max-age=3600",
    },
  });
}
