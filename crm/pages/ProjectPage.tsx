// One project at a glance: details, inventory, bookings and shortcuts.
import { Link, useParams } from "react-router-dom";
import {
  Building,
  LayoutGrid,
  MapPinned,
  ShoppingBag,
  Video,
} from "lucide-react";
import { get, inr, STATUS_COLORS, type Row } from "../api";
import {
  Badge,
  Donut,
  ErrorBox,
  PageHead,
  Spinner,
  Stat,
  useLoad,
} from "../ui";
import { BuildingThumb } from "../art";
import { useCan } from "../session";

export default function ProjectPage() {
  const { id } = useParams();
  const can = useCan();
  const p = useLoad(() => get<Row>("/projects/" + id), [id]);
  const s = useLoad(() => get<Row>(`/projects/${id}/summary`), [id]);
  if (p.error) return <ErrorBox message={p.error} retry={p.reload} />;
  if (!p.data || !s.data) return <Spinner />;
  const d = p.data,
    k = s.data;
  const t = (d.type || "").toLowerCase();
  const plotTotal = Object.values(k.plots as Row).reduce(
    (a: number, b) => a + Number(b),
    0,
  );
  const unitTotal = Object.values(k.units as Row).reduce(
    (a: number, b) => a + Number(b),
    0,
  );
  const parts = (m: Row) =>
    ["available", "hold", "booked", "sold", "inactive"].map((x) => ({
      label: x[0].toUpperCase() + x.slice(1),
      value: m[x] || 0,
      color: STATUS_COLORS[x],
    }));
  const q = (path: string, extra = "") => `/crm/${path}?project=${id}${extra}`;
  const links: [string, string, React.ReactNode, boolean][] = [
    [
      "Master plan",
      q("masterplan"),
      <MapPinned size={14} />,
      plotTotal > 0 && can("plot:read"),
    ],
    [
      "Plots",
      q("plots"),
      <LayoutGrid size={14} />,
      plotTotal > 0 && can("plot:read"),
    ],
    [
      "Buildings & units",
      q("units"),
      <Building size={14} />,
      unitTotal > 0 && can("unit:read"),
    ],
    ["Tours", q("tours"), <Video size={14} />, can("tour:read")],
    ["Bookings", q("bookings"), <ShoppingBag size={14} />, can("booking:read")],
  ];
  return (
    <div>
      <PageHead title={d.name}>
        <Badge status={d.status} />
        <Badge>{d.code}</Badge>
        {links
          .filter((l) => l[3])
          .map(([l, to, ic]) => (
            <Link key={l} className="crmBtn ghost small" to={to}>
              {ic} {l}
            </Link>
          ))}
        {can("project:update") && (
          <Link className="crmBtn small" to="/crm/projects">
            Edit in projects
          </Link>
        )}
      </PageHead>
      <div className="crmStats">
        <Stat
          label="Bookings"
          value={k.bookings.n}
          sub={inr(k.bookings.value)}
        />
        <Stat label="Open deals" value={k.openDeals} />
        <Stat label="Leads" value={k.leads} />
        {plotTotal > 0 && (
          <Stat
            label="Plots available"
            value={`${k.plots.available || 0}/${plotTotal}`}
          />
        )}
        {unitTotal > 0 && (
          <Stat
            label="Units available"
            value={`${k.units.available || 0}/${unitTotal}`}
          />
        )}
        <Stat
          label="Tours"
          value={`${k.tours.active}/${k.tours.n}`}
          sub="active"
        />
      </div>
      <div className="crmGrid">
        <section className="crmCard">
          {d.images?.[0] ? (
            <div
              className="crmThumb"
              style={{
                height: 120,
                background: `center/cover url(${d.images[0]})`,
              }}
            />
          ) : (
            <BuildingThumb
              seed={d.code}
              kind={
                t.includes("plot")
                  ? "plots"
                  : t.includes("villa")
                    ? "villa"
                    : "tower"
              }
            />
          )}
          <dl className="crmFacts" style={{ marginTop: 8 }}>
            <div>
              <dt>Type</dt>
              <dd>{d.type}</dd>
            </div>
            <div>
              <dt>Developer</dt>
              <dd>{d.developer || "—"}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{d.location || "—"}</dd>
            </div>
            <div>
              <dt>Land area</dt>
              <dd>
                {d.land_area_sqft
                  ? Number(d.land_area_sqft).toLocaleString("en-IN") + " sq ft"
                  : "—"}
              </dd>
            </div>
          </dl>
          {d.address && <p className="crmP">{d.address}</p>}
          {d.description && <p className="crmP">{d.description}</p>}
          {d.amenities?.length > 0 && (
            <div
              className="crmRow"
              style={{ flexWrap: "wrap", gap: 4, marginTop: 6 }}
            >
              {d.amenities.map((a: string) => (
                <Badge key={a} color="#38bdf8">
                  {a}
                </Badge>
              ))}
            </div>
          )}
        </section>
        {plotTotal > 0 && (
          <section className="crmCard">
            <h2>Plots</h2>
            <Donut parts={parts(k.plots)} />
          </section>
        )}
        {unitTotal > 0 && (
          <section className="crmCard">
            <h2>Units</h2>
            <Donut parts={parts(k.units)} />
          </section>
        )}
      </div>
    </div>
  );
}
