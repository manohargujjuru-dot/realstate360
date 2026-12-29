// What a channel partner sees: their own referrals and commissions only.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { day, get, inr, post, type Row } from "../api";
import {
  Badge,
  DataTable,
  ErrorBox,
  FormModal,
  PageHead,
  Spinner,
  Stat,
  useLoad,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useSession } from "../session";

export default function PartnerPortal() {
  const toast = useToast();
  const { lookups } = useSession();
  const [add, setAdd] = useState(false);
  const sum = useLoad(() => get<Row>("/partner/summary"), []);
  const refs = useLoad(() => get<Row[]>("/referrals"), []);
  const comm = useLoad(() => get<Row[]>("/commissions"), []);
  if (sum.error) return <ErrorBox message={sum.error} retry={sum.reload} />;
  if (!sum.data) return <Spinner />;
  const r = sum.data.referrals as Row,
    c = sum.data.commissions as Row,
    p = sum.data.partner as Row;
  const total = Object.values(r).reduce((s: number, n) => s + Number(n), 0);
  return (
    <div>
      <PageHead
        title={`Hello, ${p.name}`}
        sub={`${p.company || "Channel partner"} · commission ${p.commission_pct}%`}
      >
        <Link className="crmBtn ghost" to="/crm/catalog">
          Browse inventory
        </Link>
        <button className="crmBtn" onClick={() => setAdd(true)}>
          <Plus size={14} /> Refer a customer
        </button>
      </PageHead>
      <div className="crmStats">
        <Stat label="Referrals" value={total} />
        <Stat label="Booked" value={r.booked || 0} tone="good" />
        <Stat label="Pending commission" value={inr(c.pending || 0)} />
        <Stat label="Approved" value={inr(c.approved || 0)} />
        <Stat label="Paid" value={inr(c.paid || 0)} tone="good" />
      </div>
      <div className="crmGrid">
        <section className="crmCard wide">
          <h2>My referrals</h2>
          <DataTable
            loading={!refs.data}
            rows={refs.data || []}
            cols={[
              {
                key: "n",
                label: "Customer",
                render: (x: Row) => <b>{x.customer_name}</b>,
              },
              {
                key: "p",
                label: "Project",
                render: (x: Row) => x.project || "—",
              },
              {
                key: "s",
                label: "Status",
                render: (x: Row) => <Badge status={x.status} />,
              },
              {
                key: "d",
                label: "Submitted",
                render: (x: Row) => day(x.created_at),
              },
            ]}
          />
        </section>
        <section className="crmCard wide">
          <h2>My commissions</h2>
          <DataTable
            loading={!comm.data}
            rows={comm.data || []}
            cols={[
              { key: "m", label: "Milestone" },
              {
                key: "i",
                label: "Property",
                render: (x: Row) => x.item || "—",
              },
              {
                key: "pc",
                label: "%",
                right: true,
                render: (x: Row) => x.percent,
              },
              {
                key: "a",
                label: "Amount",
                right: true,
                render: (x: Row) => inr(x.amount),
              },
              {
                key: "s",
                label: "Status",
                render: (x: Row) => <Badge status={x.status} />,
              },
            ]}
          />
        </section>
      </div>
      {add && (
        <FormModal
          title="Refer a customer"
          onClose={() => setAdd(false)}
          fields={[
            { name: "customer_name", label: "Customer name", required: true, person: true },
            { name: "phone", label: "Phone", kind: "tel" },
            { name: "email", label: "Email", kind: "email" },
            {
              name: "project_id",
              label: "Preferred project",
              kind: "select",
              options: lookups.projects.map((x) => ({
                value: x.id,
                label: x.name,
              })),
            },
            { name: "notes", label: "Notes", kind: "textarea", span: 2 },
          ]}
          onSubmit={async (v) => {
            const res = await post("/referrals", clean(v));
            toast(
              res.duplicate
                ? "This customer is already in our system, so it is recorded as a duplicate"
                : "Referral submitted",
            );
            setAdd(false);
            refs.reload();
            sum.reload();
          }}
        />
      )}
    </div>
  );
}
