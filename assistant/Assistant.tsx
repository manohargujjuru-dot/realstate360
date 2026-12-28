// The floating assistant: a WhatsApp / Meta-AI-style chat that sits on every
// page of the site, the tours and the CRM. All behaviour lives in registry.ts
// (actions) and nlp.ts (understanding); this file is only the chat surface.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowUp, Check, ChevronRight, Mic, Sparkles, Trash2, X } from "lucide-react";
import { get, token } from "../crm/api";
import { AnimatePresence, EASE, SPRING, m } from "../crm/motion";
import { extract } from "./nlp";
import { actions, execute, rank, suggest, type Ctx, type Reply, type Session, type Flow, type Confirm } from "./registry";
import { askLlm, getLlm, setLlm } from "./llm";
import { listen, speechSupported } from "./speech";
import "./assistant.css";

type Msg = {
  id: number;
  from: "me" | "bot";
  text: string;
  reply?: Reply;
  time: string;
  settled?: boolean; // confirm buttons already answered
};
const STORE = "avara.assistant.chat";
const clock = () => new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const WELCOME: Reply = {
  text: "Hi! I'm the Avara assistant. I can open any page, find leads, plots and payments, jump into 3D / 360° tours, and add records for you.",
  chips: ["What can you do?", "Open Building A, Floor 2", "Today's new leads"],
};
const isPhone = () => typeof matchMedia !== "undefined" && matchMedia("(max-width: 700px)").matches;

