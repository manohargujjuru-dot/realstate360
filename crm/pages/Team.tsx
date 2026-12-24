import { useState } from "react";
import { Plus } from "lucide-react";
import { dt, get, inr, patch, post, type Row, type Role } from "../api";
import {
  Badge,
  DataTable,
  FormModal,
  PageHead,
  Tabs,
  useAsk,
  useLoad,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useCan, useSession } from "../session";

const ROLES: [Role, string][] = [
  ["SUPER_ADMIN", "Super admin"],
  ["SALES_MANAGER", "Sales manager"],
  ["SALES_AGENT", "Sales agent"],
  ["INVENTORY_MANAGER", "Inventory manager"],
];
export default function Team() {
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const { user, lookups, refreshLookups } = useSession();
  const [tab, setTab] = useState("members");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [org, setOrg] = useState<"" | "team" | "branch">("");
  const users = useLoad(() => get<Row[]>("/users"), []);
  const perf = useLoad(() => get<Row[]>("/users/performance"), []);
  const teams = useLoad(() => get<Row[]>("/teams"), []);
  const manage = can("team:manage");
  const people = (users.data || []).filter((u) => u.role !== "CHANNEL_PARTNER");
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      users.reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const fields = (isNew: boolean) => [
    { name: "name", label: "Full name", required: true, person: true },
    {
      name: "email",
      label: "Email",
      kind: "email" as const,
      required: true,
      show: () => isNew,
    },
    { name: "employee_id", label: "Employee ID" },
    { name: "phone", label: "Phone", kind: "tel" as const },
    { name: "designation", label: "Designation" },
    { name: "department", label: "Department" },
    {
      name: "role",
      label: "Role",
      kind: "select" as const,
      required: true,
      options: ROLES.map(([v, l]) => ({ value: v, label: l })),
    },
    {
      name: "branch_id",
      label: "Branch",
      kind: "select" as const,
      options: lookups.branches.map((b) => ({
        value: String(b.id),
        label: b.name,
      })),
      resets: ["team_id"],
    },
    {
      name: "team_id",
      label: "Team",
      kind: "select" as const,
      options: (v: Row) =>
        lookups.teams
          .filter(
            (t) => !v.branch_id || String(t.branch_id) === String(v.branch_id),
          )
          .map((t) => ({ value: String(t.id), label: t.name })),
    },
    {
      name: "manager_id",
      label: "Reporting manager",
      kind: "combo" as const,
      options: people
        .filter((p) => ["SUPER_ADMIN", "SALES_MANAGER"].includes(p.role))
        .map((p) => ({ value: p.id, label: p.name })),
    },
    {
      name: "password",
      label: isNew ? "Temporary password" : "New password (optional)",
      kind: "password" as const,
      required: isNew,
      hint: "At least 10 characters",
    },
  ];
  const num = (b: Row) => {
    for (const k of ["branch_id", "team_id"])
      if (b[k] !== "" && b[k] != null) b[k] = Number(b[k]);
    return b;
  };
  return (
    <div>
      <PageHead
        title="Team"
        count={people.length}
        sub="Employees, roles, branches and performance"
      >
        {manage && (
          <button className="crmBtn ghost" onClick={() => setOrg("team")}>
            Add team
          </button>
        )}
        {can("settings:manage") && (
          <button className="crmBtn ghost" onClick={() => setOrg("branch")}>
            Add branch
          </button>
        )}
        {manage && (
          <button className="crmBtn" onClick={() => setEdit("new")}>
            <Plus size={14} /> Add employee
          </button>
        )}
      </PageHead>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "members", label: "Members" },
          { id: "perf", label: "Performance" },
          { id: "org", label: "Teams & branches" },
        ]}
      />
      {tab === "members" && (
        <DataTable
          loading={!users.data}
          rows={people}
          onRow={manage ? setEdit : undefined}
          cols={[
            {
              key: "n",
              label: "Employee",
              render: (u: Row) => (
                <>
                  <b>{u.name}</b>
                  {u.id === user.id && <Badge color="#38bdf8">you</Badge>}
                  <small>{u.email}</small>
                </>
              ),
            },
            {
              key: "e",
              label: "ID",
              mobile: false,
              render: (u: Row) => u.employee_id || "—",
            },
            {
              key: "d",
              label: "Designation",
              mobile: false,
              render: (u: Row) => u.designation || "—",
            },
            {
              key: "r",
              label: "Role",
              render: (u: Row) => (
                <Badge>
                  {ROLES.find(([v]) => v === u.role)?.[1] || u.role}
                </Badge>
              ),
            },
            {
              key: "b",
              label: "Branch / team",
              mobile: false,
              render: (u: Row) =>
                [u.branch, u.team].filter(Boolean).join(" · ") || "—",
            },
            {
              key: "m",
              label: "Reports to",
              mobile: false,
              render: (u: Row) => u.manager || "—",
            },
            {
              key: "s",
              label: "Status",
              render: (u: Row) => (
                <Badge color={u.active ? "#4ade80" : "#ef4444"}>
                  {u.active ? "Active" : "Inactive"}
                </Badge>
              ),
            },
            {
              key: "l",
              label: "Last sign-in",
              mobile: false,
              render: (u: Row) => dt(u.last_login_at),
            },
          ]}
        />
      )}
      {tab === "perf" && (
        <DataTable
          loading={!perf.data}
          rows={perf.data || []}
          cols={[
            {
              key: "n",
              label: "Salesperson",
              render: (u: Row) => <b>{u.name}</b>,
            },
            { key: "l", label: "Leads", right: true },
            {
              key: "o",
              label: "Open",
              right: true,
              render: (u: Row) => u.open_leads,
            },
            { key: "w", label: "Won", right: true },
            {
              key: "c",
              label: "Calls (30d)",
              right: true,
              render: (u: Row) => u.calls_30d,
            },
            {
              key: "v",
              label: "Visits done",
              right: true,
              render: (u: Row) => u.visits_done,
            },
            {
              key: "bv",
              label: "Booked value",
              right: true,
              render: (u: Row) => inr(u.booked_value),
            },
          ]}
        />
      )}
      {tab === "org" && (
        <div className="crmGrid">
          <section className="crmCard">
            <h2>Branches</h2>
            <ul className="crmList">
              {lookups.branches.map((b) => (
                <li key={b.id}>
                  <div>
                    <b>{b.name}</b>
                    <small>{b.city}</small>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="crmCard">
            <h2>Teams</h2>
            <ul className="crmList">
              {(teams.data || []).map((t) => (
                <li key={t.id}>
                  <div>
                    <b>{t.name}</b>
                    <small>{t.branch || "No branch"}</small>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {edit && (
        <FormModal
          title={edit === "new" ? "Add employee" : `Edit ${edit.name}`}
          wide
          fields={fields(edit === "new")}
          onClose={() => setEdit(null)}
          initial={
            edit === "new"
              ? { role: "SALES_AGENT" }
              : {
                  ...edit,
                  branch_id: edit.branch_id ? String(edit.branch_id) : "",
                  team_id: edit.team_id ? String(edit.team_id) : "",
                  manager_id: edit.manager_id || "",
                  employee_id: edit.employee_id || "",
                  designation: edit.designation || "",
                  department: edit.department || "",
                  phone: edit.phone || "",
                }
          }
          onSubmit={async (v) => {
            if (edit === "new") await post("/users", num(clean(v)));
            else {
              const b: Row = { ...v };
              delete b.email;
              if (!b.password) delete b.password;
              for (const k of [
                "employee_id",
                "designation",
                "department",
                "phone",
                "branch_id",
                "team_id",
                "manager_id",
              ])
                if (b[k] === "") b[k] = null;
              if (edit.id === user.id) delete b.role;
              await patch("/users/" + edit.id, num(b));
            }
            toast("Saved");
            setEdit(null);
            users.reload();
          }}
        >
          {edit !== "new" && edit.id !== user.id && (
            <div className="crmRow full">
              <button
                type="button"
                className="crmBtn ghost small"
                onClick={async () => {
                  if (
                    await ask({
                      title: edit.active
                        ? "Deactivate this account?"
                        : "Reactivate this account?",
                      confirmLabel: edit.active ? "Deactivate" : "Reactivate",
                      danger: edit.active,
                    })
                  )
                    act(
                      () =>
                        patch("/users/" + edit.id, {
                          active: !edit.active,
                        }).then(() => setEdit(null)),
                      edit.active ? "Deactivated" : "Reactivated",
                    );
                }}
              >
                {edit.active ? "Deactivate account" : "Reactivate account"}
              </button>
            </div>
          )}
        </FormModal>
      )}
      {org === "team" && (
        <FormModal
          title="Add team"
          onClose={() => setOrg("")}
          fields={[
            { name: "name", label: "Team name", required: true },
            {
              name: "branch_id",
              label: "Branch",
              kind: "select",
              options: lookups.branches.map((b) => ({
                value: String(b.id),
                label: b.name,
              })),
            },
          ]}
          onSubmit={async (v) => {
            await post("/teams", num(clean(v)));
            toast("Team added");
            setOrg("");
            refreshLookups();
            teams.reload();
          }}
        />
      )}
      {org === "branch" && (
        <FormModal
          title="Add branch"
          onClose={() => setOrg("")}
          fields={[
            { name: "name", label: "Branch name", required: true },
            { name: "city", label: "City" },
            { name: "phone", label: "Phone", kind: "tel" },
            { name: "address", label: "Address", span: 2 },
          ]}
          onSubmit={async (v) => {
            await post("/branches", clean(v));
            toast("Branch added");
            setOrg("");
            refreshLookups();
          }}
        />
      )}
    </div>
  );
}
