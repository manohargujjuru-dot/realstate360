import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export type DropdownOption = { value: string; label: string };

type Props = {
  /** Accessible name, e.g. "Location". */
  label: string;
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  /** When set, a hidden input with this name is rendered so plain forms still submit the value. */
  name?: string;
  className?: string;
  /** Show a search box once the list has at least this many options. Default 8. */
  searchFrom?: number;
};

// Custom select: keyboard accessible (arrows, Home/End, Enter, Esc, type-ahead),
// closes on outside click, flips upward near the bottom of the screen and
// adds a search box for long lists.
export function Dropdown({
  label,
  options,
  value,
  onChange,
  name,
  className = "",
  searchFrom = 8,
}: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const typed = useRef({ text: "", at: 0 });

  const searchable = options.length >= searchFrom;
  const shown = useMemo(
    () =>
      query
        ? options.filter((o) =>
            o.label.toLowerCase().includes(query.toLowerCase().trim()),
          )
        : options,
    [options, query],
  );
  const selected = options.find((o) => o.value === value) ?? options[0];

  function show() {
    const r = button.current!.getBoundingClientRect();
    setUp(innerHeight - r.bottom < 280 && r.top > innerHeight - r.bottom);
    setQuery("");
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
  }
  function close(focus = true) {
    setOpen(false);
    if (focus) button.current?.focus();
  }
  function choose(o: DropdownOption) {
    onChange(o.value);
    close();
  }

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (open)
      list.current
        ?.querySelector<HTMLElement>('[data-active="true"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [open, active, shown]);

  function onKey(e: React.KeyboardEvent) {
    const last = shown.length - 1;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(last, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(last);
    } else if (e.key === "Enter" || (e.key === " " && !searchable)) {
      e.preventDefault();
      if (shown[active]) choose(shown[active]);
    } else if (!searchable && e.key.length === 1) {
      // Type-ahead: jump to the option starting with the typed letters.
      const now = Date.now(),
        t = typed.current;
      t.text = now - t.at > 700 ? e.key : t.text + e.key;
      t.at = now;
      const i = shown.findIndex((o) =>
        o.label.toLowerCase().startsWith(t.text.toLowerCase()),
      );
      if (i >= 0) setActive(i);
    }
  }

  return (
    <div
      ref={root}
      className={
        "dd " + (open ? "is-open " : "") + (up ? "is-up " : "") + className
      }
      onKeyDown={onKey}
    >
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={button}
        type="button"
        className="ddButton"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? close(false) : show())}
      >
        <span>{selected?.label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="ddPanel">
          {searchable && (
            <div className="ddSearch">
              <Search size={15} aria-hidden="true" />
              <input
                autoFocus
                type="search"
                placeholder={"Search " + label.toLowerCase()}
                aria-label={"Search " + label}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
              />
            </div>
          )}
          <ul ref={list} id={id} role="listbox" aria-label={label}>
            {shown.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                data-active={i === active}
                onPointerEnter={() => setActive(i)}
                onClick={() => choose(o)}
              >
                <span>{o.label}</span>
                {o.value === value && <Check size={15} aria-hidden="true" />}
              </li>
            ))}
            {!shown.length && <li className="ddEmpty">No matches</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
