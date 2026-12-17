import type { ScopeKey } from "@/lib/mock/agent-run";
import { fold, isContinue, isJustNo, isPlainYes } from "./plain-yes";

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
  /** A place they named where Saella has no companies ("Bangkok"): said, and never searched (2026-12-17). */
  noData?: string;
};

/** The countries Saella has companies in. */
const SERVED = ["Vietnam", "Singapore", "Malaysia", "Indonesia", "Philippines"];
/** Places outside them, in any case and in Vietnamese (read without marks). Backend: the registry's own answer. */
const FAR =
  /\b(?:bangkok|thailand|thai lan|chiang mai|phuket|pattaya|cambodia|campuchia|phnom penh|siem reap|laos|vientiane|myanmar|yangon|brunei|japan|nhat ban|tokyo|osaka|kyoto|korea|han quoc|seoul|busan|china|trung quoc|shanghai|beijing|shenzhen|guangzhou|hong kong|macau|taiwan|dai loan|taipei|india|mumbai|delhi|pakistan|bangladesh|sri lanka|nepal|australia|sydney|melbourne|new zealand|auckland|germany|berlin|munich|france|paris|england|united kingdom|britain|london|scotland|ireland|dublin|spain|madrid|barcelona|portugal|lisbon|italy|rome|milan|netherlands|amsterdam|belgium|brussels|switzerland|zurich|austria|vienna|sweden|norway|denmark|finland|poland|russia|moscow|ukraine|greece|turkey|istanbul|europe|chau au|united states|america|new york|los angeles|san francisco|california|texas|chicago|canada|toronto|vancouver|mexico|brazil|argentina|chile|peru|dubai|abu dhabi|uae|saudi arabia|qatar|israel|egypt|south africa|nigeria|kenya|africa|middle east)\b|^(?:the )?(?:uk|usa?)$/;
/** The place in these words that Saella has no companies in, as the user wrote it. */
export const farPlace = (t: string) => {
  const parts = t.split(/\s*(?:&|,|\+)\s*|\s+(?:and|or|và)\s+/i).filter((p) => FAR.test(fold(p)));
  return parts.length ? parts.map((p) => clean(p.replace(/\s+(?:instead|now|too|please|then)\b.*$/i, ""))).join(" and ") : null;
};
/** Only the places Saella has companies in stay in the area; the others go to `noData`. A place named without an area
 *  read ("Sell soap to Japan") counts too. */
function servedOnly(b: Brief, text: string): Brief {
  const named = b.area ?? (text.match(/(?:^|\s)(?:to|into|for|sang|qua)\s+(?:the\s+)?(\p{Lu}[\p{L}]+(?:\s+\p{Lu}[\p{L}]+)?)\s*[.!?]?$/u)?.[1] || null);
  const far = named && farPlace(named);
  if (!far) return { ...b, noData: undefined };
  const left = b.area ? b.area.split(/\s*(?:&|,)\s*|\s+(?:and|or)\s+/i).filter((p) => !FAR.test(fold(p))) : [];
  return { ...b, area: left.join(" & ") || null, target: b.target && farPlace(b.target.replace(/s$/i, "")) ? null : b.target, noData: far };
}
/** "I don't have companies in Bangkok yet." */
export const noDataSay = (place: string) => `I don't have companies in ${place} yet.`;

const BUYERS =
  /\b(boutique hotels?|hotels?|resorts?|homestays?|restaurants?|bars?|baker(?:y|ies)|caf[eé]s?|coffee shops?|aquarium shops?|pet shops?|pet owners?|spas?|salons?|gyms?|schools?|hospitals?|clinics?|pharmac(?:y|ies)|architects?|interior designers?|contractors?|developers?|distributors?|retailers?|wholesalers?|importers?|supermarkets?|(?:[a-z]+ )?(?:shops?|stores?|owners?)|homeowners?|farmers?|builders?|[a-z]+ists|offices?|factor(?:y|ies))\b/i;
