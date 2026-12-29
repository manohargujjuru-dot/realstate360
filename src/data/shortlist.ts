import { useSyncExternalStore } from "react";

// Saved homes, kept in this browser only (localStorage). Nothing is sent anywhere.
const KEY = "avara.shortlist";
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    cache = Array.isArray(v) ? v.filter((s) => typeof s === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: string[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable (private mode): keep the in-memory list */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      l();
    }
  };
  addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    removeEventListener("storage", onStorage);
  };
};

export function useShortlist() {
  const saved = useSyncExternalStore(subscribe, read, () => []);
  return {
    saved,
    has: (slug: string) => saved.includes(slug),
    toggle: (slug: string) =>
      write(
        saved.includes(slug)
          ? saved.filter((s) => s !== slug)
          : [...saved, slug],
      ),
  };
}
