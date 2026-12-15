import { inngest } from "./client";
import { getSupabase } from "@/lib/supabase";

type WhatsAppEntry = {
  id: string;
  changes: Array<{
    value: {
      messaging_product: string;
      metadata: {
        display_phone_number: string;
        phone_number_id: string;
      };
      contacts?: Array<{
        profile: { name: string };
        wa_id: string;
      }>;
      messages?: Array<{
        from: string;
        id: string;
        timestamp: string;
        type: string;
        text?: { body: string };
        image?: { id: string; mime_type: string; sha256: string; caption?: string };
        audio?: { id: string; mime_type: string };
        video?: { id: string; mime_type: string; caption?: string };
        document?: { id: string; filename: string; mime_type: string };
        sticker?: { id: string; mime_type: string };
        location?: { latitude: number; longitude: number; name?: string; address?: string };
        reaction?: { message_id: string; emoji: string };
        button?: { payload: string; text: string };
        interactive?: { type: string; button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string } };
      }>;
      statuses?: Array<{
        id: string;
        status: string;
        timestamp: string;
        recipient_id: string;
      }>;
    };
    field: string;
  }>;
};

export const processWhatsAppMessage = inngest.createFunction(
  {
    id: "process-whatsapp-message",
    name: "Process WhatsApp Message",
    triggers: [{ event: "whatsapp/message.received" }],
  },
  async ({ event, step }) => {
    const { entry, raw_payload } = event.data as {
      entry: WhatsAppEntry;
      raw_payload: object;
    };

    await step.run("save-messages-to-db", async () => {
      for (const change of entry.changes) {
        if (change.field !== "messages") continue;
        const value = change.value;
        const messages = value.messages ?? [];
        const contacts = value.contacts ?? [];
        const phoneNumberId = value.metadata.phone_number_id;

        for (const msg of messages) {
          const contact = contacts.find((c) => c.wa_id === msg.from);
          const fromName = contact?.profile?.name ?? null;

          let body: string | null = null;
          let mediaUrl: string | null = null;
          let mediaMimeType: string | null = null;

          switch (msg.type) {
            case "text":
              body = msg.text?.body ?? null;
              break;
            case "image":
              body = msg.image?.caption ?? null;
              mediaMimeType = msg.image?.mime_type ?? null;
              mediaUrl = `media:${msg.image?.id}`;
              break;
            case "audio":
              mediaMimeType = msg.audio?.mime_type ?? null;
              mediaUrl = `media:${msg.audio?.id}`;
              break;
            case "video":
              body = msg.video?.caption ?? null;
              mediaMimeType = msg.video?.mime_type ?? null;
              mediaUrl = `media:${msg.video?.id}`;
              break;
            case "document":
              body = msg.document?.filename ?? null;
              mediaMimeType = msg.document?.mime_type ?? null;
              mediaUrl = `media:${msg.document?.id}`;
              break;
            case "location":
              body = [
                msg.location?.name,
                msg.location?.address,
                `${msg.location?.latitude},${msg.location?.longitude}`,
              ]
                .filter(Boolean)
                .join(" — ");
              break;
            case "reaction":
              body = `Reacted ${msg.reaction?.emoji} to message ${msg.reaction?.message_id}`;
              break;
            case "button":
              body = msg.button?.text ?? null;
              break;
            case "interactive":
              body =
                msg.interactive?.button_reply?.title ??
                msg.interactive?.list_reply?.title ??
                null;
              break;
          }

          const { error } = await getSupabase().from("whatsapp_messages").upsert(
            {
              wa_message_id: msg.id,
              from_number: msg.from,
              from_name: fromName,
              message_type: msg.type,
              body,
              media_url: mediaUrl,
              media_mime_type: mediaMimeType,
              phone_number_id: phoneNumberId,
              direction: "inbound",
              timestamp: new Date(parseInt(msg.timestamp) * 1000).toISOString(),
              raw_payload,
            },
            { onConflict: "wa_message_id" }
          );

          if (error) {
            console.error("Failed to save message:", error);
            throw new Error(`DB upsert failed: ${error.message}`);
          }
        }
      }
    });

    return { success: true };
  }
);

export const functions = [processWhatsAppMessage];
