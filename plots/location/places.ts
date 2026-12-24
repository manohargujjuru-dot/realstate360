import { categories, byId, type CategoryId } from "./categories";
import { overpassEndpoints, placesCacheHours } from "./config";

export type Place = {
  id: string;
  name: string;
  category: CategoryId;
  lat: number;
  lng: number;
  km: number;
  info: { label: string; value: string }[];
};
type El = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export function haversineKm(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180,
    dLat = (b[0] - a[0]) * r,
    dLng = (b[1] - a[1]) * r;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function query(origin: [number, number], km: number) {
  const around = `(around:${km * 1000},${origin[0]},${origin[1]})`;
  const parts = categories
    .filter((c) => km <= c.maxKm)
    .flatMap((c) => c.selectors.map((s) => `${s}${around}["name"];`));
  const limit = km <= 10 ? 800 : 2500;
  return `[out:json][timeout:30];(${parts.join("")});out center tags ${limit};`;
}

function classify(t: Record<string, string>): CategoryId | null {
  if (t.amenity === "hospital") return "hospital";
  if (t.amenity === "school") return "school";
  if (t.amenity === "college" || t.amenity === "university") return "college";
  if (t.highway === "bus_stop" || t.amenity === "bus_station") return "bus";
  if (t.railway === "station" || t.railway === "halt") return "train";
  if (["mall", "supermarket", "department_store"].includes(t.shop))
    return "shopping";
  if (t.amenity === "restaurant") return "restaurant";
  if (t.leisure === "park") return "park";
  if (t.amenity === "place_of_worship") return "temple";
  if (t.highway === "trunk" || t.highway === "primary") return "road";
  if (t.tourism || t.historic) return "landmark";
  return null;
}

function info(t: Record<string, string>, cat: CategoryId) {
  const out: { label: string; value: string }[] = [];
  const addr = [
    t["addr:housename"],
    t["addr:street"],
    t["addr:suburb"] || t["addr:city"],
  ]
    .filter(Boolean)
    .join(", ");
  if (cat === "temple" && t.religion)
    out.push({ label: "Religion", value: t.religion });
  if (cat === "road")
    out.push({
      label: "Road class",
      value: t.highway + (t.ref ? " · " + t.ref : ""),
    });
  if (t.operator) out.push({ label: "Operator", value: t.operator });
  if (addr) out.push({ label: "Address", value: addr });
  if (t.opening_hours) out.push({ label: "Hours", value: t.opening_hours });
  if (t.phone || t["contact:phone"])
    out.push({ label: "Phone", value: t.phone || t["contact:phone"] });
  return out;
}

export function parse(elements: El[], origin: [number, number]): Place[] {
  const best = new Map<string, Place>();
  for (const e of elements) {
    const t = e.tags;
    const lat = e.lat ?? e.center?.lat,
      lng = e.lon ?? e.center?.lon;
    const name = t?.["name:en"] || t?.name;
    if (!t || !name || lat == null || lng == null) continue;
    const cat = classify(t);
    if (!cat) continue;
    const place: Place = {
      id: e.type[0] + e.id,
      name,
      category: cat,
      lat,
      lng,
      km: haversineKm(origin, [lat, lng]),
      info: info(t, cat),
    };
    // Long roads and chains appear as many OSM elements: keep the nearest.
    const key =
      byId[cat].road || cat === "bus"
        ? cat + "|" + name.toLowerCase()
        : place.id;
    const old = best.get(key);
    if (!old || place.km < old.km) best.set(key, place);
  }
  return [...best.values()].sort((a, b) => a.km - b.km);
}

const inflight = new Map<string, Promise<Place[]>>();
export function fetchPlaces(
  origin: [number, number],
  km: number,
): Promise<Place[]> {
  const key = `avara.places.v1.${origin[0].toFixed(3)},${origin[1].toFixed(3)}.${km}`;
  try {
    const hit = JSON.parse(localStorage.getItem(key) || "null");
    if (hit && Date.now() - hit.t < placesCacheHours * 3600e3)
      return Promise.resolve(parse(hit.elements, origin));
  } catch {}
  const running = inflight.get(key);
  if (running) return running;
  const body = "data=" + encodeURIComponent(query(origin, km));
  const p = (async () => {
    let last: unknown;
    for (const url of overpassEndpoints) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
        });
        if (!res.ok) throw new Error(url + " " + res.status);
        const json = (await res.json()) as { elements: El[] };
        try {
          localStorage.setItem(
            key,
            JSON.stringify({ t: Date.now(), elements: json.elements }),
          );
        } catch {}
        return parse(json.elements, origin);
      } catch (e) {
        last = e;
      }
    }
    throw last instanceof Error
      ? last
      : new Error("Places service unavailable");
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
