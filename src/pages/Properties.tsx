import { PlotImage } from "../plots/Plate";
import Skyline from "../components/Skyline";
import { Launch } from "../tour/Launch";
import { geo } from "../plots/geo";
import { useRef, useState, useLayoutEffect } from "react";
import {
  Link as RouterLink,
  useSearchParams,
  useLocation,
  useParams,
} from "react-router-dom";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  LayoutGrid,
  List,
  SlidersHorizontal,
  Search,
  X,
  MapPin,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Check,
  Images,
  Heart,
} from "lucide-react";
import {
  homes,
  catalogue,
  contact,
  propertyPictures as pictures,
  type Property,
} from "../data/inventory";
import { useShortlist } from "../data/shortlist";
import { Dropdown } from "../components/Dropdown";
import "../styles/properties.css";
const motion = () => !matchMedia("(prefers-reduced-motion:reduce)").matches;
function Link(props: React.ComponentProps<typeof RouterLink>) {
  return <RouterLink viewTransition={motion()} {...props} />;
}
function enquire(h: Property, action = "Enquire Now") {
  return (
    "/contact?" +
    new URLSearchParams({
      property: h.slug,
      action,
      name: h.parent?.name || "",
    })
  );
}
function Picture({
  id,
  large = false,
  plot,
}: {
  id: string;
  large?: boolean;
  plot?: Property["plot"];
}) {
  if (id.startsWith("plots-"))
    return <PlotImage plan={id === "plots-plan"} plot={plot} />;
  return (
    <img
      alt={
        pictures.find((a) => a[0] === id)?.[1] ||
        "Dining nook overlooking the courtyard"
      }
      className={id}
      src={"./" + id + ".webp"}
      srcSet={
        id.startsWith("sunset-")
          ? undefined
          : (id === "tower" ? "" : "./" + id + "-card.webp 600w, ") +
            "./" +
            id +
            "-sm.webp 820w, ./" +
            id +
            ".webp 1536w"
      }
      sizes={
        large
          ? "(max-width:760px) 100vw, 62vw"
          : "(max-width:600px) 94vw, (max-width:960px) 46vw, 31vw"
      }
      loading={large ? "eager" : "lazy"}
    />
  );
}
function SaveButton({ h, label = false }: { h: Property; label?: boolean }) {
  const { has, toggle } = useShortlist(),
    on = has(h.slug);
  return (
    <button
      type="button"
      className={"saveBtn" + (label ? " withLabel" : "")}
      aria-pressed={on}
      aria-label={
        (on ? "Remove " : "Save ") +
        h.name +
        (on ? " from" : " to") +
        " shortlist"
      }
      onClick={() => toggle(h.slug)}
    >
      <Heart size={18} fill={on ? "currentColor" : "none"} />
      {label && <span>{on ? "Saved" : "Save"}</span>}
    </button>
  );
}
function Card({ h }: { h: Property }) {
  const loc = useLocation(),
    to = "/properties/" + h.slug,
    state = { listing: loc.pathname === "/properties" ? loc.search : "" };
  return (
    <article
      className={h.slug === "meadows" ? "homeCard meadowCard" : "homeCard"}
    >
      <div className="tourPhoto">
        <Link
          className="cardImage"
          to={to}
          state={state}
          aria-label={"View " + h.name}
          style={{ viewTransitionName: "unit-" + h.slug }}
        >
          <Picture id={h.photos[0]} plot={h.plot} />
        </Link>
        {(h.project === "horizon" ||
          h.project === "plots" ||
          h.project === "indohouse") && (
          <div className="cardTours">
            {h.project !== "plots" && (
              <Launch project={h.project} mode="virtual" className="cardTour" />
            )}
            <Launch
              project={h.project}
              plotPath={h.plot?.path}
              mode={h.project === "plots" ? "plot" : "photo"}
              className={
                h.project === "plots" ? "cardTour" : "cardTour cardTourPhoto"
              }
            />
          </div>
        )}
        <a
          className="saveBtn mapBtn"
          href={
            h.map ||
            (h.project === "plots"
              ? "https://www.google.com/maps/search/?api=1&query=" +
                geo.center.lat +
                "," +
                geo.center.lng
              : "") ||
            "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent(
                (h.parent?.name || h.name) + ", " + (h.location || ""),
              )
          }
          target="_blank"
          rel="noopener noreferrer"
          aria-label={"View " + h.name + " on map"}
          title="View on map"
        >
          <MapPin size={18} />
        </a>
        <SaveButton h={h} />
      </div>
      <div className="cardCopy">
        <div className="cardMeta">
          {h.slug === "meadows"
            ? "4 blocks / 32 plots"
            : h.parent?.name || h.type}
          {h.status && <span>{h.status}</span>}
        </div>
        <h3>
          <Link to={to} state={state}>
            {h.name}
          </Link>
        </h3>
        <div className="location">
          <MapPin size={15} />
          {h.location}
        </div>
        <p>
          {[
            h.configuration,
            h.type,
            h.area && h.area.toLocaleString("en-IN") + " sq. ft.",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="cardLinks">
          <Link to={to} state={state}>
            View Details <ArrowUpRight size={17} />
          </Link>
          <Link to={enquire(h)}>Enquire Now</Link>
        </div>
      </div>
    </article>
  );
}
export function Collection({
  project,
  current,
}: {
  project?: string;
  current?: Property;
}) {
  function score(h: Property) {
    return (
      Number((h.project && h.project === current?.project) || false) * 4 +
      Number(h.type === current?.type) +
      Number(h.location === current?.location) +
      Number(!!h.configuration && h.configuration === current?.configuration)
    );
  }
  const items = catalogue.filter((h) =>
    current
      ? h !== current && score(h) > 0
      : project
        ? h.project === project
        : h.featured,
  );
  if (current) items.sort((a, b) => score(b) - score(a));
  if (!items.length) return null;
  return (
    <section className="collection">
      <div className="between">
        <h2>
          {current
            ? "Related properties"
            : project
              ? "Properties in this project"
              : "Featured properties"}
        </h2>
        <Link className="textlink" to="/properties">
          View All Properties <ArrowUpRight size={17} />
        </Link>
      </div>
      <div className="homeGrid">
        {items.slice(0, 3).map((h) => (
          <Card key={h.slug} h={h} />
        ))}
      </div>
    </section>
  );
}
const fields = {
  type: "Property type",
  location: "Location",
  configuration: "Configuration",
  status: "Construction status",
  availability: "Availability",
  project: "Project",
};
type Field = keyof typeof fields;
const keys = Object.keys(fields) as Field[];
function value(h: Property, k: Field) {
  return k === "project" ? h.parent?.name : h[k];
}
// Home-page strip of the visitor's saved properties. Renders nothing until they save one.
export function SavedStrip() {
  const { saved } = useShortlist(),
    items = homes.filter((h) => saved.includes(h.slug));
  if (!items.length) return null;
  return (
    <section className="pad savedStrip" aria-label="Your saved properties">
      <div className="between">
        <h2>Your saved properties</h2>
        <Link className="textlink" to="/properties?saved=1">
          View all {items.length} <ArrowUpRight size={16} />
        </Link>
      </div>
      <div className="homeGrid">
        {items.slice(0, 3).map((h) => (
          <Card key={h.slug} h={h} />
        ))}
      </div>
    </section>
  );
}
export function Properties() {
  const [params, set] = useSearchParams(),
    dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState(params.get("q") || ""),
    type = params.get("type"),
    list = params.get("view") === "list";
  const pending = useRef<string | null>(null);
  const { saved } = useShortlist(),
    onlySaved = params.get("saved") === "1";
  useLayoutEffect(() => {
    const q = params.get("q") || "";
    if (pending.current === null || pending.current === q) {
      pending.current = null;
      setQuery(q);
    }
  }, [params]);
  const options = (k: Field) => [
    ...new Set(
      catalogue
        .filter((h) => k === "type" || !type || h.type === type)
        .map((h) => value(h, k))
        .filter((v): v is string => !!v),
    ),
  ];
  const active = keys.filter((k) => params.get(k));
  function update(k: string, v: string) {
    if (k === "q") {
      pending.current = v;
      setQuery(v);
    }
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k === "type")
      keys
        .filter((key) => key !== "type")
        .forEach((key) => {
          if (
            v &&
            !catalogue.some(
              (h) => h.type === v && value(h, key) === params.get(key),
            )
          )
            next.delete(key);
        });
    set(next, {
      replace: true,
      preventScrollReset: true,
      viewTransition: k !== "q" && motion() && !dialog.current?.open,
    });
  }
  function clear() {
    pending.current = null;
    setQuery("");
    const next = new URLSearchParams(params);
    [...keys, "q", "saved"].forEach((k) => next.delete(k));
    set(next, { replace: true, preventScrollReset: true });
  }
  const results = (onlySaved ? homes : catalogue).filter(
    (h) =>
      (!onlySaved || saved.includes(h.slug)) &&
      active.every((k) => value(h, k) === params.get(k)) &&
      [
        h.name,
        h.location,
        h.parent?.name,
        h.type,
        h.slug === "meadows"
          ? homes.map((item) => item.plot?.code).join(" ")
          : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  if (params.get("sort") === "name")
    results.sort((a, b) => a.name.localeCompare(b.name));
  if (params.get("sort") === "project")
    results.sort((a, b) =>
      (a.parent?.name || "").localeCompare(b.parent?.name || ""),
    );
  const controls = keys
    .filter((k) => options(k).length)
    .map((k) => (
      <div className="field" key={k}>
        <span className="fieldLabel">{fields[k]}</span>
        <Dropdown
          label={fields[k]}
          name={k}
          value={params.get(k) || ""}
          onChange={(v) => update(k, v)}
          options={[
            {
              value: "",
              label:
                "All " +
                (k === "status"
                  ? "stages"
                  : k === "availability"
                    ? "options"
                    : k === "type"
                      ? "properties"
                      : fields[k].toLowerCase() + "s"),
            },
            ...options(k).map((o) => ({ value: o, label: o })),
          ]}
        />
      </div>
    ));
  const count =
    results.length + " " + (results.length === 1 ? "property" : "properties");
  return (
    <section className="catalog">
      <div className="catalogLead">
        <Skyline />
        <div>
          <h1>
            Explore our <em>properties</em>
          </h1>
          <p>
            Concept homes and plots in Visakhapatnam. Availability is
            unconfirmed.
          </p>
        </div>
      </div>
      <div className="filters">
        <label className="lookup">
          Search
          <div>
            <Search size={17} />
            <input
              type="search"
              placeholder="Name or locality"
              value={query}
              onChange={(e) => update("q", e.target.value)}
            />
          </div>
        </label>
        <div className="desktopFilters">{controls}</div>
        <button
          className="filterToggle"
          onClick={() => dialog.current?.showModal()}
        >
          <SlidersHorizontal size={18} /> Filters {active.length || ""}
        </button>
      </div>
      <dialog
        ref={dialog}
        className="filterSheet"
        aria-label="Property filters"
      >
        <div className="between">
          <h3>Filters</h3>
          <button
            aria-label="Close filters"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {controls}
        <div className="between">
          <button onClick={clear}>Clear all</button>
          <button className="btn" onClick={() => dialog.current?.close()}>
            Show {count}
          </button>
        </div>
      </dialog>
      {(!!active.length || query) && (
        <div className="chips">
          {[...active, ...(query ? ["q"] : [])].map((k) => (
            <button key={k} onClick={() => update(k, "")}>
              {params.get(k)} <X size={14} />
            </button>
          ))}
          <button onClick={clear}>Clear all</button>
        </div>
      )}
      <div className="tools">
        <strong aria-live="polite">{count}</strong>
        <Dropdown
          className="sortDd"
          label="Sort properties"
          value={params.get("sort") || ""}
          onChange={(v) => update("sort", v)}
          options={[
            { value: "", label: "Featured" },
            { value: "name", label: "Name A–Z" },
            { value: "project", label: "Project A–Z" },
          ]}
        />
        <button
          className="savedToggle"
          aria-pressed={onlySaved}
          onClick={() => update("saved", onlySaved ? "" : "1")}
        >
          <Heart size={16} fill={onlySaved ? "currentColor" : "none"} />
          Saved {saved.length || ""}
        </button>
        <button
          aria-label="Grid view"
          aria-pressed={!list}
          onClick={() => update("view", "")}
        >
          <LayoutGrid size={18} />
        </button>
        <button
          aria-label="List view"
          aria-pressed={list}
          onClick={() => update("view", "list")}
        >
          <List size={18} />
        </button>
      </div>
      {results.length ? (
        <div className={"homeGrid " + (list ? "asList" : "")}>
          {results.map((h) => (
            <Card key={h.slug} h={h} />
          ))}
        </div>
      ) : (
        <p>
          {onlySaved && !saved.length
            ? "You have not saved any properties yet. Use the heart on a property to add it here."
            : "No matching properties. Try another name or clear your filters."}
        </p>
      )}
    </section>
  );
}
function Album({ h }: { h: Property }) {
  const [i, choose] = useState(0),
    [zoom, toggle] = useState(false),
    modal = useRef<HTMLDialogElement>(null),
    start = useRef([0, 0]);
  const photos = h.photos.map((id) => ({
    src: "./" + id + ".webp",
    label:
      pictures.find((a) => a[0] === id)?.[1] ||
      "Dining nook overlooking the courtyard",
  }));
  const images = photos.concat(h.plans || []);
  function step(n: number) {
    toggle(false);
    const length = modal.current?.open ? images.length : photos.length;
    choose((v) => (v + n + length) % length);
  }
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = [e.touches[0].clientX, e.touches[0].clientY];
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = e.changedTouches[0],
        x = start.current[0] - t.clientX;
      if (
        !zoom &&
        Math.abs(x) > 45 &&
        Math.abs(x) > Math.abs(start.current[1] - t.clientY)
      )
        step(x > 0 ? 1 : -1);
    },
  };
  function open(index: number) {
    choose(index);
    modal.current?.showModal();
  }
  const visible = i % photos.length;
  const thumbnails = [
    h.photos[visible],
    ...h.photos.filter((_, j) => j !== visible),
  ].slice(0, 3);
  const arrows = (length: number) => (
    <>
      <button aria-label="Previous photo" onClick={() => step(-1)}>
        <ArrowLeft size={20} />
      </button>
      <span>
        {i + 1} / {length}
      </span>
      <button aria-label="Next photo" onClick={() => step(1)}>
        <ArrowRight size={20} />
      </button>
    </>
  );
  return (
    <>
      <div className="album" {...swipe}>
        {thumbnails.map((id, j) => (
          <button
            key={id}
            style={!j ? { viewTransitionName: "unit-" + h.slug } : undefined}
            onClick={() => open(h.photos.indexOf(id))}
          >
            <Picture
              key={j ? id : visible}
              id={j ? id : h.photos[visible]}
              plot={h.plot}
              large={!j}
            />
          </button>
        ))}
        <button className="allPhotos" onClick={() => open(visible)}>
          <Images size={17} /> View all photos
        </button>
      </div>
      <div className="pagination">{arrows(photos.length)}</div>
      {!!h.plans?.length && (
        <div className="row">
          {h.plans.map((plan, j) => (
            <button
              key={plan.src}
              className="textlink"
              onClick={() => open(photos.length + j)}
            >
              {plan.label}
              <Maximize2 size={16} />
            </button>
          ))}
        </div>
      )}
      <dialog
        ref={modal}
        aria-label="Property gallery"
        className="albumViewer"
        onClose={() => {
          toggle(false);
          choose(visible);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        <div className="between">
          <button
            aria-label="Toggle zoom"
            aria-pressed={zoom}
            onClick={() => toggle(!zoom)}
          >
            {zoom ? <ZoomOut /> : <ZoomIn />}
          </button>
          <button
            aria-label="Close photos"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
        </div>
        <div key={i} className={"enlarge " + (zoom ? "zoom" : "")} {...swipe}>
          {h.photos[i]?.startsWith("plots-") ? (
            <PlotImage full plot={h.plot} plan={h.photos[i] === "plots-plan"} />
          ) : (
            <img loading="lazy" src={images[i].src} alt={images[i].label} />
          )}
        </div>
        <div className="row">{arrows(images.length)}</div>
      </dialog>
    </>
  );
}
export function PropertyDetail({ missing }: { missing: React.ReactNode }) {
  const { propertySlug } = useParams(),
    loc = useLocation(),
    h = homes.find((p) => p.slug === propertySlug);
  const [more, expand] = useState(false);
  if (!h) return missing;
  const facts = Object.entries({
    "Property type": h.type,
    Configuration: h.configuration,
    Area: h.area && h.area.toLocaleString("en-IN") + " sq. ft.",
    Status: h.status,
    Availability: h.availability,
    ...h.specs,
  }).filter(([, v]) => !!v);
  return (
    <>
      <section className="unit">
        <Link className="back" to={"/properties" + (loc.state?.listing || "")}>
          <ArrowLeft size={16} /> Properties
        </Link>
        <Album h={h} />
        <div className="unitOverview">
          <div>
            <h1>{h.name}</h1>
            <SaveButton h={h} label />
            <div className="row">
              {h.parent && (
                <Link className="textlink" to={"/projects/" + h.project}>
                  {h.parent.name}
                  <ArrowUpRight size={16} />
                </Link>
              )}
              <span className="location">
                <MapPin size={16} />
                {h.location}
              </span>
            </div>
            <p>{h.description}</p>
            {h.status === "Concept" && (
              <p className="notice">
                Illustrative concept. Unit details and availability are
                unconfirmed.
              </p>
            )}
          </div>
          <div>
            {(h.project === "horizon" ||
              h.project === "plots" ||
              h.project === "indohouse") && (
              <div className="detailTours">
                {h.project !== "plots" && (
                  <Launch
                    project={h.project}
                    mode="virtual"
                    className="detailTour"
                  />
                )}
                <Launch
                  project={h.project}
                  plotPath={h.plot?.path}
                  mode={h.project === "plots" ? "plot" : "photo"}
                  className="detailTour"
                />
              </div>
            )}
            <div className="unitActions">
              <Link className="btn" to={enquire(h, "Schedule a Visit")}>
                Schedule a Visit <ArrowUpRight size={17} />
              </Link>
              <Link className="textlink" to={enquire(h)}>
                Enquire Now
              </Link>
            </div>
            <dl>
              {facts.map(([label, v]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="row">
              {contact.whatsapp && (
                <a
                  href={
                    "https://wa.me/" +
                    contact.whatsapp +
                    "?text=" +
                    encodeURIComponent(
                      "Enquiry about " + h.name + " " + (h.parent?.name || ""),
                    )
                  }
                >
                  WhatsApp
                </a>
              )}
              {h.brochure && (
                <Link to={enquire(h, "Request Brochure")}>
                  Request Brochure
                </Link>
              )}
            </div>
          </div>
        </div>
        {!!h.amenities?.length && (
          <>
            <h3>Amenities</h3>
            <div className="row">
              {h.amenities.slice(0, more ? undefined : 6).map((a) => (
                <span key={a}>
                  <Check size={16} /> {a}
                </span>
              ))}
            </div>
            {h.amenities.length > 6 && (
              <button className="textlink" onClick={() => expand(!more)}>
                {more ? "Show fewer" : "View all amenities"}
              </button>
            )}
          </>
        )}
        {h.video && <video controls preload="none" src={h.video} />}
        <div className="row">
          {h.tour && <a href={h.tour}>Virtual tour ↗</a>}
          {h.interactivePlan && (
            <a href={h.interactivePlan}>Interactive plan ↗</a>
          )}
          {h.map && <a href={h.map}>Get Directions ↗</a>}
        </div>
        {h.nearby && <p>{h.nearby}</p>}
        {h.embed && (
          <iframe loading="lazy" title="Property location" src={h.embed} />
        )}
      </section>
      <Collection current={h} />
    </>
  );
}
