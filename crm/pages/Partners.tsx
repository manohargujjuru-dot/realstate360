// Channel partners (internal view): partners, referrals and commissions.
import { useState } from "react";
import { Plus } from "lucide-react";
import { day, get, inr, patch, post, type Row } from "../api";
import {
  Badge,
  DataTable,
  FormModal,
  PageHead,
  Tabs,
  useAsk,
  useList,
  useLoad,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useCan, useSession } from "../session";

export default function Partners() {
  const can = useCan();
  const { lookups } = useSession();
  const toast = useToast();
  const ask = useAsk();
  const [tab, setTab] = useState("partners");
  const [add, setAdd] = useState(false);
  const [edit, setEdit] = useState<Row | null>(null);
  const partners = useLoad(() => get<Row[]>("/partners"), []);
  const refs = useList("/referrals", {}, 50);
  const comm = useList("/commissions", {}, 50);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      comm.reload();
      partners.reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <div>
      <PageHead
        title="Channel partners"
        sub="Brokers who refer customers, with commission tracking"
      >
        {can("partner:manage") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> Register partner
          </button>
        )}
      </PageHead>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "partners", label: "Partners", count: partners.data?.length },
          { id: "referrals", label: "Referrals", count: refs.total },
          { id: "commissions", label: "Commissions", count: comm.total },
        ]}
      />
      {tab === "partners" && (
        <DataTable
          loading={!partners.data}
          rows={partners.data || []}
          onRow={can("partner:manage") ? setEdit : undefined}
          cols={[
            {
              key: "n",
              label: "Partner",
              render: (p: Row) => (
                <>
                  <b>{p.name}</b>
                  <small>{p.company || p.email}</small>
                </>
              ),
            },
            {
              key: "ph",
              label: "Contact",
              mobile: false,
              render: (p: Row) => p.phone || "—",
            },
            {
              key: "rera",
              label: "RERA",
              mobile: false,
              render: (p: Row) => p.rera_no || "—",
            },
            {
              key: "pct",
              label: "Commission",
              right: true,
              render: (p: Row) => p.commission_pct + "%",
            },
            {
              key: "r",
              label: "Referrals",
              right: true,
              render: (p: Row) => p.referrals,
            },
            {
              key: "b",
              label: "Booked",
              right: true,
              render: (p: Row) => p.bookings,
            },
            {
              key: "a",
              label: "Approved",
              right: true,
              render: (p: Row) => inr(p.approved),
            },
            {
              key: "pd",
              label: "Paid",
              right: true,
              render: (p: Row) => inr(p.paid),
            },
            {
              key: "s",
              label: "Status",
              render: (p: Row) => <Badge status={p.status} />,
            },
          ]}
        />
      )}
      {tab === "referrals" && (
        <DataTable
          loading={refs.loading}
          rows={refs.items}
          cols={[
            {
              key: "c",
              label: "Customer",
              render: (r: Row) => (
                <>
                  <b>{r.customer_name}</b>
                  <small>{r.phone || r.email}</small>
                </>
              ),
            },
            { key: "p", label: "Partner", render: (r: Row) => r.partner },
            {
              key: "pr",
              label: "Project",
              mobile: false,
              render: (r: Row) => r.project || "—",
            },
            {
              key: "s",
              label: "Status",
              render: (r: Row) => <Badge status={r.status} />,
            },
            {
              key: "d",
              label: "Submitted",
              render: (r: Row) => day(r.created_at),
            },
          ]}
        />
      )}
      {tab === "commissions" && (
        <DataTable
          loading={comm.loading}
          rows={comm.items}
          cols={[
            {
              key: "p",
              label: "Partner",
              render: (c: Row) => (
                <>
                  <b>{c.partner}</b>
                  <small>
                    {c.customer} · {c.item}
                  </small>
                </>
              ),
            },
            { key: "m", label: "Milestone", render: (c: Row) => c.milestone },
            {
              key: "pc",
              label: "%",
              right: true,
              render: (c: Row) => c.percent,
            },
            {
              key: "a",
              label: "Amount",
              right: true,
              render: (c: Row) => inr(c.amount),
            },
            {
              key: "s",
              label: "Status",
              render: (c: Row) => <Badge status={c.status} />,
            },
            {
              key: "do",
              label: "",
              right: true,
              render: (c: Row) => (
                <span className="crmRow" style={{ justifyContent: "flex-end" }}>
                  {can("commission:approve") && c.status === "pending" && (
                    <button
                      className="crmBtn small"
                      onClick={() =>
                        act(
                          () => post(`/commissions/${c.id}/approve`),
                          "Approved",
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                  {can("commission:pay") && c.status === "approved" && (
                    <button
                      className="crmBtn small"
                      onClick={async () => {
                        const r = await ask({
                          title: "Mark commission paid",
                          label: "Payment reference",
                          input: true,
                          confirmLabel: "Mark paid",
                        });
                        if (r)
                          act(
                            () =>
                              post(`/commissions/${c.id}/pay`, { paid_ref: r }),
                            "Marked paid",
                          );
                      }}
                    >
                      Mark paid
                    </button>
                  )}
                  {c.paid_ref && <small className="muted">{c.paid_ref}</small>}
                </span>
              ),
            },
          ]}
        />
      )}
      {add && (
        <FormModal
          title="Register channel partner"
          onClose={() => setAdd(false)}
          initial={{ commission_pct: 2 }}
          fields={[
            { name: "name", label: "Contact name", required: true, person: true },
            { name: "company", label: "Company" },
            {
              name: "email",
              label: "Email (login)",
              kind: "email",
              required: true,
            },
            { name: "phone", label: "Phone", kind: "tel" },
            { name: "rera_no", label: "RERA number" },
            {
              name: "commission_pct",
              label: "Commission %",
              kind: "number",
              min: 0,
              max: 100,
              step: 0.1,
            },
            {
              name: "branch_id",
              label: "Branch",
              kind: "select",
              options: lookups.branches.map((b) => ({
                value: String(b.id),
                label: b.name,
              })),
            },
            {
              name: "password",
              label: "Temporary password",
              kind: "password",
              required: true,
              hint: "At least 10 characters",
            },
          ]}
          onSubmit={async (v) => {
            const b = clean(v);
            if (b.branch_id) b.branch_id = Number(b.branch_id);
            await post("/partners", b);
            toast("Partner registered");
            setAdd(false);
            partners.reload();
          }}
        />
      )}
      {edit && (
        <FormModal
          title={`Edit ${edit.name}`}
          onClose={() => setEdit(null)}
          initial={{
            ...edit,
            company: edit.company || "",
            phone: edit.phone || "",
            rera_no: edit.rera_no || "",
          }}
          fields={[
            { name: "name", label: "Contact name", person: true },
            { name: "company", label: "Company" },
            { name: "phone", label: "Phone", kind: "tel" },
            { name: "rera_no", label: "RERA number" },
            {
              name: "commission_pct",
              label: "Commission %",
              kind: "number",
              min: 0,
              max: 100,
              step: 0.1,
            },
            {
              name: "status",
              label: "Status",
              kind: "select",
              options: ["pending", "active", "inactive"].map((v) => ({
                value: v,
                label: v,
              })),
            },
          ]}
          onSubmit={async (v) => {
            await patch("/partners/" + edit.id, {
              name: v.name,
              company: v.company || null,
              phone: v.phone || null,
              rera_no: v.rera_no || null,
              commission_pct: Number(v.commission_pct),
              status: v.status,
            });
            toast("Saved");
            setEdit(null);
            partners.reload();
          }}
        />
      )}
    </div>
  );
}
