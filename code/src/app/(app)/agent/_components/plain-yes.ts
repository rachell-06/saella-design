// Is what the user typed at a card a plain OK? One answer for every gate (the outreach plan, the review of email 1, the
// reply, the next batch, a task's Plan and Review), because a yes here sends, posts or charges (P0, 2026-12-16: "yes but
// change the subject first" and "đừng gửi" went out). The rule: the WHOLE message must be a yes in English or Vietnamese,
// the card's own action ("send it", "gửi đi") or its button's words, with nothing but polite filler around it. Any other
// word makes it a change, a question or a no, and the card stays open. Mock: words, not NLU.

/** Lower case, no Vietnamese marks, no punctuation. "đúng" (right) would read as "đừng" (don't) without its marks, so it
 *  becomes "yes" first; "nó" (it) would read as "no". */
export const fold = (t: string) =>
  t
    .toLowerCase()
    .replace(/👍|✅/g, " yes ")
    .replace(/đúng/g, "yes")
    .replace(/(^|\s)nó(?=\s|$)/g, "$1it")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();

const YES =
  "yes|yeah|yep|yup|ok|okay|okey|oke|oki|k|sure|sure thing|fine|thats fine|no problem|go|go ahead|go for it|go on|proceed|do it|do that|do so|lets go|lets do it|lets do this|" +
  "looks? (?:good|great|fine|right|perfect)|sounds (?:good|great|fine|perfect)|all good|good to go|i approve|approved?|confirm|confirmed|i agree|agreed?|correct|absolutely|definitely|of course|im happy with (?:it|that|this)|" +
  "dong y|duoc|duoc roi|duoc do|on roi|on do|on day|on|co|vang|da|u|uh|chuan|chuan roi|yes roi|tot|tot roi|duyet|duyet di|chot|chot di|nhat tri|xac nhan|tien hanh|trien|trien khai|lam|lam di|bat dau|bat dau di";
/** Around a yes, never a yes by themselves. No "not", "but", "only", "first", "if": those are never filler. */
const FILLER =
  "please|pls|plz|thanks|thank you|thank u|thx|great|perfect|cool|nice|good|awesome|excellent|all right|alright|right|now|right now|then|and|so|just|you can|you may|lets|i think|it|that|this|its|all|all of them|them|very good|saella|hi|hey|" +
  "di|nhe|nha|nhen|a|luon|ngay|em|ban|anh|chi|giup|minh|toi|cho|cam on|roi|do|hay";
/** What the card's action is done to: "send them", "publish the post", "gửi hết". */
const OBJECT =
  "it|them|this|that|these|those|all|it all|them all|all of them|all of it|everything|(?:the |all the |all |my )?(?:emails?|batch|next batch|posts?|repl(?:y|ies)|drafts?|duplicates|pairs)|het|tat ca|chung|thoi|email|mail|bai|bai viet|tra loi|lo tiep|lo tiep theo";
const CONTINUE =
  "continue|resume|carry on|keep going|keep sending|go on|go ahead|(?:send|publish|post|merge|do|finish) the (?:rest|others|remaining)|finish|finish it|tiep|tiep tuc|tiep tuc (?:gui|dang|gop)|chay tiep|lam tiep|(?:gui|dang|gop) (?:tiep|not|phan con lai|het phan con lai)";

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The whole text is made of these phrases, at least one of them from `core`. */
function only(text: string, core: string, around: string) {
  const t = fold(text);
  // A plain yes is short; a long message says more than that.
  if (!t || t.split(" ").length > 14 || /\?\s*$/.test(text)) return false;
  // The rest of the message before and after one core phrase: only core or filler phrases.
  return new RegExp(`^(?:(?:${core}|${around}) )*(?:${core})(?: (?:${core}|${around}))*$`).test(t);
}

/** The verbs of a gate in both languages, by its action. */
export const GATE_VERBS = {
  write: ["write", "start", "viet"],
  start: ["start", "run", "chay"],
  send: ["send", "gui"],
  next: ["start", "send", "write", "do", "gui", "viet"],
  schedule: ["schedule", "publish", "post", "dang", "len lich"],
  publish: ["publish", "post", "share", "dang"],
  merge: ["merge", "gop"],
  save: ["save", "luu"],
} as const;
export type GateAction = keyof typeof GATE_VERBS;

/**
 * True only when the whole message is a plain yes for this gate: "yes", "ok gửi đi", "send them, thanks", or the button's
 * own words (`label`: "Send to 50 hotels"). "now" is filler except where the card has a time of its own (`schedule`:
 * "publish now" there asks for another time).
 */
export function isPlainYes(text: string, action: GateAction, label = ""): boolean {
  if (action === "schedule" && /\b(now|ngay)\b/.test(fold(text))) return false;
  const verbs = GATE_VERBS[action].join("|");
  const button = fold(label);
  const act = `(?:${verbs})(?: (?:${OBJECT}))?`;
  return only(text, [button && esc(button), act, YES].filter(Boolean).join("|"), FILLER);
}

/** A no and nothing else ("no thanks", "not now", "để sau"): the Next batch card's "Not now". */
export const isPlainNo = (text: string) =>
  only(text, "no|nope|nah|no need|not now|not today|not this time|later|maybe later|skip|skip it|khong|khong can|de sau|thoi|luc khac", FILLER);

/** "Continue", "send the rest", "gửi tiếp": picks up what Stop paused. */
export const isContinue = (text: string) => only(text, CONTINUE, `${YES}|${FILLER}`);

/** A no, or a not yet: "wait", "don't send", "later", "chưa", "để sau". Read after the changes a card knows ("no price"). */
export const isRefusal = (text: string) =>
  /\b(no|nope|nah|not|dont|do not|never|wait|hold|later|stop|cancel|pause|hang on|khong|dung|chua|khoan|doi|huy|thoi|de sau|gui sau|dang sau|lat nua|hoan|ko)\b/.test(fold(text)) &&
  !/\b(dont|do not|dung) (stop|dung|worry)\b/.test(fold(text));

/** A no with nothing else to do in it; "merge them but not the Hilton ones" also asks for a change. */
export const isJustNo = (text: string) => isRefusal(text) && fold(text).split(" ").length <= 5 && !/\b(?:but|except|only|instead|nhung|chi|tru)\b/.test(fold(text));

/** A question, not an order: ends in "?" or opens with a question word. */
export const isAsking = (text: string) => /\?\s*$/.test(text) || /^(what|which|how|why|who|where|when)\b/i.test(text.trim());

/** The parts of a message, so a part nobody could do can be named. "4 and 5 star" stays whole. */
export const partsOf = (text: string) =>
  text
    .split(/[,;.!?]+(?:\s+|$)|(?<!\d)\s+(?:and|but|then|also|và|nhưng)\s+(?!\d)/i)
    .map((x) => x.replace(/^(?:and|but|then|also|và|nhưng)\s+/i, "").trim())
    .filter((x) => x && !only(x, `${YES}|${FILLER}`, FILLER));
