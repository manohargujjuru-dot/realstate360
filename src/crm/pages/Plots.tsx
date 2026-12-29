import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, Plus, Rows3, LayoutGrid } from "lucide-react";
import {
  STATUS_COLORS,
  day,
  dt,
  download,
  get,
  inr,
  nice,
  patch,
  post,
  type Row,
} from "../api";
import {
  Badge,
  DataTable,
  Drawer,
  FilterBar,
  FormModal,
  PageHead,
  Pager,
  SelectBox,
  Spinner,
  Stat,
  useAsk,
  useDebounced,
  useList,
  useLoad,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useCan, useSession } from "../session";

const STATUSES = ["available", "hold", "booked", "sold", "inactive"];
export default function Plots() {
  const { lookups } = useSession();
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const [sp] = useSearchParams();
  const [view, setView] = useState<"table" | "grid">("table");
  const [f, setF] = useState<Row>({
    project: sp.get("project") || "",
    block: "",
    status: "",
    facing: "",
    search: sp.get("search") || "",
  });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [add, setAdd] = useState(false);
  const search = useDebounced(f.search);
  const list = useList("/plots", { ...f, search }, view === "grid" ? 200 : 50);
  const set = (k: string) => (v: string) => (
    setF((s) => ({ ...s, [k]: v })),
    setSel(new Set())
  );
  const counts = STATUSES.map(
    (s) => [s, list.items.filter((p) => p.status === s).length] as const,
  );
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      const r = await fn();
      if (ok) toast(ok);
      list.reload();
      return r;
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const fields = [
    {
      name: "project_id",
      label: "Project",
      kind: "select" as const,
      required: true,
      options: lookups.projects.map((p) => ({ value: p.id, label: p.name })),
    },
    { name: "block", label: "Block", required: true },
    { name: "code", label: "Plot number", required: true },
    {
      name: "area_sqft",
      label: "Area (sq ft)",
      kind: "number" as const,
      required: true,
      min: 1,
    },
    { name: "width_ft", label: "Width (ft)", kind: "number" as const, min: 0 },
    { name: "depth_ft", label: "Depth (ft)", kind: "number" as const, min: 0 },
    {
      name: "facing",
      label: "Facing",
      kind: "select" as const,
      options: [
        "North",
        "South",
        "East",
        "West",
        "North-east",
        "North-west",
        "South-east",
        "South-west",
      ].map((v) => ({ value: v, label: v })),
    },
    {
      name: "road_ft",
      label: "Road width (ft)",
      kind: "number" as const,
      min: 0,
    },
    {
      name: "price_per_sqft",
      label: "Price per sq ft (₹)",
      kind: "number" as const,
      min: 0,
    },
  ];
  return (
    <div>
      <PageHead
        title="Plots"
        count={list.total}
        sub="Plot inventory with status, price and booking history"
      >
        <button
          className="crmBtn ghost small"
          onClick={() => setView(view === "table" ? "grid" : "table")}
        >
          {view === "table" ? (
            <>
              <LayoutGrid size={13} /> Grid
            </>
          ) : (
            <>
              <Rows3 size={13} /> Table
            </>
          )}
        </button>
        <button
          className="crmBtn ghost small"
          onClick={() =>
            download("/plots-export.csv", "plots.csv").catch((e) =>
              toast(e.message, true),
            )
          }
        >
          <Download size={13} /> CSV
        </button>
        {can("plot:create") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> Add plot
          </button>
        )}
      </PageHead>
      <div className="crmStats">
        {counts.map(([s, n]) => (
          <Stat key={s} label={nice(s)} value={n} />
        ))}
      </div>
      <FilterBar
        search={f.search}
        onSearch={set("search")}
        placeholder="Plot number"
      >
        <SelectBox
          label="Project"
          value={f.project}
          onChange={set("project")}
          options={lookups.projects.map((p) => ({
            value: p.id,
            label: p.name,
          }))}
        />
        <SelectBox
          label="Block"
          value={f.block}
          onChange={set("block")}
          options={["A", "B", "C", "D"]}
        />
        <SelectBox
          label="Status"
          value={f.status}
          onChange={set("status")}
          options={STATUSES}
        />
        <SelectBox
          label="Facing"
          value={f.facing}
          onChange={set("facing")}
          options={["North", "South", "East", "West"]}
        />
        {sel.size > 0 && can("plot:status") && (
          <span className="crmRow" style={{ marginLeft: "auto" }}>
            <b>{sel.size} selected</b>
            <select
              aria-label="Bulk status"
              defaultValue=""
              onChange={async (e) => {
                const s = e.target.value;
                if (!s) return;
                e.target.value = "";
                const r = await act(() =>
                  post("/plots/status", { ids: [...sel], status: s }),
                );
                if (r) {
                  toast(
                    `${(r as Row).changed} updated${(r as Row).skipped.length ? `, ${(r as Row).skipped.length} skipped (${(r as Row).skipped[0]})` : ""}`,
                  );
                  setSel(new Set());
                }
              }}
            >
              <option value="">Set status…</option>
              <option value="available">Available</option>
              <option value="hold">Hold</option>
              <option value="inactive">Inactive</option>
            </select>
            {can("plot:price") && (
              <button
                className="crmBtn ghost small"
                onClick={async () => {
                  const r = await ask({
                    title: "Price per sq ft",
                    label: "₹ per sq ft",
                    input: true,
                    placeholder: "e.g. 1500",
                  });
                  if (r && f.project)
                    act(
                      () =>
                        post("/plots/price", {
                          project_id: f.project,
                          rate: Number(r),
                          ids: [...sel],
                        }).then((x) => toast(`${x.updated} plots priced`)),
                      undefined,
                    );
                }}
              >
                Set price
              </button>
            )}
          </span>
        )}
      </FilterBar>
      {view === "table" ? (
        <DataTable
          loading={list.loading}
          rows={list.items}
          onRow={(p) => setOpen(p.id)}
          selected={sel}
          onSelect={can("plot:status") ? setSel : undefined}
          cols={[
            {
              key: "code",
              label: "Plot",
              render: (p: Row) => (
                <>
                  <b>{p.code}</b>
                  <small>{p.project}</small>
                </>
              ),
            },
            { key: "block", label: "Block", mobile: false },
            {
              key: "area",
              label: "Area",
              right: true,
              render: (p: Row) =>
                p.area_sqft.toLocaleString("en-IN") + " sq ft",
            },
            {
              key: "dim",
              label: "Dimensions",
              mobile: false,
              render: (p: Row) =>
                p.width_ft && p.depth_ft
                  ? `${p.width_ft} × ${p.depth_ft} ft`
                  : "—",
            },
            {
              key: "facing",
              label: "Facing",
              mobile: false,
              render: (p: Row) => p.facing || "—",
            },
            {
              key: "road",
              label: "Road",
              mobile: false,
              render: (p: Row) => (p.road_ft ? p.road_ft + " ft" : "—"),
            },
            {
              key: "pps",
              label: "₹/sq ft",
              right: true,
              mobile: false,
              render: (p: Row) =>
                p.price_per_sqft
                  ? Math.round(p.price_per_sqft).toLocaleString("en-IN")
                  : "—",
            },
            {
              key: "price",
              label: "Total price",
              right: true,
              render: (p: Row) => inr(p.price),
            },
            {
              key: "status",
              label: "Status",
              render: (p: Row) => <Badge status={p.status} />,
            },
            {
              key: "cust",
              label: "Customer",
              mobile: false,
              render: (p: Row) => p.customer || "—",
            },
          ]}
        />
      ) : (
        <div className="crmTiles">
          {list.items.map((p) => (
            <button
              key={p.id}
              className="crmTile"
              style={{ "--c": STATUS_COLORS[p.status] } as React.CSSProperties}
              onClick={() => setOpen(p.id)}
            >
              <b>{p.code}</b>
              <span>{p.area_sqft} sq ft</span>
              <small>{p.price ? inr(p.price) : "No price"}</small>
              {p.customer && <small>{p.customer}</small>}
            </button>
          ))}
        </div>
      )}
      <Pager
        page={list.page}
        limit={list.limit}
        total={list.total}
        onPage={list.setPage}
      />
      {open && (
        <PlotDrawer
          id={open}
          onClose={() => setOpen(null)}
          onChanged={list.reload}
        />
      )}
      {add && (
        <FormModal
          title="Add plot"
          wide
          fields={fields}
          onClose={() => setAdd(false)}
          initial={{ project_id: f.project || "" }}
          onSubmit={async (v) => {
            await post("/plots", clean(v));
            toast("Plot added");
            setAdd(false);
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function PlotDrawer({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const can = useCan();
  const toast = useToast();
  const { data: p, reload } = useLoad(() => get<Row>("/plots/" + id), [id]);
  const [edit, setEdit] = useState(false);
  if (!p)
    return (
      <Drawer title="Plot" onClose={onClose}>
        <Spinner />
      </Drawer>
    );
  const locked = ["booked", "sold"].includes(p.status);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      reload();
      onChanged();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <Drawer
      title={`Plot ${p.code}`}
      onClose={onClose}
      actions={
        can("plot:update") &&
        !locked && (
          <button className="crmBtn ghost small" onClick={() => setEdit(true)}>
            Edit
          </button>
        )
      }
    >
      <div className="crmRow" style={{ gap: 6, marginBottom: 8 }}>
        <Badge status={p.status} />
        <Badge>{p.project}</Badge>
        <Badge>Block {p.block}</Badge>
      </div>
      <dl className="crmFacts">
        <div>
          <dt>Area</dt>
          <dd>{p.area_sqft.toLocaleString("en-IN")} sq ft</dd>
        </div>
        <div>
          <dt>Dimensions</dt>
          <dd>
            {p.width_ft && p.depth_ft
              ? `${p.width_ft} × ${p.depth_ft} ft`
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Facing</dt>
          <dd>{p.facing || "—"}</dd>
        </div>
        <div>
          <dt>Road</dt>
          <dd>{p.road_ft ? p.road_ft + " ft" : "—"}</dd>
        </div>
        <div>
          <dt>Price / sq ft</dt>
          <dd>
            {p.price_per_sqft
              ? "₹" + Math.round(p.price_per_sqft).toLocaleString("en-IN")
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Total price</dt>
          <dd>{inr(p.price)}</dd>
        </div>
        {p.customer && (
          <div>
            <dt>Customer</dt>
            <dd>
              <Link to={"/crm/leads/" + p.lead_id}>{p.customer}</Link>
            </dd>
          </div>
        )}
      </dl>
      {can("plot:status") && !locked && (
        <div className="crmRow" style={{ margin: "10px 0" }}>
          {["available", "hold", "inactive"]
            .filter((s) => s !== p.status)
            .map((s) => (
              <button
                key={s}
                className="crmBtn ghost small"
                onClick={() =>
                  act(
                    () => post("/plots/status", { ids: [p.id], status: s }),
                    "Status updated",
                  )
                }
              >
                Mark {s}
              </button>
            ))}
        </div>
      )}
      <h3
        style={{
          fontSize: 12,
          textTransform: "uppercase",
          color: "var(--gold)",
          margin: "12px 0 4px",
        }}
      >
        History
      </h3>
      {p.history.length === 0 ? (
        <p className="muted">No changes recorded.</p>
      ) : (
        <ol className="crmTimeline">
          {p.history.map((h: Row) => (
            <li key={h.id}>
              <span>•</span>
              <div>
                <p>
                  {h.from_status} → {h.to_status}
                  {h.note ? ` — ${h.note}` : ""}
                </p>
                <small>
                  {h.user_name || "System"} · {dt(h.created_at)}
                </small>
              </div>
            </li>
          ))}
        </ol>
      )}
      <small className="muted">Updated {day(p.updated_at)}</small>
      {edit && (
        <FormModal
          title={`Edit plot ${p.code}`}
          wide
          onClose={() => setEdit(false)}
          initial={{
            ...p,
            width_ft: p.width_ft ?? "",
            depth_ft: p.depth_ft ?? "",
            road_ft: p.road_ft ?? "",
            price_per_sqft: p.price_per_sqft ?? "",
            price: p.price ?? "",
          }}
          fields={[
            { name: "code", label: "Plot number", required: true },
            { name: "block", label: "Block", required: true },
            {
              name: "area_sqft",
              label: "Area (sq ft)",
              kind: "number",
              required: true,
              min: 1,
            },
            { name: "width_ft", label: "Width (ft)", kind: "number", min: 0 },
            { name: "depth_ft", label: "Depth (ft)", kind: "number", min: 0 },
            {
              name: "facing",
              label: "Facing",
              kind: "select",
              options: [
                "North",
                "South",
                "East",
                "West",
                "North-east",
                "North-west",
                "South-east",
                "South-west",
              ].map((v) => ({ value: v, label: v })),
            },
            {
              name: "road_ft",
              label: "Road width (ft)",
              kind: "number",
              min: 0,
            },
            ...(can("plot:price")
              ? [
                  {
                    name: "price_per_sqft",
                    label: "Price per sq ft (₹)",
                    kind: "number" as const,
                    min: 0,
                  },
                  {
                    name: "price",
                    label: "Total price (₹)",
                    kind: "number" as const,
                    min: 0,
                  },
                ]
              : []),
          ]}
          onSubmit={async (v) => {
            const b: Row = clean(v);
            for (const k of [
              "width_ft",
              "depth_ft",
              "road_ft",
              "price_per_sqft",
              "price",
            ])
              if (v[k] === "") delete b[k];
            if (b.price_per_sqft === p.price_per_sqft) delete b.price_per_sqft;
            if (b.price === p.price) delete b.price;
            await patch("/plots/" + p.id, b);
            toast("Plot updated");
            setEdit(false);
            reload();
            onChanged();
          }}
        />
      )}
    </Drawer>
  );
}
