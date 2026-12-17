import type { ListRow, Scope } from "@/lib/mock/agent-run";

// Mock: the sample list is hotels in Da Nang, Nha Trang and the central coast. For any other buyers or place the same
// rows get names and cities that fit the plan ("Golden Market Restaurant" in Hue), so the list, the emails and the
// replies never name a hotel in Da Nang for restaurants in Hue (2026-12-16). Deterministic. Backend: the real companies.

const FIRST = ["Golden", "Lotus", "Jade", "Sunrise", "Pearl", "Orchid", "Amber", "Maple", "Silver", "Coral", "Bamboo", "Ivory", "Willow", "Crystal", "Cedar", "Saffron", "Violet", "Copper", "Jasmine", "Olive", "Indigo", "Ruby", "Hazel", "Opal"];
const SECOND = ["Garden", "Market", "Corner", "Bridge", "Square", "Lane", "Court", "Hill", "Gate", "Terrace", "Avenue", "Point", "Grove", "Field", "Mill", "Park", "Station", "Harbour", "Plaza", "Spring", "Row", "Yard"];
/** Buyers who are people: a firm of them keeps the plural ("Jade Market Architects"). */
const PEOPLE = /(?:architects|designers|contractors|developers|distributors|retailers|wholesalers|importers|owners|farmers|builders|breeders|ists)$/i;

/** The cities an area names: "Da Nang & Nha Trang" → both. */
export const citiesOf = (area: string) => area.split(/\s*&\s*|\s*,\s*|\s+and\s+/).map((c) => c.trim()).filter(Boolean);
const sorted = (area: string) => citiesOf(area.toLowerCase()).sort().join("|");
/** The same cities in any order ("Nha Trang and Da Nang" is the "Da Nang & Nha Trang" search). */
export const sameArea = (a: string, b: string) => sorted(a) === sorted(b);
/** The plan's area is one the sample rows are really in. */
export const ownArea = (sc: Scope, area: string) => sc.key === "central" || sameArea(area, sc.area);

const words = (t: string) => t.replace(/(^|\s)(\p{Ll})/gu, (_, a: string, c: string) => a + c.toUpperCase());
const single = (t: string) => (PEOPLE.test(t) ? t : /ies$/i.test(t) ? `${t.slice(0, -3)}y` : t.replace(/s$/i, ""));
function nameFor(kind: string, i: number) {
  const own = `${FIRST[i % FIRST.length]} ${SECOND[(i * 7 + Math.floor(i / FIRST.length)) % SECOND.length]}`;
  // Buyers typed in Vietnamese come before the name, as they do in Vietnamese.
  return /[^\p{ASCII}é]/u.test(kind) ? `${kind.charAt(0).toUpperCase() + kind.slice(1)} ${own}` : `${own} ${words(single(kind))}`;
}

const cache = new Map<string, ListRow[]>();
/** The scope's rows as this plan's buyers (`who`, plural) and place name them. */
export function fitRows(sc: Scope, rows: ListRow[], who: string, area: string): ListRow[] {
  const mine = ownArea(sc, area);
  if (mine && who === "hotels") return rows;
  const key = `${sc.key}|${who}|${area}`;
  let out = cache.get(key);
  if (!out) {
    const kinds = who.split(/\s*,\s*|\s+and\s+/).filter(Boolean);
    const cities = citiesOf(area);
    out = rows.map((r, i) => ({ id: r.id, name: nameFor(kinds[i % kinds.length], i), city: mine ? r.city : cities[i % cities.length], email: r.email }));
    cache.set(key, out);
  }
  return out;
}
