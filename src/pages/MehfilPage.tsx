import { useEffect, useRef, useState } from "react";
import { Radio, Send, Sparkles, Users } from "lucide-react";
import {
  getBackdropPreset,
  getFontMeta,
  MEHFIL_ROOMS,
} from "@shared/catalog";
import type {
  DraftVerse,
  MehfilMessage,
  MehfilServerEvent,
  UserProfile,
} from "@shared/types";

interface MehfilPageProps {
  user: UserProfile | null;
  activeDraft: DraftVerse;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
}

const APPLAUSE = [
  { id: "wahwah", label: "Wah Wah!", glyph: "✦" },
  { id: "irshad", label: "Irshad!", glyph: "☾" },
  { id: "kyabaat", label: "Kya Baat!", glyph: "✨" },
  { id: "heart", label: "Dil!", glyph: "♥" },
];

interface FloatingBurst {
  id: number;
  label: string;
  left: number;
}

export function MehfilPage({ user, activeDraft, toast }: MehfilPageProps) {
  const [roomId, setRoomId] = useState(MEHFIL_ROOMS[0].id);
  const [messages, setMessages] = useState<MehfilMessage[]>([]);
  const [online, setOnline] = useState(1);
  const [connected, setConnected] = useState(false);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [penName, setPenName] = useState(user?.displayName || "");
  const [bursts, setBursts] = useState<FloatingBurst[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (user?.displayName) setPenName(user.displayName);
  }, [user]);

  useEffect(() => {
    let closedByUser = false;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/api/mehfil/${encodeURIComponent(roomId)}/ws`);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => {
      if (!closedByUser) setConnected(false);
    };
    ws.onerror = () => {
      setConnected(false);
    };
    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data) as MehfilServerEvent;
        if (data.type === "init") {
          setMessages(data.messages ?? []);
          setOnline(data.online ?? 1);
          window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        } else if (data.type === "verse" && data.message) {
          setMessages((prev) => [...prev, data.message!]);
          window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        } else if (data.type === "reaction" && data.messageId && data.reaction) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === data.messageId
                ? { ...m, reactions: { ...m.reactions, [data.reaction!]: data.count ?? ((m.reactions[data.reaction!] || 0) + 1) } }
                : m
            )
          );
          const meta = APPLAUSE.find((a) => a.id === data.reaction);
          if (meta) {
            const bid = Date.now() + Math.random();
            setBursts((prev) => [...prev, { id: bid, label: meta.label, left: 18 + Math.random() * 64 }]);
            window.setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== bid)), 2300);
          }
        } else if (data.type === "presence") {
          setOnline(data.online ?? 1);
        } else if (data.type === "error" && data.error) {
          toast(data.error, "error");
        }
      } catch {
        // Ignore malformed frame
      }
    };

    return () => {
      closedByUser = true;
      ws.close();
    };
  }, [roomId]);

  const sendVerse = (e: React.FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (!content) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      toast("Reconnecting to Mehfil room...", "error");
      return;
    }
    const presetId =
      activeDraft.design.backdrop.type === "preset"
        ? activeDraft.design.backdrop.presetId
        : "obsidian-gold";
    wsRef.current.send(
      JSON.stringify({
        type: "verse",
        authorName: penName.trim() || user?.displayName || "Guest Poet",
        avatarColor: user?.avatarColor || "#D4A853",
        title: title.trim(),
        content,
        theme: activeDraft.theme,
        fontId: activeDraft.design.fontId,
        accentColor: activeDraft.design.accentColor,
        backdropPresetId: presetId,
      })
    );
    setText("");
    setTitle("");
  };

  const sendReaction = (messageId: string, reaction: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "reaction", messageId, reaction }));
    }
  };

  const currentRoom = MEHFIL_ROOMS.find((r) => r.id === roomId) ?? MEHFIL_ROOMS[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6 min-h-[calc(100vh-88px)]">
      {/* Room Sidebar */}
      <aside className="space-y-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] flex items-center gap-1.5" style={{ color: "var(--accent)" }}>
            <Radio className="w-3.5 h-3.5" /> Live Mushaira
          </p>
          <h1 className="atelier-serif text-3xl mt-1">The Mehfil</h1>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-muted)" }}>
            Real-time poetry rooms powered by Cloudflare Durable Objects &amp; WebSockets.
          </p>
        </div>

        <div className="space-y-1.5">
          {MEHFIL_ROOMS.map((r) => {
            const active = r.id === roomId;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setRoomId(r.id)}
                className="w-full p-3 rounded-xl border text-left transition-all cursor-pointer"
                style={{
                  borderColor: active ? "var(--accent)" : "var(--line)",
                  background: active ? "var(--accent-soft)" : "var(--bg-elevated)",
                }}
              >
                <p className="text-xs font-semibold" style={{ color: active ? "var(--accent)" : "var(--text)" }}>
                  {r.name}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-subtle)" }}>
                  {r.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        <div className="p-3.5 rounded-xl atelier-surface flex items-center justify-between text-xs">
          <span className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: connected ? "var(--sage)" : "var(--rose)" }}
            />
            {connected ? "Connected live" : "Connecting..."}
          </span>
          <span className="flex items-center gap-1" style={{ color: "var(--accent)" }}>
            <Users className="w-3.5 h-3.5" /> {online}
          </span>
        </div>
      </aside>

      {/* Main live stage */}
      <div className="relative atelier-card flex flex-col overflow-hidden min-h-[580px] max-h-[calc(100vh-110px)]">
        {/* Floating golden applause bursts */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-20">
          {bursts.map((b) => (
            <span
              key={b.id}
              className="animate-applause absolute bottom-28 px-3 py-1 rounded-full text-xs font-semibold shadow-md"
              style={{
                left: `${b.left}%`,
                background: "var(--accent)",
                color: "var(--accent-ink)",
              }}
            >
              ✦ {b.label}
            </span>
          ))}
        </div>

        <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: "var(--line)" }}>
          <div>
            <h2 className="atelier-serif text-xl">{currentRoom.name}</h2>
            <p className="text-[11px]" style={{ color: "var(--text-subtle)" }}>{currentRoom.subtitle}</p>
          </div>
          {activeDraft.content.trim() && (
            <button
              type="button"
              onClick={() => {
                setTitle(activeDraft.title);
                setText(activeDraft.content);
                toast("Pulled current Studio verse into Mehfil", "info");
              }}
              className="atelier-btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              Import from Studio
            </button>
          )}
        </div>

        {/* Verse feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => {
            const preset = getBackdropPreset(m.backdropPresetId);
            const font = getFontMeta(m.fontId);
            return (
              <div
                key={m.id}
                className="rounded-2xl border p-5 space-y-3"
                style={{
                  borderColor: `${m.accentColor}40`,
                  background: `linear-gradient(${preset.angle}deg, ${preset.base[0]}, ${preset.base[1]})`,
                  color: preset.isLight ? "#241E18" : "#F5EEE0",
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold"
                      style={{ background: m.avatarColor, color: "#120F0B" }}
                    >
                      {m.authorName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="font-medium">{m.authorName}</span>
                    {m.authorTier === "pro" && (
                      <span
                        title="Atelier Pro Poet"
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider"
                        style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                      >
                        ✦ Pro
                      </span>
                    )}
                    {m.authorHandle && <span className="opacity-60">@{m.authorHandle}</span>}
                  </div>
                  <span className="text-[10px] opacity-55">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>

                {m.title && (
                  <p className="text-[11px] uppercase tracking-[0.2em]" style={{ color: m.accentColor }}>
                    {m.title}
                  </p>
                )}
                <p
                  className="whitespace-pre-line text-lg leading-relaxed"
                  style={{ fontFamily: font.family }}
                  dir={font.script === "arabic" ? "rtl" : "ltr"}
                >
                  {m.content}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {APPLAUSE.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => sendReaction(m.id, a.id)}
                      className="px-2.5 py-1 rounded-full text-[11px] border cursor-pointer transition-transform active:scale-95 hover:bg-white/10"
                      style={{
                        borderColor: `${m.accentColor}44`,
                        color: preset.isLight ? "#241E18" : "#F5EEE0",
                      }}
                    >
                      {a.glyph} {a.label} {m.reactions[a.id] ? `· ${m.reactions[a.id]}` : ""}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form onSubmit={sendVerse} className="p-4 border-t space-y-2.5" style={{ borderColor: "var(--line)", background: "var(--bg-panel)" }}>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={penName}
              onChange={(e) => setPenName(e.target.value)}
              placeholder="Your pen name"
              className="atelier-input px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Couplet title (optional)"
              className="atelier-input px-3 py-1.5 text-xs"
            />
          </div>
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  sendVerse(e);
                }
              }}
              placeholder="Recite a couplet to the Mehfil… (⌘+Enter to send)"
              className="atelier-input flex-1 px-3 py-2 text-xs resize-none"
            />
            <button type="submit" className="atelier-btn-gold px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer self-end h-10">
              <Send className="w-3.5 h-3.5" />
              Recite
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
