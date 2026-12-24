// Short names written inside the floor-plan rooms, as lines so narrow rooms fit.
export function roomLabel(name: string): string[] {
  const n = name.toLowerCase();
  if (/master/.test(n) && /bed/.test(n)) return ["Master", "Bedroom"];
  if (/master/.test(n) && /bath/.test(n)) return ["Master", "Bath"];
  if (/second/.test(n) && /bed/.test(n)) return ["Bedroom", "2"];
  if (/third/.test(n) && /bed/.test(n)) return ["Bedroom", "3"];
  if (/common/.test(n) && /bath/.test(n)) return ["Common", "Bath"];
  if (/bath|toilet|wash ?room/.test(n) && !/utility/.test(n)) return ["Bath"];
  if (/living/.test(n)) return ["Living"];
  if (/dining/.test(n)) return ["Dining"];
  if (/foyer|entrance/.test(n)) return ["Foyer"];
  if (/utility|wash/.test(n)) return ["Utility"];
  if (/dressing/.test(n)) return ["Dressing"];
  return [name.replace(/^(spacious|separate)\s+/i, "")];
}
