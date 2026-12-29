import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { download, get, inr, nice, qs, type Row } from "../api";
import {
  Combo,
  DataTable,
  Empty,
  ErrorBox,
  PageHead,
  SelectBox,
  Spinner,
  useLoad,
  useToast,
} from "../ui";
import { useCan, useSession } from "../session";

const MONEY =
  /(value|amount|collected|received|refunded|net|paid|balance|commission_)/;
export default function Reports() {
  const { lookups, team } = useSession();
  const can = useCan();
  const toast = useToast();
  const list = useLoad(() => get<Row[]>("/reports"), []);
  const [key, setKey] = useState("bookings");
  const [f, setF] = useState<Row>({
    from: new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10),
    to: new Date().toISOString().slice(0, 10),
    project: "",
    user: "",
  });
  const params = { from: f.from, to: f.to, project: f.project, user: f.user };
  const rep = useLoad(
    () => get<Row>(`/reports/${key}` + qs(params)),
    [key, f.from, f.to, f.project, f.user],
  );
  const set = (k: string) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const fmt = (c: string, v: unknown) =>
    typeof v === "number"
      ? MONEY.test(c)
        ? inr(v)
        : c.includes("pct")
          ? v + "%"
          : v.toLocaleString("en-IN")
      : v == null || v === ""
        ? "—"
        : nice(String(v));
  const rows: Row[] = rep.data?.rows || [];
  const totals = (rep.data?.cols || []).map((c: string) =>
    rows.length &&
    rows.every((r) => typeof r[c] === "number") &&
    !c.includes("pct")
      ? rows.reduce((s, r) => s + r[c], 0)
      : null,
  );
  return (
    <div>
      <PageHead
        title="Reports"
        sub="Filter by date, project and salesperson. Export to CSV (opens in Excel) or print / save as PDF."
      >
        {can("report:export") && (
          <button
            className="crmBtn ghost"
            onClick={() =>
              download(
                `/reports/${key}` + qs({ ...params, format: "csv" }),
                key + ".csv",
              ).catch((e) => toast(e.message, true))
            }
          >
            <Download size={14} /> CSV / Excel
          </button>
        )}
        <button className="crmBtn ghost" onClick={() => window.print()}>
          <Printer size={14} /> Print / PDF
        </button>
      </PageHead>
      <div className="crmFilters noPrint">
        <select
          aria-label="Report"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="set"
          style={{ minWidth: 220 }}
        >
          {(list.data || []).map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
        </select>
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
        <SelectBox
          label="All projects"
          value={f.project}
          onChange={set("project")}
          options={lookups.projects.map((p) => ({
            value: p.id,
            label: p.name,
          }))}
        />
        {can("lead:assign") && (
          <Combo
            value={f.user}
            onChange={set("user")}
            placeholder="All salespeople"
            options={team.map((t) => ({ value: t.id, label: t.name }))}
          />
        )}
      </div>
      {rep.error ? (
        <ErrorBox message={rep.error} retry={rep.reload} />
      ) : !rep.data ? (
        <Spinner />
      ) : (
        <>
          <h2 className="crmSub" style={{ margin: "0 0 6px" }}>
            {rep.data.label} · {f.from} to {f.to}
          </h2>
          <DataTable
            rowKey="__k"
            rows={rows.map((r, i) => ({ ...r, __k: i }))}
            cols={(rep.data.cols as string[]).map((c, i) => ({
              key: c,
              label: nice(c),
              right: typeof rows[0]?.[c] === "number",
              render: (r: Row) => fmt(c, r[c]),
            }))}
            empty={<Empty>No data for these filters.</Empty>}
          />
          {rows.length > 1 && totals.some((t: number | null) => t != null) && (
            <div className="crmCard" style={{ marginTop: 6 }}>
              <b>Totals:</b>{" "}
              {(rep.data.cols as string[]).map((c, i) =>
                totals[i] != null ? (
                  <span key={c} style={{ marginRight: 14 }}>
                    {nice(c)} <b>{fmt(c, totals[i])}</b>
                  </span>
                ) : null,
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
