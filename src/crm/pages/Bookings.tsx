import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, FileText } from "lucide-react";
import { day, dt, get, inr, nice, post, type Row } from "../api";
import {
  Badge,
  DataTable,
  Drawer,
  FilterBar,
  FormModal,
  PageHead,
  Pager,
  Progress,
  SelectBox,
  Spinner,
  useAsk,
  useDebounced,
  useList,
  useLoad,
  useToast,
} from "../ui";
import { clean, itemField, leadField, projectField, splitItem } from "../forms";
import { useCan, useSession } from "../session";
import { PaymentForm, InvoiceForm, InvoiceView } from "./Payments";

export default function Bookings() {
  const { lookups } = useSession();
  const can = useCan();
  const toast = useToast();
  const [sp] = useSearchParams();
  const [f, setF] = useState<Row>({
    status: "",
    project: sp.get("project") || "",
    search: "",
  });
  const [add, setAdd] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const search = useDebounced(f.search);
  const list = useList("/bookings", { ...f, search });
  const set = (k: string) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <div>
      <PageHead
        title="Bookings"
        count={list.total}
        sub="One live booking per plot or unit, protected against double booking"
      >
        {can("booking:create") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> New booking
          </button>
        )}
      </PageHead>
      <FilterBar
        search={f.search}
        onSearch={set("search")}
        placeholder="Customer or plot / unit"
      >
        <SelectBox
          label="Any status"
          value={f.status}
          onChange={set("status")}
          options={["active", "completed", "cancelled"]}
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
      </FilterBar>
      <DataTable
        stable
        loading={list.loading}
        rows={list.items}
        onRow={(b) => setOpen(b.id)}
        cols={[
          {
            key: "item",
            label: "Plot / unit",
            render: (b: Row) => (
              <>
                <b>{b.item}</b>
                <small>{b.project}</small>
              </>
            ),
          },
          {
            key: "customer",
            label: "Customer",
            render: (b: Row) =>
              b.customer || <span className="muted">Restricted</span>,
          },
          {
            key: "date",
            label: "Date",
            mobile: false,
            render: (b: Row) => day(b.booking_date),
          },
          {
            key: "total",
            label: "Total",
            right: true,
            render: (b: Row) => inr(b.total),
          },
          {
            key: "paid",
            label: "Paid",
            right: true,
            render: (b: Row) => (
              <>
                {inr(b.paid)}
                <Progress value={b.paid} max={b.total} />
              </>
            ),
          },
          {
            key: "status",
            label: "Status",
            render: (b: Row) => <Badge status={b.status} />,
          },
        ]}
      />
      <Pager
        page={list.page}
        limit={list.limit}
        total={list.total}
        onPage={list.setPage}
      />
      {add && (
        <FormModal
          title="New booking"
          wide
          onClose={() => setAdd(false)}
          initial={{ method: "bank_transfer" }}
          fields={[
            leadField(),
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
            { name: "booking_date", label: "Booking date", kind: "date" },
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
            await post("/bookings", clean(splitItem(v)), {
              "Idempotency-Key": crypto.randomUUID(),
            });
            toast("Booking created");
            setAdd(false);
            list.reload();
          }}
        />
      )}
      {open != null && (
        <BookingDrawer
          id={open}
          onClose={() => setOpen(null)}
          onChanged={list.reload}
        />
      )}
    </div>
  );
}

