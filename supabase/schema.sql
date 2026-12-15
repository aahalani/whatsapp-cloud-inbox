-- WhatsApp Cloud Inbox — database schema.
-- Run once in the Supabase SQL editor (or `psql`) for a new project.

create table if not exists public.whatsapp_messages (
  id               uuid primary key default gen_random_uuid(),
  wa_message_id    text not null unique,           -- Meta message id; dedupes webhook retries
  from_number      text not null,                  -- the other party's number (sender or recipient)
  from_name        text,                           -- WhatsApp profile name, inbound only
  message_type     text not null,                  -- text, image, audio, video, document, ...
  body             text,                           -- text, caption, filename, or summary
  media_url        text,                           -- "media:<media-id>", fetched via /api/media/<id>
  media_mime_type  text,
  phone_number_id  text not null,                  -- your WhatsApp Business number id
  direction        text not null default 'inbound'
                   check (direction in ('inbound', 'outbound')),
  timestamp        timestamptz not null,
  raw_payload      jsonb,
  created_at       timestamptz not null default now()
);

create index if not exists whatsapp_messages_from_ts_idx
  on public.whatsapp_messages (from_number, timestamp desc);
create index if not exists whatsapp_messages_ts_idx
  on public.whatsapp_messages (timestamp desc);

-- The app talks to this table with the service role key only.
-- Enabling RLS with no policies blocks the public anon key from reading messages.
alter table public.whatsapp_messages enable row level security;

-- One row per conversation: latest message plus a message count.
create or replace function public.get_contacts()
returns table (
  from_number      text,
  from_name        text,
  message_type     text,
  body             text,
  media_url        text,
  latest_timestamp timestamptz,
  message_count    bigint
)
language sql
stable
as $$
  with latest as (
    select distinct on (m.from_number)
      m.from_number, m.message_type, m.body, m.media_url, m.timestamp
    from public.whatsapp_messages m
    order by m.from_number, m.timestamp desc
  ),
  stats as (
    select
      m.from_number,
      count(*) as message_count,
      (array_agg(m.from_name order by m.timestamp desc)
         filter (where m.from_name is not null))[1] as from_name
    from public.whatsapp_messages m
    group by m.from_number
  )
  select l.from_number, s.from_name, l.message_type, l.body, l.media_url,
         l.timestamp as latest_timestamp, s.message_count
  from latest l
  join stats s using (from_number)
  order by l.timestamp desc;
$$;

revoke execute on function public.get_contacts() from public, anon, authenticated;
