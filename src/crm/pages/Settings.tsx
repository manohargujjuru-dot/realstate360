import { useState } from "react";
import { dt, get, post, put, type Row } from "../api";
import {
  Badge,
  DataTable,
  FormModal,
  PageHead,
  Pager,
  SelectBox,
  Spinner,
  Tabs,
  useList,
  useLoad,
  useToast,
} from "../ui";
import { useCan, useSession } from "../session";

const NLABEL: Record<string, string> = {
  new_lead: "New lead",
  lead_assigned: "Lead assignment",
  followup_due: "Upcoming follow-up",
  site_visit: "Site visit",
  new_booking: "New booking",
  payment_due: "Payment due",
  booking_cancelled: "Booking cancellation",
};
export default function Settings() {
  const can = useCan();
  const { user, roleLabel } = useSession();
  const [tab, setTab] = useState("account");
  const tabs = [
    { id: "account", label: "My account" },
    { id: "notify", label: "Notifications" },
    ...(can("settings:read") ? [{ id: "company", label: "Company" }] : []),
    ...(can("settings:manage") ? [{ id: "site", label: "Website contact" }] : []),
    ...(can("role:manage")
      ? [{ id: "roles", label: "Roles & permissions" }]
      : []),
    ...(can("audit:read") ? [{ id: "audit", label: "Audit log" }] : []),
  ];
  return (
    <div>
      <PageHead title="Settings" sub={`${user.name} · ${roleLabel}`} />
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      {tab === "account" && <Account />}
      {tab === "notify" && <Notify />}
      {tab === "company" && <Company />}
      {tab === "site" && <SiteContact />}
      {tab === "roles" && <Roles />}
      {tab === "audit" && <Audit />}
    </div>
  );
}

function Account() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const { user } = useSession();
  return (
    <section className="crmCard" style={{ maxWidth: 520 }}>
      <h2>Account</h2>
      <dl className="crmFacts">
        <div>
          <dt>Name</dt>
          <dd>{user.name}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{user.email}</dd>
        </div>
      </dl>
      <button
        className="crmBtn ghost small"
        style={{ marginTop: 8 }}
        onClick={() => setOpen(true)}
      >
        Change password
      </button>
      {open && (
        <FormModal
          title="Change password"
          onClose={() => setOpen(false)}
          fields={[
            {
              name: "current",
              label: "Current password",
              kind: "password",
              required: true,
            },
            {
              name: "next",
              label: "New password",
              kind: "password",
              required: true,
              hint: "At least 10 characters",
            },
          ]}
          onSubmit={async (v) => {
            await post("/auth/password", v);
            toast("Password changed");
            setOpen(false);
          }}
        />
      )}
    </section>
  );
}

