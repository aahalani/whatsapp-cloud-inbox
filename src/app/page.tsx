"use client";

import { useCallback, useEffect, useRef, useState, KeyboardEvent } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

type Contact = {
  from_number: string;
  from_name: string | null;
  message_type: string;
  body: string | null;
  media_url: string | null;
  latest_timestamp: string;
  message_count: number;
};

type Message = {
  id: string;
  wa_message_id: string;
  from_number: string;
  from_name: string | null;
  message_type: string;
  body: string | null;
  media_url: string | null;
  media_mime_type: string | null;
  direction: "inbound" | "outbound";
  timestamp: string;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  "bg-emerald-500", "bg-sky-500",    "bg-violet-500",
  "bg-rose-500",    "bg-amber-500",  "bg-pink-500",
  "bg-teal-500",    "bg-indigo-500",
];

function avatarColor(number: string) {
  return AVATAR_COLORS[parseInt(number.slice(-1)) % AVATAR_COLORS.length];
}

function initials(name: string | null, number: string) {
  if (name) return name.slice(0, 2).toUpperCase();
  return number.slice(-2);
}

function formatSidebarTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

function formatBubbleTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDateSeparator(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
}

function messagePreview(msg: Pick<Contact, "message_type" | "body">) {
  const icons: Record<string, string> = {
    image: "📷 Photo", audio: "🎵 Audio", voice: "🎙️ Voice note",
    video: "🎬 Video", sticker: "🎭 Sticker", location: "📍 Location",
    reaction: "Reaction", button: "Button reply", interactive: "Interactive",
  };
  if (msg.message_type === "text") return msg.body ?? "";
  if (msg.message_type === "document") return `📄 ${msg.body ?? "Document"}`;
  return icons[msg.message_type] ?? msg.message_type;
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({ name, number, size = "md" }: { name: string | null; number: string; size?: "sm" | "md" | "lg" }) {
  const sz = { sm: "w-8 h-8 text-xs", md: "w-10 h-10 text-sm", lg: "w-11 h-11 text-sm" }[size];
  return (
    <div className={`${avatarColor(number)} ${sz} rounded-full flex items-center justify-center text-white font-bold flex-shrink-0 select-none`}>
      {initials(name, number)}
    </div>
  );
}

// ─── Media content inside bubble ──────────────────────────────────────────────

function BubbleMedia({ msg }: { msg: Message }) {
  const mediaId = msg.media_url?.startsWith("media:") ? msg.media_url.slice(6) : null;

  if (msg.message_type === "image" && mediaId) {
    return (
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/media/${mediaId}`}
          alt={msg.body ?? "image"}
          className="rounded-xl max-h-64 max-w-full object-contain bg-gray-100"
          loading="lazy"
        />
        {msg.body && <p className="text-sm mt-1.5">{msg.body}</p>}
      </div>
    );
  }
  if ((msg.message_type === "audio" || msg.message_type === "voice") && mediaId) {
    return (
      <div className="flex items-center gap-2 py-0.5">
        <span className="text-base">🎙️</span>
        <audio controls src={`/api/media/${mediaId}`} className="h-8 w-52 accent-emerald-600" />
      </div>
    );
  }
  if (msg.message_type === "video" && mediaId) {
    return (
      <div>
        <video controls src={`/api/media/${mediaId}`} className="rounded-xl max-h-56 max-w-full bg-gray-100" />
        {msg.body && <p className="text-sm mt-1.5">{msg.body}</p>}
      </div>
    );
  }
  if (msg.message_type === "document" && mediaId) {
    const filename = msg.body ?? "document";
    const ext = filename.split(".").pop()?.toUpperCase() ?? "FILE";
    const extStyle: Record<string, string> = {
      PDF:  "bg-red-100 text-red-700 border-red-200",
      DOC:  "bg-blue-100 text-blue-700 border-blue-200",
      DOCX: "bg-blue-100 text-blue-700 border-blue-200",
      XLS:  "bg-green-100 text-green-700 border-green-200",
      XLSX: "bg-green-100 text-green-700 border-green-200",
      PPT:  "bg-orange-100 text-orange-700 border-orange-200",
      PPTX: "bg-orange-100 text-orange-700 border-orange-200",
    };
    return (
      <a
        href={`/api/media/${mediaId}`}
        download={filename}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2.5 p-2.5 rounded-xl border border-black/10 bg-black/5 hover:bg-black/10 transition-colors group"
      >
        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${extStyle[ext] ?? "bg-gray-100 text-gray-600 border-gray-200"}`}>
          {ext}
        </span>
        <span className="text-sm truncate flex-1 max-w-[180px]">{filename}</span>
        <span className="text-gray-400 group-hover:text-gray-700 transition-colors">↓</span>
      </a>
    );
  }
  if (msg.message_type === "location") {
    return (
      <div className="flex items-center gap-2 text-sm">
        <span>📍</span>
        <span>{msg.body ?? "Location"}</span>
      </div>
    );
  }
  return null;
}

// ─── Message bubble ───────────────────────────────────────────────────────────

