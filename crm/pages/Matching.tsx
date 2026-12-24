// Customer-to-property matching over real inventory, with shortlist and share.
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Share2, Star, Trash2 } from "lucide-react";
import { get, inr, post, del, type Row } from "../api";
import {
  Badge,
  Combo,
  Empty,
  ErrorBox,
  PageHead,
  Spinner,
  useLoad,
  useToast,
} from "../ui";
import { leadLoader } from "../forms";
import { BuildingThumb } from "../art";

export default function Matching() {
  const [sp, setSp] = useSearchParams();
  const lead = sp.get("lead") || "";
  const toast = useToast();
  const [share, setShare] = useState<Row | null>(null);
  const m = useLoad(
    () => (lead ? get<Row>(`/leads/${lead}/matches`) : Promise.resolve(null)),
    [lead],
  );
  const s = useLoad(
    () => (lead ? get<Row[]>(`/leads/${lead}/shortlist`) : Promise.resolve([])),
    [lead],
  );
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      s.reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const shortIds = new Set(
    (m.data?.shortlist || [])
      .map((x: Row) => x.plot_id || x.unit_id)
      .concat((s.data || []).map((x: Row) => x.plot_id || x.unit_id)),
  );
  const card = (c: Row) => (
    <article
      key={c.kind + c.id}
      className="crmPCard"
      style={{ cursor: "default" }}
    >
      <BuildingThumb
        seed={c.project + c.title}
        kind={c.kind === "plot" ? "plots" : "tower"}
        label={c.project}
      />
      <div className="crmRow" style={{ justifyContent: "space-between" }}>
        <h4>{c.title}</h4>
        <b style={{ color: c.match >= 90 ? "var(--good)" : "var(--gold)" }}>
          {c.match}%
        </b>
      </div>
      <div className="meta">
        <span>
          {c.property_type}
          {c.bhk ? " · " + c.bhk + " BHK" : ""} · {Math.round(c.area_sqft)} sq
          ft
        </span>
        <b>{inr(c.price)}</b>
      </div>
      <div className="crmRow" style={{ flexWrap: "wrap", gap: 3 }}>
        {c.reasons.map((r: string) => (
          <Badge key={r} color="#38bdf8">
            {r}
          </Badge>
        ))}
      </div>
      <button
        className="crmBtn small ghost"
        disabled={shortIds.has(c.id)}
        onClick={() =>
          act(
            () =>
              post(`/leads/${lead}/shortlist`, { kind: c.kind, item_id: c.id }),
            "Shortlisted",
          )
        }
      >
        <Star size={12} /> {shortIds.has(c.id) ? "Shortlisted" : "Shortlist"}
      </button>
    </article>
  );
  return (
    <div>
      <PageHead
        title="Property matching"
        sub="Real available inventory scored against the customer's requirement"
      >
        <div style={{ width: 280 }}>
          <Combo
            value={lead}
            placeholder="Choose a customer…"
            load={leadLoader}
            // The page remounts when the URL changes, so keep the customer's name
            // in the URL too; otherwise the field would show "…" after picking.
            valueLabel={sp.get("name") || undefined}
            onChange={(v, o) =>
              setSp(v ? { lead: v, ...(o?.label ? { name: o.label } : {}) } : {})
            }
            clearable
          />
        </div>
      </PageHead>
      {!lead ? (
        <Empty>Pick a customer to see matching plots and units.</Empty>
      ) : m.error ? (
        <ErrorBox message={m.error} retry={m.reload} />
      ) : !m.data ? (
        <Spinner />
      ) : (
        <>
          <p className="crmP">
            For{" "}
            <Link to={"/crm/leads/" + lead}>
              <b>{m.data.lead.name}</b>
            </Link>
          </p>
          {m.data.noCriteria && (
            <Empty>
              This customer has no requirement recorded yet. Edit the lead to
              add budget, property type or location.
            </Empty>
          )}
          {m.data.exact.length > 0 && (
            <>
              <h2 className="crmSub" style={{ margin: "6px 0" }}>
                Exact matches ({m.data.exact.length})
              </h2>
              <div className="crmCards">{m.data.exact.map(card)}</div>
            </>
          )}
          {m.data.approximate.length > 0 && (
            <>
              <h2 className="crmSub" style={{ margin: "10px 0 6px" }}>
                Approximate matches ({m.data.approximate.length})
              </h2>
              <div className="crmCards">{m.data.approximate.map(card)}</div>
            </>
          )}
          {!m.data.noCriteria &&
            !m.data.exact.length &&
            !m.data.approximate.length && (
              <Empty>
                No available inventory matches closely. Try widening the budget.
              </Empty>
            )}
          <section className="crmCard" style={{ marginTop: 10 }}>
            <h2>
              Shortlist{" "}
              <button
                className="crmBtn small"
                disabled={!(s.data || []).length}
                onClick={() =>
                  act(async () =>
                    setShare(await post(`/leads/${lead}/shortlist/share`)),
                  )
                }
              >
                <Share2 size={12} /> Share with customer
              </button>
            </h2>
            {(s.data || []).length === 0 ? (
              <Empty>Nothing shortlisted yet.</Empty>
            ) : (
              <ul className="crmList">
                {(s.data || []).map((x) => (
                  <li key={x.id}>
                    <div>
                      <b>{x.title}</b>
                      <small>
                        {x.project} · {inr(x.price)}
                        {x.shared_at ? " · shared" : ""}
                      </small>
                    </div>
                    <span className="crmRow">
                      <Badge status={x.status} />
                      <button
                        className="crmGhost"
                        aria-label="Remove"
                        onClick={() => act(() => del("/shortlist/" + x.id))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {share && (
        <div
          className="crmModalBack"
          onMouseDown={(e) => e.target === e.currentTarget && setShare(null)}
        >
          <div className="crmModal" role="dialog" aria-label="Share">
            <header>
              <h3>Share shortlist</h3>
              <button className="crmGhost" onClick={() => setShare(null)}>
                ✕
              </button>
            </header>
            <textarea
              readOnly
              rows={6}
              value={share.text}
              onFocus={(e) => e.target.select()}
            />
            <div className="crmRow" style={{ marginTop: 8 }}>
              {share.whatsapp && (
                <a
                  className="crmBtn"
                  target="_blank"
                  rel="noopener"
                  href={share.whatsapp}
                >
                  WhatsApp
                </a>
              )}
              {share.email && (
                <a className="crmBtn ghost" href={share.email}>
                  Email
                </a>
              )}
              <button
                className="crmBtn ghost"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(share.text)
                    .then(() => toast("Copied"))
                }
              >
                Copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
