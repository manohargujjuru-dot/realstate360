import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Plus, Upload } from "lucide-react";
import { ago, dt, download, isLate, post, qs, type Row } from "../api";
import {
  Badge,
  Combo,
  DataTable,
  FilterBar,
  FormModal,
  Modal,
  PageHead,
  Pager,
  SelectBox,
  useDebounced,
  useList,
  useToast,
  type FieldDef,
} from "../ui";
import { useCan, useSession } from "../session";

export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") (row.push(cell), (cell = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export function useLeadFields(): FieldDef[] {
  const { team, lookups } = useSession();
  const can = useCan();
  return [
    { name: "name", label: "Customer name", required: true, person: true },
    { name: "phone", label: "Phone", kind: "tel", placeholder: "10-digit mobile number" },
    { name: "email", label: "Email", kind: "email" },
    {
      name: "source",
      label: "Source",
      kind: "select",
      options: [
        "manual",
        "website",
        "referral",
        "walk-in",
        "phone",
        "social",
        "broker",
        "partner",
        "import",
      ].map((v) => ({ value: v, label: v })),
    },
    {
      name: "interest_level",
      label: "Interest level",
      kind: "select",
      options: ["cold", "warm", "hot"].map((v) => ({ value: v, label: v })),
    },
    {
      name: "priority",
      label: "Priority",
      kind: "select",
      options: ["low", "medium", "high"].map((v) => ({ value: v, label: v })),
    },
    {
      name: "project_id",
      label: "Preferred project",
      kind: "select",
      options: lookups.projects.map((p) => ({ value: p.id, label: p.name })),
    },
    {
      name: "property_type",
      label: "Property type",
      kind: "select",
      options: ["Plot", "Apartment", "Villa", "Commercial"].map((v) => ({
        value: v,
        label: v,
      })),
    },
    {
      name: "bhk",
      label: "BHK",
      kind: "select",
      options: [1, 2, 3, 4, 5].map((v) => ({
        value: String(v),
        label: v + " BHK",
      })),
      show: (v) => ["Apartment", "Villa", ""].includes(v.property_type || ""),
    },
    {
      name: "preferred_location",
      label: "Preferred location",
      placeholder: "e.g. Anandapuram",
    },
    { name: "budget_min", label: "Budget min (₹)", kind: "number", min: 0 },
    { name: "budget_max", label: "Budget max (₹)", kind: "number", min: 0 },
    ...(can("lead:assign")
      ? [
          {
            name: "assigned_to",
            label: "Assigned to",
            kind: "combo" as const,
            options: team
              .filter((t) => t.role !== "CHANNEL_PARTNER")
              .map((t) => ({
                value: t.id,
                label: t.name,
                hint: t.role.replace(/_/g, " ").toLowerCase(),
              })),
            placeholder: "Auto-assign",
          },
        ]
      : []),
    { name: "notes", label: "Internal notes", kind: "textarea", span: 2 },
  ];
}
export const leadBody = (v: Row) => {
  const b: Row = { ...v };
  for (const k of [
    "bhk",
    "budget_min",
    "budget_max",
    "assigned_to",
    "project_id",
    "property_type",
  ])
    if (b[k] === "" || b[k] == null) delete b[k];
  if (b.bhk != null) b.bhk = Number(b.bhk);
  return b;
};

function ImportModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [res, setRes] = useState<Row | null>(null);
  const [err, setErr] = useState("");
  const toast = useToast();
  async function pick(f?: File) {
    if (!f) return;
    const [head, ...body] = parseCsv(await f.text());
    if (!head) return setErr("The file is empty");
    const keys = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
    if (!keys.includes("name"))
      return setErr("The first row must include a 'name' column");
    setErr("");
    setRows(
      body.map((r) =>
        Object.fromEntries(keys.map((k, i) => [k, (r[i] || "").trim()])),
      ),
    );
  }
  return (
    <Modal title="Import leads from CSV" onClose={onClose}>
      <div className="crmForm one">
        <p className="crmP">
          Columns: name (required), phone, email, source, notes,
          interested_block, interested_plot. Up to 1,000 rows. Customers whose
          phone or email already exist are skipped.
        </p>
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => pick(e.target.files?.[0])}
        />
        {rows.length > 0 && !res && <p>{rows.length} rows ready.</p>}
        {err && (
          <div className="crmError" role="alert">
            {err}
          </div>
        )}
        {res && (
          <div>
            Created {res.created}, skipped {res.skipped} duplicates,{" "}
            {res.failed} invalid.
            {res.errors.map((e: string) => (
              <div key={e} className="late">
                {e}
              </div>
            ))}
          </div>
        )}
        <footer>
          <button className="crmBtn ghost" onClick={onClose}>
            {res ? "Close" : "Cancel"}
          </button>
          {!res && (
            <button
              className="crmBtn"
              disabled={!rows.length}
              onClick={async () => {
                try {
                  const r = await post("/leads/import", { rows });
                  setRes(r);
                  toast(`${r.created} leads imported`);
                  onDone();
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              Import {rows.length || ""}
            </button>
          )}
        </footer>
      </div>
    </Modal>
  );
}

export default function Leads() {
  const { stages, team, lookups } = useSession();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState<Row>({
    search: "",
    stage: "",
    source: "",
    priority: "",
    interest: "",
    assigned: "",
    status: "",
    project: "",
    followup: "",
  });
  const [sort, setSort] = useState({
    key: "created_at",
    dir: "desc" as "asc" | "desc",
  });
  const [modal, setModal] = useState<"" | "new" | "import">("");
  const search = useDebounced(f.search, 300);
  const list = useList("/leads", {
    ...f,
    search,
    sort: sort.key,
    dir: sort.dir,
  });
  const set = (k: string) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const fields = useLeadFields();
  return (
    <div>
      <PageHead
        title="Leads"
        count={list.total}
        sub="Every customer enquiry, from first contact to booking"
      >
        {can("lead:export") && (
          <button
            className="crmBtn ghost"
            onClick={() =>
              download(
                "/leads/export.csv" + qs({ ...f, search }),
                "avara-leads.csv",
              ).catch((e) => toast(e.message, true))
            }
          >
            <Download size={14} /> Export
          </button>
        )}
        {can("lead:import") && (
          <button className="crmBtn ghost" onClick={() => setModal("import")}>
            <Upload size={14} /> Import
          </button>
        )}
        {can("lead:create") && (
          <button className="crmBtn" onClick={() => setModal("new")}>
            <Plus size={14} /> New lead
          </button>
        )}
      </PageHead>
      <FilterBar
        search={f.search}
        onSearch={set("search")}
        placeholder="Name, phone or email"
      >
        <SelectBox
          label="All status"
          value={f.status}
          onChange={set("status")}
          options={[
            { value: "open", label: "Open" },
            { value: "won", label: "Booked / won" },
            { value: "lost", label: "Lost" },
          ]}
        />
        <SelectBox
          label="All stages"
          value={f.stage}
          onChange={set("stage")}
          options={stages.map((s) => ({ value: String(s.id), label: s.name }))}
        />
        <SelectBox
          label="Interest"
          value={f.interest}
          onChange={set("interest")}
          options={["hot", "warm", "cold"]}
        />
        <SelectBox
          label="Priority"
          value={f.priority}
          onChange={set("priority")}
          options={["high", "medium", "low"]}
        />
        <SelectBox
          label="Source"
          value={f.source}
          onChange={set("source")}
          options={[
            "website",
            "referral",
            "walk-in",
            "phone",
            "social",
            "broker",
            "partner",
            "manual",
            "import",
          ]}
        />
        <SelectBox
          label="Project"
          value={f.project}
          onChange={set("project")}
          options={lookups.projects.map((p) => ({
            value: p.id,
            label: p.name,
          }))}
        />
        {can("lead:assign") && (
          <Combo
            className="crmFilterCombo"
            value={f.assigned}
            onChange={set("assigned")}
            placeholder="Anyone"
            options={[
              { value: "unassigned", label: "Unassigned" },
              ...team.map((t) => ({ value: t.id, label: t.name })),
            ]}
          />
        )}
        <SelectBox
          label="Follow-up"
          value={f.followup}
          onChange={set("followup")}
          options={[{ value: "overdue", label: "Overdue" }]}
        />
      </FilterBar>
      {list.error && (
        <div className="crmError">
          {list.error} <button onClick={list.reload}>Retry</button>
        </div>
      )}
      <DataTable
        loading={list.loading}
        rows={list.items}
        onRow={(l) => nav("/crm/leads/" + l.id)}
        sort={sort}
        onSort={(k) =>
          setSort((s) =>
            s.key === k
              ? { key: k, dir: s.dir === "asc" ? "desc" : "asc" }
              : { key: k, dir: "desc" },
          )
        }
        cols={[
          {
            key: "name",
            label: "Customer",
            sort: "name",
            render: (l) => (
              <>
                <b>{l.name}</b>
                <small>
                  {[l.project, l.interested_plot && "Plot " + l.interested_plot]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </>
            ),
          },
          {
            key: "phone",
            label: "Contact",
            mobile: false,
            render: (l) => (
              <>
                {l.phone || "—"}
                <small>{l.email}</small>
              </>
            ),
          },
          {
            key: "stage",
            label: "Stage",
            render: (l) => <Badge color={l.stage_color}>{l.stage}</Badge>,
          },
          {
            key: "interest",
            label: "Interest",
            mobile: false,
            render: (l) => <Badge status={l.interest_level} />,
          },
          {
            key: "score",
            label: "Score",
            sort: "score",
            render: (l) => (
              <span className={"crmScore s" + Math.floor(l.score / 34)}>
                {l.score}
              </span>
            ),
          },
          { key: "source", label: "Source", mobile: false },
          {
            key: "assignee",
            label: "Assigned",
            mobile: false,
            render: (l) =>
              l.assignee || <span className="muted">Unassigned</span>,
          },
          {
            key: "fu",
            label: "Follow-up",
            sort: "next_follow_up",
            mobile: false,
            render: (l) => (
              <span
                className={
                  !l.closed_at && isLate(l.next_follow_up) ? "late" : ""
                }
              >
                {dt(l.next_follow_up)}
              </span>
            ),
          },
          {
            key: "created",
            label: "Created",
            sort: "created_at",
            mobile: false,
            render: (l) => ago(l.created_at),
          },
        ]}
      />
      <Pager
        page={list.page}
        limit={list.limit}
        total={list.total}
        onPage={list.setPage}
      />
      {modal === "new" && (
        <FormModal
          title="New lead"
          wide
          fields={fields}
          initial={{
            source: "manual",
            priority: "medium",
            interest_level: "warm",
          }}
          onClose={() => setModal("")}
          onSubmit={async (v) => {
            const l = await post("/leads", leadBody(v));
            toast("Lead created");
            setModal("");
            nav("/crm/leads/" + l.id);
          }}
        />
      )}
      {modal === "import" && (
        <ImportModal onClose={() => setModal("")} onDone={list.reload} />
      )}
    </div>
  );
}