/** The same buyers in Vietnamese, read without marks; the agent answers in English. */
const BUYERS_VI: [RegExp, string][] = [
  [/\bkhach san\b/, "hotels"],
  [/\b(?:resort|khu nghi duong)\b/, "resorts"],
  [/\b(?:nha hang|quan an)\b/, "restaurants"],
  [/\b(?:quan|tiem) (?:ca phe|cafe)\b/, "cafés"],
  [/\bbenh vien\b/, "hospitals"],
  [/\bphong kham\b/, "clinics"],
  [/\b(?:nha thuoc|hieu thuoc)\b/, "pharmacies"],
  [/\btruong (?:hoc|mam non|tieu hoc)\b/, "schools"],
  [/\bphong (?:gym|tap)\b/, "gyms"],
  [/\bkien truc su\b/, "architects"],
  [/\bnha thau\b/, "contractors"],
  [/\bsieu thi\b/, "supermarkets"],
  [/\bvan phong\b/, "offices"],
  [/\bcua hang\b/, "shops"],
];
/** Places read in any case and in Vietnamese; any other place is read after "in", "near", "ở"… (areaOf). */
const PLACES: [RegExp, string][] = [
  [/\b(?:da nang|danang)\b/, "Da Nang"],
  [/\bnha trang\b/, "Nha Trang"],
  [/\bhoi an\b/, "Hoi An"],
  [/\b(?:ho chi minh(?: city)?|tp hcm|hcmc?|sai ?gon)\b/, "Ho Chi Minh City"],
  [/\bha ?noi\b/, "Hanoi"],
  [/\bda ?lat\b/, "Da Lat"],
  [/\bphu quoc\b/, "Phu Quoc"],
  [/\bvung tau\b/, "Vung Tau"],
  [/\bcan tho\b/, "Can Tho"],
  [/\bhai phong\b/, "Hai Phong"],
  [/\bha ?long\b/, "Ha Long"],
  [/\b(?:quy nhon|qui nhon)\b/, "Quy Nhon"],
  [/\b(?:viet ?nam)\b/, "Vietnam"],
  [/\bbangkok\b/, "Bangkok"],
  [/\bsingapore\b/, "Singapore"],
  [/\bberlin\b/, "Berlin"],
  [/\bparis\b/, "Paris"],
  [/\blondon\b/, "London"],
  [/\btokyo\b/, "Tokyo"],
  [/\bseoul\b/, "Seoul"],
];