export default function Assistant() {
  const navigate = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || "[]") as Msg[];
      if (saved.length) return saved;
    } catch { /* fresh chat */ }
    return [{ id: 1, from: "bot", text: WELCOME.text, reply: WELCOME, time: clock() }];
  });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [session, setSession] = useState<Session>(null);
  const [projects, setProjects] = useState<Ctx["projects"]>([]);
  const pending = useRef<{ flow?: Flow; confirm?: Confirm; msgId?: number }>({});
  const stopVoice = useRef<() => void>(() => {});
  const seq = useRef(Math.max(1, ...msgs.map((m) => m.id)) + 1);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const loaded = useRef<{ at: number; tok: string | null }>({ at: 0, tok: null });

  // ---- who is signed in (re-checked whenever the panel opens or a command runs) ----
  const refreshSession = useCallback(async (force = false) => {
    const tok = token.get();
    if (!tok) {
      loaded.current = { at: Date.now(), tok: null };
      setSession(null);
      setProjects([]);
      return null;
    }
    if (!force && loaded.current.tok === tok && Date.now() - loaded.current.at < 30000) return "cached";
    try {
      const me = await get<{ user: { id: string; name: string; role: string }; permissions: string[]; roleLabel: string }>("/auth/me");
      const s: Session = { user: me.user, perms: me.permissions, roleLabel: me.roleLabel };
      setSession(s);
      loaded.current = { at: Date.now(), tok };
      get<{ projects: Ctx["projects"] }>("/lookups").then((l) => setProjects(l.projects || [])).catch(() => {});
      return s;
    } catch {
      setSession(null);
      return null;
    }
  }, []);
  useEffect(() => {
    if (open) refreshSession();
  }, [open, refreshSession]);
  useEffect(() => {
    // signing in / out inside the CRM changes what I may do
    refreshSession(true);
  }, [loc.pathname.startsWith("/crm"), refreshSession]);

  const ctx: Ctx = useMemo(() => {
    const perms = session?.perms || [];
    return {
      navigate: (to, state) => navigate(to, { state }),
      session,
      projects,
      pathname: loc.pathname,
      can: (...p) => !!session && p.some((x) => perms.includes("*") || perms.includes(x)),
      owner: session?.user.role === "SUPER_ADMIN",
    };
  }, [session, projects, loc.pathname, navigate]);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  // ---- persistence + scrolling + focus ----
  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-40))); } catch { /* storage full */ }
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 60);
  }, [open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) close();
      if (e.altKey && e.key === "/") (e.preventDefault(), setOpen((o) => !o));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => () => stopVoice.current(), []);
  function close() {
    stopVoice.current();
    setListening(false);
    setOpen(false);
    setTimeout(() => launcherRef.current?.focus(), 0);
  }

  // ---- chat plumbing ----
  const push = (m: Omit<Msg, "id" | "time">) => {
    const id = seq.current++;
    setMsgs((s) => [...s, { ...m, id, time: clock() }]);
    return id;
  };
  const deliver = (r: Reply) => {
    const id = push({ from: "bot", text: r.text, reply: r });
    pending.current = { flow: r.flow, confirm: r.confirm, msgId: r.confirm ? id : undefined };
    // after sending the user somewhere on a phone, get the panel out of the way
    if (isPhone() && r.tone === "ok" && /^Opening/.test(r.text)) setTimeout(close, 900);
  };

  async function interpret(text: string): Promise<Reply> {
    const low = text.trim().toLowerCase();
    let m: RegExpMatchArray | null;
    if ((m = low.match(/^(?:use|enable|connect)\s+(?:ollama|local ai|local llm)(?:\s+(https?:\/\/\S+))?(?:\s+(\S+))?$/))) {
      setLlm({ url: m[1] || "http://localhost:11434", model: m[2] || "llama3.2" });
      return { text: `Local AI enabled (Ollama at ${m[1] || "http://localhost:11434"}, model ${m[2] || "llama3.2"}). I'll ask it only when my own rules don't understand — and every action still needs your permission and confirmation.` };
    }
    if (/^(?:disable|turn off|stop using|remove)\s+(?:ollama|local ai|local llm)$/.test(low)) {
      setLlm(null);
      return { text: "Local AI disabled. I'm back to the built-in rules." };
    }
    const sess = await refreshSession();
    const c = sess === "cached" || sess === null ? ctxRef.current : { ...ctxRef.current, session: sess, can: (...p: string[]) => p.some((x) => sess.perms.includes("*") || sess.perms.includes(x)), owner: sess.user.role === "SUPER_ADMIN" };
    const e = extract(text);
    const ranked = rank(e, c);
    if (ranked[0] && ranked[0].score >= 3) return execute(ranked[0].action, e, c);
    if (getLlm()) {
      const allowed = actions.filter((a) => !a.needs?.auth || c.session);
      const pick = await askLlm(text, allowed);
      if (pick) {
        const a = actions.find((x) => x.id === pick.id)!;
        return execute(a, { ...e, ...pick.entities }, c);
      }
    }
    const tips = suggest(e, c);
    return { text: "I didn't quite get that. You can ask me to open a page, find something, or open a tour. For example:", chips: tips.length ? tips : ["What can you do?"], tone: "info" };
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    setInput("");
    setVoiceNote("");
    push({ from: "me", text });
    setBusy(true);
    try {
      const p = pending.current;
      let reply: Reply;
      if (p.confirm) {
        if (/^(yes|y|yep|yeah|ok|okay|sure|confirm|do it|go ahead|proceed|haan|ha)\b/i.test(text) || text === p.confirm.yesLabel) {
          const c = p.confirm;
          settle(p.msgId);
          pending.current = {};
          reply = await c.yes();
        } else if (/^(no|n|nope|cancel|stop|don'?t|nahi|never ?mind)\b/i.test(text)) {
          settle(p.msgId);
          pending.current = {};
          reply = { text: "Okay, cancelled. Nothing was changed.", tone: "info" };
        } else {
          settle(p.msgId);
          pending.current = {};
          reply = await interpret(text);
        }
      } else if (p.flow) {
        if (/^(cancel|stop|never ?mind|abort|exit|quit|forget it)\b/i.test(text)) {
          pending.current = {};
          reply = { text: "No problem — cancelled.", tone: "info", chips: ["What can you do?"] };
        } else {
          const f = p.flow;
          pending.current = {};
          reply = await f.next(text, ctxRef.current);
        }
      } else {
        reply = await interpret(text);
      }
      deliver(reply);
    } catch (err) {
      deliver({ text: "Something went wrong: " + ((err as Error).message || "unknown error"), tone: "error" });
    } finally {
      setBusy(false);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }
  const settle = (id?: number) => id && setMsgs((s) => s.map((m) => (m.id === id ? { ...m, settled: true } : m)));

  function toggleVoice() {
    if (listening) {
      stopVoice.current();
      setListening(false);
      return;
    }
    setVoiceNote("Listening… speak now");
    setListening(true);
    let spoken = "";
    stopVoice.current = listen({
      onText: (t, final) => {
        spoken = t;
        setInput(t);
        if (final) {
          setVoiceNote("");
          setTimeout(() => send(spoken), 120);
        }
      },
      onEnd: () => setListening(false),
      onError: (msg) => {
        setListening(false);
        setVoiceNote(msg);
      },
    });
  }
  function clearChat() {
    pending.current = {};
    setMsgs([{ id: seq.current++, from: "bot", text: WELCOME.text, reply: WELCOME, time: clock() }]);
    sessionStorage.removeItem(STORE);
  }

  const onTour = loc.pathname.startsWith("/tour");
  const mic = speechSupported();

  return (
    <div className="avaAsst" data-open={open ? "1" : "0"} data-tour={onTour ? "1" : "0"}>
      <AnimatePresence>
      {!open && (
        <m.button
          key="fab"
          ref={launcherRef}
          className="avaFab"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING}
          onClick={() => setOpen(true)}
          aria-label="Open the Avara assistant"
          aria-expanded="false"
          aria-haspopup="dialog"
          title="Ask Avara AI  (Alt + /)"
        >
          <span className="avaFabRing" aria-hidden="true" />
          <Sparkles size={24} aria-hidden="true" />
          <span className="avaFabText">Ask AI</span>
        </m.button>
      )}
      {open && (
        <m.section
          key="panel"
          className="avaPanel"
          role="dialog"
          aria-modal="false"
          aria-label="Avara assistant chat"
          style={{ transformOrigin: "bottom right" }}
          initial={{ opacity: 0, y: 28, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={{ duration: 0.28, ease: EASE }}
        >
          <header className="avaHead">
            <span className="avaAvatar" aria-hidden="true">
              <Sparkles size={18} />
            </span>
            <div className="avaTitle">
              <strong>Avara AI</strong>
              <small>{busy ? "typing…" : listening ? "listening…" : session ? `online · ${session.roleLabel}` : "online · not signed in"}</small>
            </div>
            <button className="avaIcon" onClick={clearChat} aria-label="Clear conversation" title="Clear chat">
              <Trash2 size={17} />
            </button>
            <button className="avaIcon" onClick={close} aria-label="Close assistant" title="Close (Esc)">
              <X size={19} />
            </button>
          </header>

          <div className="avaLog" ref={logRef} role="log" aria-live="polite" aria-label="Conversation">
            {msgs.map((m) => (
              <Bubble key={m.id} m={m} onChip={send} onLink={() => isPhone() && setTimeout(close, 200)} navigate={navigate} />
            ))}
            {busy && (
              <div className="avaRow bot">
                <div className="avaBubble bot avaTyping" aria-label="Assistant is typing">
                  <i /><i /><i />
                </div>
              </div>
            )}
          </div>

          {voiceNote && <div className="avaVoiceNote" role="status">{voiceNote}</div>}
          <form
            className="avaInputBar"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? "Listening…" : "Type a command…"}
              aria-label="Message the assistant"
              autoComplete="off"
              enterKeyHint="send"
              maxLength={300}
            />
            {mic && (
              <button type="button" className={"avaMic" + (listening ? " on" : "")} onClick={toggleVoice} aria-label={listening ? "Stop voice input" : "Start voice input"} aria-pressed={listening} title="Voice input">
                <Mic size={19} />
              </button>
            )}
            <button className="avaSend" disabled={!input.trim() || busy} aria-label="Send message">
              <ArrowUp size={20} />
            </button>
          </form>
        </m.section>
      )}
      </AnimatePresence>
    </div>
  );
}

function Bubble({ m: msg, onChip, onLink, navigate }: { m: Msg; onChip: (t: string) => void; onLink: () => void; navigate: ReturnType<typeof useNavigate> }) {
  const r = msg.reply;
  if (msg.from === "me")
    return (
      <m.div className="avaRow me" initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.22, ease: EASE }}>
        <div className="avaBubble me">
          <p>{msg.text}</p>
          <span className="avaTime">{msg.time} <Check size={12} aria-hidden="true" /></span>
        </div>
      </m.div>
    );
  return (
    <m.div className="avaRow bot" initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.26, ease: EASE }}>
      <div className={"avaBubble bot" + (r?.tone ? " " + r.tone : "")}>
        <p>{msg.text}</p>
        {r?.items && r.items.length > 0 && (
          <ul className="avaCards">
            {r.items.map((it, i) => (
              <li key={i}>
                {it.to ? (
                  <Link to={it.to} onClick={onLink}>
                    <span>
                      <b>{it.title}</b>
                      {it.sub && <small>{it.sub}</small>}
                    </span>
                    {it.badge && <em>{it.badge}</em>}
                    <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                ) : (
                  <div>
                    <span>
                      <b>{it.title}</b>
                      {it.sub && <small>{it.sub}</small>}
                    </span>
                    {it.badge && <em>{it.badge}</em>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {r?.links && r.links.length > 0 && (
          <div className="avaLinks">
            {r.links.map((l, i) => (
              <button key={i} type="button" onClick={() => (navigate(l.to, { state: l.state }), onLink())}>
                {l.label} <ChevronRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {r?.confirm && (
          <div className="avaConfirm" role="group" aria-label="Confirm action">
            <p>{r.confirm.summary}?</p>
            {msg.settled ? (
              <small>Answered</small>
            ) : (
              <div>
                <button type="button" className="yes" onClick={() => onChip(r.confirm!.yesLabel || "Yes")}>{r.confirm.yesLabel || "Yes"}</button>
                <button type="button" className="no" onClick={() => onChip("No")}>No, cancel</button>
              </div>
            )}
          </div>
        )}
        <span className="avaTime">{msg.time}</span>
      </div>
      {r?.chips && r.chips.length > 0 && (
        <div className="avaChips" role="group" aria-label="Suggestions">
          {r.chips.map((c) => (
            <button key={c} type="button" onClick={() => onChip(c)}>{c}</button>
          ))}
        </div>
      )}
    </m.div>
  );
}
