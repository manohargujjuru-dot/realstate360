import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  History,
  ChevronRight,
  ChevronDown,
  Plus,
  Sparkles,
  LayoutGrid,
  Building2,
  Trash2,
  X,
} from "lucide-react";
import {
  catalogue,
  projectOptions,
  projectKey,
  destination,
  pageGuide,
  imagePath,
  type ProjectKey,
} from "../catalog.mjs";
import { plots, siteHeight } from "../../plots/viewData";
import { Plate } from "../../plots/TourPlate";
import { PlotImage } from "../../plots/Plate";
import "./chatbot.css";

interface Media {
  image?: string;
  fallback?: string;
  block?: string;
  project?: ProjectKey;
  subtitle?: string;
}
interface OptionItem extends Media {
  label: string;
  query: string;
}

interface OptionGroup {
  label?: string;
  items: OptionItem[];
}

interface NavAction {
  label: string;
  to: string;
  primary?: boolean;
}

interface PropertyCardData extends Media {
  plot?: string;
  query?: string;
  title: string;
  description?: string;
  fields: Array<{ label: string; value: string }>;
}

interface GalleryImage {
  src: string;
  caption: string;
  category?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  card?: PropertyCardData;
  cards?: PropertyCardData[];
  options?: OptionGroup;
  actions?: NavAction[];
  galleryImages?: GalleryImage[];
  time: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  updated_at: string;
  message_count: number;
}

interface ChatbotWidgetProps {
  routePath?: string;
  onNavigate?: (to: string) => void;
}

const VISITOR_KEY = "avara_visitor_id";
const ACTIVE_CONV_KEY = "avara_active_conv_id";
const WELCOME_DISMISSED_KEY = "avara_welcome_dismissed";

const WELCOME_MESSAGE = "Which project would you like to explore?";
const FIXED_SUGGESTIONS: OptionItem[] = [
  { label: "Explore Our Projects", query: "Explore our projects" },
  { label: "The Meadows – Plots", query: "Tell me about The Meadows" },
  { label: "The Horizon – Apartments", query: "Tell me about The Horizon" },
  { label: "IndoHouse – Villas", query: "Tell me about IndoHouse villas" },
  { label: "About AVARA", query: "Tell me about AVARA Builders" },
  { label: "Explore Our Gallery", query: "Explore our gallery" },
  { label: "Contact AVARA", query: "How can I contact AVARA?" },
  { label: "Floor Plans", query: "Tell me about the floor plans" },
  { label: "Amenities", query: "What amenities are available?" },
];

