// Shared by the answer service, history reader and React widget.
export const catalogue = {
  meadows: {
    name: "The Meadows",
    type: "Residential plots",
    page: "/projects/plots",
    tour: "/tour/plots",
    image: "/meadows-card.webp",
    backup: "/meadows-sm.webp",
  },
  horizon: {
    name: "The Horizon",
    type: "High-rise apartments",
    page: "/projects/horizon",
    tour: "/tour/horizon",
    image: "/sky-card.webp",
    backup: "/sky-sm.webp",
  },
  indohouse: {
    name: "IndoHouse",
    type: "Independent villas",
    page: "/projects/indohouse",
    tour: "/tour/sunset-community",
    image: "/sunset-villa-01.webp",
    backup: "/sunset-arrival-road.webp",
  },
};
export function projectKey(name = "") {
  const s = String(name).trim().toLowerCase();
  return (
    Object.keys(catalogue).find(
      (k) => s === k || s === catalogue[k].name.toLowerCase(),
    ) || (s === "the sunset home" ? "indohouse" : undefined)
  );
}
export function destination(to) {
  if (typeof to !== "string") return "";
  const path =
    to.trim().replace(/^#/, "").replace(/\/$/, "") || (to === "/" ? "/" : "");
  if (path === "/location") return catalogue.meadows.tour;
  if (path === "/projects/meadows") return catalogue.meadows.page;
  if (path === "/tour/indohouse") return catalogue.indohouse.tour;
  const oldPlot = path.match(/^\/tour\/plots\/([A-D])\/0?([1-8])$/i);
  if (oldPlot) return `/tour/plots/${oldPlot[1].toUpperCase()}/10${oldPlot[2]}`;
  const oldPage = path.match(/^\/properties\/plot-([a-d])-?10([1-8])$/i);
  if (oldPage)
    return `/properties/plot-${oldPage[1].toLowerCase()}-0${oldPage[2]}`;
  if (
    /^\/(?:about|contact|gallery|legacy|privacy|projects(?:\/(?:plots|horizon|indohouse))?|properties(?:\/(?:meadows|sunset-home|terrace-home|plot-[a-d]-0[1-8]))?)?$/.test(
      path,
    ) ||
    /^\/tour\/plots(?:\/[A-D](?:\/10[1-8])?)?$/.test(path) ||
    /^\/tour\/horizon(?:\/[A-C](?:\/(?:[1-9]|1[0-3])(?:\/[1-4])?)?)?$/.test(
      path,
    ) ||
    /^\/tour\/sunset-community(?:\/(?:[1-9]|10))?$/.test(path)
  )
    return path;
  return "";
}
export function imagePath(value) {
  if (typeof value !== "string") return "";
  const path = value
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.?\/*(?:public\/)?/, "/");
  if (/^\/(?:uploads\/)?[\w.-]+\.(?:png|jpe?g|avif|webp|gif)$/i.test(path))
    return path;
  if (/^https:\/\/[^/\s]+\/\S+$/i.test(value)) return value;
  return "";
}
export function projectOption(key, meta = {}) {
  const item = catalogue[key];
  const label = item?.name || meta.name;
  const images = [
    ...(Array.isArray(meta.images) ? meta.images : []),
    meta.layout_image,
  ]
    .map(imagePath)
    .filter(Boolean);
  return {
    label,
    query: `Tell me about ${label}`,
    subtitle: meta.type || item?.type || "Project",
    image: images[0] || item?.image,
    fallback: images[1] || item?.image,
    project: key,
  };
}
export const projectOptions = Object.keys(catalogue).map((k) =>
  projectOption(k),
);

// Page context supplies a starting point only. A typed request takes precedence.
export function pageGuide(route) {
  const path = destination(route);
  const item = (label, query = label) => ({ label, query });
  const contact = item("Contact", "Contact AG Builders");
  const projects = item("Projects", "Explore our projects");
  const gallery = item("Gallery", "Explore our gallery");
  const info = item("About", "About AG Builders");
  const legacy = item("Legacy", "Our legacy");
  const guide = (title, items, context = {}, welcome = items) => ({
    title,
    items,
    context,
    welcome,
  });
  const plots = path.match(/^\/tour\/plots(?:\/([A-D])(?:\/(10[1-8]))?)?$/);
  const slug = path.match(/^\/properties\/plot-([a-d])-0([1-8])$/);
  if (
    plots ||
    slug ||
    ["/projects/plots", "/properties/meadows"].includes(path)
  ) {
    const block = plots?.[1] || slug?.[1].toUpperCase();
    const plot = slug
      ? block + "10" + slug[2]
      : plots?.[2]
        ? block + plots[2]
        : undefined;
    const pick = plot
      ? item(plot, "Plot " + plot)
      : block
        ? item("Block " + block, "Show Block " + block + " plots")
        : item("Blocks", "The Meadows");
    return guide(
      "Explore " + (plot || (block ? "Block " + block : "The Meadows")),
      [
        pick,
        plot
          ? item("Block " + block, "Block " + block)
          : item("Site plan", "The Meadows master plan"),
        item("Photos", "The Meadows photos"),
      ],
      { project: "meadows", block, plot },
    );
  }
  const flat = path.match(
    /^\/tour\/horizon(?:\/([ABC])(?:\/(\d+)(?:\/([1-4]))?)?)?$/,
  );
  if (
    flat ||
    ["/projects/horizon", "/properties/terrace-home"].includes(path)
  ) {
    const tower = flat?.[1],
      floor = Number(flat?.[2]) || undefined,
      pos = Number(flat?.[3]);
    const apartmentId = pos ? tower + "–" + floor + "0" + pos : undefined;
    const current = apartmentId
      ? item(apartmentId, "Apartment " + apartmentId)
      : floor
        ? item("Floor " + floor, "Floor " + floor + " in Tower " + tower)
        : tower
          ? item("Tower " + tower, "Show floors in Tower " + tower)
          : item("Towers", "The Horizon");
    const layouts = apartmentId
      ? item("Rooms", "Room dimensions for apartment " + apartmentId)
      : item("Plans", "Floor plans");
    return guide(
      "Explore " + (apartmentId || (tower ? "Tower " + tower : "The Horizon")),
      [current, layouts, item("Photos", "The Horizon photos")],
      {
        project: "horizon",
        tower,
        floor,
        apartmentId,
        apartment: pos ? (pos % 2 ? "2BHK" : "3BHK") : undefined,
      },
    );
  }
  if (
    path.startsWith("/tour/sunset-community") ||
    ["/projects/indohouse", "/properties/sunset-home"].includes(path)
  ) {
    const house = Number(path.split("/")[3]) || undefined;
    return guide(
      "Explore IndoHouse",
      [
        house
          ? item("House " + house, "IndoHouse villa " + house)
          : item("Villas", "All IndoHouse villas"),
        item("Duplex", "Duplex villas"),
        item("Photos", "IndoHouse photos"),
      ],
      { project: "indohouse", house },
    );
  }
  if (path === "/gallery")
    return guide("Which photos would you like to see?", [
      item("Meadows", "The Meadows photos"),
      item("Horizon", "The Horizon photos"),
      item("IndoHouse", "IndoHouse photos"),
    ]);
  if (path === "/about" || path === "/legacy")
    return guide("Discover AG Builders", [
      path === "/about" ? legacy : info,
      projects,
      gallery,
    ]);
  if (path === "/contact" || path === "/privacy")
    return guide("How can we help?", [
      contact,
      item("Site visit", "Schedule a site visit"),
      projects,
    ]);
  if (path === "/properties" || path === "/projects")
    return guide(
      "Which property interests you?",
      [item("Plots"), item("Flats"), item("Villas")],
      {},
      projectOptions,
    );
  return guide(
    "Which project would you like to explore?",
    [projects, gallery, contact],
    {},
    projectOptions,
  );
}