const MEDIA_TYPES = new Set(["image", "audio", "voice", "video", "document", "location"]);

function MessageBubble({ msg }: { msg: Message }) {
  const isOut = msg.direction === "outbound";
  const isMedia = MEDIA_TYPES.has(msg.message_type);

  return (
    <div className={`flex ${isOut ? "justify-end" : "justify-start"} mb-0.5`}>
      <div
        className={`
          max-w-[65%] px-3 py-2 rounded-2xl shadow-sm
          ${isOut
            ? "bg-[#dcf8c6] rounded-br-sm text-gray-900"
            : "bg-white rounded-bl-sm text-gray-900 border border-gray-100"}
        `}
      >
        {isMedia ? <BubbleMedia msg={msg} /> : (
          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
            {msg.body ?? <span className="italic text-gray-400">{msg.message_type}</span>}
          </p>
        )}
        <p className={`text-[10px] mt-1 text-right leading-none ${isOut ? "text-green-700/70" : "text-gray-400"}`}>
          {formatBubbleTime(msg.timestamp)}
          {isOut && <span className="ml-1">✓✓</span>}
        </p>
      </div>
    </div>
  );
}

// ─── Date separator ───────────────────────────────────────────────────────────

function DateSeparator({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center my-3">
      <span className="text-xs text-gray-500 bg-white/80 px-3 py-1 rounded-full shadow-sm border border-gray-200">
        {label}
      </span>
    </div>
  );
}

// ─── Send bar ─────────────────────────────────────────────────────────────────

