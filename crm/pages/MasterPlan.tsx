// Interactive master plan: upload a layout, draw plots, drag vertices or whole
// plots, preview, and save. Coordinates are normalised (0–1) so positions
// survive any resize.
import { useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Check,
  MousePointer2,
  Move,
  PenLine,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { STATUS_COLORS, get, inr, post, put, type Row } from "../api";
import {
  Badge,
  Empty,
  ErrorBox,
  FileInput,
  FormModal,
  PageHead,
  SelectBox,
  Spinner,
  useAsk,
  useLoad,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useCan, useSession } from "../session";

type Pt = [number, number];
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const centroid = (g: Pt[]): Pt => [
  g.reduce((s, p) => s + p[0], 0) / g.length,
  g.reduce((s, p) => s + p[1], 0) / g.length,
];

export default function MasterPlan() {
  const { lookups } = useSession();
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const projects = useLoad(() => get<Row[]>("/projects"), []);
  const [sp] = useSearchParams();
  const [project, setProject] = useState(sp.get("project") || "");
  const firstWithPlots = projects.data
    ? projects.data.find((p) => p.plots > 0)?.id || projects.data[0]?.id || ""
    : "";
  if (!project && firstWithPlots) setProject(firstWithPlots);
  const { data, error, reload } = useLoad(
    () =>
      project ? get<Row>(`/projects/${project}/layout`) : Promise.resolve(null),
    [project],
  );
  const [geo, setGeo] = useState<Record<string, Pt[] | null>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<"select" | "move" | "draw" | "preview">(
    "select",
  );
  const [draw, setDraw] = useState<Pt[]>([]);
  const [newPlot, setNewPlot] = useState<Pt[] | null>(null);
  const [image, setImage] = useState<string | null | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<
    | { kind: "v"; id: string; i: number }
    | { kind: "m"; id: string; last: Pt }
    | null
  >(null);
  const edit = can("plot:update");

  // Reset local edits whenever fresh data arrives.
  const loadedFor = useRef<unknown>(null);
  if (data && loadedFor.current !== data) {
    loadedFor.current = data;
    setGeo(
      Object.fromEntries(
        data.plots.map((p: Row) => [p.id, p.geometry as Pt[] | null]),
      ),
    );
    setDirty(new Set());
    setImage(undefined);
    setSel(null);
  }
  const plots: Row[] = data?.plots || [];
  const bg =
    image !== undefined
      ? image
      : data?.project.layout_image ||
        (data?.project.name === "The Meadows" ? "/plots-aerial.webp" : null);
  const selected = plots.find((p) => p.id === sel);
  const unplaced = plots.filter((p) => !geo[p.id]);
  const toNorm = (e: { clientX: number; clientY: number }): Pt => {
    const r = box.current!.getBoundingClientRect();
    return [
      clamp((e.clientX - r.left) / r.width),
      clamp((e.clientY - r.top) / r.height),
    ];
  };
  const mark = (id: string, g: Pt[]) => (
    setGeo((s) => ({ ...s, [id]: g })),
    setDirty((s) => new Set(s).add(id))
  );
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const p = toNorm(e);
    if (d.kind === "v") {
      const g = [...(geo[d.id] || [])] as Pt[];
      g[d.i] = p;
      mark(d.id, g);
    } else {
      const dx = p[0] - d.last[0],
        dy = p[1] - d.last[1];
      mark(
        d.id,
        (geo[d.id] || []).map(([x, y]) => [clamp(x + dx), clamp(y + dy)] as Pt),
      );
      d.last = p;
    }
  }
  async function save() {
    try {
      await put(`/projects/${project}/layout`, {
        ...(image !== undefined ? { layout_image: image } : {}),
        plots: [...dirty].map((id) => ({ id, geometry: geo[id] })),
      });
      toast("Layout saved");
      reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  }
  const polys = useMemo(() => plots.filter((p) => geo[p.id]), [plots, geo]);
  return (
    <div>
      <PageHead
        title="Master plan"
        sub="Draw plot boundaries on the layout, drag to adjust, then save"
      >
        <SelectBox
          label="Project"
          value={project}
          onChange={setProject}
          options={lookups.projects.map((p) => ({
            value: p.id,
            label: p.name,
          }))}
          placeholder="Choose project"
        />
        {edit && data && (
          <>
            <div className="crmRow" role="group" aria-label="Tools">
              {(
                [
                  ["select", <MousePointer2 size={13} />, "Edit"],
                  ["move", <Move size={13} />, "Move"],
                  ["draw", <PenLine size={13} />, "Draw"],
                  ["preview", <Check size={13} />, "Preview"],
                ] as const
              ).map(([m, ic, l]) => (
                <button
                  key={m}
                  className={"crmBtn small" + (mode === m ? "" : " ghost")}
                  onClick={() => (setMode(m), setDraw([]))}
                >
                  {ic} {l}
                </button>
              ))}
            </div>
            <button
              className="crmBtn small"
              disabled={!dirty.size && image === undefined}
              onClick={save}
            >
              <Save size={13} /> Save{dirty.size ? ` (${dirty.size})` : ""}
            </button>
            <button
              className="crmBtn ghost small"
              disabled={!dirty.size && image === undefined}
              onClick={reload}
            >
              <RotateCcw size={13} /> Revert
            </button>
          </>
        )}
      </PageHead>
      {error && <ErrorBox message={error} retry={reload} />}
      {!project ? (
        <Empty>Add a project first.</Empty>
      ) : !data ? (
        <Spinner />
      ) : (
        <div
          className="crmGrid"
          style={{
            gridTemplateColumns: "minmax(0,1fr) 260px",
            alignItems: "start",
          }}
        >
          <div>
            {!bg ? (
              <div className="crmCard">
                <Empty>
                  Upload the project's master plan image to start placing plots.
                </Empty>
              </div>
            ) : (
              <div
                className="crmPlan"
                ref={box}
                style={{
                  cursor: mode === "draw" ? "crosshair" : undefined,
                  aspectRatio: "16 / 9",
                }}
                onPointerMove={move}
                onPointerUp={() => (drag.current = null)}
                onPointerLeave={() => (drag.current = null)}
                onClick={(e) => {
                  if (mode === "draw" && edit)
                    setDraw((d) => [...d, toNorm(e)]);
                }}
                onDoubleClick={() => {
                  if (mode === "draw" && draw.length >= 4) {
                    setNewPlot(draw.slice(0, -1));
                    setDraw([]);
                  }
                }}
              >
                <img
                  src={bg}
                  alt="Master plan"
                  draggable={false}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "fill",
                  }}
                />
                <svg viewBox="0 0 1 1" preserveAspectRatio="none">
                  {polys.map((p) => (
                    <polygon
                      key={p.id}
                      points={(geo[p.id] as Pt[])
                        .map((q) => q.join(","))
                        .join(" ")}
                      className={sel === p.id ? "sel" : ""}
                      fill={
                        STATUS_COLORS[p.status] + (sel === p.id ? "99" : "55")
                      }
                      onPointerDown={(e) => {
                        if (mode === "draw") return;
                        e.stopPropagation();
                        setSel(p.id);
                        if (mode === "move" && edit) {
                          (e.target as Element).setPointerCapture(e.pointerId);
                          drag.current = {
                            kind: "m",
                            id: p.id,
                            last: toNorm(e),
                          };
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ))}
                  {draw.length > 0 && (
                    <polyline
                      points={draw.map((q) => q.join(",")).join(" ")}
                      fill="none"
                      stroke="var(--gold)"
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                      strokeDasharray="4 3"
                    />
                  )}
                </svg>
                {polys.map((p) => {
                  const [x, y] = centroid(geo[p.id] as Pt[]);
                  return (
                    <span
                      key={"l" + p.id}
                      style={{
                        position: "absolute",
                        left: x * 100 + "%",
                        top: y * 100 + "%",
                        transform: "translate(-50%,-50%)",
                        font: "800 10px sans-serif",
                        color: "#fff",
                        textShadow: "0 1px 2px #000",
                        pointerEvents: "none",
                      }}
                    >
                      {p.code}
                    </span>
                  );
                })}
                {mode === "select" &&
                  edit &&
                  sel &&
                  geo[sel] &&
                  (geo[sel] as Pt[]).map(([x, y], i) => (
                    <i
                      key={i}
                      className="handle"
                      style={{
                        position: "absolute",
                        left: x * 100 + "%",
                        top: y * 100 + "%",
                        width: 11,
                        height: 11,
                        borderRadius: "50%",
                        transform: "translate(-50%,-50%)",
                        background: "var(--gold)",
                        border: "1px solid var(--panel)",
                        cursor: "grab",
                        touchAction: "none",
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.target as Element).setPointerCapture(e.pointerId);
                        drag.current = { kind: "v", id: sel, i };
                      }}
                    />
                  ))}
                {draw.map(([x, y], i) => (
                  <i
                    key={"d" + i}
                    style={{
                      position: "absolute",
                      left: x * 100 + "%",
                      top: y * 100 + "%",
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      transform: "translate(-50%,-50%)",
                      background: "var(--gold)",
                    }}
                  />
                ))}
              </div>
            )}
            {mode === "draw" && (
              <p className="crmP" style={{ marginTop: 6 }}>
                {draw.length} corners · double-click to finish.
                {draw.length >= 3 && (
                  <button
                    className="crmBtn small"
                    style={{ marginLeft: 8 }}
                    onClick={() => {
                      setNewPlot(draw);
                      setDraw([]);
                    }}
                  >
                    Finish plot
                  </button>
                )}
                {draw.length > 0 && (
                  <button
                    className="crmBtn ghost small"
                    style={{ marginLeft: 6 }}
                    onClick={() => setDraw([])}
                  >
                    Clear
                  </button>
                )}
              </p>
            )}
            <div className="crmLegend" style={{ marginTop: 6 }}>
              {Object.entries(STATUS_COLORS)
                .slice(0, 5)
                .map(([s, c]) => (
                  <span key={s}>
                    <i style={{ background: c }} />
                    {s}
                  </span>
                ))}
            </div>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {edit && (
              <section className="crmCard">
                <h2>Layout image</h2>
                <FileInput
                  value={image ?? data.project.layout_image ?? ""}
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(u) => setImage(u)}
                />
              </section>
            )}
            <section className="crmCard">
              <h2>{selected ? `Plot ${selected.code}` : "Plot"}</h2>
              {!selected ? (
                <p className="crmP">Select a plot.</p>
              ) : (
                <>
                  <div className="crmRow" style={{ gap: 6, marginBottom: 6 }}>
                    <Badge status={selected.status} />
                    <Badge>Block {selected.block}</Badge>
                  </div>
                  <dl
                    className="crmFacts"
                    style={{ gridTemplateColumns: "1fr 1fr" }}
                  >
                    <div>
                      <dt>Area</dt>
                      <dd>{selected.area_sqft} sq ft</dd>
                    </div>
                    <div>
                      <dt>Size</dt>
                      <dd>
                        {selected.width_ft && selected.depth_ft
                          ? `${selected.width_ft}×${selected.depth_ft} ft`
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>Price</dt>
                      <dd>{inr(selected.price)}</dd>
                    </div>
                  </dl>
                  <div
                    className="crmRow"
                    style={{ marginTop: 8, flexWrap: "wrap" }}
                  >
                    <Link
                      className="crmBtn ghost small"
                      to={"/crm/plots?search=" + selected.code}
                    >
                      Open in plots
                    </Link>
                    {edit && (
                      <button
                        className="crmBtn ghost small"
                        onClick={async () => {
                          if (
                            await ask({
                              title: "Remove boundary?",
                              body: "The plot stays in inventory; only its outline is removed.",
                              confirmLabel: "Remove",
                            })
                          ) {
                            mark(selected.id, null as unknown as Pt[]);
                            setSel(null);
                          }
                        }}
                      >
                        <Trash2 size={12} /> Remove outline
                      </button>
                    )}
                  </div>
                </>
              )}
            </section>
            {unplaced.length > 0 && (
              <section className="crmCard">
                <h2>Not placed ({unplaced.length})</h2>
                <p className="crmP">
                  {unplaced
                    .slice(0, 20)
                    .map((p) => p.code)
                    .join(", ")}
                  {unplaced.length > 20 ? "…" : ""}
                </p>
              </section>
            )}
          </div>
        </div>
      )}
      {newPlot && data && (
        <FormModal
          title="New plot"
          onClose={() => setNewPlot(null)}
          initial={{ project_id: project }}
          fields={[
            { name: "block", label: "Block", required: true },
            { name: "code", label: "Plot number", required: true },
            {
              name: "area_sqft",
              label: "Area (sq ft)",
              kind: "number",
              required: true,
              min: 1,
            },
            { name: "width_ft", label: "Width (ft)", kind: "number" },
            { name: "depth_ft", label: "Depth (ft)", kind: "number" },
            { name: "price_per_sqft", label: "₹ per sq ft", kind: "number" },
          ]}
          onSubmit={async (v) => {
            await post("/plots", {
              ...clean(v),
              project_id: project,
              geometry: newPlot,
            });
            toast("Plot added to the layout");
            setNewPlot(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
