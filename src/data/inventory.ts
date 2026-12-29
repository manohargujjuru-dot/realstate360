import { plots, project, yards, type Plot } from "../plots/data";
export const brand = "AG Builders",
  city = "Visakhapatnam";
export const contact = {
  phone: "",
  email: "",
  whatsapp: "",
  map: "",
  address: "",
  embed: "",
  socials: {} as Record<string, string>,
};

export const projects = [
  {
    id: "horizon",
    name: "The Horizon",
    photo: "sky",
    type: "High-rise apartments",
    detail:
      "Look past the planted balconies to the hills beyond Visakhapatnam. Bronze fins shade the windows and cast long shadows across pale stone.",
    features: "Planted terraces · Landscaped podium",
    status: "Concept",
    brochure: "",
  },
  {
    id: "plots",
    name: project,
    photo: "meadows",
    type: "Residential plots",
    detail:
      "Explore four blocks of residential land along a tree-lined avenue. Compare individual plots by area, orientation and road access, then walk the boundaries in 3D.",
    features: "4 blocks · 32 plots · 2,400–4,550 sq. ft.",
    status: "Concept",
    brochure: "",
  },
  {
    id: "indohouse",
    name: "IndoHouse",
    photo: "sunset-villa-01",
    type: "Independent villas",
    detail:
      "An independent villa concept that puts the living room at the centre of the home. Wide openings bring daylight across the seating area and connect to sheltered outdoor spaces.",
    features: "Private living spaces · Wide daylight openings",
    status: "Concept",
    brochure: "",
  },
];
export const pictures = [
  ["facade", "Sunlight on planted balconies", "Architecture"],
  ["walk", "A sheltered walk along the courtyard", "Gardens"],
  ["room", "The living room at dusk", "Interiors"],
  ["sky", "The Horizon overlooking the bay", "Architecture"],
  ["garden", "A shaded garden path", "Gardens"],
  ["terrace", "A terrace facing the bay", "Interiors"],
  ["tower", "The Horizon at twilight", "Architecture"],
  ["dining", "A garden dining room", "Interiors"],
];
const sunsetPhotos = [
  ["sunset-arrival-gate", "The Sunset Home entrance", "Architecture"],
  ["sunset-arrival-open", "Inside the community gate", "Architecture"],
  ["sunset-arrival-road", "The tree-lined community drive", "Gardens"],
  ...Array.from({ length: 10 }, (_, i) => {
    const number = String(i + 1).padStart(2, "0");
    return [
      "sunset-villa-" + number,
      "House " + number + " exterior",
      "Architecture",
    ];
  }),
];
export const propertyPictures = [
  ...sunsetPhotos,
  ...pictures,
  ["meadows", "The Meadows tree-lined avenue", "Gardens"],
  ["plots-aerial", "The Meadows aerial view", "Land"],
  ["plots-plan", "The Meadows master plan", "Land"],
];
export type Home = {
  plot?: Plot;
  slug: string;
  name: string;
  project?: string;
  type?: string;
  location?: string;
  photos: string[];
  description: string;
  featured?: boolean;
  status?: string;
  availability?: string;
  configuration?: string;
  area?: number;
  specs?: Record<string, string>;
  plans?: { label: string; src: string }[];
  amenities?: string[];
  tour?: string;
  video?: string;
  interactivePlan?: string;
  nearby?: string;
  map?: string;
  embed?: string;
  brochure?: string;
};
const inventory: Home[] = [
  {
    slug: "terrace-home",
    name: "The Terrace Home",
    project: "horizon",
    type: "High-rise apartment",
    featured: true,
    photos: ["sky", "tower", "facade", "terrace"],
    description:
      "A covered terrace extends the living space outdoors. This concept explores how a deep balcony can screen the afternoon sun while keeping views open towards the hills.",
  },
  {
    slug: "meadows",
    featured: true,
    name: project,
    type: "Residential plots",
    project: "plots",
    photos: ["meadows", "plots-aerial", "plots-plan"],
    description:
      "Explore four blocks of residential plots along a landscaped avenue. Open the plot view, choose a block on the aerial view and select one of its eight plots to see the dimensions and walk the site.",
    specs: {
      Layout: "4 blocks · 32 plots",
      "Plot areas": "2,400–4,550 sq. ft.",
      "Road widths": "20–40 ft",
    },
  },
  {
    slug: "sunset-home",
    name: "The Sunset Home",
    project: "indohouse",
    featured: true,
    photos: sunsetPhotos.map(([id]) => id),
    description:
      "Explore ten independent villas along a tree-lined drive. Choose a single-storey home or a duplex on the master plan to see its entrance, garden and floor layout.",
  },
  ...plots.map((p): Home => ({
    slug: p.slug,
    name: "Plot " + p.code,
    project: "plots",
    type: "Residential plot",
    plot: p,
    photos: ["plots-aerial", "meadows", "plots-plan"],
    area: p.area,
    description:
      "Plot " +
      p.code +
      " sits in Block " +
      p.block +
      " of " +
      project +
      ". " +
      (p.road
        ? "The proposed " +
          p.facing.toLowerCase() +
          "-facing site opens onto a " +
          p.road +
          " ft road."
        : "Road access and orientation still need confirmation.") +
      " Explore the aerial view and master plan to see how it sits alongside neighbouring sites.",
    specs: {
      "Area in square yards": yards(p.area),
      Block: p.block,
      Facing: p.facing,
      "Road access": p.access,
      "Marked width": p.width + " ft",
    },
  })),
];
export const homes = inventory.map((h) => {
  const parent = projects.find((p) => p.id === h.project);
  return {
    ...h,
    parent,
    type: h.type || parent?.type || "",
    location: h.location || city,
    status: h.status || parent?.status,
    brochure: h.brochure || parent?.brochure,
  };
});
export const catalogue = homes.filter((h) => !h.plot);
export type Property = (typeof homes)[number];
