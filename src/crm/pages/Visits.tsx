import { useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Plus } from "lucide-react";
import { dt, patch, post, toLocalInput, type Row } from "../api";
import {
  Badge,
  Empty,
  FormModal,
  PageHead,
  SelectBox,
  Spinner,
  useAsk,
  useList,
  useToast,
} from "../ui";
import {
  assigneeField,
  clean,
  itemField,
  leadField,
  projectField,
  splitItem,
} from "../forms";
import { useCan, useSession } from "../session";

export default function Visits() {
  const { team, lookups } = useSession();
  const can = useCan();
  const ask = useAsk();
  const toast = useToast();
  const [when, setWhen] = useState("upcoming");
  const [status, setStatus] = useState("");
  const [add, setAdd] = useState(false);
  const list = useList(
    "/visits",
    {
      upcoming: when === "upcoming" ? 1 : undefined,
      today: when === "today" ? 1 : undefined,
      status,
    },
    100,
  );
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      list.reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const groups = new Map<string, Row[]>();
  for (const v of [...list.items].sort(
    (a, b) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at),
  )) {
    const k = new Date(v.scheduled_at).toDateString();
    (groups.get(k) || groups.set(k, []).get(k)!).push(v);
  }
  function checkin(v: Row) {
    const send = (lat?: number, lng?: number) =>
      act(
        () => post(`/visits/${v.id}/checkin`, lat != null ? { lat, lng } : {}),
        "Checked in",
      );
    if (!navigator.geolocation) return send();
    navigator.geolocation.getCurrentPosition(
      (p) => send(p.coords.latitude, p.coords.longitude),
      () => send(),
      { timeout: 6000 },
    );
  }
  return (
    <div>
      <PageHead
        title="Site visits"
        count={list.total}
        sub="Scheduled visits with check-in, feedback and conflict protection"
      >
        {can("visit:create") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> Schedule visit
          </button>
        )}
      </PageHead>
      <div className="crmFilters">
        <SelectBox
          label="When"
          value={when}
          onChange={setWhen}
          options={[
            { value: "upcoming", label: "Upcoming" },
            { value: "today", label: "Today" },
            { value: "all", label: "All" },
          ]}
          placeholder="Upcoming"
        />
        <SelectBox
          label="Any status"
          value={status}
          onChange={setStatus}
          options={["scheduled", "completed", "cancelled", "no_show"]}
        />
      </div>
      {!list.ready ? (
        <Spinner />
      ) : list.items.length === 0 ? (
        <Empty>No site visits found.</Empty>
      ) : (
        [...groups].map(([d, vs]) => (
          <section key={d} className="crmCard" style={{ marginBottom: 8 }}>
            <h2>
              {new Date(d).toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </h2>
            <ul className="crmList">
              {vs.map((v) => (
                <li key={v.id}>
                  <b style={{ minWidth: 62, color: "var(--gold)" }}>
                    {new Date(v.scheduled_at).toLocaleTimeString("en-IN", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </b>
                  <div style={{ flex: 1 }}>
                    <Link to={"/crm/leads/" + v.lead_id}>
                      <b>{v.lead_name}</b>
                    </Link>{" "}
                    <small>
                      {[
                        v.project,
                        v.plot_code && "Plot " + v.plot_code,
                        v.unit_no && "Unit " + v.unit_no,
                        v.agent,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    {v.checkin_at && (
                      <small style={{ color: "var(--good)" }}>
                        Checked in {dt(v.checkin_at)}
                        {v.checkin_lat != null
                          ? ` · ${v.checkin_lat.toFixed(4)}, ${v.checkin_lng.toFixed(4)}`
                          : ""}
                      </small>
                    )}
                    {v.feedback && <small>Feedback: {v.feedback}</small>}
                  </div>
                  <Badge status={v.status} />
                  {v.status === "scheduled" && can("visit:update") && (
                    <span className="crmRow">
                      {!v.checkin_at && (
                        <button
                          className="crmBtn ghost small"
                          onClick={() => checkin(v)}
                        >
                          <MapPin size={12} /> Check in
                        </button>
                      )}
                      <select
                        aria-label="Outcome"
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
                        <option value="">Outcome…</option>
                        <option value="completed">Completed</option>
                        <option value="no_show">No show</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {add && (
        <FormModal
          title="Schedule site visit"
          onClose={() => setAdd(false)}
          initial={{
            scheduled_at: toLocalInput(new Date(Date.now() + 86400000)),
            duration_minutes: "60",
          }}
          fields={[
            leadField(),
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
              label: "Duration",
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
            b.duration_minutes = Number(b.duration_minutes);
            await post("/visits", b);
            toast("Visit scheduled");
            setAdd(false);
            list.reload();
          }}
        />
      )}
    </div>
  );
}