/** Written in Vietnamese: its own letters, or a buyer in Vietnamese typed without marks. */
const isVi = (t: string) => /[đăơưạảầấậẩẫằắặẳẵẹẻẽềếệểễịỉĩọỏồốộổỗờớợởỡụủũừứựửữỵỷỹ]|(?:^|\s)(?:tôi|bán|tìm)\s/i.test(t) || BUYERS_VI.some(([re]) => re.test(fold(t)));
const plural = (w: string) => (/s$/i.test(w) || isVi(w) ? w : /[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`).toLowerCase();
const yours = (t: string) => t.replace(/\bour\b/gi, "your").replace(/\bmy\b/gi, "your").trim();
const clean = (t: string) => t.replace(/[.!?]+$/, "").replace(/\s+/g, " ").trim();
/** "Da Nang and Nha Trang" → "Da Nang & Nha Trang": how the plan names an area. */
const tidyArea = (t: string) => clean(t).replace(/\s+and\s+/i, " & ");
const title = (t: string) => t.replace(/(^|\s)(\p{Ll})/gu, (_, a: string, c: string) => a + c.toUpperCase());

/** "restaurants, cafés and bars". */
const joined = (names: string[]) => {
  const all = [...new Set(names)];
  return all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : (all[0] ?? null);
};
/** The buyers a phrase names, plural, in English: "hotels", "pet owners", "hospitals" for "bệnh viện"; several named
 *  together ("restaurants and cafés") are all read (2026-12-16: only the first was). */
const buyersIn = (t: string): string | null => {
  const low = fold(t);
  const vi = BUYERS_VI.map(([re, name]) => ({ m: low.match(re), name }))
    .flatMap(({ m, name }) => (m ? [{ at: m.index!, end: m.index! + m[0].length, name }] : []))
    .sort((a, b) => a.at - b.at);
  if (vi.length) return joined(vi.filter((x, i) => i === 0 || vi.slice(1, i + 1).every((y, j) => /^\s*(?:va|hoac)?\s*$/.test(low.slice(vi[j].end, y.at)))).map((x) => x.name));
  const names: string[] = [];
  let rest = t;
  for (let who = rest.match(BUYERS); who; ) {
    // "Our shop", "the new stores": the word before isn't part of the name.
    names.push(plural(who[1].replace(/^(?:our|my|the|new|some|all|more|other|small|big|and|or|to|for|find|email|reach|only)\s+/i, "")));
    rest = rest.slice(who.index! + who[0].length);
    const link = rest.match(/^\s*(?:,\s*(?:and|or)?|and|or|&)\s+(?:the\s+|some\s+)?/i);
    if (!link) break;
    rest = rest.slice(link[0].length);
    const next = rest.match(BUYERS);
    who = next?.index === 0 ? next : null;
  }
  return joined(names);
};
/** Who a phrase is about: the buyers the mock knows, else the user's own words; both when it joins them ("turtle breeders
 *  and pet shops"). */
function whoIn(t: string): string | null {
  const parts = clean(t.replace(new RegExp(`\\s+(?:${IN})\\s+.*$`, "i"), "")).split(/\s*,\s*(?:and\s+)?|\s+(?:and|&|or)\s+/i);
  const each = parts.map((p) => buyersIn(p) ?? (/s$/i.test(p) && !OTHER_JOB.test(p) && !/^(?:follow|reply|post|publish|promote|ask)\b/i.test(p) ? ownBuyers(p) : null));
  if (parts.length > 1 && each.every((x) => x !== null)) return joined(each as string[]);
  return buyersIn(t) ?? ownBuyers(t);
}
/** The known places a phrase names, in its order: "Da Nang & Nha Trang". "hue" is also a word, so it only counts when
 *  asked for as a place (`bare`) or written "Huế". */
function placesIn(t: string, bare = false) {
  const low = fold(t);
  const found = [...PLACES, [/\bhue\b/, "Hue"] as [RegExp, string]]
    .filter(([, name]) => name !== "Hue" || bare || /huế/i.test(t) || /\bHue\b/.test(t))
    .map(([re, name]) => ({ at: low.search(re), name }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at);
  return found.length ? found.map((x) => x.name).join(" & ") : null;
}

const IN = "in|around|near|across|along|ở|tại|quanh|gần";
/** What follows "in" without being a place. */
const NOT_PLACE = /^(?:bulk|stock|general|person|english|vietnamese|time|advance|total|the (?:morning|office|list|app)|our|my|your|this|that|these|all)\b/i;

/** The area after "in", "around", "near", "across" or "ở", cut at the next clause ("that could buy…", ", email them…"),
 *  in any case; or a known place named anywhere ("khách sạn Đà Nẵng"). */
function areaOf(text: string): string | null {
  // "the whole central coast", typed in lower case: the same area as the ↳ option.
  if (/\bcentral\s+coast\b/i.test(text)) return "the central coast";
  const m = text.match(/\b(?:in|around|near|across|along)\s+((?:the\s+)?[A-Z][\w'’-]*(?:\s+(?:and|&)?\s*[A-Z][\w'’-]*)*(?:\s+coast)?)/);
  if (m) return tidyArea(m[1]);
  const low = text.match(new RegExp(`(?:^|\\s)(?:${IN})\\s+([^,.;:!?]+?)(?=\\s+(?:that|who|which|with|about|for|to|và gửi|về|để|cho)\\s|[,.;:!?]|$)`, "i"))?.[1];
  if (low && !NOT_PLACE.test(low)) {
    const known = placesIn(low, true);
    if (known) return known;
    if (low.split(/\s+/).length <= 4 && !buyersIn(low)) return tidyArea(title(low));
  }
  return placesIn(text);
}

/** Asked, not told: ends in "?", opens with a question word, or with an auxiliary and who it's about ("Can you…",
 *  "Is my…"). "Do outreach for our tiles" is told, not asked. */
export const isQuestion = (raw: string) =>
  /\?\s*$/.test(raw) ||
  /^(?:what|which|how|why|who|where)\b/i.test(raw.trim()) ||
  /^(?:can|could|should|is|are)\s+(?:i|you|we|my|our|the|it|they|this|that|there|people|anyone)\b/i.test(raw.trim()) ||
  // "Do you…", "When do we…" ask; "Do the outreach for our tiles" tells.
  /^(?:do|does|when)\s+(?:i|you|we|they|people|anyone|do|does|is|are|should)\b/i.test(raw.trim());

/** A question that asks for no job (no find, email, post, reply…): the agent can't answer it, it says what it can do
 *  instead (designer 2026-12-15, QA: such questions started the outreach brief). "Can you email hotels?" is a job. */
export const isFreeQuestion = (raw: string) =>
  isQuestion(raw) && !/\b(?:find|email|send|post|publish|reply|answer|write|clean|reach|contact|sell|promote|unlock|schedule)\b/i.test(raw);

/** Words before the ask that carry nothing: "hi, can you help me…", "I want to…". */
const LEAD = /^(?:(?:please|hi|hello|hey|saella|can you|could you|help me(?: to)?|i(?:'d| would) like to|(?:i|we) (?:want|need) to|let'?s)[\s,]+)+/i;
/** "Show me hotels in Hue", "Make a list of…", "Start with 20 hotels in Hue": the same job as "find …". */
const AS_FIND = /^(?:(?:show|give|get) me|(?:make|create|build|get)(?: me)? (?:a |the )?list of|start(?:ing)? with(?= \d+ ))\s+/i;
/** "Set up a campaign for…", "Write emails to…": the same job as "email …". */
const AS_EMAIL = /^(?:(?:set ?up|create|start|run|launch|build|plan|make)\s+(?:an?\s+|the\s+)?(?:new\s+)?(?:email\s+|sales\s+)?campaign|(?:write|send|draft)\s+(?:[\w-]+\s+){0,3}?(?:emails?|mail))\s+(?:to|for|about)\s+/i;
/** "my contacts", "our website": the user's own things in the app, not something they sell. */
const NOT_PRODUCT = /^(?:new\s+)?(?:website|web ?site|contacts?|leads?|lists?|accounts?|pages?|inbox|posts?|campaigns?|templates?|company|business|customers?|buyers?|team|emails?|domain|credits?|data|app)\b/i;
/** A name for buyers that says nothing about who they are. */
const ANYONE = /^(?:(?:new|more|some|our|my|the|potential)\s+)*(?:companies|company|buyers?|customers?|clients?|leads?|people|everyone|everybody|anyone|anybody|businesses|someone|them|khách hàng|khách)$/i;

/** The words for buyers in a phrase, as the user typed them ("turtle breeders"), without the place and any clause. */
function ownBuyers(raw: string): string | null {
  const t = clean(raw.replace(new RegExp(`(?:^|\\s+)(?:${IN})\\s+.*$`, "i"), "").replace(/\s+(?:with|that|who|which|having|over|about|for|về)\s+.*$/i, "").replace(/[,;:].*$/, "").replace(/^\d{1,4}\s+(?![\s–-]*stars?\b)/i, "").replace(/^(?:to|for|the|some|only|mostly|maybe|all|các|những|cho)\s+/i, ""));
  if (!t || t.split(" ").length > 4 || /^(?:an?|my|our|this|that)\s/i.test(t) || /\d|https?|www|[@/]/.test(t) || ANYONE.test(t) || placesIn(t, true)) return null;
  return plural(t);
}

/** Vietnamese: "Bán gạch ốp tường cho khách sạn ở Đà Nẵng", "Tìm nhà hàng ở Huế để bán nước khoáng". The product stays in
 *  the user's words. */
function readVi(text: string): Brief {
  const end = "(?=\\s+(?:cho|tới|đến|ở|tại|trong|và|để|về|o|tai)\\s|[,.;]|$)";
  const sell = text.match(new RegExp(`(?:^|\\s)(?:chào bán|bán|ban|giới thiệu|quảng bá)\\s+(.+?)${end}`, "i"))?.[1] ?? text.match(/\s(?:về|ve)\s+(.+)$/i)?.[1];
  const to = text.match(new RegExp(`\\s(?:cho|tới|đến)\\s+(.+?)${end}`, "i"))?.[1];
  // "cửa hàng thú cưng" isn't just any shop: a shop of a kind keeps the user's words.
  const shop = text.match(/cửa hàng\s+[^\s,.;]+(?:\s+[^\s,.;]+)?(?=\s+(?:ở|tại|để|về)\s|[,.;]|$)/i)?.[0];
  return { product: sell ? clean(sell) : "your product", target: shop?.toLowerCase() ?? buyersIn(text) ?? (to ? ownBuyers(to) : null), area: areaOf(text) };
}

/** Reads the one sentence (mock patterns, first that fits). */
export function readBrief(raw: string): Brief {
  const text = clean(raw.replace(/\s*(?:→|->)\s*/g, " to "))
    .replace(LEAD, "")
    .replace(AS_EMAIL, "email ")
    .replace(AS_FIND, "find ")
    .replace(/^(?:i|we)\s+(?:sell|make|produce|export|supply)\s+/i, "sell ");
  if (isVi(text)) return readVi(text);
  const area = areaOf(text);
  const noArea = (t: string) => clean(t.replace(/\s+(?:in|around|near|across|along)\s+.*$/i, ""));
  // "I sell soap, not tiles": soap.
  const thing = (t: string) => yours(noArea(t).replace(/,?\s+(?:and\s+)?not\s+.*$/i, "").replace(/[,;].*$/, ""));
  // "Find hotels for our new tiles", "Email hotels in Da Nang about the new tiles".
  const find = text.match(/^(?:find|look for|get|reach|email|contact)\s+(.+?)\s+(?:for|about)\s+((?:our|my|the)\s+.+)$/i);
  if (find) return { product: yours(find[2]).replace(/^the\s+/i, "your "), target: whoIn(noArea(find[1])), area };
  // "Bottled mineral water to hotels in Da Nang", "Turtle food → aquarium shops in Bangkok", "Sell our tiles to hotels".
  const to = text.match(/^(?:sell(?:ing)?\s+)?(.+?)\s+(?:to|for)\s+(.+)$/i);
  if (to && !/^(?:our|my)\b/i.test(to[2]) && !/^(?:find|look|get|reach|email|contact|search)\b/i.test(to[1])) {
    return { product: thing(to[1]), target: whoIn(noArea(to[2])), area };
  }
  // "Email turtle food to pet shops in Hue".
  const mail = text.match(/^(?:email|offer|pitch|introduce)\s+(.+?)\s+to\s+(.+)$/i);
  if (mail && !BUYERS.test(mail[1]) && buyersIn(mail[2])) return { product: thing(mail[1]), target: whoIn(noArea(mail[2])), area };
  // "Sell turtle food in Bangkok": the product without the buyers (asked next).
  const sell = text.match(/^(?:sell(?:ing)?|promote)\s+(.+)$/i);
  if (sell && thing(sell[1]) && !BUYERS.test(thing(sell[1]))) return { product: thing(sell[1]), target: null, area };
  // "Find turtle breeders in Hue": who, in the user's words.
  const look = text.match(/^(?:find|look for|reach|email|contact|search for)\s+(.+)$/i);
  // A question ("What needs my attention?") names no product: "my attention" must not become "your attention".
  const what = isFreeQuestion(raw) ? null : text.match(/\b(?:our|my)\s+([\w\s-]+?)(?:\s+(?:to|for|in)\b|[,.;]|$)/i);
  const product = what && !NOT_PRODUCT.test(what[1]) ? `your ${clean(what[1])}` : "your product";
  return { product, target: (look ? whoIn(look[1]) : null) ?? buyersIn(text), area };
}

/** Commands for something else ("Delete all my contacts", "Book a flight to Singapore"). */
const OTHER_JOB =
  /^(?:book|delete|remove|add|open|show|change|cancel|translate|call|buy|order|turn|go|tell|remind|play|check|update|export|import|download|move|copy|rename|invite|log|sign|pay|upgrade|connect|fix|explain|summari[sz]e|compare|calculate|give|create|make|set|start|stop|run|read|write|draft|send|upload|print|save|close|xóa|đặt|mở|hủy|huỷ|dịch|mua)(?:\s|$)/i;
/** Asks to find buyers, even with nothing named yet ("Find companies", "Tìm khách hàng"). */
const FINDS = /^(?:find|look for|search for|reach|email|contact|sell|promote|do (?:the )?outreach)\b|\b(?:buyers|new customers|outreach)\b|^(?:bán|tìm|chào bán|gửi email)\s/i;

/** "looks good", "not yet", "skip": a word about the talk, never a product, a buyer or a place. */
const isReply = (t: string) => isPlainYes(t, "start") || isJustNo(t) || isContinue(t) || /^(?:skip|next|back|done)\b/i.test(t);
const SMALL_TALK = /^(?:hi|hello|hey|thanks?|thank you|test|testing|ok|okay|yes|no|good|great|perfect|cool|awesome|sure|fine|nice|bye|lol|help|wait|stop|undo|continue|xin chào|chào|cảm ơn)\b/i;
/** A few words that only name a thing ("Bottled mineral water"): the answer to the start page's "What do you sell?". */
function bareProduct(text: string): string | null {
  const t = clean(text);
  return t.split(" ").length <= 5 && /^[\p{L}\d\s&'’-]+$/u.test(t) && !SMALL_TALK.test(t) && !isReply(t) && !OTHER_JOB.test(t) && !UNCLEAR.test(t) && !NOT_PRODUCT.test(t) ? t : null;
}
/** The first sentence of the job: readBrief, or a product named and nothing else. */
export function firstBrief(raw: string): Brief {
  const b = servedOnly(readBrief(raw), clean(raw));
  return b.product === "your product" && !b.target && !b.area && !FINDS.test(raw) ? { ...b, product: bareProduct(raw) ?? b.product } : b;
}

/** Starts the outreach job only when the words name a product, a buyer, or ask to find some (2026-12-16: "hi" and "Book a
 *  flight to Singapore" became a sales job). `bare`: a thing named on its own counts as the product. Anything else gets what the agent can do (use-agent-run.ts). */
export function isOutreach(raw: string, bare = true): boolean {
  const text = clean(raw).replace(LEAD, "").replace(AS_EMAIL, "email ").replace(AS_FIND, "find ");
  if (/^(?:set ?up|create|start|run|launch|build|plan|make)\b.*\bcampaign\b/i.test(text)) return true;
  if (OTHER_JOB.test(text)) return false;
  // "Show me hotels in Hue" is a search; "Give me a joke" isn't.
  if (AS_FIND.test(clean(raw).replace(LEAD, "")) && !buyersIn(text)) return false;
  const b = bare ? firstBrief(text) : readBrief(text);
  return FINDS.test(text) || b.target !== null || b.product !== "your product";
}
/** One company by its name ("Write an email to Sala Hotel"): the job emails groups of buyers, not one. */
export const oneCompany = (raw: string) =>
  clean(raw)
    .replace(LEAD, "")
    .replace(AS_EMAIL, "email ")
    .match(/^[Ee]mail\s+@?([A-Z][\w&'’.-]*(?:\s+[A-Z][\w&'’.-]*)+)(?:\s+(?:about|for|with)\s.*)?$/)?.[1] ?? null;
/** An address instead of words: the agent can't tell what they sell from it. */
export const hasSite = (t: string) => /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|vn|net|org|co|shop|io)\b|\bmy (?:web ?)?site\b/i.test(t);

/** Something essential is missing: who buys it, or where. Then the agent asks one short follow-up. */
export const briefGap = (b: Brief): "target" | "area" | "both" | null => (!b.target && !b.area ? "both" : !b.target ? "target" : !b.area ? "area" : null);

/** The mock's numbers, by the area the user named: the whole central coast is the bigger search; one of the two cities
 *  is that city's part of the Da Nang & Nha Trang search; anything else uses the two-city one. */
export function scopeFor(b: Brief): ScopeKey {
  const a = b.area ?? "";
  if (/central|coast|whole|vietnam/i.test(a)) return "central";
  const dn = /da\s*nang/i.test(a);
  const nt = /nha\s*trang/i.test(a);
  return dn && !nt ? "danang" : nt && !dn ? "nhatrang" : "dn";
}

/** The tiles-to-hotels sample of the prototype (its own pitch); any other product gets the general one. */
const TILES = /tile|gạch (?:ốp|lát|men)/i;
export const isTiles = (b: Brief) => TILES.test(b.product) && (b.target ?? "hotels").includes("hotel");

export type BriefOption = { value: string; title: string; recommended?: boolean };

/** The one follow-up: the agent's words (ending in the question) and its ↳ options. Values are "target|area". */
export function briefQuestion(b: Brief): { say: string; label: string; options: BriefOption[] } {
  const gap = briefGap(b);
  const what = b.product === "your product" ? "it" : b.product;
  // Named a place with no companies: said at once, with the countries it can look in. Nothing is searched or charged.
  if (b.noData && !b.area)
    return {
      say: `${noDataSay(b.noData)} Where should I look instead?`,
      label: "Where should I look instead?",
      options: SERVED.map((c) => ({ value: `${b.target ?? ""}|${c === "Philippines" ? "the Philippines" : c}`, title: c })),
    };
  if (gap === "area")
    return {
      say: `Got it: ${what === "it" ? b.target : `${what}, for ${b.target}`}. Where should I look first?`,
      label: "Where should I look first?",
      options: [
        { value: `${b.target}|Da Nang & Nha Trang`, title: "Da Nang & Nha Trang", recommended: true },
        { value: `${b.target}|the central coast`, title: "The whole central coast" },
      ],
    };
  // Hotels, restaurants, architects are buyers for the workspace's tiles only (designer 2026-12-15). Any other product:
  // the question alone, the user types who; no options the agent can't stand behind.
  const tiles = b.product === "your product" || TILES.test(b.product);
  if (gap === "target" && !tiles) return { say: `Got it: ${what === "it" ? b.area : `${what} in ${b.area}`}. Who buys it?`, label: "Who buys it?", options: [] };
  if (gap === "both" && !tiles) return { say: `Happy to help with ${what}. Who should I reach, and where?`, label: "Who should I reach, and where?", options: [] };
  if (gap === "target")
    return {
      say: `Got it: ${what === "it" ? b.area : `${what} in ${b.area}`}. Who buys it?`,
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
  return { ...b, target: b.target ?? (target || null), area: b.area ?? area, noData: undefined };
}

/** Not an answer to "who, and where": "not sure", "ok", a sentence about something else. */
const UNCLEAR = /^(?:yes|no|ok|okay|sure|not sure|maybe|any|both|all|everywhere|anywhere|idk|hi|hello|hey|help|thanks?|không|ko|chưa|không biết)\b|\b(?:don'?t know|i|i'm|we|my|our|you|me|is|are|what|how|why)\b/i;

/**
 * Words typed instead of a pick, read for who and where (and the product, when they say it). The buyers are the user's
 * own words ("Pet owners"), the place any case or Vietnamese; what they don't say stays missing and is asked again
 * (use-agent-run.ts), never filled with a guess (2026-12-16).
 */
export function fillFromText(b: Brief, raw: string): Brief {
  const text = clean(raw);
  if (hasSite(text)) return b;
  const more = readBrief(text);
  const gap = briefGap(b);
  const product = more.product !== "your product" ? more.product : b.product;
  // The whole job said again ("I sell soap to spas in Berlin"): it replaces what was read before.
  const again = more.product !== "your product" && more.target !== null;
  const who = buyersIn(text);
  const other = UNCLEAR.test(text) || isReply(text) || OTHER_JOB.test(text) || /^(?:reply|post|publish|clean|merge)\b/i.test(text);
  // A bare name with every word capitalised ("Hue", "Da Nang and Nha Trang") is a place; "Pet owners" is who. Asked only
  // for the place, any few words are one ("berlin").
  const bare = !who && /^[A-Z][\w'’-]*(?:\s+(?:and\s+|&\s+)?[A-Z][\w'’-]*)*$/.test(text);
  const place = placesIn(text, true) ?? (other ? null : bare ? tidyArea(text) : gap === "area" && !who && text.split(" ").length <= 4 ? tidyArea(title(text)) : null);
  const area = more.area ?? place;
  // A place alone ("Bangkok") never becomes the buyers: they stay missing and are asked next.
  const buyers = more.target ?? who ?? (other || bare || more.product !== "your product" ? null : whoIn(text));
  return servedOnly({ product, target: again ? more.target : (b.target ?? buyers), area: again ? (more.area ?? b.area) : (b.area ?? area) }, text);
}
