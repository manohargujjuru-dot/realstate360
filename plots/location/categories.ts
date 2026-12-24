// Place categories: how they are found in OpenStreetMap and shown on the map.
export type CategoryId =
  | "hospital"
  | "school"
  | "college"
  | "bus"
  | "train"
  | "shopping"
  | "restaurant"
  | "park"
  | "temple"
  | "road"
  | "landmark";
export type Category = {
  id: CategoryId;
  label: string;
  color: string;
  // Overpass selectors, ORed. Each place must also have a name.
  selectors: string[];
  // Largest search radius (km) at which this category is requested. Dense
  // categories are skipped at wide radii to keep the public Overpass load low.
  maxKm: number;
  road?: boolean;
};

export const categories: Category[] = [
  {
    id: "hospital",
    label: "Hospitals",
    color: "#e5484d",
    maxKm: 100,
    selectors: ['nwr["amenity"="hospital"]'],
  },
  {
    id: "school",
    label: "Schools",
    color: "#3b82f6",
    maxKm: 25,
    selectors: ['nwr["amenity"="school"]'],
  },
  {
    id: "college",
    label: "Colleges",
    color: "#8b5cf6",
    maxKm: 100,
    selectors: ['nwr["amenity"~"^(college|university)$"]'],
  },
  {
    id: "bus",
    label: "Bus stops",
    color: "#f59e0b",
    maxKm: 10,
    selectors: ['node["highway"="bus_stop"]', 'node["amenity"="bus_station"]'],
  },
  {
    id: "train",
    label: "Railway stations",
    color: "#0ea5a4",
    maxKm: 100,
    selectors: ['nwr["railway"="station"]', 'node["railway"="halt"]'],
  },
  {
    id: "shopping",
    label: "Shopping",
    color: "#ec4899",
    maxKm: 25,
    selectors: ['nwr["shop"~"^(mall|supermarket|department_store)$"]'],
  },
  {
    id: "restaurant",
    label: "Restaurants",
    color: "#f97316",
    maxKm: 10,
    selectors: ['nwr["amenity"="restaurant"]'],
  },
  {
    id: "park",
    label: "Parks",
    color: "#22a55b",
    maxKm: 25,
    selectors: ['nwr["leisure"="park"]'],
  },
  {
    id: "temple",
    label: "Temples",
    color: "#c9852b",
    maxKm: 25,
    selectors: ['nwr["amenity"="place_of_worship"]'],
  },
  {
    id: "road",
    label: "Major roads",
    color: "#64748b",
    maxKm: 25,
    road: true,
    selectors: ['way["highway"~"^(trunk|primary)$"]'],
  },
  {
    id: "landmark",
    label: "Landmarks",
    color: "#14b8a6",
    maxKm: 100,
    selectors: [
      'nwr["tourism"~"^(attraction|viewpoint|museum|zoo)$"]',
      'nwr["historic"~"^(monument|memorial|fort|castle)$"]',
    ],
  },
];
export const byId = Object.fromEntries(
  categories.map((c) => [c.id, c]),
) as Record<CategoryId, Category>;
