// Home-page sections inspired by a modern real-estate landing-page reel, built in this
// site's own theme: a floating search panel, an "about" bento with live counters,
// a "why start with a tour" block and a giant call-to-action. The search drives the
// real /properties filters; every number comes from the project data.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { animate, useInView } from "framer-motion";
import { ArrowUpRight, Building2, Home, MapPinned, Trees } from "lucide-react";
import { projects, city } from "./inventory";
import { plots } from "./plots/data";
import { community } from "./sunset/community";
import { levels, towers, units } from "./tour/data";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function Count({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  useEffect(() => {
    if (!seen || !ref.current || reduced()) return;
    const node = ref.current;
    const c = animate(0, to, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => (node.textContent = Math.round(v).toLocaleString("en-IN")) });
    return () => c.stop();
  }, [seen, to]);
  return <span ref={ref}>{to.toLocaleString("en-IN")}</span>;
}

/** "Helping you find a home…" with an overlapping accent card and live counters. */
export function AboutBento() {
  const apartments = towers.length * levels.length * units.length;
  const stats: [number, string, string][] = [
    [plots.length, "Residential plots", "/tour/plots"],
    [community.length, "Independent villas", "/tour/sunset-community"],
    [apartments, "Apartment homes", "/tour/horizon"],
    [towers.length, "Towers", "/tour/horizon"],
  ];
  return (
    <section className="pad rlAbout" aria-labelledby="rlAboutTitle">
      <h2 id="rlAboutTitle">
        Helping you <strong>find a home</strong>
        <br />
        <span>that elevates your life</span>
      </h2>
      <div className="rlBento">
        <div className="rlBadge">
          <b>
            <Count to={projects.length} />
          </b>
          <span>developments in {city}</span>
        </div>
        <figure className="rlPhoto">
          <img src="./facade.webp" srcSet="./facade-sm.webp 820w, ./facade.webp 1536w" sizes="(max-width:960px) 90vw, 34vw" alt="The Horizon facade at dusk" loading="lazy" />
          <Link className="rlAccent" to="/properties">
            <small>Concept homes</small>
            <p>
              Made <strong>remarkably simple.</strong>
            </p>
            <i aria-hidden="true">
              <ArrowUpRight size={16} />
            </i>
          </Link>
        </figure>
        <div className="rlNote left">
          <h3>Matches that fit</h3>
          <p>Filter by home type and development, then walk the exact plot or apartment in 360° before you plan a visit.</p>
        </div>
        <div className="rlNote right">
          <h3>Guidance at every step</h3>
          <p>From first search to site visit, our team keeps it simple.</p>
        </div>
      </div>
      <ul className="rlStats">
        {stats.map(([n, label, to]) => (
          <li key={label}>
            <b>
              <Count to={n} />
            </b>
            <Link to={to}>
              {label} <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="rlFoot">Concept figures from the current project plans · availability is unconfirmed.</p>
    </section>
  );
}

/** Three dark cards on a gold block – real reasons, no invented reviews. */
export function WhyTour() {
  const cards = [
    { icon: Building2, title: "Walk every room before you visit.", body: "Room-by-room 360° apartment tours with a live floor plan that follows you.", to: "/tour/horizon/B/13/2", cta: "Open the apartment tour" },
    { icon: MapPinned, title: "Stand on your exact plot.", body: `All ${plots.length} plots have their own 360° site view, matched to the master plan.`, to: "/tour/plots", cta: "Open the plot map" },
    { icon: Trees, title: "See the whole community first.", body: "Follow the drive of The Sunset Home and step into any of the ten villas.", to: "/tour/sunset-community", cta: "Open the villa tour" },
  ];
  return (
    <section className="pad rlWhy" aria-labelledby="rlWhyTitle">
      <div className="rlWhyHead">
        <h2 id="rlWhyTitle">
          Why families <strong>start with a tour</strong>
        </h2>
        <p>See the home, the plot and the neighbourhood from your screen, then book a visit only for the ones you love.</p>
      </div>
      <div className="rlWhyGrid">
        {cards.map(({ icon: I, title, body, to, cta }) => (
          <article key={title}>
            <span className="rlQuote" aria-hidden="true">
              <I size={26} />
            </span>
            <h3>{title}</h3>
            <p>{body}</p>
            <Link to={to}>
              {cta} <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

/** Giant typographic call to action. */
export function BigCta() {
  return (
    <section className="pad rlBig" aria-labelledby="rlBigTitle">
      <h2 id="rlBigTitle">
        <span>Find your</span>
        <strong>next home</strong>
      </h2>
      <div className="rlBigRow">
        <p>Explore our handpicked developments, compare homes and plots, and tour them from anywhere.</p>
        <Link className="rlPill" to="/properties">
          Browse properties
          <i aria-hidden="true">
            <ArrowUpRight size={20} />
          </i>
        </Link>
        <Link className="rlGhost" to="/contact">
          <Home size={16} aria-hidden="true" /> Talk to our team
        </Link>
      </div>
    </section>
  );
}

const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
/** Home-loan EMI calculator with live results and a principal / interest split. */
export function EmiCalculator() {
  const [price, setPrice] = useState(6500000);
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(8.5);
  const [years, setYears] = useState(20);
  const loan = price * (1 - down / 100);
  const r = rate / 1200,
    n = years * 12;
  const emi = r === 0 ? loan / n : (loan * r * (1 + r) ** n) / ((1 + r) ** n - 1);
  const total = emi * n,
    interest = total - loan;
  const share = Math.round((loan / total) * 100);
  const rows: [string, number, number, number, string, (v: number) => void, (v: number) => string][] = [
    ["Property price", price, 1000000, 30000000, "100000", setPrice, inr],
    ["Down payment", down, 5, 80, "1", setDown, (v) => v + "%"],
    ["Interest rate", rate, 6, 14, "0.1", setRate, (v) => v.toFixed(1) + "%"],
    ["Loan tenure", years, 5, 30, "1", setYears, (v) => v + " yrs"],
  ];
  return (
    <section className="pad emi" aria-labelledby="emiTitle">
      <div className="emiHead">
        <p className="eyebrow">Plan your purchase</p>
        <h2 id="emiTitle">Home loan EMI calculator</h2>
      </div>
      <div className="emiBox">
        <div className="emiIn">
          {rows.map(([label, v, min, max, step, set, fmt]) => (
            <label key={label}>
              <span>
                {label}
                <b>{fmt(v)}</b>
              </span>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={v}
                onChange={(e) => set(Number(e.target.value))}
                style={{ ["--fill" as string]: ((v - min) / (max - min)) * 100 + "%" }}
              />
            </label>
          ))}
        </div>
        <div className="emiOut" aria-live="polite">
          <small>Monthly EMI</small>
          <strong>{inr(emi)}</strong>
          <div className="emiBar" aria-hidden="true">
            <i style={{ width: share + "%" }} />
          </div>
          <dl>
            <div>
              <dt>Loan amount</dt>
              <dd>{inr(loan)}</dd>
            </div>
            <div>
              <dt>Total interest</dt>
              <dd>{inr(interest)}</dd>
            </div>
            <div>
              <dt>Total payable</dt>
              <dd>{inr(total)}</dd>
            </div>
          </dl>
          <Link className="rlPill" to="/contact">
            Talk to our team
            <i aria-hidden="true">
              <ArrowUpRight size={20} />
            </i>
          </Link>
        </div>
      </div>
    </section>
  );
}
