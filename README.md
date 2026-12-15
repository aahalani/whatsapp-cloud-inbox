# WhatsApp Cloud Inbox

A self-hosted, WhatsApp-Web-style inbox for the **WhatsApp Business Cloud API**. It receives every incoming message through Meta's webhook, stores it in Postgres, and gives your team a password-protected dashboard to read conversations, view media and reply.

Built with Next.js, Inngest and Supabase. Deploys to Vercel, Railway, Render or any Node host.

> Not affiliated with or endorsed by Meta or WhatsApp.

## Features

- **Every message type**: text, images, audio and voice notes, video, documents, locations, reactions, button and list replies
- **Media proxy**: Meta media URLs need an access token, so the app streams them through `/api/media/<id>` for display in the browser
- **Replies**: send text replies from the dashboard; sent messages are stored alongside the conversation
- **Reliable ingestion**: the webhook checks Meta's `X-Hub-Signature-256` signature and hands each event to an Inngest function with retries; message IDs make webhook retries idempotent
- **Simple auth**: one dashboard password, HMAC-signed session cookies, and a login rate limit

## How it works

```
Meta Cloud API
  │  POST /api/webhook/whatsapp   (signature verified)
  ▼
Inngest event  whatsapp/message.received
  │
  ▼
Inngest function  process-whatsapp-message
  │  upsert into whatsapp_messages (deduped on wa_message_id)
  ▼
Supabase Postgres
  │
  ▼
Dashboard  /   (refreshes every 8 s)
```

## Quick start

### 1. Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project (the free tier is fine)
- A [Meta developer app](https://developers.facebook.com/apps/) with the WhatsApp product added
- An [Inngest](https://www.inngest.com) account for production (local dev uses the free Dev Server)

### 2. Install

```bash
git clone https://github.com/aahalani/whatsapp-cloud-inbox.git
cd whatsapp-cloud-inbox
npm install
cp .env.example .env.local
```

Fill in `.env.local`. Every variable is explained in [`.env.example`](.env.example).

### 3. Create the database

Open the Supabase **SQL editor** and run [`supabase/schema.sql`](supabase/schema.sql). It creates the `whatsapp_messages` table, its indexes and the `get_contacts()` function the sidebar uses.

### 4. Run locally

```bash
npm run dev
# in a second terminal
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

Open http://localhost:3000 and sign in with `DASHBOARD_PASSWORD`.

To receive real messages locally, expose port 3000 with a tunnel such as [ngrok](https://ngrok.com) (`ngrok http 3000`) and use the HTTPS URL in the next step.

### 5. Connect the Meta webhook

In the Meta App Dashboard, go to **WhatsApp → Configuration → Webhook**:

1. **Callback URL**: `https://<your-domain>/api/webhook/whatsapp`
2. **Verify token**: the value of `WHATSAPP_VERIFY_TOKEN`
3. Under webhook fields, subscribe to **messages**

Send a WhatsApp message to your business number and it should appear in the dashboard within a few seconds.

## Deploying

The app is a standard Next.js app. Set every variable from `.env.example` in your host, then [sync your app with Inngest](https://www.inngest.com/docs/apps/cloud) by pointing it at `https://<your-domain>/api/inngest`.

## Configuration

| Variable | Required | Description |
|---|---|---|
| `DASHBOARD_PASSWORD` | yes | Password for the dashboard |
| `AUTH_SECRET` | yes | 32+ random characters for signing sessions (`openssl rand -hex 32`) |
| `SUPABASE_URL` | yes | Your Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Supabase service role key (server-side only) |
| `WHATSAPP_VERIFY_TOKEN` | yes | Any string; must match the webhook settings in Meta |
| `WHATSAPP_APP_SECRET` | yes | Meta app secret, used to verify webhook signatures |
| `WHATSAPP_ACCESS_TOKEN` | yes | Graph API token for sending messages and fetching media |
| `WHATSAPP_PHONE_NUMBER_ID` | yes | ID of the business number you send from |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | production | From the Inngest dashboard |
| `GRAPH_API_VERSION` | no | Defaults to `v23.0` |

## API routes

All routes except the webhook, Inngest and auth endpoints require a signed-in session.

| Route | Method | Description |
|---|---|---|
| `/api/webhook/whatsapp` | GET | Meta webhook verification handshake |
| `/api/webhook/whatsapp` | POST | Receives webhook events from Meta |
| `/api/inngest` | GET/POST/PUT | Inngest function handler |
| `/api/contacts` | GET | One row per conversation, newest first |
| `/api/messages` | GET | Paginated messages (`?from=`, `?q=`, `?cursor=`, `?limit=`) |
| `/api/send` | POST | Send a text reply: `{ "to": "15551234567", "message": "Hi" }` |
| `/api/media/:id` | GET | Streams a media file from Meta |
| `/api/auth/login`, `/api/auth/logout` | POST | Start or end a dashboard session |

## Limitations

- **One shared login.** There are no per-user accounts or roles.
- **The 24-hour rule.** WhatsApp only delivers free-form replies within 24 hours of the customer's last message. Template messages aren't supported yet.
- **Delivery statuses** (sent, delivered, read) are received but not stored yet.
- **The login rate limit is in memory**, per server instance. On serverless or multi-instance hosts, put a shared limiter (for example Upstash) or your platform's WAF in front of `/api/auth/login`.

Contributions that tackle any of these are welcome.

## Contributing

Issues and pull requests are welcome. Before opening a PR, run:

```bash
npm run lint
npm run typecheck
npm run build
```

## License

[MIT](LICENSE)
