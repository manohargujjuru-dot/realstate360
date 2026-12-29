// Feature registry for AG Builders website.
// Combines verified built-in routes with dynamically registered developer features.
import { query } from "../db.mjs";

export const BUILTIN_FEATURES = [
  {
    slug: "property-catalogue",
    name: "Property Catalogue & Discovery",
    description:
      "Browse all AG Builders residential plots, apartments, and independent villas in one place.",
    purpose: "Help visitors compare and shortlist available AG Builders properties.",
    how_to_use:
      "Open the Properties page to browse listings, view details, and save favourites to your shortlist.",
    route: "/properties",
    actions: ["Browse Properties", "Save to Shortlist"],
    params: [],
    enabled: true,
  },
  {
    slug: "meadows-plot-tour",
    name: "The Meadows Plot Explorer",
    description:
      "Interactive aerial, 2D master-plan, 3D boundary walk, and satellite view for The Meadows plots.",
    purpose:
      "Explore blocks A–D and inspect individual plot dimensions, road widths, and orientation.",
    how_to_use:
      "Open Plot View, select a block (A–D), and click any plot to inspect its dimensions and walk the site.",
    route: "/tour/plots",
    actions: ["Select Block", "Select Plot", "3D Walk", "2D Plan"],
    params: ["block", "plotNumber"],
    enabled: true,
  },
  {
    slug: "horizon-floor-plans",
    name: "The Horizon Apartment & Floor-Plan Tour",
    description:
      "Interactive tower, floor, and 2BHK/3BHK apartment tour with room-by-room panorama navigation.",
    purpose:
      "Inspect apartment layouts, room dimensions, and orientation across Towers A, B, and C.",
    how_to_use:
      "Open The Horizon tour, pick a tower and floor, select a 2BHK or 3BHK flat, and explore room plans.",
    route: "/tour/horizon",
    actions: [
      "Select Tower",
      "Select Floor",
      "View Floor Plan",
      "Panorama Tour",
    ],
    params: ["tower", "floor", "unitPosition"],
    enabled: true,
  },
  {
    slug: "sunset-villa-tour",
    name: "IndoHouse / Sunset Home Villa Tour",
    description:
      "Interactive community drive, garden panorama, and single-storey or duplex villa walkthrough.",
    purpose: "Explore independent villa layouts and outdoor living spaces.",
    how_to_use:
      "Open the Sunset Home tour to walk the community gate, garden, and villa interiors.",
    route: "/tour/sunset-community",
    actions: ["Community Walk", "Single-Storey", "Duplex", "Garden Panorama"],
    params: [],
    enabled: true,
  },
  {
    slug: "location-map",
    name: "Interactive Location Map",
    description:
      "Geographical map showing The Meadows site location in Visakhapatnam.",
    purpose: "Help visitors check site connectivity and surroundings.",
    how_to_use:
      "Open the plot tour and select Satellite to inspect the surrounding area.",
    route: "/tour/plots",
    actions: ["View Map"],
    params: [],
    enabled: true,
  },
  {
    slug: "project-gallery",
    name: "Project Gallery",
    description:
      "Curated architectural, garden, and interior photography across AG Builders projects.",
    purpose: "Showcase design language, materials, and outdoor spaces.",
    how_to_use:
      "Visit the Gallery page to filter and view architectural photography.",
    route: "/gallery",
    actions: ["View Gallery"],
    params: [],
    enabled: true,
  },
  {
    slug: "contact-enquiry",
    name: "Website Enquiry Form",
    description:
      "Direct enquiry submission form that routes visitor questions to the AG Builders sales team.",
    purpose: "Allow visitors to request pricing, availability, or site visits.",
    how_to_use:
      "Open Contact Us, enter your name and phone or email, and submit your enquiry.",
    route: "/contact",
    actions: ["Submit Enquiry"],
    params: [],
    enabled: true,
  },
];

export async function getEnabledFeatures() {
  const map = new Map(BUILTIN_FEATURES.map((f) => [f.slug, f]));
  try {
    const { rows } = await query(
      `SELECT slug, name, description, purpose, how_to_use, route, actions, params, enabled, updated_at
       FROM chatbot_features`,
    );
    for (const r of rows) {
      map.set(r.slug, {
        slug: r.slug,
        name: r.name,
        description: r.description,
        purpose: r.purpose || "",
        how_to_use: r.how_to_use || "",
        route: r.route,
        actions: Array.isArray(r.actions) ? r.actions : [],
        params: Array.isArray(r.params) ? r.params : [],
        enabled: Boolean(r.enabled),
        updated_at: r.updated_at,
      });
    }
  } catch {
    // Table may not exist before migration; built-ins still work
  }
  return [...map.values()].filter((f) => f.enabled);
}

export async function registerFeature(data) {
  const { rows } = await query(
    `INSERT INTO chatbot_features(slug, name, description, purpose, how_to_use, route, actions, params, enabled, updated_at)
     VALUES($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, now())
     ON CONFLICT (slug) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       purpose = EXCLUDED.purpose,
       how_to_use = EXCLUDED.how_to_use,
       route = EXCLUDED.route,
       actions = EXCLUDED.actions,
       params = EXCLUDED.params,
       enabled = EXCLUDED.enabled,
       updated_at = now()
     RETURNING *`,
    [
      data.slug,
      data.name,
      data.description,
      data.purpose ?? null,
      data.how_to_use ?? null,
      data.route,
      JSON.stringify(data.actions || []),
      JSON.stringify(data.params || []),
      data.enabled ?? true,
    ],
  );
  return rows[0];
}

export async function deleteFeature(slug) {
  const { rowCount } = await query(
    `DELETE FROM chatbot_features WHERE slug = $1`,
    [slug],
  );
  return rowCount > 0;
}