function SendBar({ to, onSent }: { to: string; onSent: (msg: Message) => void }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, message: text.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to send");
      setText("");
      if (data.message) onSent(data.message as Message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="border-t border-gray-200 bg-white px-4 py-3 flex-shrink-0">
      {error && (
        <p className="text-xs text-red-500 mb-2 px-1">{error}</p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
          }}
          onKeyDown={handleKey}
          placeholder="Type a message…"
          disabled={sending}
          className="flex-1 resize-none bg-gray-100 rounded-2xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:bg-white transition-colors border border-transparent focus:border-emerald-300 min-h-[42px] max-h-[120px] overflow-y-auto disabled:opacity-50"
        />
        <button
          onClick={send}
          disabled={!text.trim() || sending}
          className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 disabled:bg-gray-200 disabled:text-gray-400 text-white flex items-center justify-center flex-shrink-0 transition-colors"
        >
          {sending ? (
            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
          ) : (
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 translate-x-0.5">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          )}
        </button>
      </div>
      <p className="text-[10px] text-gray-400 mt-1.5 px-1">
        Press Enter to send · Shift+Enter for new line
      </p>
    </div>
  );
}

// ─── Empty states ──────────────────────────────────────────────────────────────

function NoConversationSelected({ count }: { count: number }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-8 gap-4 bg-[#f0f2f5]">
      <div className="w-24 h-24 rounded-full bg-white shadow-sm flex items-center justify-center text-5xl">
        💬
      </div>
      <div>
        <h3 className="text-gray-700 font-semibold text-xl mb-1">WhatsApp Inbox</h3>
        <p className="text-gray-400 text-sm">
          {count > 0 ? "Select a conversation to start reading" : "No messages received yet"}
        </p>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Home() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [search, setSearch] = useState("");
  const [contactsLoading, setContactsLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchContacts = useCallback(async () => {
    try {
      const res = await fetch("/api/contacts");
      if (!res.ok) return;
      const { contacts: data } = await res.json();
      setContacts(data ?? []);
    } finally {
      setContactsLoading(false);
    }
  }, []);

  const fetchMessages = useCallback(async (number: string) => {
    try {
      const res = await fetch(`/api/messages?from=${encodeURIComponent(number)}&limit=100`);
      if (!res.ok) return;
      const { messages: data } = await res.json();
      setMessages((data as Message[]).reverse());
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  const selectConversation = (number: string) => {
    if (number === selected) return;
    setMessages([]);
    setMessagesLoading(true);
    setSelected(number);
  };

  useEffect(() => { fetchContacts(); }, [fetchContacts]);

  useEffect(() => {
    if (!selected) return;
    fetchMessages(selected);
  }, [selected, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const id = setInterval(() => {
      fetchContacts();
      if (selected) fetchMessages(selected);
    }, 8000);
    return () => clearInterval(id);
  }, [fetchContacts, fetchMessages, selected]);

  const filtered = contacts.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.from_number.includes(q) ||
      (c.from_name ?? "").toLowerCase().includes(q) ||
      (c.body ?? "").toLowerCase().includes(q)
    );
  });

  const selectedContact = contacts.find((c) => c.from_number === selected) ?? null;

  // Build rows with date separators
  type Row = { type: "msg"; msg: Message } | { type: "sep"; label: string };
  const rows: Row[] = [];
  let lastDateStr = "";
  for (const msg of messages) {
    const ds = new Date(msg.timestamp).toDateString();
    if (ds !== lastDateStr) {
      rows.push({ type: "sep", label: formatDateSeparator(msg.timestamp) });
      lastDateStr = ds;
    }
    rows.push({ type: "msg", msg });
  }

  const handleSent = (msg: Message) => {
    setMessages((prev) => [...prev, msg]);
    setContacts((prev) =>
      prev
        .map((c) =>
          c.from_number === msg.from_number
            ? { ...c, body: msg.body, message_type: "text", latest_timestamp: msg.timestamp, message_count: c.message_count + 1 }
            : c
        )
        .sort((a, b) => new Date(b.latest_timestamp).getTime() - new Date(a.latest_timestamp).getTime())
    );
  };

  return (
    <div className="h-screen flex overflow-hidden bg-[#f0f2f5]">
      {/* ── Left sidebar ─────────────────────────────────────────────────────── */}
      <div className="w-[340px] flex-shrink-0 flex flex-col bg-white border-r border-gray-200">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-emerald-500 flex items-center justify-center text-white text-base font-bold">
                W
              </div>
              <div>
                <h1 className="font-bold text-gray-900 text-[15px] leading-none">WhatsApp Inbox</h1>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {contactsLoading ? "Loading…" : `${contacts.length} conversation${contacts.length !== 1 ? "s" : ""}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={fetchContacts}
                title="Refresh"
                className="w-8 h-8 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors flex items-center justify-center text-lg"
              >
                ↻
              </button>
              <button
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST" });
                  window.location.href = "/login";
                }}
                title="Sign out"
                className="w-8 h-8 rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors flex items-center justify-center text-sm"
              >
                ⏻
              </button>
            </div>
          </div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">🔍</span>
            <input
              type="search"
              placeholder="Search or start a new chat"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-gray-100 border border-transparent rounded-lg pl-9 pr-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:bg-white focus:border-emerald-300 focus:ring-1 focus:ring-emerald-300 transition-colors"
            />
          </div>
        </div>

        {/* Contact list */}
        <div className="flex-1 overflow-y-auto">
          {contactsLoading ? (
            <div className="pt-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-3 px-4 py-3 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-gray-200 flex-shrink-0" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 bg-gray-200 rounded w-1/2" />
                    <div className="h-3 bg-gray-200 rounded w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-center px-6">
              <p className="text-gray-400 text-sm">
                {search ? "No results found" : "No conversations yet"}
              </p>
            </div>
          ) : (
            filtered.map((c) => {
              const isActive = selected === c.from_number;
              return (
                <button
                  key={c.from_number}
                  onClick={() => selectConversation(c.from_number)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors border-b border-gray-100 ${
                    isActive ? "bg-[#f0fdf4]" : "hover:bg-gray-50"
                  }`}
                >
                  <Avatar name={c.from_name} number={c.from_number} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="font-semibold text-[14px] text-gray-900 truncate">
                        {c.from_name ?? `+${c.from_number}`}
                      </span>
                      <span className="text-[11px] text-gray-400 flex-shrink-0">
                        {formatSidebarTime(c.latest_timestamp)}
                      </span>
                    </div>
                    {c.from_name && (
                      <p className="text-[11px] text-gray-400 truncate leading-none mb-0.5">
                        +{c.from_number}
                      </p>
                    )}
                    <p className="text-[13px] text-gray-500 truncate">
                      {messagePreview(c)}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ── Right panel ──────────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0">
        {!selected ? (
          <NoConversationSelected count={contacts.length} />
        ) : (
          <>
            {/* Conversation header */}
            <div className="flex items-center gap-3 px-5 py-3 bg-white border-b border-gray-200 flex-shrink-0 shadow-sm">
              {selectedContact && (
                <>
                  <Avatar name={selectedContact.from_name} number={selectedContact.from_number} size="lg" />
                  <div className="flex-1 min-w-0">
                    <h2 className="font-semibold text-gray-900 text-[15px] leading-none truncate">
                      {selectedContact.from_name ?? `+${selectedContact.from_number}`}
                    </h2>
                    <p className="text-xs text-gray-400 mt-1">
                      {selectedContact.from_name ? `+${selectedContact.from_number} · ` : ""}
                      {selectedContact.message_count} message{selectedContact.message_count !== 1 ? "s" : ""}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Messages area */}
            <div
              className="flex-1 overflow-y-auto px-4 py-3"
              style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23e2e8e4' fill-opacity='0.3'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")", backgroundColor: "#e5ddd5" }}
            >
              {messagesLoading ? (
                <div className="flex flex-col gap-3 pt-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className={`flex ${i % 2 === 0 ? "justify-start" : "justify-end"} animate-pulse`}>
                      <div className="bg-white rounded-2xl h-10 w-48 shadow-sm" />
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {rows.map((row, i) =>
                    row.type === "sep" ? (
                      <DateSeparator key={`sep-${i}`} label={row.label} />
                    ) : (
                      <MessageBubble key={row.msg.id} msg={row.msg} />
                    )
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Send bar */}
            <SendBar to={selected} onSent={handleSent} />
          </>
        )}
      </div>
    </div>
  );
}
