import React, { useRef, useEffect, useState } from "react";
import {
  X,
  ArrowLeft,
  ChevronRight,
  Columns2,
  Check,
  Share2,
} from "lucide-react";
export function TourDialog({
  onExit,
  title,
  children,
}: {
  onExit: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const node = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = node.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="av-dialog"
      aria-label={title}
      ref={node}
      onCancel={onExit}
      onClick={(e) => {
        if (e.target === node.current) onExit();
      }}
    >
      <div>
        <div className="av-line">
          <h2>{title}</h2>
          <button aria-label="Close dialog" onClick={onExit}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function TourHeader({
  back,
  exit,
  paths,
  stage,
  steps,
  go,
  trail,
  setDialog,
  noun,
  count,
}: {
  back: () => void;
  exit: () => void;
  paths: string[];
  stage: number;
  steps: string[];
  go: (path: string) => void;
  trail: string[];
  setDialog: (dialog: string) => void;
  noun: string;
  count: number;
}) {
  const [copied, copy] = useState(false);
  useEffect(() => copy(false), [steps.join("/")]);
  return (
    <div className="av-top">
      <button className="av-back" onClick={back} aria-label="Back">
        <ArrowLeft size={19} />
      </button>
      <div className="av-brand">
        <svg
          viewBox="0 0 54 50"
          width="39"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path d="M2 46 27 3 52 46H41L27 21 13 46H2M8 46 27 12 46 46M18 46 27 30 36 46Z" />
        </svg>
        AVARA
      </div>
      <div className="av-steps">
        {paths.map((v, i) => (
          <React.Fragment key={v}>
            {i > 0 && <ChevronRight size={14} />}
            <button
              disabled={i >= stage}
              aria-current={stage === i ? "step" : undefined}
              onClick={() => go(trail[i])}
            >
              {i <= stage ? steps[i] : v}
            </button>
          </React.Fragment>
        ))}
      </div>
      <div className="av-row">
        <button
          aria-label={"Compare " + noun}
          className="av-compare"
          onClick={() => setDialog("compare")}
        >
          <Columns2 size={17} />
          <span>Compare</span> {count || ""}
        </button>
        <button
          aria-label="Share tour"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href);
              copy(true);
              setTimeout(() => copy(false), 1800);
            } catch {
              setDialog("share");
            }
          }}
        >
          {copied ? <Check /> : <Share2 size={18} />}
        </button>
        <button aria-label="Close tour" onClick={exit}>
          <X size={21} />
        </button>
      </div>
    </div>
  );
}
