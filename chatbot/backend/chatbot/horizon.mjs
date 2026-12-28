import { getKnowledge } from "./knowledge.mjs";
const FLOOR_WORDS = {
  first: 1,
  one: 1,
  second: 2,
  two: 2,
  third: 3,
  three: 3,
  fourth: 4,
  four: 4,
  fifth: 5,
  five: 5,
  sixth: 6,
  six: 6,
  seventh: 7,
  seven: 7,
  eighth: 8,
  eight: 8,
  ninth: 9,
  nine: 9,
  tenth: 10,
  ten: 10,
  eleventh: 11,
  eleven: 11,
  twelfth: 12,
  twelve: 12,
  thirteenth: 13,
  thirteen: 13,
};
export function floorNumber(text) {
  const m1 = text.match(/\bfloor\s+(\d+)(?:st|nd|rd|th)?\b/i);
  if (m1) return Number(m1[1]);
  const m2 = text.match(/\b(\d+)(?:st|nd|rd|th)?\s+floor\b/i);
  if (m2) return Number(m2[1]);
  const m3 = text.match(
    new RegExp(`\\b(${Object.keys(FLOOR_WORDS).join("|")})\\s+floor\\b`, "i"),
  );
  if (m3) return FLOOR_WORDS[m3[1].toLowerCase()];
  const m4 = text.match(
    new RegExp(`\\bfloor\\s+(${Object.keys(FLOOR_WORDS).join("|")})\\b`, "i"),
  );
  if (m4) return FLOOR_WORDS[m4[1].toLowerCase()];
  return null;
}

export const apartmentCode = (q) =>
  String(q).match(/\b([a-c])[–-]?(\d{1,2})0([1-4])\b/i);
const plan = (label) => "/" + label.toLowerCase() + "_floor_plan.png";
function result(content, details) {
  return {
    intent: "horizon",
    sources: ["The Horizon"],
    records: [
      { id: "horizon", title: "The Horizon", source: "The Horizon", content },
    ],
    ...details,
  };
}
const chooseTower = (text, request = "Show floors", pendingFloor = null) =>
  result(text, {
    card: {
      title: "The Horizon",
      subtitle: "Tower A · Tower B · Tower C",
      image: "/tower-sm.webp",
      project: "horizon",
      fields: [
        { label: "Floors per tower", value: "13" },
        { label: "2BHK", value: "1,163 sq. ft." },
        { label: "3BHK", value: "1,356 sq. ft." },
      ],
    },
    nextContext: { project: "horizon", pendingFloor },
    options: {
      items: ["A", "B", "C"].map((t) => ({
        label: `Tower ${t}`,
        query: `${request} in Tower ${t}`,
      })),
    },
    actions: [
      { label: "Open The Horizon", to: "/tour/horizon", primary: true },
    ],
  });
