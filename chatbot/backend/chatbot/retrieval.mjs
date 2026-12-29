// The site catalogue owns routes, the CRM supplies public project details.
// Decide on the selected entity before using any earlier conversation context.
import { query } from "../db.mjs";
import { getKnowledge } from "./knowledge.mjs";
import {
  catalogue,
  destination,
  projectKey,
  projectOption,
  projectOptions,
} from "../../catalog.mjs";
import { horizon, floorNumber, apartmentCode } from "./horizon.mjs";

const blocks = ["A", "B", "C", "D"];
const blockOptions = blocks.map((b) => ({
  label: `Block ${b}`,
  query: `Show Block ${b} plots`,
}));
const plotOption = (p) => ({
  label: p.code,
  query: `Tell me about Plot ${p.code}`,
});
const contact = { label: "Contact sales", to: "/contact", primary: true };
const options = (items) => ({ items });
const projectChoices = options(projectOptions);
const photoTerm = /\b(gallery|photos?|pictures?|images?|pics?)\b/i;
const queryPrice =
  /\b(prices?|pricing|costs?|rates?|budget|lakhs?|crores?|rupees?|inr|amount|how much)\b/i;
const roomTerm =
  /\b(bedroom|bathroom|kitchen|living|dining|balcony|foyer|room|dimension)s?\b/i;
const villaTerm =
  /\b(villas?|indohouse|indo house|sunset|duplex|single[ -]?storey)\b/i;
const fields = (rows) =>
  rows
    .filter(([, v]) => v != null && v !== "")
    .map(([label, value]) => ({ label, value: String(value) }));
