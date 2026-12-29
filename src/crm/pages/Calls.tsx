import { useState } from "react";
import { Link } from "react-router-dom";
import { PhoneCall } from "lucide-react";
import { dt, nice, post, toLocalInput, type Row } from "../api";
import {
  Badge,
  Combo,
  DataTable,
  FilterBar,
  FormModal,
  PageHead,
  Pager,
  SelectBox,
  useList,
  useToast,
} from "../ui";
import { clean, leadField } from "../forms";
import { useCan, useSession } from "../session";

export default function Calls() {
  const { team } = useSession();
  const can = useCan();
  const toast = useToast();
  const [f, setF] = useState<Row>({
    outcome: "",
    user: "",
    callback: "",
    from: "",
    to: "",
  });
  const [add, setAdd] = useState(false);
  const list = useList("/calls", f);
  const set = (k: string) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <div>
      <PageHead
        title="Calls"
        count={list.total}
        sub="Every conversation with a customer, with outcome and callbacks"
      >
        {can("call:create") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <PhoneCall size={14} /> Log call
          </button>
        )}
      </PageHead>
      <FilterBar>
        <SelectBox
          label="Any outcome"
          value={f.outcome}
          onChange={set("outcome")}
          options={[
            "connected",
            "no_answer",
            "busy",
            "wrong_number",
            "voicemail",
            "callback",
          ]}
        />
        {can("lead:assign") && (
          <Combo
            value={f.user}
            onChange={set("user")}
            placeholder="Any caller"
            options={team.map((t) => ({ value: t.id, label: t.name }))}
          />
        )}
        <SelectBox
          label="Callbacks"
          value={f.callback}
          onChange={set("callback")}
          options={[{ value: "1", label: "Callback needed" }]}
        />
        <input
          type="date"
          aria-label="From"
          value={f.from}
          onChange={(e) => set("from")(e.target.value)}
          style={{ width: 140 }}
        />
        <input
          type="date"
          aria-label="To"
          value={f.to}
          onChange={(e) => set("to")(e.target.value)}
          style={{ width: 140 }}
        />
      </FilterBar>
      <DataTable
        loading={list.loading}
        rows={list.items}
        cols={[
          { key: "when", label: "When", render: (c: Row) => dt(c.called_at) },
          {
            key: "lead",
            label: "Customer",
            render: (c: Row) => (
              <Link to={"/crm/leads/" + c.lead_id}>
                <b>{c.lead_name}</b>
              </Link>
            ),
          },
          {
            key: "dir",
            label: "Direction",
            mobile: false,
            render: (c: Row) => c.direction,
          },
          {
            key: "outcome",
            label: "Outcome",
            render: (c: Row) => <Badge status={c.outcome} />,
          },
          {
            key: "dur",
            label: "Duration",
            right: true,
            render: (c: Row) =>
              c.duration_seconds
                ? Math.max(1, Math.round(c.duration_seconds / 60)) + " min"
                : "—",
          },
          {
            key: "by",
            label: "Caller",
            mobile: false,
            render: (c: Row) => c.user_name || "—",
          },
          {
            key: "cb",
            label: "Callback",
            mobile: false,
            render: (c: Row) =>
              c.callback_required ? (
                <Badge color="#facc15">
                  {c.callback_at ? dt(c.callback_at) : "needed"}
                </Badge>
              ) : (
                "—"
              ),
          },
          {
            key: "notes",
            label: "Notes",
            mobile: false,
            render: (c: Row) => (
              <span title={c.notes}>{(c.notes || "").slice(0, 60)}</span>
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
      {add && (
        <FormModal
          title="Log a call"
          onClose={() => setAdd(false)}
          initial={{
            direction: "outbound",
            outcome: "connected",
            called_at: toLocalInput(),
            duration_minutes: 3,
          }}
          fields={[
            leadField(),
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
              label: "Duration (min)",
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
                duration_seconds: Math.round(
                  (Number(duration_minutes) || 0) * 60,
                ),
              }),
            );
            toast("Call logged");
            setAdd(false);
            list.reload();
          }}
        />
      )}
    </div>
  );
}