export function horizon(q, storedContext) {
  const { bhk2, bhk3 } = getKnowledge();

  const explicitTower = q
    .match(/\btower(?!s\b)\s*[-:]?\s*([a-z0-9])\b/i)?.[1]
    .toUpperCase();
  const explicitFlatMatch = apartmentCode(q);
  const explicitFloorNum = explicitFlatMatch
    ? Number(explicitFlatMatch[2])
    : floorNumber(q);
  const direct2 = /\b2\s*bhk\b/i.test(q),
    direct3 = /\b3\s*bhk\b/i.test(q);
  const facingFilter = /north[ -]facing/i.test(q)
    ? "North"
    : /south[ -]facing/i.test(q)
      ? "South"
      : null;
  const isFloorListQuery =
    /\b(floors?|levels?)\b/i.test(q) &&
    !/\bfloor\s*plans?\b/i.test(q) &&
    explicitFloorNum === null &&
    !direct2 &&
    !direct3;
  const freshLayout =
    /\bin the horizon\b/i.test(q) && (direct2 || direct3) && !explicitTower;
  const ctx =
    storedContext.project === "horizon" && !freshLayout ? storedContext : {};
  const activeTower =
    explicitFlatMatch?.[1].toUpperCase() || explicitTower || ctx.tower;
  const towerRoute = activeTower
    ? "/tour/horizon/" + activeTower
    : "/tour/horizon";
  const effectiveFloor =
    explicitFloorNum ??
    (ctx.tower === activeTower &&
    (direct2 || direct3 || facingFilter) &&
    !explicitTower
      ? (ctx.floor ?? null)
      : null);
  if (activeTower && !/^[ABC]$/.test(activeTower))
    return chooseTower("The Horizon has Towers A, B and C. Choose a tower.");
  if (explicitFlatMatch && explicitTower && explicitTower !== activeTower)
    return chooseTower(
      "That apartment belongs to a different tower. Which tower should I open?",
    );
  if (
    !explicitFlatMatch &&
    /\b(?:flat|unit|apartment)\s+[a-z][–-]?\d+\b/i.test(q)
  )
    return chooseTower(
      "I couldn't match that apartment. Select a tower to browse its floors.",
    );
  if (
    explicitFloorNum != null &&
    (explicitFloorNum < 1 || explicitFloorNum > 13)
  )
    return chooseTower(
      "Floors run from 1 to 13. Choose a tower to see its floors.",
    );
  const roomQuery =
    /\b(bedroom|bathroom|kitchen|living|dining|balcony|foyer|room|dimension)s?\b/i.test(
      q,
    );
  const oldUnit = apartmentCode(ctx.apartmentId);
  const selected =
    explicitFlatMatch ||
    (oldUnit &&
    !explicitTower &&
    explicitFloorNum === null &&
    !/\bin the horizon\b/i.test(q)
      ? oldUnit
      : null);
  const selectedBeds =
    selected && (Number(selected[3]) % 2 === 0 ? "3BHK" : "2BHK");
  const label = direct3
    ? "3BHK"
    : direct2
      ? "2BHK"
      : selectedBeds || ctx.apartment;
  if (
    (roomQuery && !label) ||
    (direct2 && direct3) ||
    (/\bfloor\s*plans?\b/i.test(q) && !direct2 && !direct3 && !selected)
  ) {
    return result("Choose a floor plan at The Horizon.", {
      nextContext: {
        project: "horizon",
        tower: activeTower || null,
        floor: explicitFloorNum ?? ctx.floor ?? null,
      },
      options: {
        items: [
          ...["2BHK", "3BHK"].map((b) => ({
            label: b + " room dimensions",
            image: plan(b),
            query: `Show ${b} room dimensions${activeTower ? " in Tower " + activeTower : ""}`,
          })),
        ],
      },
      actions: [{ label: "Apartment tour", to: towerRoute, primary: true }],
    });
  }
  if (
    label &&
    (roomQuery ||
      (!explicitFlatMatch && (direct2 || direct3) && effectiveFloor === null) ||
      (selected && /\bfloor\s*plans?\b/i.test(q)))
  ) {
    const target = label === "3BHK" ? bhk3 : bhk2;
    const match = q
      .match(
        /\b(bedroom|bathroom|kitchen|living|dining|balcony|foyer)s?\b/i,
      )?.[1]
      .toLowerCase();
    const rooms = target.rooms.filter(
      (r) => !match || r.name.toLowerCase().includes(match),
    );
    const chosen = selected && selectedBeds === label ? selected : null;
    const floor = chosen
      ? Number(chosen[2])
      : (effectiveFloor ??
        (activeTower && activeTower === ctx.tower ? ctx.floor : null));
    const pos = chosen
      ? Number(chosen[3])
      : (label === "3BHK" ? 2 : 1) + (facingFilter === "North" ? 2 : 0);
    const unit = chosen ? `${activeTower}–${floor}0${pos}` : null;
    const route = `${activeTower ? towerRoute : "/tour/horizon/A"}/${floor || 1}/${pos}`;
    const description = roomQuery
      ? `${unit || label} · Concept room dimensions`
      : `${label} apartments have a conceptual footprint of ${target.footprint.approx_sqft.toLocaleString("en-IN")} sq. ft.`;
    const other = label === "3BHK" ? "2BHK" : "3BHK";
    const context = unit
      ? " for apartment " + unit
      : activeTower
        ? " in Tower " + activeTower + (floor ? " floor " + floor : "")
        : "";
    return result(description, {
      nextContext: {
        project: "horizon",
        apartment: label,
        tower: activeTower || null,
        floor: floor || null,
        apartmentId: unit,
      },
      card: {
        title: (unit ? unit + " · " : "") + label + " layout",
        subtitle: activeTower ? "Tower " + activeTower : "The Horizon",
        image: plan(label),
        project: "horizon",
        fields: roomQuery
          ? rooms.map((r) => ({
              label: r.name,
              value: `${r.width_m} × ${r.depth_m} m · ${r.area_sqm} m²`,
            }))
          : [
              {
                label: "Footprint",
                value: `${target.footprint.width_m} × ${target.footprint.depth_m} m`,
              },
              { label: "Facing", value: "North or South" },
            ],
      },
      actions: [
        {
          label: unit
            ? "Open " + unit + " plan"
            : "View example · " +
              (activeTower || "A") +
              "–" +
              (floor || 1) +
              "0" +
              pos,
          to: route,
          primary: true,
        },
        {
          label: activeTower
            ? "Open Tower " + activeTower
            : "Explore The Horizon",
          to: towerRoute,
        },
      ],
      options: {
        items: [
          ...(roomQuery
            ? []
            : [
                {
                  label: "Room dimensions",
                  query: `Show ${label} room dimensions${context}`,
                },
                {
                  label: "Bedrooms",
                  query: `Show ${label} bedroom dimensions${context}`,
                },
              ]),
          {
            label: "Compare " + other,
            query: `Tell me about the ${other} apartment in The Horizon`,
          },
          {
            label: "Amenities",
            query: "What amenities are available in The Horizon?",
          },
        ],
      },
    });
  }
  if (!activeTower)
    return chooseTower(
      explicitFloorNum
        ? "Which tower would you like to see for Floor " +
            explicitFloorNum +
            " at The Horizon?"
        : "The Horizon has 13 floors per tower and four flats per floor. Choose a tower.",
      (facingFilter ? facingFilter + " facing " : "") +
        (direct2 ? "2BHK " : direct3 ? "3BHK " : "") +
        (explicitFloorNum ? "Floor " + explicitFloorNum : "Show floors"),
      explicitFloorNum,
    );
  // Specific flat code (e.g. "A-703" or "Apartment A-701")
  if (explicitFlatMatch) {
    const fNum = Number(explicitFlatMatch[2]);
    const pos = Number(explicitFlatMatch[3]);
    if (fNum < 1 || fNum > 13 || pos < 1 || pos > 4) {
      return {
        intent: "flat_not_found",
        records: [
          {
            id: "flat-not-found",
            source: "The Horizon – Tower Data",
            title: "Apartment Not Found",
            content: `That apartment number is not in Tower ${activeTower}. Floors 1–13 each have positions 01–04.`,
          },
        ],
        sources: ["The Horizon – Tower Data"],
      };
    }
    const is3 = pos % 2 === 0;
    const bhkLabel = is3 ? "3BHK" : "2BHK";
    const target = is3 ? bhk3 : bhk2;

    const facing = pos < 3 ? "South" : "North";
    const area = is3 ? "1,356 sq. ft." : "1,163 sq. ft.";
    const code = `${activeTower}–${fNum}${String(pos).padStart(2, "0")}`;
    return {
      intent: "tower_flat_detail",
      records: [
        {
          id: `flat-${code}`,
          source: "The Horizon – Tower Data",
          title: `Apartment ${code}`,
          content: `Apartment ${code} is a ${facing}-facing ${bhkLabel} (${area}) on Floor ${fNum} of Tower ${activeTower} in The Horizon.`,
        },
      ],
      sources: ["The Horizon – Tower Data"],
      nextContext: {
        project: "horizon",
        tower: activeTower,
        floor: fNum,
        apartment: bhkLabel,
        apartmentId: code,
        facingDirection: facing,
        block: null,
        plot: null,
      },
      card: {
        title: `Apartment ${code} (${bhkLabel})`,
        subtitle: `Tower ${activeTower} · Floor ${fNum} · ${facing}-facing`,
        image: plan(bhkLabel),
        project: "horizon",
        fields: [
          { label: "Approx. Area", value: area },
          { label: "Rooms", value: `${(target?.rooms || []).length} spaces` },
        ],
      },
      actions: [
        {
          label: `Open ${code} Floor Plan`,
          to: `${towerRoute}/${fNum}/${pos}`,
          primary: true,
        },
        { label: `Back to Floor ${fNum}`, to: `${towerRoute}/${fNum}` },
      ],
      options: {
        label: `Explore Apartment ${code}:`,
        items: [
          {
            label: "Room Dimensions",
            query: `Show room dimensions for apartment ${code}`,
          },
          {
            label: `All Floor ${fNum} Apartments`,
            query: `Floor ${fNum} in Tower ${activeTower}`,
          },
        ],
      },
    };
  }

  // 5a. Specific floor inside the active tower (e.g. "7th floor tower A in horizon, how many houses?")
  if (effectiveFloor !== null) {
    const floorNum = effectiveFloor;
    if (floorNum < 1 || floorNum > 13) {
      return {
        intent: "floor_not_found",
        records: [
          {
            id: `tower-${activeTower}-floor-invalid`,
            source: "The Horizon – Tower Data",
            title: `Tower ${activeTower} – Floors`,
            content: `Floor ${floorNum} is not in Tower ${activeTower}. Tower ${activeTower} has floors 1 through 13.`,
          },
        ],
        sources: ["The Horizon – Tower Data"],
        nextContext: {
          project: "horizon",
          tower: activeTower,
          floor: null,
          block: null,
          plot: null,
        },
      };
    }

    const allFlats = [1, 2, 3, 4].map((pos) => {
      const is3 = pos % 2 === 0;
      const code = `${activeTower}–${floorNum}${String(pos).padStart(2, "0")}`;
      return {
        pos,
        code,
        beds: is3 ? "3BHK" : "2BHK",
        area: is3 ? "1,356 sq. ft." : "1,163 sq. ft.",
        facing: pos < 3 ? "South" : "North",
      };
    });

    const filteredFlats = allFlats.filter((f) => {
      if (direct2 && !direct3 && f.beds !== "2BHK") return false;
      if (direct3 && !direct2 && f.beds !== "3BHK") return false;
      if (facingFilter && f.facing !== facingFilter) return false;
      return true;
    });

    const count2 = filteredFlats.filter((f) => f.beds === "2BHK").length;
    const count3 = filteredFlats.filter((f) => f.beds === "3BHK").length;
    const isFiltered = Boolean(direct2 || direct3 || facingFilter);

    const cards = filteredFlats.map((f) => ({
      title: f.code,
      image: plan(f.beds),
      project: "horizon",
      query: `Tell me about apartment ${f.code}`,
      subtitle: `Tower ${activeTower} · Floor ${floorNum}`,
      fields: [
        { label: "Configuration", value: f.beds },
        { label: "Facing", value: f.facing },
        { label: "Approx. Area", value: f.area },
      ],
    }));

    const summary = isFiltered
      ? `${filteredFlats.length} matches on floor ${floorNum} in Tower ${activeTower}.`
      : `Tower ${activeTower} · Floor ${floorNum} has ${count2} × 2BHK and ${count3} × 3BHK apartments.`;
    return {
      intent: "tower_floor_detail",
      records: [
        {
          id: `tower-${activeTower}-floor-${floorNum}`,
          source: "The Horizon – Tower Data",
          title: `Tower ${activeTower} – Floor ${floorNum}`,
          content: summary,
        },
      ],
      sources: ["The Horizon – Tower Data"],
      nextContext: {
        project: "horizon",
        tower: activeTower,
        floor: floorNum,
        apartment:
          direct2 && !direct3 ? "2BHK" : direct3 && !direct2 ? "3BHK" : null,
        facingDirection: facingFilter,
        block: null,
        plot: null,
      },
      cards,
      actions: [
        {
          label: `Open Floor ${floorNum} in Tour`,
          to: `${towerRoute}/${floorNum}`,
          primary: true,
        },
      ],
      options: {
        label: `Select an apartment on Floor ${floorNum} (Tower ${activeTower}):`,
        items: [
          ...filteredFlats.map((f) => ({
            label: `${f.code} (${f.beds} · ${f.facing})`,
            query: `Tell me about apartment ${f.code}`,
          })),
          ...(isFiltered
            ? [
                {
                  label: `All Floor ${floorNum} Apartments`,
                  query: `Floor ${floorNum} in Tower ${activeTower}`,
                },
              ]
            : []),
          {
            label: `All Tower ${activeTower} Floors`,
            query: `Show floors in Tower ${activeTower}`,
          },
        ],
      },
    };
  }

  // 5b. Floor list for the active tower (e.g. "Show floors in Tower A")
  if (isFloorListQuery || facingFilter) {
    const floorNums = Array.from({ length: 13 }, (_, i) => i + 1);
    return {
      intent: "tower_floors",
      records: [
        {
          id: `tower-${activeTower}-floors`,
          source: "The Horizon – Tower Data",
          title: `Tower ${activeTower} – Floors`,
          content: `Tower ${activeTower} in The Horizon has 13 floors (Floors 1 to 13), with 4 apartments per floor (two 2BHK and two 3BHK).`,
        },
      ],
      sources: ["The Horizon – Tower Data"],
      nextContext: {
        project: "horizon",
        tower: activeTower,
        floor: null,
        block: null,
        plot: null,
      },
      card: {
        title: `The Horizon – Tower ${activeTower} Floors`,
        subtitle: "13 Floors · 4 Units per Floor",
        image: "/tower-sm.webp",
        project: "horizon",
        fields: [
          { label: "Floor Range", value: "Floor 1 – Floor 13" },
          { label: "Per Floor", value: "2 × 2BHK · 2 × 3BHK" },
          { label: "Area", value: "1,163–1,356 sq. ft." },
        ],
      },
      actions: [
        { label: `Open Tower ${activeTower}`, to: towerRoute, primary: true },
      ],
      options: {
        label: `Select a floor in Tower ${activeTower}:`,
        items: floorNums.map((n) => ({
          label: `Floor ${n}`,
          query:
            (facingFilter ? facingFilter + " facing " : "") +
            `Floor ${n} in Tower ${activeTower}`,
        })),
      },
    };
  }

  return result(
    `Tower ${activeTower} has 13 floors with four apartments on each floor.`,
    {
      nextContext: { project: "horizon", tower: activeTower },
      card: {
        title: `Tower ${activeTower}`,
        subtitle: "The Horizon",
        image: "/tower-sm.webp",
        project: "horizon",
        fields: [
          { label: "2BHK", value: "1,163 sq. ft." },
          { label: "3BHK", value: "1,356 sq. ft." },
        ],
      },
      actions: [
        { label: `Open Tower ${activeTower}`, to: towerRoute, primary: true },
      ],
      options: {
        items: [
          {
            label: "Explore floors",
            query: `Show floors in Tower ${activeTower}`,
          },
          ...[2, 3].map((b) => ({
            label: b + "BHK",
            query: `${b}BHK in Tower ${activeTower}`,
          })),
        ],
      },
    },
  );
}