function nowTime(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
    const fresh = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function FormattedMessage({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (keyPrefix: string) => {
    if (bullets.length === 0) return;
    nodes.push(
      <ul key={`${keyPrefix}-ul`} className="avara-chat-list">
        {bullets.map((b, idx) => (
          <li key={idx}>{renderInline(b)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushBullets(`l-${idx}`);
      return;
    }
    if (/^[-•]\s+/.test(line)) {
      bullets.push(line.replace(/^[-•]\s+/, ""));
      return;
    }
    flushBullets(`l-${idx}`);
    if (/^#{1,3}\s+/.test(line)) {
      nodes.push(
        <div key={`h-${idx}`} className="avara-chat-heading">
          {renderInline(line.replace(/^#{1,3}\s+/, ""))}
        </div>,
      );
      return;
    }
    nodes.push(
      <p key={`p-${idx}`} className="avara-chat-para">
        {renderInline(line)}
      </p>,
    );
  });
  flushBullets("end");
  return <div className="avara-chat-rich">{nodes}</div>;
}

function Photo({ media, alt }: { media: Media; alt: string }) {
  const key = media.project || projectKey(alt);
  const site = key ? catalogue[key] : undefined;
  const sources = [
    ...new Set(
      [media.image, media.fallback, site?.image, site?.backup]
        .map(imagePath)
        .filter(Boolean),
    ),
  ];
  const [failed, setFailed] = useState<string[]>([]);
  const src = sources.find((v) => !failed.includes(v));
  if (src === "/plots-plan.webp" || src === "/plots-aerial.webp")
    return (
      <svg
        width="100%"
        height="100%"
        role="img"
        aria-label={alt}
        viewBox={"0 0 1344 " + siteHeight}
      >
        <Plate plan={src === "/plots-plan.webp"} />
      </svg>
    );
  if (!src)
    return (
      <span className="avara-placeholder" title="Project photo unavailable">
        <Building2 size={22} />
        <span>Photo unavailable</span>
      </span>
    );
  const address =
    src.startsWith("/") && !src.startsWith("/uploads/")
      ? import.meta.env.BASE_URL + src.slice(1)
      : src;
  return (
    <img
      src={address}
      alt={alt}
      className={src.includes("_floor_plan.") ? "avara-plan" : ""}
      onError={() => setFailed((v) => v.concat(src))}
    />
  );
}
function BlockImage({ block }: { block: string }) {
  const shapes = plots
    .filter((p) => p.block === block)
    .map((p) => "M" + p.shape.join(" ") + "Z")
    .join(" ");
  return (
    <svg
      role="img"
      aria-label={"Block " + block}
      width="100%"
      height="100%"
      viewBox={"0 0 1344 " + siteHeight}
    >
      <Plate />
      <path
        d={"M0 0H1344V800H0Z " + shapes}
        fill="#071a29a8"
        fillRule="evenodd"
      />
      <path d={shapes} fill="none" stroke="#ffe0a1" strokeWidth="4" />
    </svg>
  );
}
type Preview = (media: Media, label: string, plot?: string) => void;
function PropertyCard({
  card,
  preview,
  choose,
  disabled,
}: {
  card: PropertyCardData;
  preview: Preview;
  choose: (query: string, label: string) => void;
  disabled: boolean;
}) {
  // Earlier conversations stored floor cards with configuration but no image.
  const config = [card.title, ...card.fields.map((f) => f.value)]
    .join(" ")
    .match(/\b([23])\s*bhk\b/i);
  if (config && !card.project?.includes("indo") && !card.image)
    card = {
      ...card,
      project: "horizon",
      image: "/" + config[1] + "bhk_floor_plan.png",
    };
  const plot = plots.find((p) => p.code === card.plot);
  const media =
    card.image ||
    projectKey(card.title) ||
    card.project ||
    card.block ||
    card.plot;
  const query = card.query;
  if (query)
    return (
      <button
        className="avara-chat-card avara-unit"
        type="button"
        disabled={disabled}
        onClick={() => choose(query, card.title)}
      >
        <Photo media={card} alt="" />
        <strong>
          {card.title}
          <ChevronRight size={15} />
        </strong>
        <span>{card.fields.map((f) => f.value).join(" · ")}</span>
      </button>
    );
  return (
    <div className="avara-chat-card">
      {media && (
        <button
          type="button"
          className="avara-chat-card-media"
          aria-label={"Enlarge " + card.title}
          onClick={() => preview(card, card.title, plot?.code)}
        >
          {plot ? (
            <PlotImage plot={plot} />
          ) : card.block ? (
            <BlockImage block={card.block} />
          ) : (
            <Photo media={card} alt={card.title} />
          )}
        </button>
      )}
      <div className="avara-chat-card-body">
        <div className="avara-chat-card-title">{card.title}</div>
        {card.subtitle && (
          <div className="avara-chat-card-sub">{card.subtitle}</div>
        )}
        {card.description && (
          <div className="avara-chat-card-desc">{card.description}</div>
        )}
        {card.fields.length > 0 && (
          <div className="avara-chat-card-grid">
            {card.fields.map((f) => (
              <div key={f.label} className="avara-chat-card-row">
                <span>{f.label}</span>
                <strong>{f.value}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InteractiveOptionChips({
  options,
  disabled,
  onSelect,
}: {
  options: OptionGroup;
  disabled: boolean;
  onSelect: (item: OptionItem) => void;
}) {
  const items = options.items.map((item) => {
    const known = projectOptions.find((p) => p.label === item.label);
    return known ? { ...known, ...item } : item;
  });
  const rich = items.some((item) => item.image || item.subtitle);
  return (
    <div className="avara-chat-options-wrap">
      {options.label && (
        <div className="avara-chat-options-label">{options.label}</div>
      )}
      <div className={"avara-chat-options" + (rich ? " visual" : "")}>
        {items.map((item) => (
          <button
            type="button"
            key={item.query}
            className="avara-chat-option-btn"
            disabled={disabled}
            onClick={() => onSelect(item)}
          >
            {rich && <Photo media={item} alt="" />}
            <span>
              {item.label}
              {rich && item.subtitle && <small>{item.subtitle}</small>}
            </span>
            {rich && <ChevronRight size={16} />}
          </button>
        ))}
      </div>
    </div>
  );
}

function NavigationActions({
  actions,
  onNavigate,
}: {
  actions: NavAction[];
  onNavigate: (to: string) => void;
}) {
  return (
    <div className="avara-chat-nav-actions">
      {actions
        .filter((a) => destination(a.to))
        .map((a) => (
          <button
            key={`${a.label}-${a.to}`}
            type="button"
            className={`avara-chat-nav-btn${a.primary ? " primary" : ""}`}
            onClick={() => onNavigate(a.to)}
          >
            <span>{a.label}</span>
            <ArrowUpRight size={14} />
          </button>
        ))}
    </div>
  );
}

export default function ChatbotWidget({
  routePath,
  onNavigate,
}: ChatbotWidgetProps) {
  const guide = pageGuide(routePath);
  const touring = routePath?.startsWith("/tour/");
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem("avara_chat_open") === "1";
    } catch {
      return false;
    }
  });

  const [showWelcome, setShowWelcome] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [online, setOnline] = useState(false);
  const [topics, setTopics] = useState(false);
  const [lightbox, setLightbox] = useState<{
    media: Media;
    label: string;
    plot?: string;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const preview: Preview = (media, label, plot) =>
    setLightbox({ media, label, plot });
  useEffect(() => {
    if (lightbox) dialog.current?.showModal();
  }, [lightbox]);
  const request = useRef(0);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [visitorId] = useState<string>(getOrCreateVisitorId);
  const [conversationId, setConversationId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_CONV_KEY);
    } catch {
      return null;
    }
  });
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: WELCOME_MESSAGE,
      time: nowTime(),
    },
  ]);

  const listRef = useRef<HTMLDivElement>(null);
  const prevRouteRef = useRef(routePath);
  const scrollPosRef = useRef<number | null>(null);

  const collapsePanel = useCallback(() => {
    if (!open) return;
    if (listRef.current) {
      scrollPosRef.current = listRef.current.scrollTop;
    }
    setTopics(false);
    setLightbox(null);
    setOpen(false);
  }, [open]);

  const dismissWelcome = useCallback(() => {
    setShowWelcome(false);
    try {
      sessionStorage.setItem(WELCOME_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem("avara_chat_open", open ? "1" : "0");
      if (open) sessionStorage.setItem(WELCOME_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
    if (open) setShowWelcome(false);
  }, [open]);

  // Show welcome pop-up once per session after ~3s if chatbot isn't open
  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(WELCOME_DISMISSED_KEY) === "1";
    } catch {
      dismissed = false;
    }
    if (open || dismissed || touring) return;
    const timer = window.setTimeout(() => {
      setShowWelcome(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [open, touring]);

  // Automatically collapse when the visitor navigates to a different route/property page
  useEffect(() => {
    if (routePath && prevRouteRef.current !== routePath) {
      prevRouteRef.current = routePath;
      collapsePanel();
    }
  }, [routePath, collapsePanel]);

  const handleNavigate = useCallback(
    (to: string) => {
      to = destination(to);
      if (!to) return;
      try {
        sessionStorage.setItem("avara_chat_open", "0");
      } catch {
        /* optional storage */
      }
      collapsePanel();
      if (onNavigate) {
        onNavigate(to);
      } else {
        window.location.hash = `#${to}`;
      }
    },
    [onNavigate, collapsePanel],
  );

  const persistActiveConv = useCallback((id: string | null) => {
    setConversationId(id);
    try {
      if (id) localStorage.setItem(ACTIVE_CONV_KEY, id);
      else localStorage.removeItem(ACTIVE_CONV_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/public/chatbot/conversations", {
        headers: { "x-visitor-id": visitorId },
      });
      if (!res.ok) return [];
      const data = await res.json();
      const list: ConversationSummary[] = Array.isArray(data?.conversations)
        ? data.conversations
        : [];
      setConversations(list);
      return list;
    } catch {
      return [];
    }
  }, [visitorId]);

  const loadConversation = useCallback(
    async (id: string) => {
      const token = ++request.current;
      try {
        const res = await fetch(
          `/api/public/chatbot/conversations/${encodeURIComponent(id)}`,
          {
            headers: { "x-visitor-id": visitorId },
          },
        );
        if (token !== request.current) return false;
        if (!res.ok) {
          persistActiveConv(null);
          return false;
        }
        const data = await res.json();
        if (token !== request.current) return false;
        const loaded: ChatMessage[] = (data.messages || []).map(
          (m: {
            id: string;
            role: "user" | "assistant";
            content: string;
            card?: PropertyCardData;
            cards?: PropertyCardData[];
            options?: OptionGroup;
            actions?: NavAction[];
            galleryImages?: GalleryImage[];
            created_at?: string;
          }) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            card: m.card || undefined,
            cards: Array.isArray(m.cards) ? m.cards : undefined,
            options: m.options || undefined,
            galleryImages: m.galleryImages || undefined,
            actions: m.actions?.map((a) => {
              const known = projectKey(a.label.replace(/^Explore /i, ""));
              if (a.to === "/projects" && known)
                return { ...a, to: catalogue[known].page };
              return a;
            }),
            time: nowTime(m.created_at),
          }),
        );
        setMessages(
          loaded.length > 0
            ? loaded
            : [
                {
                  id: "welcome",
                  role: "assistant",
                  content: WELCOME_MESSAGE,
                  time: nowTime(),
                },
              ],
        );
        persistActiveConv(id);
        setShowHistory(false);
        return true;
      } catch {
        return false;
      }
    },
    [visitorId, persistActiveConv],
  );

  useEffect(() => {
    let active = true;
    fetch("/api/public/chatbot/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active) setOnline(Boolean(d?.available));
      })
      .catch(() => {
        if (active) setOnline(false);
      });

    (async () => {
      if (conversationId && active) await loadConversation(conversationId);
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open || showHistory || !listRef.current) return;
    if (scrollPosRef.current !== null) {
      listRef.current.scrollTop = scrollPosRef.current;
      scrollPosRef.current = null;
    } else {
      const list = listRef.current;
      const last = list.lastElementChild;
      const start = last
        ? last.getBoundingClientRect().top -
          list.getBoundingClientRect().top +
          list.scrollTop -
          12
        : list.scrollHeight;
      list.scrollTop = loading
        ? list.scrollHeight
        : Math.min(start, list.scrollHeight - list.clientHeight);
    }
  }, [messages, loading, open, showHistory]);

  async function sendMessage(queryText: string, displayLabel?: string) {
    const trimmed = queryText.trim();
    if (!trimmed || loading) return;
    ++request.current;
    setTopics(false);
    setError("");
    setShowHistory(false);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: displayLabel || trimmed,
      time: nowTime(),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const history = messages
        .filter((m) => m.id !== "welcome")
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

      const res = await fetch("/api/public/chatbot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-visitor-id": visitorId,
        },
        body: JSON.stringify({
          message: trimmed,
          routePath,
          visitorId,
          conversationId,
          history,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429)
        throw new Error("Please wait a minute, then try again.");
      if (!res.ok) {
        throw new Error(data?.error || "Unable to reach AVARA AI Assistant.");
      }
      if (data.conversationId && data.conversationId !== conversationId) {
        persistActiveConv(data.conversationId);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.answer || "No response received.",
          card: data.card,
          cards: Array.isArray(data.cards) ? data.cards : undefined,
          options: data.options,
          actions: data.actions,
          galleryImages: data.galleryImages,
          time: nowTime(),
        },
      ]);
      refreshConversations();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function startNewConversation() {
    ++request.current;
    setTopics(false);
    setError("");
    setShowHistory(false);
    persistActiveConv(null);
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: WELCOME_MESSAGE,
        time: nowTime(),
      },
    ]);
  }

  async function handleDeleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    try {
      const response = await fetch(
        `/api/public/chatbot/conversations/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: { "x-visitor-id": visitorId },
        },
      );
      if (!response.ok) throw new Error();
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        startNewConversation();
      }
    } catch {
      setError("Could not delete conversation.");
    }
  }

  async function handleClearAllHistory() {
    try {
      const response = await fetch("/api/public/chatbot/conversations", {
        method: "DELETE",
        headers: { "x-visitor-id": visitorId },
      });
      if (!response.ok) throw new Error();
      setConversations([]);
      startNewConversation();
    } catch {
      setError("Could not clear conversation history.");
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  return (
    <>
      {open && (
        <div
          className={"avara-chat-panel"}
          role="dialog"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape" && !lightbox) {
              if (topics) setTopics(false);
              else if (showHistory) setShowHistory(false);
              else collapsePanel();
            }
          }}
          onKeyUp={(e) => e.stopPropagation()}
          aria-label="AVARA AI Assistant"
        >
          <div className="avara-chat-header">
            <svg
              className="avara-mark"
              viewBox="0 0 52 48"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M2 45 26 3 50 45H40L26 20 12 45H2M8 45 26 13 44 45M17 45 26 29 35 45Z" />
            </svg>
            <div className="avara-chat-title-wrap">
              <span className="avara-chat-title">AVARA</span>
              <span className="avara-chat-subtitle">
                Property guide{online && <i aria-label="Online" />}
              </span>
            </div>
            <div className="avara-chat-actions">
              <button
                type="button"
                className={`avara-chat-icon-btn${showHistory ? " active" : ""}`}
                onClick={() => {
                  setTopics(false);
                  refreshConversations();
                  setShowHistory((s) => !s);
                }}
                disabled={loading}
                title="Conversation history"
                aria-label="Conversation history"
              >
                <History size={15} />
              </button>
              <button
                type="button"
                className="avara-chat-icon-btn"
                onClick={startNewConversation}
                disabled={loading}
                title="New conversation"
                aria-label="New conversation"
              >
                <Plus size={16} />
              </button>
              <button
                type="button"
                className="avara-chat-icon-btn"
                onClick={collapsePanel}
                title="Close"
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <>
            {showHistory ? (
              <div className="avara-chat-history">
                <div className="avara-chat-history-top">
                  <span>Recent Conversations</span>
                  {conversations.length > 0 && (
                    <button
                      type="button"
                      className="avara-chat-clear-all"
                      onClick={handleClearAllHistory}
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {conversations.length === 0 ? (
                  <div className="avara-chat-history-empty">
                    No saved conversations yet. Start chatting below!
                  </div>
                ) : (
                  <div className="avara-chat-history-list">
                    {conversations.map((c) => (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        className={`avara-chat-history-item${c.id === conversationId ? " active" : ""}`}
                        onClick={() => loadConversation(c.id)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === "Enter") loadConversation(c.id);
                        }}
                      >
                        <div className="avara-chat-history-info">
                          <span className="avara-chat-history-title">
                            {c.title}
                          </span>
                          <span className="avara-chat-history-meta">
                            {new Date(c.updated_at).toLocaleDateString()} ·{" "}
                            {c.message_count} msgs
                          </span>
                        </div>
                        <button
                          type="button"
                          className="avara-chat-history-del"
                          onClick={(e) => handleDeleteConversation(c.id, e)}
                          title="Delete conversation"
                          aria-label="Delete conversation"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                className="avara-chat-messages"
                role="log"
                aria-label="Messages"
                ref={listRef}
              >
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`avara-chat-msg ${m.role}${m.id === "welcome" ? " welcome" : ""}`}
                  >
                    <div className="avara-chat-bubble">
                      {m.role === "assistant" ? (
                        <FormattedMessage
                          text={m.id === "welcome" ? guide.title : m.content}
                        />
                      ) : (
                        m.content
                      )}
                    </div>
                    {m.id === "welcome" && (
                      <InteractiveOptionChips
                        options={{ items: guide.welcome }}
                        disabled={loading}
                        onSelect={(i) => sendMessage(i.query, i.label)}
                      />
                    )}
                    {m.card && (
                      <PropertyCard
                        card={m.card}
                        choose={sendMessage}
                        preview={preview}
                        disabled={loading}
                      />
                    )}
                    {m.cards && m.cards.length > 0 && (
                      <div className="avara-chat-cards-grid">
                        {m.cards.map((c) => (
                          <PropertyCard
                            key={c.title}
                            card={c}
                            choose={sendMessage}
                            preview={preview}
                            disabled={loading}
                          />
                        ))}
                      </div>
                    )}
                    {m.galleryImages && m.galleryImages.length > 0 && (
                      <div className="avara-chat-gallery-grid">
                        {m.galleryImages.map((img) => (
                          <figure
                            key={img.src}
                            className="avara-chat-gallery-item"
                          >
                            <Photo
                              media={{ image: img.src }}
                              alt={img.caption}
                            />
                            <figcaption className="avara-chat-gallery-cap">
                              {img.caption}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    )}

                    {m.options && m.options.items.length > 0 && (
                      <InteractiveOptionChips
                        options={
                          m.cards?.some((c) => c.query)
                            ? {
                                items: m.options.items.filter(
                                  (o) =>
                                    !m.cards?.some((c) => c.query === o.query),
                                ),
                              }
                            : m.options
                        }
                        disabled={loading}
                        onSelect={(item) => sendMessage(item.query, item.label)}
                      />
                    )}
                    {m.actions && m.actions.length > 0 && (
                      <NavigationActions
                        actions={m.actions}
                        onNavigate={handleNavigate}
                      />
                    )}
                    {m.id !== "welcome" && (
                      <span className="avara-chat-time">{m.time}</span>
                    )}
                  </div>
                ))}
                {loading && (
                  <div className="avara-chat-msg assistant">
                    <div className="avara-chat-bubble avara-chat-typing">
                      Checking project details…
                    </div>
                  </div>
                )}
              </div>
            )}

            {!showHistory && (
              <div className="avara-chat-tools">
                {topics && (
                  <div className="avara-topics">
                    {[
                      ...guide.items,
                      ...FIXED_SUGGESTIONS.filter(
                        (item) =>
                          (!guide.context.project ||
                            /Explore Our Projects|Contact AVARA|Amenities/.test(
                              item.label,
                            )) &&
                          !guide.items.some((x) => x.query === item.query),
                      ),
                    ].map((item) => (
                      <button
                        type="button"
                        disabled={loading}
                        key={item.label}
                        onClick={() => sendMessage(item.query, item.label)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="avara-chat-suggestions">
                  <button
                    type="button"
                    aria-expanded={topics}
                    onClick={() => setTopics((v) => !v)}
                  >
                    <LayoutGrid size={14} />
                    Topics
                    <ChevronDown size={13} />
                  </button>
                  {guide.items.map((item) => (
                    <button
                      key={item.query}
                      disabled={loading}
                      type="button"
                      onClick={() => sendMessage(item.query, item.label)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {error && <div className="avara-chat-error">{error}</div>}

            {!showHistory && (
              <div className="avara-chat-input-bar">
                <textarea
                  className="avara-chat-textarea"
                  rows={1}
                  placeholder="Ask AVARA something..."
                  aria-label="Message AVARA"
                  maxLength={1000}
                  onFocus={() => setTopics(false)}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="avara-chat-send"
                  onClick={() => sendMessage(input)}
                  disabled={loading || !input.trim()}
                  aria-label="Send message"
                >
                  Send
                </button>
              </div>
            )}
            {lightbox && (
              <dialog
                className="avara-lightbox"
                ref={dialog}
                aria-label={lightbox.label}
                onClose={() => setLightbox(null)}
                onClick={() => dialog.current?.close()}
              >
                <div onClick={(e) => e.stopPropagation()}>
                  {lightbox.plot ? (
                    <PlotImage
                      full
                      plot={plots.find((p) => p.code === lightbox.plot)}
                    />
                  ) : lightbox.media.block ? (
                    <BlockImage block={lightbox.media.block} />
                  ) : (
                    <Photo media={lightbox.media} alt={lightbox.label} />
                  )}
                  <div className="avara-caption">
                    {lightbox.label}
                    <button
                      type="button"
                      aria-label="Close image"
                      onClick={() => dialog.current?.close()}
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>
              </dialog>
            )}
          </>
        </div>
      )}

      {!open && showWelcome && (
        <div className="avara-welcome-bubble" role="status" aria-live="polite">
          <span className="avara-welcome-bubble-text">
            Need help choosing a property?
          </span>
          <button
            type="button"
            className="avara-welcome-bubble-close"
            onClick={dismissWelcome}
            aria-label="Dismiss notification"
            title="Dismiss"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <button
        type="button"
        className={`avara-chat-launcher${touring ? " on-tour" : ""}${open ? " is-open" : ""}`}
        onClick={() => {
          dismissWelcome();
          if (open) {
            collapsePanel();
          } else {
            setOpen(true);
          }
        }}
        aria-label={open ? "Close AVARA AI Assistant" : "Ask AVARA"}
      >
        {open ? (
          <X size={20} />
        ) : (
          <>
            <span className="avara-ai-orb" aria-hidden="true">
              <Sparkles size={22} strokeWidth={1.8} className="avara-ai-spark" />
              <Sparkles size={9} strokeWidth={2} className="avara-ai-spark mini" />
            </span>
            <span className="avara-ask-in" aria-hidden="true">Ask</span>
            <span className="avara-ai-tag" aria-hidden="true">AI</span>
            <span className="avara-chat-launcher-text">Ask AVARA</span>
            {online && (
              <span className="avara-chat-launcher-dot" aria-label="Online" />
            )}
          </>
        )}
      </button>
    </>
  );
}
