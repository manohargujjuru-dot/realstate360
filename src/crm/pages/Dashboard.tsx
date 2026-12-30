import { Link } from "react-router-dom";
import { CalendarCheck, Flame, IndianRupee, Users, Wallet } from "lucide-react";
import { dt, get, inr, ago, STATUS_COLORS, type Row } from "../api";
import {
  BarChart,
  Donut,
  Empty,
  ErrorBox,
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
      <section className="dashHero">
        <div>
          <small>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</small>
          <h1>Welcome back, {user.name.split(" ")[0]}</h1>
          <p>{k ? "Live numbers from your leads, inventory and payments." : "Inventory overview."}</p>
        </div>
        <div className="dashQuick">
          {k && <Link to="/crm/leads">Leads</Link>}
          <Link to="/crm/plots">Plots</Link>
          {k && <Link to="/crm/visits">Visits</Link>}
          {k && <Link to="/crm/followups">Follow-ups</Link>}
        </div>
      </section>
      {k && (
        <div className="dashKpis">
          <div className="dashKpi">
            <i><Users size={18} /></i>
            <small>Total leads</small>
            <b>{k.total}</b>
            <em>{k.new_leads} new this week</em>
          </div>
          <div className="dashKpi hot">
            <i><Flame size={18} /></i>
            <small>Hot leads</small>
            <b>{k.hot}</b>
            <em>{k.qualified} qualified</em>
          </div>
          <div className="dashKpi teal">
            <i><IndianRupee size={18} /></i>
            <small>Pipeline value</small>
            <b>{inr(k.pipeline_value)}</b>
            <em>{k.bookings} bookings</em>
          </div>
          <div className="dashKpi good">
            <i><Wallet size={18} /></i>
            <small>Revenue collected</small>
            <b>{inr(k.revenue)}</b>
            <em>{k.conversion}% conversion</em>
          </div>
          <div className="dashKpi warn">
            <i><CalendarCheck size={18} /></i>
            <small>Today</small>
            <b>{k.visits_today}</b>
            <em>visits · {k.overdue_followups || 0} overdue follow-ups</em>
          </div>
        </div>
      )}
      <div className="crmStats">
        {k && (
          <>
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
                <i style={{ background: "var(--accent)" }} />
                Bookings
              </span>
            </p>
            <BarChart
              data={d.bookingsByMonth.map((m: Row) => ({
                label: m.month,
                bookings: m.bookings,
              }))}
              series={[{ key: "bookings", color: "var(--accent)", name: "Bookings" }]}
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
              <div className="crmTableWrap"><table className="crmTable">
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
              </table></div>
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
