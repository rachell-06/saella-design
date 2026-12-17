// The agent's quick rewrites of a selected part of an email (the selection toolbar on the emails, agent detail
// panel, and the template Letter editor). Mock: deterministic phrase rules over the sample emails
// (lib/mock/agent-run.ts emailsFor) and the sample templates (lib/mock/templates.ts), no network; a
// selection no rule touches comes back unchanged and the toolbar says so instead of inventing a change.
// Backend: one call to the writing model with the selection, the action and the whole email as context, streamed.

export type RewriteAction = "improve" | "shorten" | "friendlier" | "formal" | "grammar";

type Rule = [RegExp, string];

// The rules follow the sample copy (PATTERNS 9.27): change the emails and these together. Each action should change
// any part of a sample email: the shared rules at the end of each list (greeting, sign-off, contractions) catch what
// the phrase rules miss. Never trade the plain voice for stock phrases (the banned list in PATTERNS 9.27).

const IMPROVE: Rule[] = [
  // agent emails (emailsFor)
  [/\bWe have a new glazed wall tile for hotels on the coast\b/g, "Our new glazed wall tile is made for hotels on the coast"],
  [/\bhas a new glazed wall tile for hotels on the coast\b/g, "has a new wall tile glazed for hotels on the coast"],
  [/\bAfter a year of sea air they still look new\b/g, "A year of sea air later, they look as they did on day one"],
  [/\bI have photos from that project if you want to see them\b/g, "I can send you photos from that project"],
  [/\bI have photos if you want them\b/g, "I can send photos"],
  [/\bOne more thing on the wall tiles\. /g, ""],
  [/\bthe quickest way to judge them is to try one\b/g, "they're easiest to judge in your own hands"],
  // templates and canned drafts
  [/\bbut you may not be the one who buys for\b/g, "but someone else may buy for"],
  [/\bIf it's someone else, a forward is all I need\b/g, "If so, could you forward it to them?"],
  [/\bIf someone else at (\S+) handles this, a forward is all I need\b/g, "If someone else at $1 buys tiles, could you forward this?"],
  [/\bso you can see the glazes in your own light\b/g, "so you can see the glazes in your rooms"],
  [/\bI'll hold the stock for you\b/g, "I'll keep the stock aside"],
  [/\bThe catalog shows our\b/g, "The catalog has our"],
  [/\bYour sample box is packed: /g, "Your sample box is ready: "],
  [/\bHotel prices are on one page here:/g, "Here are our hotel prices, on one page:"],
  [/\bI can send you samples at no cost\b/g, "the samples are on us"],
  // shared
  [/\bSend me an address\b/g, "Reply with an address"],
  [/\bCould I\b/g, "Can I"],
  [/\bShall I\b/g, "Can I"],
  [/\b(really|very|just|actually) /gi, ""],
];

const SHORTEN: Rule[] = [
  [/\s*\([^)]*\)/g, ""],
  [/\b(really|very|just|actually|quite|simply) /gi, ""],
  [/\bin order to\b/g, "to"],
  // agent emails
  [/, a tile workshop in Bat Trang/g, ""],
  [/, so white walls stay white between refits/g, ""],
  [/If you'd like to see the white gloss in one of (.+?)'s rooms, reply/g, "Reply"],
  [/, two streets from the beach,/g, ""],
  [/ I have photos from that project if you want to see them\./g, ""],
  [/: the white gloss and the stone finish, one of each size/g, ""],
  [/ It ships from our workshop the next working day\./g, ""],
  // templates and canned drafts
  [/, plus the matching bathroom pieces/g, ""],
  [/, with matching bathroom pieces/g, ""],
  [/, so you can check a glaze on site before you decide/g, ""],
  [/, and samples cost hotels nothing/g, "; samples cost nothing"],
  [/ in all eight glazes/g, ""],
  [/ of our Song Hong range/g, ""],
  [/: the celadon and the sand glaze, in both wall sizes/g, ""],
  [/ and starts at 280,000 VND per m²/g, ""],
  [/, laid out as full wall panels so you can see them at room scale/g, ""],
];

const FRIENDLIER: Rule[] = [
  // agent emails
  [/\bI'm (\w+) from\b/g, "$1 here, from"],
  [/\bWe have a new\b/g, "We've just made a new"],
  [/\bAfter a year of sea air they still look new\b/g, "A year of sea air later, they still look brand new"],
  [/\bI have photos from that project if you want to see them\./g, "Want to see that project? I've got photos."],
  [/\bOrders confirmed by December 15 keep 2026 prices\b/g, "If you order by December 15, you keep 2026 prices"],
  [/\bReply with an address\b/g, "Send me an address"],
  [/\bIf a price list is more useful to you than a sample, I can send that instead\b/g, "Rather see prices first? I can send the price list instead"],
  // templates
  [/\bOur 2027 price list starts on January 1\. /g, "Quick heads-up: our 2027 prices start on January 1. "],
  [/\bThanks for stopping by\b/g, "It was good to see you at"],
  [/\bI'm Linh and I look after\b/g, "Linh here. I look after"],
  [/\bsamples cost you nothing\.$/gm, "the samples are on us."],
  [/\bat no cost\b/g, "on us"],
  [/\bcost(s)? nothing\b/g, "are on us"],
  [/\bHotel prices are on one page here:/g, "Here's everything on hotel prices, on one page:"],
  [/\bYour sample box is packed\b/g, "Your sample box is packed and ready"],
  [/\bYou'll find us at\b/g, "Come and find us at"],
  // shared
  [/^Hello (?=\S)/gm, "Hi "],
  [/\bCould I\b/g, "Can I"],
  [/\bShall I\b/g, "Want me to"],
  [/\bShould I\b/g, "Want me to"],
  [/\bdo not\b/g, "don't"],
  [/\bI am\b/g, "I'm"],
  [/\bit is\b/g, "it's"],
  [/\bwe are\b/g, "we're"],
  [/\bWe have\b/g, "We've got"],
];

const FORMAL: Rule[] = [
  // greeting and sign-off
  [/^Hi team,/gm, "Hello,"],
  [/^Hi there,/gm, "Hello,"],
  [/^Hi (?=\S)/gm, "Dear "],
  [/^(Linh|Minh)$/gm, "Kind regards,\n$1"],
  // agent emails
  [/\bI'm (\w+) from\b/g, "My name is $1, from"],
  [/\bOne more thing on the wall tiles\./g, "A further note on our wall tiles."],
  [/\bI have photos from that project if you want to see them\b/g, "I can share photographs of that project on request"],
  [/\bI have photos if you want them\b/g, "Photographs are available on request"],
  [/\bSend me an address\b/g, "Please send me the delivery address"],
  [/\breply with an address\b/g, "please reply with the delivery address"],
  [/\bReply with an address\b/g, "Please reply with the delivery address"],
  [/\bA quick one: /g, ""],
  [/\bOne reply is enough either way\b/g, "A short reply is sufficient in either case"],
  // templates
  [/\bThanks for stopping by\b/g, "Thank you for visiting"],
  [/\ba forward is all I need\b/g, "I would be grateful if you could forward this message"],
  [/\bsamples cost (you|hotels) nothing\b/g, "samples are provided at no charge"],
  [/\bat no cost\b/g, "at no charge"],
  [/\bHotel prices are on one page here:/g, "Our hotel prices are summarised on one page:"],
  [/\bSend me the delivery address\b/g, "Please send me the delivery address"],
  [/\bPick up to six\b/g, "You may choose up to six"],
  [/^Would that help\?/gm, "Would that be of use?"],
  // shared
  [/\bdon't\b/g, "do not"],
  [/\bdoesn't\b/g, "does not"],
  [/\bthey're\b/g, "they are"],
  [/\bit's\b/g, "it is"],
  [/\bI'll\b/g, "I will"],
  [/\bI'm\b/g, "I am"],
  [/\bI've\b/g, "I have"],
  [/\b(w|W)e're\b/g, "$1e are"],
  [/\b(w|W)e've\b/g, "$1e have"],
  [/\byou're\b/g, "you are"],
  [/\b(w|W)e'll\b/g, "$1e will"],
  [/\bI'd\b/g, "I would"],
  [/\byou'd\b/g, "you would"],
  [/\bcan't\b/g, "cannot"],
  [/\b(Can|Could) I\b/g, "May I"],
  [/\b(Shall|Should) I\b/g, "Would you like me to"],
  [/\bWant (a|the)\b/g, "Would you like $1"],
];

const GRAMMAR: Rule[] = [
  [/ {2,}/g, " "],
  [/ +([,.;:?!])/g, "$1"],
  [/\bi\b/g, "I"],
  [/\b(\w+) \1\b/gi, "$1"],
];

const RULES: Record<RewriteAction, Rule[]> = { improve: IMPROVE, shorten: SHORTEN, friendlier: FRIENDLIER, formal: FORMAL, grammar: GRAMMAR };

/** The rewrite of `text` for `action`; the same text when nothing applies. */
export function rewrite(text: string, action: RewriteAction): string {
  let out = RULES[action].reduce((t, [re, to]) => t.replace(re, to), text);
  // Grammar: a sentence starts with a capital.
  if (action === "grammar") out = out.replace(/(^|[.?!]\s+)([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
  // Shorten with nothing to cut inside: drop the last of three or more sentences.
  if (action === "shorten" && out === text) {
    const sentences = text.match(/[^.?!]+[.?!]+\s*/g);
    if (sentences && sentences.length >= 3 && sentences.join("") === text) out = sentences.slice(0, -1).join("").trimEnd();
  }
  return out;
}
