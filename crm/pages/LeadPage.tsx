// Customer profile: everything about one lead on a single page.
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarPlus,
  Handshake,
  Mail,
  MessageCircle,
  NotebookPen,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  Trash2,
  Sparkles,
  ShoppingBag,
} from "lucide-react";
import {
  ago,
  day,
  del,
  dt,
  get,
  inr,
  isLate,
  nice,
  patch,
  post,
  toLocalInput,
  type Row,
} from "../api";
import {
  Badge,
  Empty,
  ErrorBox,
  FormModal,
  Spinner,
  Tabs,
  useAsk,
  useLoad,
  useToast,
} from "../ui";
import {
  assigneeField,
  clean,
  itemField,
  projectField,
  splitItem,
} from "../forms";
import { useCan, useSession } from "../session";
import { leadBody, useLeadFields } from "./Leads";

const ICON: Record<string, string> = {
  note: "📝",
  call: "📞",
  whatsapp: "💬",
  email: "✉️",
  visit: "📍",
  stage: "➡️",
  assignment: "👤",
  booking: "🏷️",
  payment: "💰",
  system: "•",
};
const digits = (p: string | null) => (p || "").replace(/\D/g, "");

export default function LeadPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const ask = useAsk();
  const can = useCan();
  const { stages, team, lookups } = useSession();
  const {
    data: l,
    error,
    reload,
  } = useLoad(() => get<Row>("/leads/" + id), [id]);
  const [tab, setTab] = useState("overview");
  const [modal, setModal] = useState<
    "" | "edit" | "call" | "task" | "visit" | "deal" | "book" | "note"
  >("");
  const leadFields = useLeadFields();
  if (error)
    return (
      <>
        <Link to="/crm/leads" className="crmBtn ghost small">
          <ArrowLeft size={13} /> Leads
        </Link>
        <ErrorBox message={error} retry={reload} />
      </>
    );
  if (!l) return <Spinner />;
  const done = () => (setModal(""), reload());
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const open = !l.closed_at;
  const log = (type: string, body: string) =>
    post(`/leads/${l.id}/activities`, { type, body })
      .then(reload)
      .catch(() => {});
  return (
    <div>
      <div
        className="crmRow"
        style={{
          marginBottom: 8,
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <div className="crmRow">
          <Link to="/crm/leads" className="crmGhost" aria-label="Back">
            <ArrowLeft size={16} />
          </Link>
          <h1
            style={{
              margin: 0,
              font: "800 18px/1.2 'Manrope Variable',sans-serif",
            }}
          >
            {l.name}
          </h1>
          <Badge color={l.stage_color}>{l.stage}</Badge>
          <Badge status={l.interest_level} />
          <span
            className={"crmScore s" + Math.floor(l.score / 34)}
            title="Lead score"
          >
            {l.score}
          </span>
        </div>
        <div className="crmActions">
          {l.phone && (
            <a
              className="crmBtn ghost small"
              href={"tel:" + l.phone}
              onClick={() => log("call", "Dialled " + l.phone)}
            >
              <Phone size={13} /> Call
            </a>
          )}
          {l.phone && (
            <a
              className="crmBtn ghost small"
              target="_blank"
              rel="noopener"
              href={"https://wa.me/" + digits(l.phone)}
              onClick={() => log("whatsapp", "Opened WhatsApp chat")}
            >
              <MessageCircle size={13} /> WhatsApp
            </a>
          )}
          {l.email && (
            <a className="crmBtn ghost small" href={"mailto:" + l.email}>
              <Mail size={13} /> Email
            </a>
          )}
          {can("lead:update") && (
            <button
              className="crmBtn ghost small"
              onClick={() => setModal("edit")}
            >
              <Pencil size={13} /> Edit
            </button>
          )}
          {can("lead:delete") && (
            <button
              className="crmBtn ghost small"
              onClick={async () => {
                if (
                  await ask({
                    title: "Delete this lead?",
                    body: "This cannot be undone.",
                    danger: true,
                    confirmLabel: "Delete",
                  })
                )
                  act(
                    () => del("/leads/" + l.id).then(() => nav("/crm/leads")),
                    "Lead deleted",
                  );
              }}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="crmCard" style={{ marginBottom: 8 }}>
        <div className="crmRow" style={{ flexWrap: "wrap", gap: 6 }}>
          {can("lead:update") &&
            !l.is_won &&
            stages
              .filter((s) => !s.is_won)
              .map((s) => (
                <button
                  key={s.id}
                  className="crmBadge"
                  aria-pressed={l.stage_id === s.id}
                  style={
                    {
                      "--c": s.color,
                      opacity: l.stage_id === s.id ? 1 : 0.55,
                      cursor: "pointer",
                      outline:
                        l.stage_id === s.id
                          ? "2px solid var(--gold)"
                          : undefined,
                    } as React.CSSProperties
                  }
                  onClick={async () => {
                    if (l.stage_id === s.id) return;
                    let reason: string | undefined;
                    if (s.is_lost) {
                      const r = await ask({
                        title: "Mark as lost",
                        label: "Reason",
                        input: true,
                        placeholder: "e.g. Bought elsewhere",
                        confirmLabel: "Mark lost",
                      });
                      if (!r) return;
                      reason = r;
                    }
                    act(
                      () =>
                        post(`/leads/${l.id}/stage`, {
                          stage_id: s.id,
                          reason,
                        }),
                      "Moved to " + s.name,
                    );
                  }}
                >
                  {s.name}
                </button>
              ))}
          {l.is_won && (
            <Badge color="#4ade80">
              {l.stage}: moves automatically with bookings and payments
            </Badge>
          )}
        </div>
        <div className="crmRow" style={{ flexWrap: "wrap", marginTop: 8 }}>
          {can("call:create") && (
            <button className="crmBtn small" onClick={() => setModal("call")}>
              <PhoneCall size={13} /> Log call
            </button>
          )}
          {can("followup:create") && (
            <button
              className="crmBtn small ghost"
              onClick={() => setModal("task")}
            >
              <Plus size={13} /> Follow-up
            </button>
          )}
          {can("visit:create") && open && (
            <button
              className="crmBtn small ghost"
              onClick={() => setModal("visit")}
            >
              <CalendarPlus size={13} /> Site visit
            </button>
          )}
          {can("deal:create") && open && (
            <button
              className="crmBtn small ghost"
              onClick={() => setModal("deal")}
            >
              <Handshake size={13} /> Create deal
            </button>
          )}
          {can("booking:create") && !l.is_won && !l.is_lost && (
            <button
              className="crmBtn small ghost"
              onClick={() => setModal("book")}
            >
              <ShoppingBag size={13} /> Book
            </button>
          )}
          {can("match:read") && (
            <Link
              className="crmBtn small ghost"
              to={"/crm/matching?lead=" + l.id}
            >
              <Sparkles size={13} /> Matches
            </Link>
          )}
          {can("lead:update") && (
            <button
              className="crmBtn small ghost"
              onClick={() => setModal("note")}
            >
              <NotebookPen size={13} /> Note
            </button>
          )}
        </div>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Profile" },
          { id: "timeline", label: "Timeline", count: l.activities.length },
          { id: "calls", label: "Calls", count: l.calls.length },
          { id: "followups", label: "Follow-ups", count: l.tasks.length },
          { id: "visits", label: "Site visits", count: l.visits.length },
          {
            id: "deals",
            label: "Deals & bookings",
            count: l.deals.length + l.bookings.length,
          },
        ]}
      />

      {tab === "overview" && (
        <div className="crmGrid">
          <section className="crmCard">
            <h2>Customer</h2>
            <dl className="crmFacts">
              <div>
                <dt>Phone</dt>
                <dd>{l.phone || "—"}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{l.email || "—"}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>{l.source}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{day(l.created_at)}</dd>
              </div>
              <div>
                <dt>Assigned to</dt>
                <dd>
                  {can("lead:assign") ? (
                    <select
                      aria-label="Assign"
                      value={l.assigned_to || ""}
                      onChange={(e) =>
                        act(
                          () =>
                            patch("/leads/" + l.id, {
                              assigned_to: e.target.value || null,
                            }),
                          "Assignment updated",
                        )
                      }
                    >
                      <option value="">Unassigned</option>
                      {team.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    l.assignee || "Unassigned"
                  )}
                </dd>
              </div>
              <div>
                <dt>Next follow-up</dt>
                <dd className={open && isLate(l.next_follow_up) ? "late" : ""}>
                  {dt(l.next_follow_up)}
                </dd>
              </div>
            </dl>
          </section>
          <section className="crmCard">
            <h2>Requirement</h2>
            <dl className="crmFacts">
              <div>
                <dt>Project</dt>
                <dd>{l.project || "Any"}</dd>
              </div>
              <div>
                <dt>Property type</dt>
                <dd>
                  {l.property_type || "—"}
                  {l.bhk ? " · " + l.bhk + " BHK" : ""}
                </dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{l.preferred_location || "—"}</dd>
              </div>
              <div>
                <dt>Budget</dt>
                <dd>
                  {l.budget_min || l.budget_max
                    ? `${inr(l.budget_min)} – ${inr(l.budget_max)}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Interested in</dt>
                <dd>
                  {[
                    l.interested_block && "Block " + l.interested_block,
                    l.interested_plot && "Plot " + l.interested_plot,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>
                  <Badge status={l.priority} />
                </dd>
              </div>
            </dl>
          </section>
          {(l.notes || l.lost_reason) && (
            <section className="crmCard wide">
              <h2>Internal notes</h2>
              {l.notes && (
                <p
                  className="crmP"
                  style={{ whiteSpace: "pre-wrap", color: "var(--text)" }}
                >
                  {l.notes}
                </p>
              )}
              {l.lost_reason && <p className="late">Lost: {l.lost_reason}</p>}
            </section>
          )}
        </div>
      )}

      {tab === "timeline" && (
        <section className="crmCard">
          {l.activities.length === 0 ? (
            <Empty>No activity yet</Empty>
          ) : (
            <ol className="crmTimeline">
              {l.activities.map((a: Row) => (
                <li key={a.id}>
                  <span>{ICON[a.type] || "•"}</span>
                  <div>
                    <p>{a.body}</p>
                    <small>
                      {a.user_name || "System"} · {ago(a.created_at)}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {tab === "calls" && (
        <section className="crmCard">
          {l.calls.length === 0 ? (
            <Empty>No calls logged</Empty>
          ) : (
            l.calls.map((c: Row) => (
              <div
                key={c.id}
                className="crmRow"
                style={{
                  justifyContent: "space-between",
                  padding: "5px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <div>
                  <b>{dt(c.called_at)}</b> <Badge status={c.outcome} />{" "}
                  <small className="muted">
                    {c.direction} · {Math.round(c.duration_seconds / 60)} min ·{" "}
                    {c.user_name}
                  </small>
                  {c.notes && (
                    <small style={{ display: "block", color: "var(--muted)" }}>
                      {c.notes}
                    </small>
                  )}
                </div>
                {c.callback_required && (
                  <Badge color="#facc15">
                    callback {c.callback_at ? dt(c.callback_at) : ""}
                  </Badge>
                )}
              </div>
            ))
          )}
        </section>
      )}
      {tab === "followups" && (
        <section className="crmCard">
          {l.tasks.length === 0 ? (
            <Empty>No follow-ups</Empty>
          ) : (
            l.tasks.map((t: Row) => (
              <label
                key={t.id}
                className="crmRow"
                style={{
                  padding: "5px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <input
                  type="checkbox"
                  checked={!!t.done_at}
                  disabled={!can("followup:update")}
                  onChange={async (e) => {
                    if (!e.target.checked)
                      return act(() =>
                        patch("/followups/" + t.id, { done: false }),
                      );
                    const n = await ask({
                      title: "Complete follow-up",
                      label: "Outcome notes",
                      input: true,
                      required: false,
                      confirmLabel: "Complete",
                    });
                    if (n !== null)
                      act(
                        () =>
                          patch("/followups/" + t.id, {
                            done: true,
                            completion_notes: n === "ok" ? undefined : n,
                          }),
                        "Follow-up completed",
                      );
                  }}
                />
                <span
                  style={{
                    flex: 1,
                    textDecoration: t.done_at ? "line-through" : undefined,
                  }}
                >
                  {t.title}
                  {t.completion_notes && (
                    <small className="muted" style={{ display: "block" }}>
                      {t.completion_notes}
                    </small>
                  )}
                </span>
                <small
                  className={!t.done_at && isLate(t.due_at) ? "late" : "muted"}
                >
                  {dt(t.due_at)}
                </small>
              </label>
            ))
          )}
        </section>
      )}
      {tab === "visits" && (
        <section className="crmCard">
          {l.visits.length === 0 ? (
            <Empty>No site visits</Empty>
          ) : (
            l.visits.map((v: Row) => (
              <div
                key={v.id}
                className="crmRow"
                style={{
                  justifyContent: "space-between",
                  padding: "5px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <div>
                  <b>{dt(v.scheduled_at)}</b> <Badge status={v.status} />{" "}
                  <small className="muted">
                    {[
                      v.project,
                      v.plot_code && "Plot " + v.plot_code,
                      v.unit_no && "Unit " + v.unit_no,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  {v.checkin_at && (
                    <small style={{ display: "block", color: "var(--good)" }}>
                      Checked in {dt(v.checkin_at)}
                    </small>
                  )}
                  {v.feedback && (
                    <small style={{ display: "block", color: "var(--muted)" }}>
                      Feedback: {v.feedback}
                    </small>
                  )}
                </div>
                {v.status === "scheduled" && can("visit:update") && (
                  <select
                    aria-label="Visit outcome"
                    defaultValue=""
                    onChange={async (e) => {
                      const s = e.target.value;
                      if (!s) return;
                      const fb =
                        s === "completed"
                          ? await ask({
                              title: "Customer feedback",
                              label: "Feedback",
                              input: true,
                              required: false,
                              confirmLabel: "Save",
                            })
                          : "ok";
                      if (fb === null) return (e.target.value = "");
                      act(
                        () =>
                          patch("/visits/" + v.id, {
                            status: s,
                            feedback: fb && fb !== "ok" ? fb : undefined,
                          }),
                        "Visit updated",
                      );
                    }}
                  >
                    <option value="">Update…</option>
                    <option value="completed">Completed</option>
                    <option value="no_show">No show</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                )}
              </div>
            ))
          )}
        </section>
      )}
      {tab === "deals" && (
        <div className="crmGrid">
          <section className="crmCard">
            <h2>Deals</h2>
            {l.deals.length === 0 ? (
              <Empty>No deals</Empty>
            ) : (
              l.deals.map((d: Row) => (
                <div
                  key={d.id}
                  className="crmRow"
                  style={{ justifyContent: "space-between", padding: "4px 0" }}
                >
                  <span>
                    <b>{d.item || "No property yet"}</b>{" "}
                    <small className="muted">{d.stage}</small>
                  </span>
                  <span>
                    {inr(d.offer_amount)} <Badge status={d.status} />
                  </span>
                </div>
              ))
            )}
          </section>
          <section className="crmCard">
            <h2>Bookings</h2>
            {l.bookings.length === 0 ? (
              <Empty>No bookings</Empty>
            ) : (
              l.bookings.map((b: Row) => (
                <div
                  key={b.id}
                  className="crmRow"
                  style={{ justifyContent: "space-between", padding: "4px 0" }}
                >
                  <span>
                    <b>{b.item}</b> <Badge status={b.status} />
                  </span>
                  <span>
                    {inr(b.paid)} / {inr(b.total)}
                  </span>
                </div>
              ))
            )}
            {l.bookings.length > 0 && (
              <Link
                to="/crm/payments"
                className="crmBtn ghost small"
                style={{ marginTop: 6 }}
              >
                Payments
              </Link>
            )}
          </section>
        </div>
      )}

      {modal === "edit" && (
        <FormModal
          title="Edit lead"
          wide
          fields={leadFields}
          onClose={() => setModal("")}
          initial={{
            ...l,
            project_id: l.project_id || "",
            bhk: l.bhk ?? "",
            budget_min: l.budget_min ?? "",
            budget_max: l.budget_max ?? "",
            assigned_to: l.assigned_to || "",
          }}
          onSubmit={async (v) => {
            const b = leadBody(v);
            for (const k of ["phone", "email", "preferred_location", "notes"])
              if (b[k] === "") b[k] = null;
            await patch("/leads/" + l.id, {
              ...b,
              expected_updated_at: undefined,
            });
            toast("Lead updated");
            done();
          }}
        />
      )}
      {modal === "call" && (
        <FormModal
          title={"Log call · " + l.name}
          initial={{
            direction: "outbound",
            outcome: "connected",
            called_at: toLocalInput(),
            duration_minutes: 3,
          }}
          onClose={() => setModal("")}
          fields={[
            {
              name: "direction",
              label: "Direction",
              kind: "select",
              options: [
                { value: "outbound", label: "Outbound" },
                { value: "inbound", label: "Inbound" },
              ],
            },
            {
              name: "outcome",
              label: "Outcome",
              kind: "select",
              options: [
                "connected",
                "no_answer",
                "busy",
                "wrong_number",
                "voicemail",
                "callback",
              ].map((v) => ({ value: v, label: nice(v) })),
            },
            { name: "called_at", label: "When", kind: "datetime" },
            {
              name: "duration_minutes",
              label: "Duration (minutes)",
              kind: "number",
              min: 0,
              step: 0.5,
            },
            {
              name: "callback_required",
              label: "Callback needed",
              kind: "check",
            },
            {
              name: "callback_at",
              label: "Callback time",
              kind: "datetime",
              show: (v) => !!v.callback_required,
            },
            { name: "notes", label: "Notes", kind: "textarea", span: 2 },
          ]}
          onSubmit={async (v) => {
            const { duration_minutes, ...r } = v;
            await post(
              "/calls",
              clean({
                ...r,
                lead_id: l.id,
                duration_seconds: Math.round(
                  (Number(duration_minutes) || 0) * 60,
                ),
              }),
            );
            toast("Call logged");
            done();
          }}
        />
      )}
      {modal === "task" && (
        <FormModal
          title="Add follow-up"
          initial={{
            due_at: toLocalInput(new Date(Date.now() + 86400000)),
            priority: "medium",
          }}
          onClose={() => setModal("")}
          fields={[
            {
              name: "title",
              label: "What needs doing?",
              required: true,
              span: 2,
            },
            { name: "due_at", label: "Due", kind: "datetime" },
            {
              name: "priority",
              label: "Priority",
              kind: "select",
              options: ["low", "medium", "high"].map((v) => ({
                value: v,
                label: v,
              })),
            },
            ...(can("lead:assign") ? [assigneeField(team)] : []),
          ]}
          onSubmit={async (v) => {
            await post("/followups", clean({ ...v, lead_id: l.id }));
            toast("Follow-up added");
            setTab("followups");
            done();
          }}
        />
      )}
      {modal === "visit" && (
        <FormModal
          title="Schedule site visit"
          initial={{
            scheduled_at: toLocalInput(new Date(Date.now() + 86400000)),
            duration_minutes: 60,
          }}
          onClose={() => setModal("")}
          fields={[
            projectField(lookups.projects),
            itemField(""),
            {
              name: "scheduled_at",
              label: "Date & time",
              kind: "datetime",
              required: true,
            },
            {
              name: "duration_minutes",
              label: "Duration (min)",
              kind: "select",
              options: [30, 45, 60, 90, 120].map((v) => ({
                value: String(v),
                label: v + " min",
              })),
            },
            ...(can("lead:assign")
              ? [assigneeField(team, "Sales person")]
              : []),
            { name: "notes", label: "Notes", span: 2 },
          ]}
          onSubmit={async (v) => {
            const b = clean(splitItem(v));
            if (b.duration_minutes)
              b.duration_minutes = Number(b.duration_minutes);
            await post("/visits", { ...b, lead_id: l.id });
            toast("Visit scheduled");
            done();
          }}
        />
      )}
      {modal === "deal" && (
        <FormModal
          title="Create deal"
          onClose={() => setModal("")}
          fields={[
            projectField(lookups.projects),
            itemField("available"),
            {
              name: "offer_amount",
              label: "Offer amount (₹)",
              kind: "number",
              min: 0,
            },
            { name: "notes", label: "Notes", span: 2 },
          ]}
          onSubmit={async (v) => {
            await post("/deals", { ...clean(splitItem(v)), lead_id: l.id });
            toast("Deal created");
            done();
          }}
        />
      )}
      {modal === "book" && (
        <FormModal
          title={"Book for " + l.name}
          onClose={() => setModal("")}
          initial={{ method: "bank_transfer" }}
          fields={[
            projectField(lookups.projects),
            itemField("available", true),
            {
              name: "total",
              label: "Total price (₹)",
              kind: "number",
              required: true,
              min: 1,
            },
            {
              name: "token_amount",
              label: "Token received (₹)",
              kind: "number",
              min: 0,
            },
            {
              name: "method",
              label: "Payment method",
              kind: "select",
              options: ["bank_transfer", "upi", "cheque", "cash", "card"].map(
                (v) => ({ value: v, label: nice(v) }),
              ),
            },
            { name: "reference", label: "Reference" },
            { name: "notes", label: "Notes", span: 2 },
          ]}
          onSubmit={async (v) => {
            await post(
              "/bookings",
              { ...clean(splitItem(v)), lead_id: l.id },
              { "Idempotency-Key": crypto.randomUUID() },
            );
            toast("Booked");
            done();
          }}
        />
      )}
      {modal === "note" && (
        <FormModal
          title="Add note"
          onClose={() => setModal("")}
          initial={{ type: "note" }}
          fields={[
            {
              name: "type",
              label: "Type",
              kind: "select",
              options: ["note", "call", "whatsapp", "email", "visit"].map(
                (v) => ({ value: v, label: v }),
              ),
            },
            {
              name: "body",
              label: "Note",
              kind: "textarea",
              required: true,
              span: 2,
            },
          ]}
          onSubmit={async (v) => {
            await post(`/leads/${l.id}/activities`, v);
            toast("Note added");
            done();
          }}
        />
      )}
    </div>
  );
}