function reply(intent, content, details = {}, source = "Project inventory") {
  return {
    intent,
    records: [{ id: intent, title: intent, content, source }],
    sources: [source],
    ...details,
  };
}
export function isCrmQuery(text) {
  return (
    /\b(crm|leads?|follow[ -]?ups?|calls|visits|bookings?|payments?|pipeline|deals?|partners?|commissions?|reports?|invoices?|enquiries|customer data|visitor records)\b/i.test(
      text,
    ) &&
    !/^(?:how (?:can|do) i )?(?:book|schedule|arrange|request) (?:a )?(?:site )?visit[?.!]?$/i.test(
      text.trim(),
    )
  );
}
async function syncedInventory() {
  const known = new Map(),
    features = [];
  try {
    const { rows } = await query(`SELECT metadata FROM chatbot_knowledge_index
      WHERE published AND metadata->>'origin' IN ('database','feature_registry')
      AND category IN ('project','feature') ORDER BY doc_key`);
    for (const { metadata: m } of rows) {
      const clean = (value) =>
        typeof value === "string" &&
        !/skyline|₹|\b(?:prices?|pricing|inr|lakhs?|crores?)\b/i.test(value)
          ? value
          : undefined;
      if (!clean(m.name) || /skyline/i.test(m.code || "")) continue;
      if (m.origin === "feature_registry") {
        if (!clean([m.name, m.description, m.how_to_use].join(" "))) continue;
        features.push(m);
        continue;
      }
      const key = projectKey(m.name) || projectKey(m.code);
      if (key)
        known.set(key, {
          location: clean(m.location),
          amenities: Array.isArray(m.amenities)
            ? m.amenities.filter(clean)
            : [],
        });
    }
  } catch (e) {
    if (e.code !== "42P01")
      console.warn("[chatbot] Public catalogue unavailable", e.code);
  }
  return { known, features };
}
function projectOverview(key, meta = {}, price = false) {
  const site = catalogue[key];
  const { label, image, fallback, subtitle } = projectOption(key, meta);
  const common = fields([
    ["Location", meta.location || (site ? "Visakhapatnam" : null)],
    ["Amenities", meta.amenities?.slice(0, 4).join(", ")],
  ]);
  const info = {
    meadows: {
      text: "Choose a block to compare the plots by size, facing and road access.",
      facts: [
        ["Layout", "4 blocks · 32 plots"],
        ["Area", "2,400–4,550 sq. ft."],
      ],
      tour: "Open plot view",
      items: blockOptions,
    },
    horizon: {
      text: "Choose a tower or compare the two apartment layouts.",
      facts: [
        ["Area", "2BHK · 1,163 sq. ft. | 3BHK · 1,356 sq. ft."],
        ["Towers", "A, B and C"],
        ["Per tower", "13 floors · 4 flats per floor"],
      ],
      tour: "Open apartment tour",
      items: [
        ...["A", "B", "C"].map((t) => ({
          label: `Tower ${t}`,
          query: `Tell me about Tower ${t} in Horizon`,
        })),
        ...[2, 3].map((b) => ({
          label: b + "BHK",
          query: `Tell me about the ${b}BHK apartment in The Horizon`,
        })),
      ],
    },
    indohouse: {
      text: "Explore ten homes at The Sunset Home. Select a layout to see the houses that use it.",
      facts: [
        ["Single-storey area", "1,163–1,356 sq. ft."],
        ["Duplex area", "1,163 sq. ft. per level"],
        ["Single-storey", "6 homes"],
        ["Duplex", "4 homes"],
      ],
      tour: "Open villa tour",
      items: [
        { label: "Single-storey", query: "Show single-storey villas" },
        { label: "Duplex", query: "Show duplex villas" },
        { label: "All houses", query: "All IndoHouse villas" },
      ],
    },
  }[key];
  const text = price
    ? "Only area details are published for " + label + "."
    : info.text;
  return reply(site ? key + "_overview" : "synced_project", text, {
    nextContext: {
      project: key || meta.code?.toLowerCase(),
      projectName: label,
    },
    card: {
      title: label,
      subtitle,
      image,
      fallback,
      project: key,
      description: info ? meta.description : undefined,
      fields: [...fields(info?.facts || []), ...common],
    },
    actions: site
      ? [
          { label: info.tour, to: site.tour, primary: true },
          { label: `Explore ${label}`, to: site.page },
          ...(price ? [contact] : []),
        ]
      : [contact],
    options: info ? options(info.items) : undefined,
  });
}
function plotCode(text) {
  const m = String(text).match(
    /\b([a-d])(?:[–-]?(?:10|0)?|\s+(?:10|0))([1-8])\b/i,
  );
  return m && m[1].toUpperCase() + "10" + m[2];
}
function plotResult(p, price) {
  const area = `${p.area.toLocaleString("en-IN")} sq. ft.`;
  return reply(
    "plot_detail",
    "Plot " +
      p.code +
      " covers " +
      area +
      " in Block " +
      p.block +
      "." +
      (price ? " Only area details are published." : ""),
    {
      nextContext: { project: "meadows", block: p.block, plot: p.code },
      card: {
        title: `Plot ${p.code}`,
        subtitle: `The Meadows · Block ${p.block}`,
        image: "/plots-aerial.webp",
        project: "meadows",
        plot: p.code,
        fields: fields([
          ["Area", `${area} · ${p.sqYd} sq. yd.`],
          ["Marked width", p.width + " ft"],
          ["Facing", p.facing],
          [
            "Road access",
            p.road
              ? p.road + " ft" + (p.proposed ? " (proposed)" : "")
              : "Unconfirmed",
          ],
        ]),
      },
      actions: [
        {
          label: `View ${p.code} in tour`,
          to: `/tour/plots/${p.block}/${p.number}`,
          primary: true,
        },
        { label: "Property details", to: "/properties/" + p.slug },
        ...(price ? [contact] : []),
      ],
      options: options([
        {
          label: `Block ${p.block} plots`,
          query: `Show Block ${p.block} plots`,
        },
        { label: "Other blocks", query: "Tell me about The Meadows" },
      ]),
    },
    "The Meadows plot schedule",
  );
}
function villaResult(q, id) {
  const duplexes = [2, 4, 6, 8];
  const numbers = Array.from({ length: 10 }, (_, i) => i + 1);
  const house = (n) => "House " + String(n).padStart(2, "0");
  const isDuplex = (n) => duplexes.includes(n);
  const type = (n) => (isDuplex(n) ? "Duplex" : "Single-storey");
  const item = (n) => ({
    label: house(n),
    query: `Show IndoHouse villa ${n}`,
    image: `/sunset-villa-${String(n).padStart(2, "0")}.webp`,
    subtitle: type(n),
    project: "indohouse",
  });
  const pick = options(numbers.map(item));
  if (id !== undefined) {
    if (!numbers.includes(id))
      return reply("villa_missing", "Choose a house from 01 to 10.", {
        options: pick,
      });
    return reply(
      "villa_detail",
      `${house(id)} is a ${type(id).toLowerCase()} home in IndoHouse.`,
      {
        nextContext: { project: "indohouse", house: id },
        card: {
          title: house(id),
          subtitle: type(id) + " · IndoHouse",
          project: "indohouse",
          image: item(id).image,
          fields: fields([
            [
              "Area",
              isDuplex(id)
                ? "1,163 sq. ft. per level"
                : id === 10
                  ? "1,356 sq. ft."
                  : "1,163 sq. ft.",
            ],
            ["Facing", id <= 5 ? "South" : "North"],
            [
              "Levels",
              isDuplex(id) ? "Ground and first floor" : "Ground floor",
            ],
          ]),
        },
        actions: [
          {
            label: `Enter ${house(id)}`,
            to: `/tour/sunset-community/${id}`,
            primary: true,
          },
          { label: "Property details", to: "/properties/sunset-home" },
        ],
        options: options([
          { label: "All houses", query: "All IndoHouse villas" },
        ]),
      },
    );
  }
  const filtered = /duplex|single[ -]?storey/i.test(q);
  const choices = filtered
    ? numbers.filter((n) => isDuplex(n) === /duplex/i.test(q))
    : numbers;
  return reply(
    "villa_layout",
    filtered
      ? `Select one of the ${choices.length} ${type(choices[0]).toLowerCase()} homes to open its tour.`
      : "Choose a house to see its entrance and tour.",
    {
      nextContext: { project: "indohouse" },
      options: options(choices.map(item)),
      actions: [
        {
          label: "Community tour",
          to: "/tour/sunset-community",
          primary: true,
        },
      ],
    },
  );
}
function resetSelection(result) {
  // Clear incompatible identifiers on a new selection, including old saved sessions.
  if (result.nextContext)
    result.nextContext = {
      project: null,
      projectName: null,
      apartmentId: null,
      apartment: null,
      tower: null,
      floor: null,
      block: null,
      plot: null,
      house: null,
      facingDirection: null,
      pendingFloor: null,
      ...result.nextContext,
    };
  return result;
}
export async function retrievePublicContext(
  message,
  history = [],
  storedContext = {},
) {
  const ctx = { ...storedContext };
  if (ctx.project && !Object.hasOwn(catalogue, ctx.project)) {
    ctx.project = null;
    ctx.projectName = null;
  }
  if (
    ctx.project === "horizon" &&
    ctx.pendingFloor &&
    /^(?:tower\s*)?[abc]$/i.test(message.trim())
  )
    message =
      "Floor " + ctx.pendingFloor + " in Tower " + message.trim().slice(-1);
  if (
    ctx.project === "meadows" &&
    ctx.block &&
    /^(?:10|0)?[1-8]$/.test(message.trim())
  )
    message = "Plot " + ctx.block + "10" + message.trim().slice(-1);
  if (!("project" in ctx)) {
    for (const msg of history.slice().reverse()) {
      if (msg.role !== "user") continue;
      const code = plotCode(msg.content);
      if (code && !/apartment|flat|tower/i.test(msg.content)) {
        ctx.project = "meadows";
        ctx.plot = code;
        break;
      }
      if (/block|tower|villa|horizon|meadows|projects/i.test(msg.content))
        break;
    }
  }
  return resetSelection(await select(message.trim(), ctx));
}
async function select(q, ctx) {
  const { plots } = getKnowledge();
  const qLower = q.toLowerCase();
  const { known, features } = await syncedInventory();
  const price = queryPrice.test(q);
  // Resolve the message before using a previous selection or a tour's context.
  const reject = (content) =>
    reply("clarify_request", content, { nextContext: { project: null } });
  if (/\bsky\s*line\b/i.test(q))
    return reject("That project isn't listed on the public website.");
  q = q.replace(
    /\b(floor|tower|block|plot|flat)\s*[#:-]?\s*(?=\d+\b)/gi,
    "$1 ",
  );
  q = q.replace(
    /\b(plot|flat|apartment|unit)\s+([a-z])\s+(\d{3,4})\b/gi,
    "$1 $2$3",
  );
  if (/^(?:show\s+)?plots?\s+[a-z]$/i.test(q)) q = "Block " + q.slice(-1);
  const block = q
    .match(/\bblock(?!s\b)\s*[-:]?\s*([a-z]|\d+)\b/i)?.[1]
    .toUpperCase();
  const house = q.match(/\b(?:villa|house)\s*#?\s*(\d+)\b/i);
  const villa = villaTerm.test(q) || !!house;
  const explicitPlot =
    /\b(?:plots?|blocks?|meadows?|land|sites?|satellite|aerial|2d plan)\b/i.test(
      q.replace(/\bsite (?:visit|tour)\b/gi, ""),
    ) || !!block;
  const flat =
    /\b(?:horizons?|terrace home|apartments?|flats?|units?|towers?|floors?|levels?|(?:\d+\s*)?bhk|tower[a-z])\b/i.test(
      q,
    );
  if (Number(explicitPlot) + Number(flat) + Number(villa) > 1) {
    if (/\bmeadows?\b/i.test(q))
      return reject(
        "The Meadows has plots in Blocks A–D. It has no apartment floors or towers. Which block or plot do you mean?",
      );
    if (/\bhorizons?\b/i.test(q))
      return reject(
        "The Horizon has apartment towers A–C. It has no plot blocks. Which tower or flat do you mean?",
      );
    if (villa)
      return reject(
        "These details describe different property types. Please specify one villa, apartment or plot.",
      );
    return reject(
      "Please choose one property type. A block identifies a plot, and a tower identifies a flat.",
    );
  }
  if (block && !blocks.includes(block))
    return reject(
      "The Meadows has Blocks A to D. Please enter one block letter.",
    );
  const project = explicitPlot
    ? "meadows"
    : villa
      ? "indohouse"
      : flat
        ? "horizon"
        : undefined;
  if (project && project !== ctx.project) ctx = {};
  const tower = q
    .match(/\btower(?!s\b)\s*[-:]?\s*([a-z]|\d+)\b/i)?.[1]
    .toUpperCase();
  if (tower && !/^[ABC]$/.test(tower))
    return reject("The Horizon has Towers A, B and C.");
  if (
    /\b(?:ground|basement)\s+floor\b/i.test(q) ||
    (floorNumber(q) != null && (floorNumber(q) < 1 || floorNumber(q) > 13))
  )
    return reject("The Horizon has floors 1 to 13.");
  if (/\b(?![23]\s*bhk)\d+\s*bhk\b/i.test(q))
    return reject("The Horizon has 2BHK and 3BHK layouts.");
  const numeric = q.match(
    /\b(plot|apartment|flat|unit)\s*(?:no\.?\s*|#)?(\d+)\b(?!\s*bhk)/i,
  );
  if (numeric) {
    const n = Number(numeric[2]);
    if (/plot/i.test(numeric[1])) {
      if (!((n >= 1 && n <= 8) || (n >= 101 && n <= 108)))
        return reject("Plot numbers run from 101 to 108 in each block.");
      const b = block || ctx.block;
      const number = n <= 8 ? n + 100 : n;
      if (!b)
        return reply("plot_block", "Which block is Plot " + number + " in?", {
          nextContext: { project: "meadows" },
          options: options(
            blocks.map((b) => ({
              label: "Block " + b,
              query: "Plot " + b + number,
            })),
          ),
        });
      q = q.replace(numeric[0], "Plot " + b + number);
    } else {
      const t = tower || ctx.tower;
      const f = floorNumber(q) ?? ctx.floor;
      const number = n <= 4 && f ? f * 100 + n : n;
      if (n >= 1 && n <= 4 && !f)
        return reject("Please include the tower and floor for this apartment.");
      if (number < 101 || number > 1304 || number % 100 < 1 || number % 100 > 4)
        return reject("Apartment numbers use floors 1–13 and positions 01–04.");
      if (!t)
        return reply("flat_tower", "Which tower is Flat " + number + " in?", {
          nextContext: { project: "horizon" },
          options: options(
            ["A", "B", "C"].map((t) => ({
              label: "Tower " + t,
              query: "Apartment " + t + number,
            })),
          ),
        });
      q = q.replace(numeric[0], "Apartment " + t + "-" + number);
    }
  }
  if (/\b(?:plot|flat|apartment|tower|block)\s+[a-z]{2,}[-–]?\d+\b/i.test(q))
    return reject(
      "Please use one block or tower letter followed by the property number.",
    );
  const code = plotCode(q);
  const unit = apartmentCode(q);
  const ids = q.match(/\b[a-z][-–]?\d+\b/gi) || [];
  if (
    ids.length > 1 ||
    (q.match(/\b(?:block|tower)\s+[a-z]\b/gi) || []).length > 1
  )
    return reject("Please enter one block, tower or property code at a time.");
  if (
    ids.length &&
    ((flat && !unit) || (explicitPlot && !code) || (!code && !unit) || villa)
  )
    return reject(
      "I couldn't match that code to the requested property. Please check the project and number.",
    );
  if (
    unit &&
    !explicitPlot &&
    (flat || !code || ctx.project === "horizon" || /[-–]/.test(unit[0]))
  ) {
    if (tower && tower !== unit[1].toUpperCase())
      return reject("The apartment number and tower letter don't match.");
    if (floorNumber(q) != null && floorNumber(q) !== Number(unit[2]))
      return reject("The apartment number and floor don't match.");
    const beds = Number(unit[3]) % 2 === 0 ? 3 : 2;
    const requested = q.match(/\b([23])\s*bhk\b/i)?.[1];
    if (requested && Number(requested) !== beds)
      return reject("That apartment does not match the requested layout.");
  }
  const facing = q
    .match(
      /\b(west[ -]southwest|south[ -]?east|north|south|east|west)[ -]facing\b/i,
    )?.[1]
    .toLowerCase()
    .replace("west southwest", "west-southwest")
    .replace(/south[ -]?east/, "south-east");
  if (
    facing &&
    unit &&
    !explicitPlot &&
    (flat || !code || ctx.project === "horizon") &&
    facing !== (Number(unit[3]) < 3 ? "south" : "north")
  )
    return reject("That flat doesn't match the requested facing.");
  if (flat && /\b(?:east|west)[ -]facing/i.test(q))
    return reject(
      "The Horizon lists only north-facing and south-facing apartments.",
    );
  if (
    /\b(available|availability|status)\b/i.test(q) &&
    !/\b(amenities|features|facilities)\b/i.test(q)
  )
    return availability();
  const projectList = () =>
    reply(
      "projects_overview",
      "Select a project to see its details and available tours.",
      {
        nextContext: { project: null },
        options: options([
          ...Object.keys(catalogue).map((k) => projectOption(k, known.get(k))),
        ]),
        actions: [
          { label: "All projects", to: "/projects", primary: true },
          { label: "Browse properties", to: "/properties" },
        ],
      },
    );
  if (
    /\b(contact|phone|call|email|mail|address|office|directions?|enquir\w*|reach|site visit)\b/i.test(
      q,
    )
  )
    return reply(
      "contact_avara",
      "Use the enquiry form to request a call or arrange a site visit.",
      {
        actions: [
          { label: "Open enquiry form", to: "/contact", primary: true },
        ],
      },
    );
  if (
    /\b(?:location map|satellite|site map|master plan|aerial view|2d plan)\b/i.test(
      q,
    ) &&
    !code &&
    !villa &&
    !flat
  ) {
    const map = /location|satellite/i.test(q);
    return reply(
      "map",
      map
        ? "Select Satellite in the plot view to see the surrounding area."
        : "Open the plot view to switch between the aerial view and the 2D plan.",
      {
        nextContext: { project: "meadows" },
        card: {
          title: "The Meadows",
          image: map ? "/plots-aerial.webp" : "/plots-plan.webp",
          project: "meadows",
          fields: [],
        },
        actions: [
          { label: "Open plot view", to: "/tour/plots", primary: true },
        ],
        options: options(blockOptions),
      },
    );
  }
  if (
    house &&
    ((/duplex/i.test(q) && ![2, 4, 6, 8].includes(Number(house[1]))) ||
      (/single[ -]?storey/i.test(q) && [2, 4, 6, 8].includes(Number(house[1]))))
  )
    return reject("That villa doesn't match the requested layout.");
  if (house) return villaResult(q, Number(house[1]));
  if (
    photoTerm.test(q) &&
    !code &&
    !block &&
    !apartmentCode(q) &&
    !tower &&
    floorNumber(q) === null &&
    !/\bbhk|\d\s*bhk/i.test(q)
  ) {
    if (
      !project &&
      ctx.project === "indohouse" &&
      ctx.house &&
      !/gallery/i.test(q)
    )
      return villaResult(q, ctx.house);
    if (
      !project &&
      ctx.project === "meadows" &&
      ctx.plot &&
      !/gallery/i.test(q)
    ) {
      const selectedPlot = plots.find((p) => p.code === plotCode(ctx.plot));
      if (selectedPlot) return plotResult(selectedPlot);
    }
    if (
      !project &&
      ctx.project === "horizon" &&
      ctx.apartmentId &&
      !/gallery/i.test(q)
    )
      return horizon("Apartment " + ctx.apartmentId, ctx);
    return gallery(
      qLower,
      project ||
        (/^(?:show (?:me )?)?(?:its |more )?(?:photos?|images?|pictures?)\b/i.test(
          q,
        )
          ? ctx.project
          : null),
    );
  }
  if (
    /^(?:take me there|open it|show me this|explore this property|view the layout|open (?:the )?tour)[.!?]*$/i.test(
      q,
    )
  ) {
    if (ctx.project === "meadows") {
      const plot = plots.find((p) => p.code === plotCode(ctx.plot));
      if (plot) return plotResult(plot);
      if (ctx.plot) return select("Plot " + ctx.plot, {});
      if (ctx.block) return select("Block " + ctx.block, {});
    }
    if (ctx.project === "horizon") {
      if (ctx.apartmentId) return horizon("Apartment " + ctx.apartmentId, ctx);
      if (ctx.apartment)
        return horizon(ctx.apartment + " room dimensions", ctx);
      if (ctx.tower)
        return horizon(
          `Tower ${ctx.tower} ${ctx.floor ? "Floor " + ctx.floor : ""}`,
          ctx,
        );
    }
    if (ctx.project === "indohouse" && ctx.house)
      return villaResult(q, ctx.house);
    if (catalogue[ctx.project])
      return projectOverview(ctx.project, known.get(ctx.project));
    return projectList();
  }
  if (
    /^(?:explore (?:our |all )?|show (?:me )?(?:all )?)?(?:projects?|properties|portfolio|our projects)[.!?]?$/i.test(
      q,
    )
  )
    return projectList();
  if (
    /\b(about\s+(?:avara|ag(?:\s+builders)?)|about\s+your\s+company|about\s+builders|company|who\s+is\s+(?:avara|ag(?:\s+builders)?)|philosophy|vision|mission|values|legacy|heritage|history|quality|approach)\b/i.test(
      q,
    )
  )
    return about(qLower);
  if (
    /\b(amenit|feature|facilit)\w*\b/i.test(q) &&
    !/^(?:website )?feature /i.test(q)
  ) {
    const k = project || ctx.project;
    const m = known.get(k);
    if (m?.amenities?.length)
      return projectOverview(known.has(k) ? k : undefined, m);
    if (catalogue[k]) {
      const r = projectOverview(k, m);
      r.records[0].content = {
        horizon:
          "The Horizon features planted terraces, a landscaped podium and shaded balconies.",
        meadows:
          "The Meadows features a tree-lined avenue, four blocks and internal access roads.",
        indohouse:
          "IndoHouse includes private living spaces, wide daylight openings and garden access.",
      }[k];
      return r;
    }
    return reply(
      "amenities",
      "Compare planted terraces at The Horizon, tree-lined roads at The Meadows and garden spaces at IndoHouse.",
      {
        options: options(
          projectOptions.map((p) => ({
            ...p,
            query: "Show amenities at " + p.label,
          })),
        ),
      },
    );
  }
  if (
    /^(?:tell me about (?:the )?|show )?(?:floor plans?|layouts?)[.!?]*$/i.test(
      q,
    )
  )
    return horizon(q, {});
  const apartment = unit;
  if (
    code &&
    apartment &&
    !explicitPlot &&
    !flat &&
    !["meadows", "horizon"].includes(ctx.project) &&
    !/[-–]/.test(q)
  ) {
    return reply(
      "clarify_code",
      `Do you mean Plot ${code} or Apartment ${apartment[0]}?`,
      {
        options: options([
          { label: "Plot " + code, query: "Plot " + code },
          { label: "Apartment " + code, query: "Apartment " + code },
        ]),
      },
    );
  }
  if (
    code &&
    !flat &&
    (explicitPlot ||
      !apartment ||
      (!/[-–]/.test(q) && ctx.project !== "horizon"))
  ) {
    if (block && block !== code[0])
      return reply(
        "plot_clarify",
        `${code} belongs to Block ${code[0]}. Which would you like to see?`,
        {
          options: options([
            plotOption({ code }),
            ...blockOptions.filter((o) => o.label === "Block " + block),
          ]),
        },
      );
    const p = plots.find((p) => p.code === code);
    if (p && facing && p.facing.toLowerCase() !== facing)
      return reject("That plot doesn't match the requested facing.");
    if (p) return plotResult(p, price);
  }
  if (explicitPlot && /\b[a-z][–-]?\d+\b/i.test(q) && !code)
    return reply(
      "plot_missing",
      "That plot number is outside this plan. Choose a block to see its eight plots.",
      { options: options(blockOptions) },
    );
  const dir = facing;
  if (
    block ||
    (dir && (explicitPlot || (!flat && ctx.project === "meadows")))
  ) {
    if (block && !blocks.includes(block))
      return reply("block_missing", "The Meadows has blocks A to D.", {
        options: options(blockOptions),
      });
    const items = plots.filter(
      (p) =>
        (!block || p.block === block) &&
        (!dir || p.facing.toLowerCase() === dir),
    );
    if (!items.length)
      return reject(
        "No plots match that facing in " +
          (block ? "Block " + block : "The Meadows") +
          ".",
      );
    const title = block ? "Block " + block : "The Meadows";
    const areas = items.map((p) => p.area);
    return reply(
      "block_detail",
      `${title} has ${items.length} ${dir ? dir + "-facing " : ""}plots.${items.length ? ` Areas range from ${Math.min(...areas).toLocaleString("en-IN")} to ${Math.max(...areas).toLocaleString("en-IN")} sq. ft.` : ""}`,
      {
        nextContext: { project: "meadows", block },
        card: {
          title,
          subtitle: "The Meadows · Site plan",
          image: "/plots-aerial.webp",
          project: "meadows",
          block,
          fields: [],
        },
        actions: [
          {
            label: "Open " + title,
            to: "/tour/plots" + (block ? "/" + block : ""),
            primary: true,
          },
        ],
        options: options(items.length ? items.map(plotOption) : blockOptions),
      },
    );
  }
  if (
    !flat &&
    !explicitPlot &&
    !villa &&
    !apartment &&
    !/\b(?:bhk|tower|floor|bedrooms?|rooms?|kitchen|bathrooms?|[23]\s*bhk)\b/i.test(
      q,
    ) &&
    ctx.project === "meadows" &&
    ctx.plot &&
    /\b(its|size|area|dimensions?|facing|road|details?|width|price)\b/i.test(
      q,
    ) &&
    !/\b(meadows|plots)\b/i.test(q)
  ) {
    const p = plots.find((p) => p.code === plotCode(ctx.plot));
    if (p) return plotResult(p, price);
  }
  if (!flat && !villa && /\broad widths?\b/i.test(q))
    return reply(
      "road_widths",
      "Roads are 20, 30 and 40 ft wide. A 24 ft access road is proposed for C105 and C107.",
      {
        options: options(blockOptions),
        actions: [
          { label: "Open plot view", to: "/tour/plots", primary: true },
        ],
      },
    );
  if (
    !flat &&
    !explicitPlot &&
    ctx.project === "indohouse" &&
    ctx.house &&
    /\b(?:its|dimensions?|details?|size|area|facing)\b/i.test(q)
  )
    return villaResult(q, ctx.house);
  if (
    villa &&
    /duplex|single[ -]?storey|all indohouse|all villas|villa layouts?/i.test(
      q,
    ) &&
    !price
  )
    return villaResult(q);
  if (
    /^(?:tell me about (?:the )?)?(?:terrace home|the terrace home)$/i.test(q)
  )
    return projectOverview("horizon", known.get("horizon"), price);
  if (
    !villa &&
    !explicitPlot &&
    (apartment ||
      floorNumber(q) !== null ||
      /\b(tower[a-z]|towers?|floors?|[23]\s*bhk|levels?)\b/i.test(q) ||
      (roomTerm.test(q) && (flat || ctx.project === "horizon")) ||
      (dir && (flat || ctx.project === "horizon")))
  ) {
    return horizon(q, ctx);
  }
  if (/\b(?:flat|apartment|unit)\s+[a-z][–-]?\d+\b/i.test(q))
    return horizon(q, ctx);
  if (project) return projectOverview(project, known.get(project), price);
  if (
    price ||
    /^(?:what is (?:its |the )?)?(?:size|area|sq\.? ft\.?|sft|sqft)\??$/i.test(
      q,
    )
  ) {
    if (ctx.apartmentId) return horizon("Apartment " + ctx.apartmentId, ctx);
    if (ctx.project === "horizon" && ctx.apartment)
      return horizon(ctx.apartment, ctx);
    if (ctx.tower && ctx.floor)
      return horizon("Floor " + ctx.floor + " in Tower " + ctx.tower, ctx);
    if (ctx.house) return villaResult(q, ctx.house);
    if (ctx.plot) return select("Plot " + ctx.plot, {});
    if (ctx.block) return select("Block " + ctx.block, {});
    if (catalogue[ctx.project])
      return projectOverview(ctx.project, known.get(ctx.project), price);
    return reply(
      "area_request",
      "Which project would you like to see areas for?",
      { options: projectChoices },
    );
  }
  const feature = features.find((f) =>
    [f.name, f.slug.replace(/-/g, " ")].some(
      (n) => n && qLower.includes(n.toLowerCase()),
    ),
  );
  if (feature) {
    const to = destination(feature.route);
    return reply(
      "synced_feature",
      [feature.description, feature.how_to_use].filter(Boolean).join(" "),
      {
        actions: to
          ? [{ label: "Open " + feature.name, to, primary: true }]
          : [],
      },
    );
  }
  if (/\b(available|availability|status)\b/i.test(q)) return availability();
  if (
    /^(?:show me |view |open )?(?:the )?(?:3d |virtual |360°? )?(?:tour|walkthrough|panorama)[.?!]?$/i.test(
      q,
    ) &&
    ctx.project
  )
    return select("open it", ctx);
  if (
    /\b(projects?|properties|portfolio|explore|buy a home|want a home|tours?|hello|hi)\b/i.test(
      q,
    )
  )
    return projectList();
  if (/\b(details?|its|facing|size|area)\b/i.test(q) && ctx.apartmentId)
    return horizon("Apartment " + ctx.apartmentId, ctx);
  if (/\b(details?|its|facing|size|area)\b/i.test(q) && ctx.house)
    return villaResult(q, ctx.house);
  if (
    /\b(?:bedrooms?|bathrooms?|kitchen|room|living|dining|balcony|foyer)\b/i.test(
      q,
    )
  )
    return horizon(q, ctx);
  if (/\b(gardens?|interiors?|architecture)\b/i.test(q)) return gallery(qLower);
  if (/\b(avara|ag|visakhapatnam|builder|builders|story)\b/i.test(q))
    return about(qLower);
  return { intent: "none", records: [], sources: [] };
}
export function gallery(qLower, key) {
  const wantsMeadows =
    key === "meadows" || (!key && /\bmeadows?|plot/i.test(qLower));
  const wantsHorizon =
    key === "horizon" || (!key && /\bhorizon|apartment|interior/i.test(qLower));
  const wantsVilla =
    key === "indohouse" || (!key && /\bindohouse|sunset|villa/i.test(qLower));

  let galleryImages = [
    {
      src: "/walk-card.webp",
      caption: "Sheltered courtyard walk",
      category: "Gardens",
    },
    {
      src: "/facade-card.webp",
      caption: "Sunlight on planted balconies",
      category: "Architecture",
    },
    {
      src: "/room-card.webp",
      caption: "Living room at dusk",
      category: "Interiors",
    },
    {
      src: "/meadows-card.webp",
      caption: "The Meadows tree-lined avenue",
      category: "Gardens",
    },
  ];
  let text =
    "Explore AG Builders' architectural, garden, and interior photography across **Architecture**, **Gardens**, **Interiors**, and **Design & Craftsmanship** studies.";

  if (wantsMeadows) {
    text = "The Meadows · Avenue, aerial view and site plan";
    galleryImages = [
      {
        src: "/meadows-card.webp",
        caption: "The Meadows tree-lined avenue",
        category: "Gardens",
      },
      {
        src: "/plots-aerial.webp",
        caption: "The Meadows aerial view",
        category: "Land",
      },
      {
        src: "/plots-plan.webp",
        caption: "The Meadows master plan",
        category: "Land",
      },
    ];
  } else if (wantsHorizon && !wantsVilla) {
    text = "The Horizon · Architecture and interiors";
    galleryImages = [
      {
        src: "/sky-card.webp",
        caption: "The Horizon overlooking the bay",
        category: "Architecture",
      },
      {
        src: "/facade-card.webp",
        caption: "Sunlight on planted balconies",
        category: "Architecture",
      },
      {
        src: "/room-card.webp",
        caption: "The living room at dusk",
        category: "Interiors",
      },
      {
        src: "/terrace-card.webp",
        caption: "Terrace facing the bay",
        category: "Interiors",
      },
    ];
  } else if (wantsVilla) {
    text = "IndoHouse · Entrance, drive and house exterior";
    galleryImages = [
      {
        src: "/sunset-arrival-gate.webp",
        caption: "The Sunset Home entrance",
        category: "Architecture",
      },
      {
        src: "/sunset-arrival-road.webp",
        caption: "Tree-lined community drive",
        category: "Gardens",
      },
      {
        src: "/sunset-villa-01.webp",
        caption: "House 01 exterior",
        category: "Architecture",
      },
    ];
  }

  return {
    intent: "gallery",
    nextContext: {
      project: wantsMeadows
        ? "meadows"
        : wantsHorizon
          ? "horizon"
          : wantsVilla
            ? "indohouse"
            : null,
    },
    records: [
      {
        id: "gallery-overview",
        source: "Project Gallery (GalleryPage.tsx & inventory.ts)",
        title: "AG Builders Gallery",
        content: text,
      },
    ],
    sources: ["Project Gallery"],
    galleryImages,
  };
}

function about(qLower) {
  const isLegacy = /\b(legacy|history|story|heritage|chapters?)\b/i.test(
    qLower,
  );
  const content = isLegacy
    ? "**Our Legacy** traces AG Builders' five-chapter story—*Origins*, *The Meadows*, *Façade*, *Interiors*, and *Tomorrow*—shaped by the belief that thoughtful architectural decisions today define how we live tomorrow."
    : "**AG Builders** is a Visakhapatnam-based real estate developer designing homes around coastal light, sea breeze, and shaded outdoor living.\n\n- **Orientation:** Hills & Bay cross-ventilation\n- **Threshold:** Covered garden paths & courtyards\n- **Envelope:** Deep balconies, terracotta jalis & bronze fins";

  return {
    intent: isLegacy ? "our_legacy" : "about_avara",
    records: [
      {
        id: isLegacy ? "company-legacy" : "company-avara",
        source: isLegacy
          ? "Our Legacy (LegacyPage.tsx)"
          : "About Us (AboutPage.tsx)",
        title: isLegacy ? "Our Legacy" : "About AG Builders",
        content,
      },
    ],
    card: {
      title: isLegacy ? "Our Legacy" : "AG Builders",
      image: isLegacy ? "/walk-card.webp" : "/facade-card.webp",
      fields: [],
    },
    sources: [isLegacy ? "Our Legacy" : "About Us"],
    actions: isLegacy
      ? [
          { label: "Explore Our Legacy", to: "/legacy", primary: true },
          { label: "Explore About AG Builders", to: "/about" },
        ]
      : [
          { label: "Explore About AG Builders", to: "/about", primary: true },
          { label: "Explore Our Legacy", to: "/legacy" },
        ],
  };
}

function availability() {
  return reply(
    "missing_status",
    "Please contact sales to confirm availability.",
    { actions: [contact] },
  );
}
