import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { dt, patch, post, toLocalInput, type Row } from "../api";
import {
  Badge,
  Empty,
  FormModal,
  PageHead,
  Pager,
  Spinner,
  Tabs,
  useAsk,
  useList,
  useToast,
} from "../ui";
import { assigneeField, clean, leadField } from "../forms";
import { useCan, useSession } from "../session";

const TABS = [
  ["today", "Today"],
  ["overdue", "Overdue"],
  ["upcoming", "Upcoming"],
  ["pending", "All pending"],
  ["completed", "Completed"],
];
export default function FollowUps() {
  const session = useSession();
  const { team } = session;
  const can = useCan();
  const ask = useAsk();
  const toast = useToast();
  const [bucket, setBucket] = useState("today");
  const [mine, setMine] = useState(true);
  const [add, setAdd] = useState(false);
  const list = useList(
    "/followups",
    { bucket, mine: mine ? 1 : undefined },
    50,
  );
  const counts = (list.extra.counts || {}) as Row;
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      list.reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <div>
      <PageHead
        title="Follow-ups"
        sub="Reminders, callbacks and tasks for your customers"
      >
        {can("lead:assign") && (
          <label className="crmCheck">
            <input
              type="checkbox"
              checked={mine}
              onChange={(e) => setMine(e.target.checked)}
            />{" "}
            Mine only
          </label>
        )}
        {can("followup:create") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> New follow-up
          </button>
        )}
      </PageHead>
      <Tabs
        value={bucket}
        onChange={setBucket}
        tabs={TABS.map(([id, label]) => ({
          id,
          label,
          count:
            id === "pending"
              ? (counts.today || 0) +
                (counts.overdue || 0) +
                (counts.upcoming || 0) +
                (counts.pending || 0)
              : (counts[id] ?? 0),
        }))}
      />
      {!list.ready ? (
        <Spinner />
      ) : list.items.length === 0 ? (
        <Empty>
          Nothing{" "}
          {bucket === "completed"
            ? "completed yet"
            : "here. You're all caught up."}
        </Empty>
      ) : (
        <ul className="crmList crmCard">
          {list.items.map((t) => (
            <li key={t.id}>
              <label className="crmRow" style={{ flex: 1 }}>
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
                        "Completed",
                      );
                  }}
                />
                <span
                  style={{
                    textDecoration: t.done_at ? "line-through" : undefined,
                  }}
                >
                  <b>{t.title}</b>
                  <small>
                    {t.lead_id ? (
                      <Link to={"/crm/leads/" + t.lead_id}>{t.lead_name}</Link>
                    ) : (
                      "General"
                    )}
                    {t.assignee ? " · " + t.assignee : ""}
                    {t.completion_notes ? " · " + t.completion_notes : ""}
                  </small>
                </span>
              </label>
              <Badge status={t.priority} />
              <span
                className={t.bucket === "overdue" ? "late" : ""}
                style={{ minWidth: 100, textAlign: "right" }}
              >
                {dt(t.due_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={list.page}
        limit={list.limit}
        total={list.total}
        onPage={list.setPage}
      />
      {add && (
        <FormModal
          title="New follow-up"
          onClose={() => setAdd(false)}
          initial={{
            due_at: toLocalInput(new Date(Date.now() + 86400000)),
            priority: "medium",
          }}
          fields={[
            leadField(false),
            { name: "title", label: "Task", required: true, span: 2 },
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
            const body = clean(v);
            const made = await post<{ id: string; assigned_to?: string }>("/followups", body);
            // Show the tab the new follow-up actually lands in (the default due
            // date is tomorrow, so it would otherwise be hidden under "Today").
            const due = body.due_at ? new Date(String(body.due_at)) : null;
            const now = new Date();
            const next = !due
              ? "pending"
              : due < now
                ? "overdue"
                : due.toDateString() === now.toDateString()
                  ? "today"
                  : "upcoming";
            // Assigned to someone else (explicitly or via the customer's agent):
            // include the team's follow-ups so it stays visible.
            const owner = made?.assigned_to || body.assigned_to;
            if (owner && owner !== session.user.id) setMine(false);
            setBucket(next);
            toast(
              "Follow-up added" +
                (next !== bucket ? " · showing " + (TABS.find((t) => t[0] === next)?.[1] || next) : ""),
            );
            setAdd(false);
            list.reload();
          }}
        />
      )}
    </div>
  );
}
