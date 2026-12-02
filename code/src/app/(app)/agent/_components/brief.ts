import type { ScopeKey } from "@/lib/mock/agent-run";

// Step 1 of the outreach flow (PATTERNS 9.19, storyboard 2026-12-02): "What do you sell, and who to?" The user answers
// in one sentence; the agent reads the product, who buys it and where. Only when who or where is missing does it ask
// one short follow-up (↳ rows plus free typing). Mock: a few patterns, not NLU; the real agent reads the words. The
// same flow must read right for "turtle food to aquarium shops in Bangkok" as for tiles to hotels.

export type Brief = {
  /** What the user sells, as they said it, "our" turned to "your": "your new tiles", "bottled mineral water". */
  product: string;
  /** Who buys it, plural: "hotels", "aquarium shops". Null when the sentence doesn't say. */
  target: string | null;
  /** Where: "Da Nang & Nha Trang", "Bangkok". Null when the sentence doesn't say. */
  area: string | null;
};

const BUYERS =
  /\b(boutique hotels?|hotels?|resorts?|restaurants?|caf[eé]s?|coffee shops?|aquarium shops?|pet shops?|spas?|gyms?|schools?|hospitals?|clinics?|architects?|interior designers?|contractors?|developers?|supermarkets?|shops?|stores?|offices?)\b/i;

const plural = (w: string) => (/s$/i.test(w) ? w : `${w}s`).toLowerCase();
const yours = (t: string) => t.replace(/\bour\b/gi, "your").replace(/\bmy\b/gi, "your").trim();
const clean = (t: string) => t.replace(/[.!?]+$/, "").replace(/\s+/g, " ").trim();
/** "Da Nang and Nha Trang" → "Da Nang & Nha Trang": how the plan names an area. */
const tidyArea = (t: string) => clean(t).replace(/\s+and\s+/i, " & ");

/** The area after "in", "around", "near" or "across", cut at the next clause ("that could buy…", ", email them…"). */
function areaOf(text: string): string | null {
  const m = text.match(/\b(?:in|around|near|across|along)\s+((?:the\s+)?[A-Z][\w'’-]*(?:\s+(?:and|&)?\s*[A-Z][\w'’-]*)*(?:\s+coast)?)/);
  return m ? tidyArea(m[1]) : null;
}

/** Reads the one sentence (mock patterns, first that fits). */
export function readBrief(raw: string): Brief {
  const text = clean(raw.replace(/\s*(?:→|->)\s*/g, " to "));
  const area = areaOf(text);
  const noArea = (t: string) => clean(t.replace(/\s+(?:in|around|near|across|along)\s+.*$/i, ""));
  // "Find hotels for our new tiles", "Email hotels in Da Nang about the new tiles".
  const find = text.match(/^(?:find|look for|get|reach|email|contact)\s+(.+?)\s+(?:for|about)\s+((?:our|my|the)\s+.+)$/i);
  if (find) {
    const who = noArea(find[1]).match(BUYERS);
    return { product: yours(find[2]).replace(/^the\s+/i, "your "), target: who ? plural(who[1]) : null, area };
  }
  // "Bottled mineral water to hotels in Da Nang", "Turtle food → aquarium shops in Bangkok", "Sell our tiles to hotels".
  const to = text.match(/^(?:sell(?:ing)?\s+)?(.+?)\s+(?:to|for)\s+(.+)$/i);
  if (to && !/^(?:our|my)\b/i.test(to[2])) {
    const who = noArea(to[2]).match(BUYERS);
    return { product: yours(to[1]), target: who ? plural(who[1]) : plural(noArea(to[2])), area };
  }
  const who = text.match(BUYERS);
  const what = text.match(/\b(?:our|my)\s+([\w\s-]+?)(?:\s+(?:to|for|in)\b|$)/i);
  return { product: what ? `your ${clean(what[1])}` : "your product", target: who ? plural(who[1]) : null, area };
}

/** Something essential is missing: who buys it, or where. Then the agent asks one short follow-up. */
export const briefGap = (b: Brief): "target" | "area" | "both" | null => (!b.target && !b.area ? "both" : !b.target ? "target" : !b.area ? "area" : null);

/** The mock's numbers: the whole central coast is the bigger search; anything else uses the Da Nang & Nha Trang one. */
export const scopeFor = (b: Brief): ScopeKey => (b.area && /central|coast|whole|vietnam/i.test(b.area) ? "central" : "dn");

/** The tiles-to-hotels sample of the prototype (its own pitch); any other product gets the general one. */
export const isTiles = (b: Brief) => /tile/i.test(b.product) && (b.target ?? "hotels").includes("hotel");

export type BriefOption = { value: string; title: string; recommended?: boolean };

/** The one follow-up: the agent's words (ending in the question) and its ↳ options. Values are "target|area". */
export function briefQuestion(b: Brief): { say: string; label: string; options: BriefOption[] } {
  const gap = briefGap(b);
  const what = b.product === "your product" ? "it" : b.product;
  if (gap === "area")
    return {
      say: `Got it: ${what}, for ${b.target}. Where should I look first?`,
      label: "Where should I look first?",
      options: [
        { value: `${b.target}|Da Nang & Nha Trang`, title: "Da Nang & Nha Trang", recommended: true },
        { value: `${b.target}|the central coast`, title: "The whole central coast" },
      ],
    };
  if (gap === "target")
    return {
      say: `Got it: ${what} in ${b.area}. Who buys it?`,
      label: "Who buys it?",
      options: [
        { value: `hotels|${b.area}`, title: "Hotels", recommended: true },
        { value: `restaurants|${b.area}`, title: "Restaurants" },
        { value: `architects|${b.area}`, title: "Architects" },
      ],
    };
  return {
    say: `Happy to help with ${what}. Who should I reach, and where?`,
    label: "Who should I reach, and where?",
    options: [
      { value: "hotels|Da Nang & Nha Trang", title: "Hotels in Da Nang & Nha Trang", recommended: true },
      { value: "resorts|the central coast", title: "Resorts along the central coast" },
      { value: "architects|Ho Chi Minh City", title: "Architects in Ho Chi Minh City" },
    ],
  };
}

/** An option picked: the brief with the gap filled. */
export function fillFromOption(b: Brief, value: string): Brief {
  const [target, area] = value.split("|");
  return { ...b, target: b.target ?? target, area: b.area ?? area };
}

/** Words typed instead of a pick: read for who and where, the gap filled from them (or the recommended option). */
export function fillFromText(b: Brief, text: string): Brief {
  const more = readBrief(text);
  const who = text.match(BUYERS);
  const area = more.area ?? (/^[A-Z][\w\s&'’-]*$/.test(text.trim()) && !who ? tidyArea(text) : null);
  const rec = briefQuestion(b).options[0].value.split("|");
  return { ...b, target: b.target ?? (who ? plural(who[1]) : rec[0]), area: b.area ?? area ?? rec[1] };
}
