// Map provider and place-search configuration for the location map.
// Everything here can be swapped without touching the map component.
export type Base = "map" | "satellite";

export const tileProviders: Record<
  Base,
  { url: string; attribution: string; maxNativeZoom: number; enabled: boolean }
> = {
  // Default. OpenStreetMap standard tiles (attribution is mandatory). The
  // public tile servers are for light use; self-host or use a commercial
  // provider for heavy production traffic:
  // https://operations.osmfoundation.org/policies/tiles/
  map: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    maxNativeZoom: 19,
    enabled: true,
  },
  // Esri World Imagery through the keyless tile endpoint. Esri requires the
  // attribution below. Confirm Esri's current terms cover your commercial use
  // before launch; set `enabled: false` to remove the Satellite button.
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxNativeZoom: 19,
    enabled: true,
  },
};
export const defaultBase: Base = "map";

// Overpass instances tried in order. Responses are cached in localStorage so
// the public servers are queried at most once per radius per day per browser.
export const overpassEndpoints = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
export const placesCacheHours = 24;
export const radiiKm = [5, 10, 25, 50, 100] as const;
