// Optional local LLM through Ollama (http://localhost:11434). Off by default and
// never required: the rule-based engine handles everything on its own. When
// enabled, text the rules cannot classify is sent to YOUR local Ollama server,
// which only picks one of the registered actions – the chosen action still goes
// through the same permission checks and confirmations as any other command.
import type { Action } from "./registry";
import type { Entities } from "./nlp";

const KEY = "avara.assistant.ollama";
export type LlmCfg = { url: string; model: string };

export const getLlm = (): LlmCfg | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
};
export const setLlm = (c: LlmCfg | null) => (c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY));

const ENTITY_KEYS: (keyof Entities)[] = ["block", "tower", "floor", "unit", "plotCode", "bhk", "day", "status", "name", "phone"];

export async function askLlm(text: string, allowed: Action[]): Promise<{ id: string; entities: Partial<Entities> } | null> {
  const cfg = getLlm();
  if (!cfg) return null;
  const catalogue = allowed.map((a) => `${a.id}: ${a.title} (e.g. ${a.examples[0]})`).join("\n");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(cfg.url.replace(/\/$/, "") + "/api/chat", {
      method: "POST",
      signal: ctl.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: cfg.model,
        stream: false,
        format: "json",
        messages: [
          {
            role: "system",
            content:
              "You route requests for a real-estate CRM assistant. Reply ONLY with JSON: " +
              '{"action": "<id or null>", "entities": {"block":"A-D","tower":"A-C","floor":number,"unit":number,"plotCode":"A105","bhk":number,"day":"today|yesterday|tomorrow|week|month","status":"string","name":"string"}}. ' +
              "Choose the single best action id from this list, or null if none fits:\n" + catalogue,
          },
          { role: "user", content: text },
        ],
      }),
    });
    if (!res.ok) return null;
    const j = JSON.parse((await res.json())?.message?.content || "{}");
    const hit = allowed.find((a) => a.id === j.action);
    if (!hit) return null;
    const entities: Partial<Entities> = {};
    for (const k of ENTITY_KEYS) if (j.entities && j.entities[k] != null && j.entities[k] !== "") (entities as any)[k] = j.entities[k];
    return { id: hit.id, entities };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