function Notify() {
  const toast = useToast();
  const { data, setData } = useLoad(
    () => get<Row[]>("/notification-prefs"),
    [],
  );
  if (!data) return <Spinner />;
  const set = (i: number, k: "in_app" | "email", v: boolean) =>
    setData(data.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  return (
    <section className="crmCard" style={{ maxWidth: 560 }}>
      <h2>Notification preferences</h2>
      <div className="crmTableWrap"><table className="crmTable">
        <thead>
          <tr>
            <th>Event</th>
            <th>In app</th>
            <th>Email</th>
          </tr>
        </thead>
        <tbody>
          {data.map((p, i) => (
            <tr key={p.type}>
              <td>{NLABEL[p.type] || p.type}</td>
              <td>
                <input
                  type="checkbox"
                  aria-label={p.type + " in app"}
                  checked={p.in_app}
                  onChange={(e) => set(i, "in_app", e.target.checked)}
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  aria-label={p.type + " email"}
                  checked={p.email}
                  onChange={(e) => set(i, "email", e.target.checked)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <button
        className="crmBtn small"
        onClick={() =>
          put("/notification-prefs", data)
            .then(() => toast("Preferences saved"))
            .catch((e) => toast(e.message, true))
        }
      >
        Save
      </button>
    </section>
  );
}

function Company() {
  const can = useCan();
  const toast = useToast();
  const { data, reload } = useLoad(() => get<Row>("/settings"), []);
  const [edit, setEdit] = useState(false);
  if (!data) return <Spinner />;
  const c = data.company || {};
  return (
    <section className="crmCard" style={{ maxWidth: 620 }}>
      <h2>
        Company profile{" "}
        {can("settings:manage") && (
          <button className="crmBtn ghost small" onClick={() => setEdit(true)}>
            Edit
          </button>
        )}
      </h2>
      <div className="crmRow" style={{ gap: 12, alignItems: "flex-start" }}>
        {c.logo ? (
          <img
            src={c.logo}
            alt="Logo"
            style={{ height: 52, borderRadius: 6 }}
          />
        ) : null}
        <dl className="crmFacts" style={{ flex: 1 }}>
          <div>
            <dt>Name</dt>
            <dd>{c.name || "—"}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{c.email || "—"}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{c.phone || "—"}</dd>
          </div>
          <div>
            <dt>GSTIN</dt>
            <dd>{c.gstin || "—"}</dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>{c.address || "—"}</dd>
          </div>
        </dl>
      </div>
      {edit && (
        <FormModal
          title="Company profile"
          onClose={() => setEdit(false)}
          initial={c}
          fields={[
            { name: "name", label: "Company name", required: true },
            { name: "email", label: "Email", kind: "email" },
            { name: "phone", label: "Phone", kind: "tel" },
            { name: "gstin", label: "GSTIN" },
            { name: "address", label: "Address", span: 2 },
            {
              name: "logo",
              label: "Logo",
              kind: "file",
              accept: "image/png,image/jpeg,image/webp",
            },
          ]}
          onSubmit={async (v) => {
            await put(
              "/settings/company",
              Object.fromEntries(
                Object.entries(v).filter(([, x]) => x !== "" && x != null),
              ),
            );
            toast("Saved");
            setEdit(false);
            reload();
          }}
        />
      )}
    </section>
  );
}

function Roles() {
  const toast = useToast();
  const { data, reload } = useLoad(() => get<Row>("/roles"), []);
  const [role, setRole] = useState("SALES_MANAGER");
  const [draft, setDraft] = useState<Record<string, Set<string>>>({});
  if (!data) return <Spinner />;
  const all: string[] = data.permissions;
  const cur = draft[role] || new Set<string>(data.roles[role].permissions);
  const groups = new Map<string, string[]>();
  for (const p of all)
    (
      groups.get(p.split(":")[0]) ||
      groups.set(p.split(":")[0], []).get(p.split(":")[0])!
    ).push(p);
  const locked = role === "SUPER_ADMIN";
  const toggle = (p: string) => {
    const n = new Set(cur);
    n.has(p) ? n.delete(p) : n.add(p);
    setDraft({ ...draft, [role]: n });
  };
  return (
    <section className="crmCard">
      <h2>
        Role permissions
        <span className="crmRow">
          <select
            aria-label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            {Object.entries(data.roles).map(([k, v]) => (
              <option key={k} value={k}>
                {(v as Row).label}
              </option>
            ))}
          </select>
          <button
            className="crmBtn small"
            disabled={locked || !draft[role]}
            onClick={() =>
              put(`/roles/${role}/permissions`, { permissions: [...cur] })
                .then(() => {
                  toast("Permissions saved. They apply within 30 seconds.");
                  setDraft({});
                  reload();
                })
                .catch((e) => toast(e.message, true))
            }
          >
            Save
          </button>
        </span>
      </h2>
      <div className="crmGrid g3">
        {[...groups].map(([g, perms]) => (
          <div
            key={g}
            style={{ background: "var(--sunk)", borderRadius: 8, padding: 8 }}
          >
            <b style={{ textTransform: "capitalize" }}>{g.replace("_", " ")}</b>
            {perms.map((p) => (
              <label key={p} className="crmRow" style={{ padding: "1px 0" }}>
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={locked || cur.has(p)}
                  onChange={() => toggle(p)}
                />{" "}
                {p.split(":")[1].replace(/_/g, " ")}
              </label>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function Audit() {
  const [entity, setEntity] = useState("");
  const list = useList("/audit", { entity }, 50);
  return (
    <div>
      <div className="crmFilters">
        <SelectBox
          label="All records"
          value={entity}
          onChange={setEntity}
          options={[
            "lead",
            "booking",
            "payment",
            "invoice",
            "plot",
            "unit",
            "project",
            "deal",
            "user",
            "partner",
            "commission",
            "report",
            "settings",
            "role",
          ]}
        />
      </div>
      <DataTable
        loading={list.loading}
        rows={list.items}
        cols={[
          { key: "t", label: "When", render: (a: Row) => dt(a.created_at) },
          {
            key: "u",
            label: "User",
            render: (a: Row) => a.user_name || "System",
          },
          {
            key: "a",
            label: "Action",
            render: (a: Row) => <Badge>{a.action}</Badge>,
          },
          {
            key: "e",
            label: "Record",
            render: (a: Row) =>
              `${a.entity}${a.entity_id ? " · " + String(a.entity_id).slice(0, 8) : ""}`,
          },
          {
            key: "m",
            label: "Details",
            mobile: false,
            render: (a: Row) => (
              <small>{JSON.stringify(a.meta).slice(0, 90)}</small>
            ),
          },
        ]}
      />
      <Pager
        page={list.page}
        limit={list.limit}
        total={list.total}
        onPage={list.setPage}
      />
    </div>
  );
}

type Agent = { name: string; role: string; phone: string; email: string };
const digits = (v: string) => v.replace(/\D/g, "").slice(-10);
// What visitors see when they press "Contact Our Team" on the website.
function SiteContact() {
  const toast = useToast();
  const { data, reload } = useLoad(() => get<Row>("/public/contact"), []);
  const [form, setForm] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const f = form || (data && { phone: data.phone, phone2: data.phone2, whatsapp: data.whatsapp, email: data.email, address: data.address, hours: data.hours, agents: data.agents as Agent[] });
  if (!data || !f) return <Spinner />;
  const set = (k: string, v: unknown) => (setErr(""), setForm({ ...f, [k]: v }));
  const agents: Agent[] = f.agents || [];
  const setAgent = (i: number, k: keyof Agent, v: string) => set("agents", agents.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await put("/settings/contact", { phone: f!.phone, phone2: f!.phone2, whatsapp: f!.whatsapp, email: f!.email, address: f!.address, hours: f!.hours, agents });
      toast("Saved. The website now shows these details.");
      setForm(null);
      reload();
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="crmCard" style={{ maxWidth: 760 }} onSubmit={save}>
      <h2>Website contact details</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        Shown to visitors when they press <b>Contact Our Team</b> on the website and in the footer.
        {data.demo && " These are sample details. Replace them with your real numbers and save."}
      </p>
      <div className="crmForm" style={{ marginBottom: 14 }}>
        <label>Main phone<input inputMode="numeric" maxLength={14} value={f.phone || ""} onChange={(e) => set("phone", digits(e.target.value))} placeholder="10-digit mobile" /></label>
        <label>Second phone<input inputMode="numeric" maxLength={14} value={f.phone2 || ""} onChange={(e) => set("phone2", digits(e.target.value))} placeholder="optional" /></label>
        <label>WhatsApp number<input inputMode="numeric" maxLength={14} value={f.whatsapp || ""} onChange={(e) => set("whatsapp", digits(e.target.value))} placeholder="10-digit mobile" /></label>
        <label>Email<input type="email" maxLength={200} value={f.email || ""} onChange={(e) => set("email", e.target.value)} placeholder="sales@yourcompany.com" /></label>
        <label className="full">Office address<input maxLength={300} value={f.address || ""} onChange={(e) => set("address", e.target.value)} /></label>
        <label className="full">Office hours<input maxLength={120} value={f.hours || ""} onChange={(e) => set("hours", e.target.value)} placeholder="Mon to Sat, 9:30 am to 6:30 pm" /></label>
      </div>
      <h2 style={{ marginTop: 6 }}>
        Sales agents{" "}
        <button type="button" className="crmBtn ghost small" disabled={agents.length >= 12} onClick={() => set("agents", [...agents, { name: "", role: "", phone: "", email: "" }])}>
          + Add agent
        </button>
      </h2>
      {agents.length === 0 && <p className="muted">No agents listed. Visitors will only see the main phone and email.</p>}
      {agents.map((a, i) => (
        <div key={i} className="crmForm" style={{ marginBottom: 10, padding: 10, border: "1px solid var(--line)", borderRadius: 8 }}>
          <label>Name<input maxLength={80} value={a.name} onChange={(e) => setAgent(i, "name", e.target.value.replace(/[^\p{L} .'-]/gu, ""))} required /></label>
          <label>Role<input maxLength={60} value={a.role} onChange={(e) => setAgent(i, "role", e.target.value)} placeholder="Sales advisor" /></label>
          <label>Phone<input inputMode="numeric" maxLength={14} value={a.phone} onChange={(e) => setAgent(i, "phone", digits(e.target.value))} /></label>
          <label>Email<input type="email" maxLength={200} value={a.email} onChange={(e) => setAgent(i, "email", e.target.value)} /></label>
          <div className="full"><button type="button" className="crmBtn ghost small" onClick={() => set("agents", agents.filter((_, j) => j !== i))}>Remove</button></div>
        </div>
      ))}
      {err && <div className="crmError">{err}</div>}
      <div className="crmRow" style={{ gap: 10, marginTop: 8 }}>
        <button className="crmBtn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
        <a className="crmBtn ghost" href="#/" target="_blank" rel="noreferrer">Open website</a>
      </div>
    </form>
  );
}
