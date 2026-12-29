// Deal pipeline (Kanban): offers, discount / hold approvals and stage history.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { dt, get, inr, patch, post, type Row } from "../api";
import {
  Badge,
  Drawer,
  ErrorBox,
  FormModal,
  PageHead,
  Spinner,
  useAsk,
  useLoad,
  useToast,
} from "../ui";
import {
  assigneeField,
  clean,
  itemField,
  leadField,
  projectField,
  splitItem,
} from "../forms";
import { useCan, useSession } from "../session";

const STAGES = [
  ["New Inquiry", "#3b82f6"],
  ["Site Visit Scheduled", "#a855f7"],
  ["Negotiation", "#f59e0b"],
  ["Token / Offer Made", "#06b6d4"],
  ["Documentation & Loan", "#8b5cf6"],
  ["Closed Won", "#22c55e"],
  ["Closed Lost", "#ef4444"],
];
export default function Pipeline() {
  const { team, lookups } = useSession();
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const [assigned, setAssigned] = useState("");
  const [project, setProject] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [add, setAdd] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, reload, setData } = useLoad(
    () =>
      get<Row[]>(
        "/deals?" +
          new URLSearchParams({
            ...(assigned && { assigned }),
            ...(project && { project }),
          }),
      ),
    [assigned, project],
  );
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const deals = data || [];
  async function move(d: Row, stage: string) {
    if (d.stage === stage || d.status !== "open") return;
    let lost_reason: string | undefined;
    if (stage === "Closed Won")
      return toast(
        "A deal is won automatically when its booking is fully paid",
        true,
      );
    if (stage === "Closed Lost") {
      const r = await ask({
        title: "Why was the deal lost?",
        label: "Reason",
        input: true,
        confirmLabel: "Mark lost",
      });
      if (!r) return;
      lost_reason = r;
    }
    const before = data;
    setData(deals.map((x) => (x.id === d.id ? { ...x, stage } : x)));
    try {
      await patch("/deals/" + d.id, { stage, lost_reason });
      toast(`${d.lead_name} → ${stage}`);
      reload();
    } catch (e) {
      setData(before);
      toast((e as Error).message, true);
    }
  }
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <Spinner />;
  const cols = STAGES.filter(
    ([s]) => showClosed || !["Closed Won", "Closed Lost"].includes(s),
  );
  const total = deals
    .filter((d) => d.status === "open")
    .reduce((s, d) => s + (d.offer_amount || 0), 0);
  return (
    <div>
      <PageHead
        title="Deal pipeline"
        sub={`${deals.filter((d) => d.status === "open").length} open deals · ${inr(total)} on the table`}
      >
        <select
          aria-label="Project"
          value={project}
          onChange={(e) => setProject(e.target.value)}
          className={project ? "set" : ""}
        >
          <option value="">All projects</option>
          {lookups.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {can("lead:assign") && (
          <select
            aria-label="Salesperson"
            value={assigned}
            onChange={(e) => setAssigned(e.target.value)}
            className={assigned ? "set" : ""}
          >
            <option value="">Everyone</option>
            {team.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <label className="crmCheck">
          <input
            type="checkbox"
            checked={showClosed}
            onChange={(e) => setShowClosed(e.target.checked)}
          />{" "}
          Show closed
        </label>
        {can("deal:create") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> New deal
          </button>
        )}
      </PageHead>
      <div className="crmBoard">
        {cols.map(([stage, color]) => {
          const col = deals.filter((d) => d.stage === stage);
          return (
            <section
              key={stage}
              className={"crmCol" + (over === stage ? " over" : "")}
              style={{ "--c": color } as React.CSSProperties}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(stage);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const d = deals.find((x) => x.id === drag);
                if (d) move(d, stage);
                setDrag(null);
              }}
            >
              <header>
                {stage} <b>{col.length}</b>
              </header>
              <div>
                {col.map((d) => (
                  <article
                    key={d.id}
                    className={"crmCard2" + (drag === d.id ? " drag" : "")}
                    draggable={d.status === "open" && can("deal:update")}
                    tabIndex={0}
                    onDragStart={() => setDrag(d.id)}
                    onDragEnd={() => setDrag(null)}
                    onClick={() => setOpen(d.id)}
                    onKeyDown={(e) => e.key === "Enter" && setOpen(d.id)}
                  >
                    <b>{d.lead_name}</b>
                    <small>
                      {[d.project, d.item].filter(Boolean).join(" · ") ||
                        "No property yet"}
                    </small>
                    <div className="row">
                      <b>{inr(d.offer_amount)}</b>
                      {d.discount_status === "pending" && (
                        <Badge color="#facc15">discount?</Badge>
                      )}
                      {d.hold_status === "pending" && (
                        <Badge color="#facc15">hold?</Badge>
                      )}
                      {d.hold_status === "approved" && (
                        <Badge color="#38bdf8">on hold</Badge>
                      )}
                    </div>
                    <footer>
                      <span>{d.assignee || "—"}</span>
                      <span>{dt(d.updated_at)}</span>
                    </footer>
                    {d.status === "open" && can("deal:update") && (
                      <select
                        aria-label={"Move " + d.lead_name}
                        value=""
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          e.target.value && move(d, e.target.value)
                        }
                      >
                        <option value="">Move to…</option>
                        {STAGES.filter(
                          ([s]) => s !== d.stage && s !== "Closed Won",
                        ).map(([s]) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      {open && (
        <DealDrawer
          id={open}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      )}
      {add && (
        <FormModal
          title="New deal"
          onClose={() => setAdd(false)}
          fields={[
            leadField(),
            projectField(lookups.projects),
            itemField("available"),
            {
              name: "offer_amount",
              label: "Offer (₹)",
              kind: "number",
              min: 0,
            },
            ...(can("lead:assign") ? [assigneeField(team)] : []),
            { name: "notes", label: "Notes", span: 2 },
          ]}
          onSubmit={async (v) => {
            const b = clean(splitItem(v));
            delete b.assigned_to;
            await post("/deals", b);
            toast("Deal created");
            setAdd(false);
            reload();
          }}
        />
      )}
    </div>
  );
}

function DealDrawer({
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
  const { data: d, reload } = useLoad(() => get<Row>("/deals/" + id), [id]);
  const [edit, setEdit] = useState(false);
  if (!d)
    return (
      <Drawer title="Deal" onClose={onClose}>
        <Spinner />
      </Drawer>
    );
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
    <Drawer title={d.lead_name} onClose={onClose}>
      <div className="crmRow" style={{ flexWrap: "wrap", marginBottom: 8 }}>
        <Badge>{d.stage}</Badge>
        <Badge status={d.status} />
        <Link to={"/crm/leads/" + d.lead_id} className="crmBtn ghost small">
          Open customer
        </Link>
      </div>
      <dl className="crmFacts">
        <div>
          <dt>Property</dt>
          <dd>
            {d.item || "—"}{" "}
            {d.project && <small className="muted">· {d.project}</small>}
          </dd>
        </div>
        <div>
          <dt>List price</dt>
          <dd>{inr(d.list_price)}</dd>
        </div>
        <div>
          <dt>Offer</dt>
          <dd>{inr(d.offer_amount)}</dd>
        </div>
        <div>
          <dt>Discount</dt>
          <dd>
            {inr(d.discount_amount)} <Badge status={d.discount_status} />
          </dd>
        </div>
        <div>
          <dt>Hold</dt>
          <dd>
            <Badge status={d.hold_status} />{" "}
            {d.hold_until && <small>until {dt(d.hold_until)}</small>}
          </dd>
        </div>
        <div>
          <dt>Assigned</dt>
          <dd>{d.assignee || "—"}</dd>
        </div>
      </dl>
      {d.notes && <p className="crmP">{d.notes}</p>}
      {d.status === "open" && (
        <div className="crmRow" style={{ flexWrap: "wrap", margin: "10px 0" }}>
          {can("deal:update") && (
            <button
              className="crmBtn small ghost"
              onClick={() => setEdit(true)}
            >
              Edit offer & discount
            </button>
          )}
          {can("deal:update") &&
            d.hold_status === "none" &&
            (d.plot_id || d.unit_id) &&
            d.item_status === "available" && (
              <button
                className="crmBtn small ghost"
                onClick={() =>
                  act(
                    () => post(`/deals/${d.id}/request-hold`),
                    "Hold requested",
                  )
                }
              >
                Request hold
              </button>
            )}
          {can("deal:approve") && d.discount_status === "pending" && (
            <>
              <button
                className="crmBtn small"
                onClick={() =>
                  act(
                    () =>
                      post(`/deals/${d.id}/approve`, {
                        kind: "discount",
                        approve: true,
                      }),
                    "Discount approved",
                  )
                }
              >
                Approve discount
              </button>
              <button
                className="crmBtn small ghost"
                onClick={() =>
                  act(
                    () =>
                      post(`/deals/${d.id}/approve`, {
                        kind: "discount",
                        approve: false,
                      }),
                    "Discount rejected",
                  )
                }
              >
                Reject
              </button>
            </>
          )}
          {can("deal:approve") && d.hold_status === "pending" && (
            <>
              <button
                className="crmBtn small"
                onClick={() =>
                  act(
                    () =>
                      post(`/deals/${d.id}/approve`, {
                        kind: "hold",
                        approve: true,
                        hold_days: 3,
                      }),
                    "Hold approved for 3 days",
                  )
                }
              >
                Approve hold (3 days)
              </button>
              <button
                className="crmBtn small ghost"
                onClick={() =>
                  act(
                    () =>
                      post(`/deals/${d.id}/approve`, {
                        kind: "hold",
                        approve: false,
                      }),
                    "Hold rejected",
                  )
                }
              >
                Reject
              </button>
            </>
          )}
        </div>
      )}
      <h3
        style={{
          fontSize: 12,
          textTransform: "uppercase",
          color: "var(--gold)",
        }}
      >
        Stage history
      </h3>
      <ol className="crmTimeline">
        {d.history.map((h: Row) => (
          <li key={h.id}>
            <span>➡️</span>
            <div>
              <p>
                {h.from_stage ? `${h.from_stage} → ` : ""}
                {h.to_stage}
                {h.note ? ` (${h.note})` : ""}
              </p>
              <small>
                {h.user_name || "System"} · {dt(h.created_at)}
              </small>
            </div>
          </li>
        ))}
      </ol>
      {edit && (
        <FormModal
          title="Edit deal"
          initial={{
            offer_amount: d.offer_amount ?? "",
            discount_amount: d.discount_amount,
            notes: d.notes || "",
          }}
          onClose={() => setEdit(false)}
          fields={[
            {
              name: "offer_amount",
              label: "Offer (₹)",
              kind: "number",
              min: 0,
            },
            {
              name: "discount_amount",
              label: "Discount (₹)",
              kind: "number",
              min: 0,
              hint: can("deal:approve")
                ? "Approved immediately"
                : "Needs manager approval",
            },
            { name: "notes", label: "Notes", kind: "textarea", span: 2 },
          ]}
          onSubmit={async (v) => {
            await patch("/deals/" + d.id, {
              offer_amount: v.offer_amount === "" ? null : v.offer_amount,
              discount_amount: v.discount_amount === "" ? 0 : v.discount_amount,
              notes: v.notes || null,
              expected_updated_at: d.updated_at,
            });
            toast("Deal updated");
            setEdit(false);
            reload();
            onChanged();
          }}
        />
      )}
    </Drawer>
  );
}
