// Invoices, payments and printable receipts.
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import {
  day,
  dt,
  get,
  inr,
  inrFull,
  nice,
  post,
  toLocalInput,
  type Row,
} from "../api";
import {
  Badge,
  DataTable,
  FilterBar,
  FormModal,
  Modal,
  PageHead,
  Pager,
  SelectBox,
  Spinner,
  Stat,
  Tabs,
  useDebounced,
  useList,
  useLoad,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useCan, useSession } from "../session";
import { useSearchParams } from "react-router-dom";

export function PaymentForm({
  booking,
  invoice,
  onClose,
  onDone,
}: {
  booking: Row;
  invoice?: Row;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const balance = booking.total - booking.paid;
  const outstanding = (booking.invoices || []).filter(
    (i: Row) => !["paid", "cancelled", "refunded"].includes(i.status),
  );
  return (
    <FormModal
      title="Record payment"
      onClose={onClose}
      initial={{
        invoice_id: invoice?.id ? String(invoice.id) : "",
        amount: invoice ? invoice.amount - invoice.paid : "",
        method: "bank_transfer",
        paid_at: toLocalInput(),
      }}
      fields={[
        {
          name: "invoice_id",
          label: "Against invoice",
          kind: "select",
          options: outstanding.map((i: Row) => ({
            value: String(i.id),
            label: `${i.number} · ${i.milestone} · ${inrFull(i.amount - i.paid)} due`,
          })),
        },
        {
          name: "amount",
          label: "Amount (₹)",
          kind: "number",
          required: true,
          min: 1,
          hint: `Booking balance ${inrFull(balance)}`,
        },
        {
          name: "method",
          label: "Method",
          kind: "select",
          options: ["bank_transfer", "upi", "cheque", "cash", "card"].map(
            (v) => ({ value: v, label: nice(v) }),
          ),
        },
        { name: "paid_at", label: "Received on", kind: "datetime" },
        { name: "reference", label: "Transaction reference", span: 2 },
        { name: "note", label: "Note", span: 2 },
      ]}
      onSubmit={async (v) => {
        const b = clean(v);
        if (b.invoice_id) b.invoice_id = Number(b.invoice_id);
        await post(
          "/payments",
          { ...b, booking_id: booking.id },
          { "Idempotency-Key": crypto.randomUUID() },
        );
        toast("Payment recorded");
        onDone();
      }}
    />
  );
}
export function InvoiceForm({
  booking,
  onClose,
  onDone,
}: {
  booking: Row;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  return (
    <FormModal
      title="Raise invoice"
      onClose={onClose}
      initial={{
        milestone: "Installment",
        due_date: new Date(Date.now() + 7 * 86400000)
          .toISOString()
          .slice(0, 10),
      }}
      fields={[
        {
          name: "milestone",
          label: "Milestone",
          kind: "select",
          options: [
            "Agreement",
            "Registration",
            "Installment",
            "Possession",
            "Other",
          ].map((v) => ({ value: v, label: v })),
        },
        {
          name: "amount",
          label: "Amount (₹)",
          kind: "number",
          required: true,
          min: 1,
          hint: `Booking total ${inrFull(booking.total)}`,
        },
        { name: "due_date", label: "Due date", kind: "date", required: true },
        { name: "description", label: "Description", span: 2 },
      ]}
      onSubmit={async (v) => {
        await post("/invoices", { ...clean(v), booking_id: booking.id });
        toast("Invoice raised");
        onDone();
      }}
    />
  );
}

export function InvoiceView({
  id,
  onClose,
}: {
  id: number;
  onClose: () => void;
}) {
  const { data: i } = useLoad(() => get<Row>("/invoices/" + id), [id]);
  const co = i?.company || {};
  return (
    <Modal title={i ? `Invoice ${i.number}` : "Invoice"} onClose={onClose} wide>
      {!i ? (
        <Spinner />
      ) : (
        <div>
          <div
            className="crmRow"
            style={{
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <div>
              <b style={{ fontSize: 15 }}>{co.name || "AG Builders"}</b>
              <br />
              <small className="muted">
                {co.address} {co.gstin && "· GSTIN " + co.gstin}
              </small>
            </div>
            <div style={{ textAlign: "right" }}>
              <b>{i.number}</b>
              <br />
              <Badge status={i.status} />
              <br />
              <small className="muted">
                Issued {day(i.issued_at)} · Due {day(i.due_date)}
              </small>
            </div>
          </div>
          <hr style={{ borderColor: "var(--line)" }} />
          <p style={{ margin: "4px 0" }}>
            <b>Bill to:</b> {i.customer}{" "}
            <small className="muted">
              {i.phone} {i.email}
            </small>
            <br />
            <b>Property:</b> {i.project} · {i.item}
          </p>
          <div className="crmTableWrap"><table className="crmTable">
            <thead>
              <tr>
                <th>Description</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  {i.milestone}
                  {i.description ? " — " + i.description : ""}
                </td>
                <td className="right">{inrFull(i.amount)}</td>
              </tr>
            </tbody>
          </table></div>
          <h3 style={{ fontSize: 12, margin: "10px 0 4px" }}>
            Payments received
          </h3>
          {i.payments.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            i.payments.map((p: Row) => (
              <div
                key={p.id}
                className="crmRow"
                style={{ justifyContent: "space-between" }}
              >
                <span>
                  {dt(p.paid_at)} · {nice(p.method)} · {p.receipt_no}
                </span>
                <span>
                  {p.kind === "refund" ? "−" : ""}
                  {inrFull(p.amount)}
                </span>
              </div>
            ))
          )}
          <div
            className="crmRow noPrint"
            style={{ justifyContent: "flex-end", marginTop: 10 }}
          >
            <button className="crmBtn small" onClick={() => window.print()}>
              <Printer size={13} /> Print
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
function Receipt({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: r } = useLoad(() => get<Row>(`/payments/${id}/receipt`), [id]);
  return (
    <Modal title="Receipt" onClose={onClose}>
      {!r ? (
        <Spinner />
      ) : (
        <div>
          <div className="crmRow" style={{ justifyContent: "space-between" }}>
            <b>{r.company?.name || "AG Builders"}</b>
            <b>{r.receipt_no}</b>
          </div>
          <p style={{ margin: "6px 0" }}>
            {r.kind === "refund"
              ? "Refund paid to"
              : "Received with thanks from"}{" "}
            <b>{r.customer}</b>, {inrFull(r.amount)} by {nice(r.method)}
            {r.reference ? ` (ref ${r.reference})` : ""} on {dt(r.paid_at)}.
          </p>
          <dl className="crmFacts">
            <div>
              <dt>Property</dt>
              <dd>
                {r.project} · {r.item}
              </dd>
            </div>
            {r.invoice && (
              <div>
                <dt>Invoice</dt>
                <dd>{r.invoice}</dd>
              </div>
            )}
            <div>
              <dt>Booking total</dt>
              <dd>{inrFull(r.booking_total)}</dd>
            </div>
            <div>
              <dt>Paid to date</dt>
              <dd>{inrFull(r.paid_to_date)}</dd>
            </div>
            <div>
              <dt>Balance</dt>
              <dd>{inrFull(r.booking_total - r.paid_to_date)}</dd>
            </div>
          </dl>
          <div
            className="crmRow noPrint"
            style={{ justifyContent: "flex-end", marginTop: 8 }}
          >
            <button className="crmBtn small" onClick={() => window.print()}>
              <Printer size={13} /> Print
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function Payments() {
  const { lookups } = useSession();
  const can = useCan();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const [tab, setTab] = useState("invoices");
  const [f, setF] = useState<Row>({
    status: "",
    project: "",
    search: "",
    from: "",
    to: "",
  });
  const [view, setView] = useState<number | null>(null);
  const [rcpt, setRcpt] = useState<number | null>(null);
  const [pay, setPay] = useState<Row | null>(null);
  const search = useDebounced(f.search);
  const inv = useList("/invoices", { ...f, search });
  const pays = useList("/payments", { from: f.from, to: f.to }, 50);
  const set = (k: string) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  useEffect(() => {
    const i = Number(sp.get("invoice"));
    if (i) {
      setView(i);
      setSp({});
    }
  }, [sp, setSp]);
  const sums = (inv.extra.sums || {}) as Row;
  async function startPay(i: Row) {
    try {
      const b = await get<Row>("/bookings/" + i.booking_id);
      setPay({
        booking: b,
        invoice: { id: i.id, amount: i.amount, paid: i.paid },
      });
    } catch (e) {
      toast((e as Error).message, true);
    }
  }
  return (
    <div>
      <PageHead
        title="Invoices & payments"
        sub="Every invoice is settled only by recorded payments"
      >
        <Stat label="Open invoices" value={inr(sums.open_amount)} />
        <Stat
          label="Overdue"
          value={inr(sums.overdue_amount)}
          tone={sums.overdue_amount ? "bad" : undefined}
        />
      </PageHead>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "invoices", label: "Invoices", count: inv.total },
          { id: "payments", label: "Payments" },
        ]}
      />
      <FilterBar
        search={tab === "invoices" ? f.search : undefined}
        onSearch={tab === "invoices" ? set("search") : undefined}
        placeholder="Invoice number or customer"
      >
        {tab === "invoices" && (
          <>
            <SelectBox
              label="Any status"
              value={f.status}
              onChange={set("status")}
              options={[
                "pending",
                "partially_paid",
                "paid",
                "overdue",
                "cancelled",
                "refunded",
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
          </>
        )}
        <label className="crmDateF">
          <span>From</span>
          <input
            type="date"
            aria-label="From"
            value={f.from}
            onChange={(e) => set("from")(e.target.value)}
          />
        </label>
        <label className="crmDateF">
          <span>To</span>
          <input
            type="date"
            aria-label="To"
            value={f.to}
            onChange={(e) => set("to")(e.target.value)}
          />
        </label>
      </FilterBar>
      {tab === "invoices" ? (
        <>
          <DataTable
        stable
            loading={inv.loading}
            rows={inv.items}
            onRow={(i) => setView(i.id)}
            cols={[
              {
                key: "n",
                label: "Invoice",
                render: (i: Row) => (
                  <>
                    <b>{i.number}</b>
                    <small>{i.milestone}</small>
                  </>
                ),
              },
              { key: "c", label: "Customer", render: (i: Row) => i.customer },
              {
                key: "p",
                label: "Property",
                mobile: false,
                render: (i: Row) => `${i.project || ""} ${i.item || ""}`,
              },
              {
                key: "d",
                label: "Due",
                render: (i: Row) => (
                  <span className={i.status === "overdue" ? "late" : ""}>
                    {day(i.due_date)}
                  </span>
                ),
              },
              {
                key: "a",
                label: "Amount",
                right: true,
                render: (i: Row) => inr(i.amount),
              },
              {
                key: "pd",
                label: "Paid",
                right: true,
                mobile: false,
                render: (i: Row) => inr(i.paid),
              },
              {
                key: "s",
                label: "Status",
                render: (i: Row) => <Badge status={i.status} />,
              },
              {
                key: "do",
                label: "",
                right: true,
                render: (i: Row) =>
                  can("payment:create") &&
                  !["paid", "cancelled", "refunded"].includes(i.status) && (
                    <button
                      className="crmBtn small"
                      onClick={(e) => (e.stopPropagation(), startPay(i))}
                    >
                      Receive
                    </button>
                  ),
              },
            ]}
          />
          <Pager
            page={inv.page}
            limit={inv.limit}
            total={inv.total}
            onPage={inv.setPage}
          />
        </>
      ) : (
        <DataTable
        stable
          loading={pays.loading}
          rows={pays.items}
          onRow={(p) => setRcpt(p.id)}
          cols={[
            {
              key: "r",
              label: "Receipt",
              render: (p: Row) => <b>{p.receipt_no}</b>,
            },
            { key: "w", label: "Date", render: (p: Row) => dt(p.paid_at) },
            { key: "c", label: "Customer" },
            {
              key: "i",
              label: "Property",
              mobile: false,
              render: (p: Row) => p.item,
            },
            {
              key: "inv",
              label: "Invoice",
              mobile: false,
              render: (p: Row) => p.invoice || "On account",
            },
            {
              key: "m",
              label: "Method",
              mobile: false,
              render: (p: Row) => nice(p.method),
            },
            {
              key: "a",
              label: "Amount",
              right: true,
              render: (p: Row) => (
                <span
                  style={{
                    color: p.kind === "refund" ? "var(--bad)" : undefined,
                  }}
                >
                  {p.kind === "refund" ? "−" : ""}
                  {inr(p.amount)}
                </span>
              ),
            },
          ]}
        />
      )}
      {view != null && <InvoiceView id={view} onClose={() => setView(null)} />}
      {rcpt != null && <Receipt id={rcpt} onClose={() => setRcpt(null)} />}
      {pay && (
        <PaymentForm
          booking={pay.booking}
          invoice={pay.invoice}
          onClose={() => setPay(null)}
          onDone={() => {
            setPay(null);
            inv.reload();
            pays.reload();
          }}
        />
      )}
    </div>
  );
}