function BookingDrawer({
  id,
  onClose,
  onChanged,
}: {
  id: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const { data: b, reload } = useLoad(() => get<Row>("/bookings/" + id), [id]);
  const [m, setM] = useState<"" | "invoice" | "pay" | "cancel" | "doc">("");
  const [inv, setInv] = useState<number | null>(null);
  if (!b)
    return (
      <Drawer title="Booking" onClose={onClose}>
        <Spinner />
      </Drawer>
    );
  const done = () => {
    setM("");
    reload();
    onChanged();
  };
  const live = b.status === "active";
  return (
    <Drawer title={`${b.item} · ${b.customer || "Booking"}`} onClose={onClose}>
      <div className="crmRow" style={{ gap: 6, marginBottom: 8 }}>
        <Badge status={b.status} />
        <Badge>{b.project}</Badge>
        {b.lead_id && b.customer && (
          <Link to={"/crm/leads/" + b.lead_id} className="crmBtn ghost small">
            Customer
          </Link>
        )}
      </div>
      <dl className="crmFacts">
        <div>
          <dt>Total</dt>
          <dd>{inr(b.total)}</dd>
        </div>
        <div>
          <dt>Paid</dt>
          <dd>{inr(b.paid)}</dd>
        </div>
        <div>
          <dt>Balance</dt>
          <dd>{inr(b.total - b.paid)}</dd>
        </div>
        <div>
          <dt>Token</dt>
          <dd>{inr(b.token_amount)}</dd>
        </div>
        <div>
          <dt>Booked on</dt>
          <dd>{day(b.booking_date)}</dd>
        </div>
        {b.status === "cancelled" && (
          <>
            <div>
              <dt>Cancelled</dt>
              <dd>{dt(b.cancelled_at)}</dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{b.cancellation_reason}</dd>
            </div>
            <div>
              <dt>Refund</dt>
              <dd>
                {inr(b.refund_amount)} · {b.refund_status}
              </dd>
            </div>
          </>
        )}
      </dl>
      <Progress value={b.paid} max={b.total} />
      {live && (
        <div className="crmRow" style={{ flexWrap: "wrap", margin: "10px 0" }}>
          {can("payment:create") && (
            <button className="crmBtn small" onClick={() => setM("pay")}>
              Record payment
            </button>
          )}
          {can("invoice:create") && (
            <button
              className="crmBtn small ghost"
              onClick={() => setM("invoice")}
            >
              Raise invoice
            </button>
          )}
          {can("booking:create") && (
            <button className="crmBtn small ghost" onClick={() => setM("doc")}>
              Upload document
            </button>
          )}
          {can("booking:cancel") && (
            <button
              className="crmBtn small danger"
              onClick={() => setM("cancel")}
            >
              Cancel booking
            </button>
          )}
        </div>
      )}
      <h3
        style={{
          fontSize: 12,
          textTransform: "uppercase",
          color: "var(--gold)",
          margin: "10px 0 4px",
        }}
      >
        Invoices
      </h3>
      {b.invoices.length === 0 ? (
        <p className="muted">None raised.</p>
      ) : (
        b.invoices.map((i: Row) => (
          <div
            key={i.id}
            className="crmRow"
            style={{
              justifyContent: "space-between",
              padding: "3px 0",
              cursor: "pointer",
            }}
            onClick={() => setInv(i.id)}
          >
            <span>
              <b>{i.number}</b>{" "}
              <small className="muted">
                {i.milestone} · due {day(i.due_date)}
              </small>
            </span>
            <span>
              {inr(i.amount)} <Badge status={i.status} />
            </span>
          </div>
        ))
      )}
      <h3
        style={{
          fontSize: 12,
          textTransform: "uppercase",
          color: "var(--gold)",
          margin: "10px 0 4px",
        }}
      >
        Payments
      </h3>
      {b.payments.length === 0 ? (
        <p className="muted">None received.</p>
      ) : (
        b.payments.map((p: Row) => (
          <div
            key={p.id}
            className="crmRow"
            style={{ justifyContent: "space-between", padding: "3px 0" }}
          >
            <span>
              {dt(p.paid_at)}{" "}
              <small className="muted">
                {nice(p.method)} {p.receipt_no}
              </small>
            </span>
            <b
              style={{ color: p.kind === "refund" ? "var(--bad)" : undefined }}
            >
              {p.kind === "refund" ? "−" : ""}
              {inr(p.amount)}
            </b>
          </div>
        ))
      )}
      <h3
        style={{
          fontSize: 12,
          textTransform: "uppercase",
          color: "var(--gold)",
          margin: "10px 0 4px",
        }}
      >
        Documents
      </h3>
      {b.documents.length === 0 ? (
        <p className="muted">No documents.</p>
      ) : (
        b.documents.map((d: Row) => (
          <div key={d.id}>
            <a href={d.url} target="_blank" rel="noopener">
              <FileText size={13} /> {d.name}
            </a>
          </div>
        ))
      )}
      {m === "pay" && (
        <PaymentForm booking={b} onClose={() => setM("")} onDone={done} />
      )}
      {m === "invoice" && (
        <InvoiceForm booking={b} onClose={() => setM("")} onDone={done} />
      )}
      {m === "doc" && (
        <FormModal
          title="Upload booking document"
          onClose={() => setM("")}
          fields={[
            {
              name: "name",
              label: "Name",
              required: true,
              placeholder: "e.g. Agreement",
            },
            {
              name: "url",
              label: "File",
              kind: "file",
              required: true,
              span: 2,
            },
          ]}
          onSubmit={async (v) => {
            await post(`/bookings/${b.id}/documents`, v);
            toast("Uploaded");
            done();
          }}
        />
      )}
      {m === "cancel" && (
        <FormModal
          title="Cancel booking"
          onClose={() => setM("")}
          initial={{ refund_amount: 0, refund_now: false }}
          fields={[
            { name: "reason", label: "Reason", required: true, span: 2 },
            {
              name: "refund_amount",
              label: "Refund (₹)",
              kind: "number",
              min: 0,
              hint: `Up to ${inr(b.paid)} received`,
            },
            { name: "refund_now", label: "Refund paid now", kind: "check" },
            {
              name: "reference",
              label: "Refund reference",
              show: (v) => !!v.refund_now,
            },
          ]}
          onSubmit={async (v) => {
            if (
              !(await ask({
                title: "Cancel this booking?",
                body: "The property becomes available again.",
                danger: true,
                confirmLabel: "Cancel booking",
              }))
            )
              return;
            await post(
              `/bookings/${b.id}/cancel`,
              clean({
                ...v,
                refund_amount: Number(v.refund_amount) || undefined,
              }),
            );
            toast("Booking cancelled");
            done();
          }}
        />
      )}
      {inv != null && <InvoiceView id={inv} onClose={() => setInv(null)} />}
    </Drawer>
  );
}
