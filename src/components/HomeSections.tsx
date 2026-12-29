// Home-page sections in the site theme: the "why start with a tour" block, the giant call to action
// and the plots showcase. Every number comes from the project data.
import { Link } from "react-router-dom";
import { ArrowUpRight, Building2, Home, MapPinned, Trees } from "lucide-react";
import { plots } from "../plots/data";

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

/** Home: The Meadows plots – three photos and one short line. */
export function PlotsShowcase() {
  const shots = [
    ["meadows", "Tree-lined avenue"],
    ["plots-aerial", "Aerial view"],
    ["plots-plan", "Master plan"],
  ];
  return (
    <section className="pad plotsShow" aria-labelledby="plotsShowTitle">
      <div className="plotsShowHead">
        <h2 id="plotsShowTitle">
          Land, <em>planned plot by plot.</em>
        </h2>
        <p>32 plots in four blocks, each with road access and greenery.</p>
      </div>
      <div className="plotsShowGrid">
        {shots.map(([id, label]) => (
          <figure key={id}>
            <img src={"./" + id + ".webp"} alt={"The Meadows " + label.toLowerCase()} loading="lazy" decoding="async" />
            <figcaption>{label}</figcaption>
          </figure>
        ))}
      </div>
      <Link className="btn plotsShowBtn" to="/properties/meadows">
        Explore The Meadows <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
