// Shared helpers for talking to the WhatsApp Cloud API (Meta Graph API).

// Meta retires Graph API versions roughly two years after release.
// Override with GRAPH_API_VERSION when a newer version is available.
const GRAPH_API_VERSION = process.env.GRAPH_API_VERSION ?? "v23.0";

export function graphUrl(path: string): string {
  return `https://graph.facebook.com/${GRAPH_API_VERSION}/${path}`;
}

/** Meta media IDs and phone numbers (E.164 without "+") are digits only. */
export function isDigits(value: string, maxLength = 32): boolean {
  return value.length > 0 && value.length <= maxLength && /^\d+$/.test(value);
}
