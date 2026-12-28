// Grounded static knowledge loader for AVARA Real Estate.
// Reads directly from existing project source files (inventory.ts, plots/data.ts,
// 2bhk_room_dimensions.json, 3bhk_room_dimensions.json, tour/data.ts, sunset/data.ts).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "data",
);

function readText(rel) {
  try {
    return fs.readFileSync(path.join(root, rel), "utf8");
  } catch {
    return "";
  }
}

function readJson(rel) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
  } catch {
    return null;
  }
}

// Parse all 32 plots from plots/data.ts
function parsePlots() {
  const src = readText("plots/data.ts");
  if (!src) return [];
  const blockList = ["A", "B", "C", "D"];
  const plots = [];
  for (const b of blockList) {
    const blockRegex = new RegExp(
      `^\\s{2}${b}:\\s*\\[([\\s\\S]*?)^\\s{2}\\],`,
      "m",
    );
    const m = src.match(blockRegex);
    if (!m) continue;
    // Each row starts with [ area, width, front, road, [ ... ] ] (supports decimal widths like 45.9, 78.2)
    const rowRegex =
      /\[\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*\[\s*\[/g;
    let rm;
    let idx = 0;
    while ((rm = rowRegex.exec(m[1])) !== null) {
      idx += 1;
      const area = Number(rm[1]);
      const width = Number(rm[2]);
      const front = Number(rm[3]);
      const proposed = b === "C" && (idx === 5 || idx === 7);
      const road = proposed ? 24 : Number(rm[4]);
      const code = `${b}10${idx}`;
      const slug = `plot-${b.toLowerCase()}-0${idx}`;
      const depth = Math.round((area / width) * 10) / 10;
      const sqYd = Math.round((area / 9) * 10) / 10;
      // Match exact facing logic from plots/data.ts
      const facing = proposed
        ? "West-southwest"
        : !road
          ? "Unconfirmed"
          : front === 0
            ? "North"
            : front === 1
              ? "South-east"
              : b === "D" && idx - 1 > 1
                ? "South-east"
                : "South";
      plots.push({
        code,
        block: b,
        number: 100 + idx,
        slug,
        area,
        proposed,
        sqYd,
        width,
        depth,
        road,
        facing,
      });
    }
  }
  return plots;
}

let cachedKnowledge = null;

export function getKnowledge() {
  if (cachedKnowledge) return cachedKnowledge;

  const plots = parsePlots();
  const bhk2 = readJson("2bhk_room_dimensions.json");
  const bhk3 = readJson("3bhk_room_dimensions.json");

  const docs = [];

  // 1. Company, About Us & Legacy
  docs.push({
    id: "company-avara",
    category: "company",
    source: "About Us (AboutPage.tsx & inventory.ts)",
    title: "About AVARA Builders",
    keywords: [
      "avara",
      "company",
      "about",
      "city",
      "visakhapatnam",
      "philosophy",
      "vision",
      "approach",
      "quality",
      "who",
    ],
    content:
      "Avara Builders is a Visakhapatnam-based real estate developer focused on coastal light, cross-ventilation, and shaded outdoor living. Its design approach centres on three pillars: Orientation (Hills & Bay), Threshold (Garden Paths), and Envelope (Screened Depth with deep balconies, terracotta jalis, and bronze fins).",
  });

  docs.push({
    id: "company-legacy",
    category: "company",
    source: "Our Legacy (LegacyPage.tsx)",
    title: "Our Legacy",
    keywords: ["legacy", "history", "story", "origins", "heritage", "tomorrow"],
    content:
      "AVARA's Our Legacy story follows five chapters—Origins, The Meadows, Façade, Interiors, and Tomorrow—reflecting the belief that thoughtful architectural decisions today shape the lives of tomorrow.",
  });

  // 2. Projects
  docs.push({
    id: "project-horizon",
    category: "project",
    source: "Project Inventory — The Horizon",
    title: "The Horizon (High-rise apartments)",
    keywords: [
      "horizon",
      "apartment",
      "apartments",
      "high-rise",
      "tower",
      "terrace",
      "2bhk",
      "3bhk",
      "floor",
    ],
    content:
      "The Horizon is a high-rise apartment concept in Visakhapatnam featuring planted terraces, a landscaped podium, and bronze fins shading the windows. The demonstration tower layout includes 3 towers (Tower A, Tower B, Tower C), 13 floors/levels, and 4 apartments per floor (2BHK at 1,163 sq. ft. approx. and 3BHK at 1,356 sq. ft. approx., South and North facing). Status: Concept.",
  });

  docs.push({
    id: "project-meadows",
    category: "project",
    source: "Project Inventory & Plots Data — The Meadows",
    title: "The Meadows (Residential plots)",
    keywords: [
      "meadows",
      "plot",
      "plots",
      "block",
      "blocks",
      "land",
      "avenue",
      "road",
      "width",
      "32",
    ],
    content: `The Meadows is a residential plot development with 4 blocks (Block A, Block B, Block C, Block D) and ${plots.length} individual plots along a tree-lined avenue. Plot areas range from 2,400 sq. ft. to 4,550 sq. ft., with road widths of 20 ft, 30 ft, and 40 ft. Status: Concept.`,
  });

  docs.push({
    id: "project-indohouse",
    category: "project",
    source: "Project Inventory & Sunset Data — IndoHouse / The Sunset Home",
    title: "IndoHouse / The Sunset Home (Independent villas)",
    keywords: [
      "indohouse",
      "sunset",
      "villa",
      "villas",
      "independent",
      "duplex",
      "single-storey",
      "garden",
      "tour",
    ],
    content:
      "IndoHouse (featured as The Sunset Home) is an independent villa concept with 10 villas along a tree-lined community drive. It includes single-storey and duplex villa layouts with private living spaces, wide daylight openings, garden areas, and an interactive 3D/panorama virtual tour. Status: Concept.",
  });

  // 3. Individual Plots (32 plots)
  for (const p of plots) {
    docs.push({
      id: `plot-${p.code.toLowerCase()}`,
      category: "plot",
      source: `The Meadows – Plot ${p.code}`,
      title: `Plot ${p.code} (Block ${p.block})`,
      keywords: [
        p.code.toLowerCase(),
        `plot ${p.code.toLowerCase()}`,
        `block ${p.block.toLowerCase()}`,
        p.facing.toLowerCase(),
        `${p.road} ft`,
        "meadows",
        "plot",
      ],
      meta: p,
      content: `Plot ${p.code} is in Block ${p.block} of The Meadows. Area: ${p.area.toLocaleString("en-IN")} sq. ft. (${p.sqYd} sq. yd.). Dimensions: ${p.width} ft width × approx. ${p.depth} ft depth. Road width: ${p.road ? p.road + " ft" : "unconfirmed"}. Orientation / Facing: ${p.facing}.`,
    });
  }

  // 4. Floor Plans (2BHK & 3BHK)
  if (bhk2) {
    const roomLines = (bhk2.rooms || [])
      .map(
        (r) => `${r.name} (${r.width_m}m × ${r.depth_m}m, ${r.area_sqm} sq.m)`,
      )
      .join("; ");
    docs.push({
      id: "floorplan-2bhk",
      category: "floorplan",
      source: "2BHK Floor Plan (2bhk_room_dimensions.json)",
      title: "2BHK Apartment Layout",
      keywords: [
        "2bhk",
        "2 bhk",
        "apartment",
        "floor plan",
        "room",
        "bedroom",
        "bathroom",
        "kitchen",
        "living",
        "balcony",
        "dimensions",
      ],
      meta: bhk2,
      content: `2BHK Apartment (Conceptual Proposal): Footprint ${bhk2.footprint?.width_m}m × ${bhk2.footprint?.depth_m}m (${bhk2.footprint?.gross_area_sqm} sq.m / approx. ${bhk2.footprint?.approx_sqft} sq. ft.). Includes ${(bhk2.rooms || []).length} spaces: ${roomLines}. Note: ${bhk2.disclaimer}`,
    });
  }

  if (bhk3) {
    const roomLines = (bhk3.rooms || [])
      .map(
        (r) => `${r.name} (${r.width_m}m × ${r.depth_m}m, ${r.area_sqm} sq.m)`,
      )
      .join("; ");
    docs.push({
      id: "floorplan-3bhk",
      category: "floorplan",
      source: "3BHK Floor Plan (3bhk_room_dimensions.json)",
      title: "3BHK Apartment Layout",
      keywords: [
        "3bhk",
        "3 bhk",
        "apartment",
        "floor plan",
        "room",
        "bedroom",
        "bathroom",
        "kitchen",
        "living",
        "balcony",
        "dimensions",
      ],
      meta: bhk3,
      content: `3BHK Apartment (Conceptual Proposal): Footprint ${bhk3.footprint?.width_m}m × ${bhk3.footprint?.depth_m}m (${bhk3.footprint?.gross_area_sqm} sq.m / approx. ${bhk3.footprint?.approx_sqft} sq. ft.). Includes ${(bhk3.rooms || []).length} spaces: ${roomLines}. Note: ${bhk3.disclaimer}`,
    });
  }

  // 5. Virtual Tours
  docs.push({
    id: "virtual-tours",
    category: "tour",
    source: "Virtual Tour Modules (tour/ & sunset/)",
    title: "Interactive 3D & Panorama Virtual Tours",
    keywords: [
      "tour",
      "virtual tour",
      "3d",
      "panorama",
      "walk",
      "explore",
      "navigation",
    ],
    content:
      "The website provides interactive virtual tours for The Horizon (tower/floor/unit selection and room-by-room panorama), The Meadows (aerial block/plot selection and 3D boundary walk), and The Sunset Home / IndoHouse (community gate arrival, garden panorama, and single-storey/duplex villa walk).",
  });

  cachedKnowledge = { docs, plots, bhk2, bhk3 };
  return cachedKnowledge;
}
