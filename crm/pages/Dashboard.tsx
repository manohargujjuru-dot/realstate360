import { Link } from "react-router-dom";
import { dt, get, inr, ago, STATUS_COLORS, type Row } from "../api";
import {
  Badge,
  BarChart,
  Donut,
  Empty,
  ErrorBox,
  PageHead,
  Spinner,
  Stat,
  useLoad,
} from "../ui";
import { useSession } from "../session";

export default function Dashboard() {
  const { user } = useSession();
  const { data: d, error, reload } = useLoad(() => get<Row>("/dashboard"), []);
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!d) return <Spinner />;
  const k = d.kpis as Row | undefined,
    inv = d.inventory as Row;
  const maxSale = Math.max(1, ...d.projectSales.map((p: Row) => p.value));
  return (
    <div>
      <PageHead
        title={`Welcome, ${user.name.split(" ")[0]}`}
        sub={
          k
            ? "Live numbers from your leads, inventory and payments"
            : "Inventory overview"
        }
      ></PageHead>
      <div className="crmStats">
        {k && (
          <>
            <Stat label="Total leads" value={k.total} />
            <Stat label="New (7 days)" value={k.new_leads} />
            <Stat label="Hot leads" value={k.hot} tone="bad" />
            <Stat label="Qualified" value={k.qualified} />
          </>
        )}
        <Stat label="Active projects" value={inv.active_projects} />
        <Stat
          label="Available plots"
          value={`${inv.available_plots}`}
          sub={`of ${inv.plots}`}
        />
        <Stat
          label="Available units"
          value={`${inv.available_units}`}
          sub={`of ${inv.units}`}
        />
        {k && (
          <>
            <Stat label="Bookings" value={k.bookings} />
            <Stat label="Visits today" value={k.visits_today} />
            <Stat
              label="Pending follow-ups"
              value={k.pending_followups}
              sub={
                k.overdue_followups
                  ? `${k.overdue_followups} overdue`
                  : undefined
              }
              tone={k.overdue_followups ? "warn" : undefined}
            />
            <Stat label="Pipeline value" value={inr(k.pipeline_value)} />
            <Stat
              label="Revenue collected"
              value={inr(k.revenue)}
              tone="good"
              sub={`${k.conversion}% conversion`}
            />
          </>
        )}
      </div>
      {k && (
        <div className="crmGrid">
          <section className="crmCard">
            <h2>Monthly lead generation</h2>
            <BarChart
              data={d.leadsByMonth.map((m: Row) => ({
                label: m.month,
                leads: m.leads,
              }))}
              series={[{ key: "leads", color: "var(--gold)", name: "Leads" }]}
            />
          </section>
          <section className="crmCard">
            <h2>Booking trend</h2>
            <p className="crmLegend">
              <span>
                <i style={{ background: "#4ade80" }} />
                Bookings
              </span>
            </p>
            <BarChart
              data={d.bookingsByMonth.map((m: Row) => ({
                label: m.month,
                bookings: m.bookings,
              }))}
              series={[{ key: "bookings", color: "#4ade80", name: "Bookings" }]}
            />
          </section>
        </div>
      )}
      <div className="crmGrid g3">
        <section className="crmCard">
          <h2>Project-wise sales</h2>
          {d.projectSales.length === 0 ? (
            <Empty>No projects yet</Empty>
          ) : (
            d.projectSales.map((p: Row) => (
              <div key={p.project} style={{ marginBottom: 6 }}>
                <div
                  className="crmRow"
                  style={{ justifyContent: "space-between" }}
                >
                  <b>{p.project}</b>
                  <span>
                    {p.bookings} · {inr(p.value)}
                  </span>
                </div>
                <div className="crmProg">
                  <i style={{ width: (p.value / maxSale) * 100 + "%" }} />
                </div>
              </div>
            ))
          )}
        </section>
        <section className="crmCard">
          <h2>Plot inventory</h2>
          <Donut
            parts={["available", "hold", "booked", "sold", "inactive"].map(
              (s) => ({
                label: s[0].toUpperCase() + s.slice(1),
                value: d.plotStatus.find((x: Row) => x.status === s)?.n || 0,
                color: STATUS_COLORS[s],
              }),
            )}
          />
        </section>
        {k && (
          <section className="crmCard">
            <h2>
              Today's site visits <Link to="/crm/visits">All</Link>
            </h2>
            {d.visitsToday.length === 0 ? (
              <Empty>No visits today</Empty>
            ) : (
              <ul className="crmList">
                {d.visitsToday.map((v: Row) => (
                  <li key={v.id}>
                    <div>
                      <Link to={"/crm/leads/" + v.lead_id}>
                        <b>{v.lead_name}</b>
                      </Link>
                      <small>
                        {v.project || ""} {v.item || ""}
                      </small>
                    </div>
                    <span>
                      {new Date(v.scheduled_at).toLocaleTimeString("en-IN", {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {k && (
          <section className="crmCard">
            <h2>
              Upcoming follow-ups <Link to="/crm/followups">All</Link>
            </h2>
            {d.followups.length === 0 ? (
              <Empty>Nothing pending</Empty>
            ) : (
              <ul className="crmList">
                {d.followups.map((t: Row) => (
                  <li key={t.id}>
                    <div>
                      <b>{t.title}</b>
                      <small>{t.lead_name || "General"}</small>
                    </div>
                    <span className={t.overdue ? "late" : ""}>
                      {dt(t.due_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      {k && (
        <div className="crmGrid">
          {d.performance.length > 0 && (
            <section className="crmCard">
              <h2>Salesperson performance</h2>
              <table className="crmTable">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th className="right">Leads</th>
                    <th className="right">Won</th>
                    <th className="right">Booked value</th>
                  </tr>
                </thead>
                <tbody>
                  {d.performance.map((p: Row) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td className="right">{p.leads}</td>
                      <td className="right">{p.won}</td>
                      <td className="right">{inr(p.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <section className="crmCard">
            <h2>Recent activity</h2>
            {d.recent.length === 0 ? (
              <Empty>No activity yet</Empty>
            ) : (
              <ul className="crmList">
                {d.recent.map((a: Row) => (
                  <li key={a.id}>
                    <div>
                      <Link to={"/crm/leads/" + a.lead_id}>
                        <b>{a.lead_name}</b>
                      </Link>
                      <small>{a.body}</small>
                    </div>
                    <span className="muted">{ago(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
