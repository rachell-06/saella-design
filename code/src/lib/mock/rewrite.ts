// The agent's quick rewrites of a selected part of an email (the selection toolbar on the emails, agent detail
// panel, and the template Letter editor). Mock: deterministic phrase rules over the sample emails
// (lib/mock/agent-run.ts emailsFor) and the sample templates (lib/mock/templates.ts), no network; a
// selection no rule touches comes back unchanged and the toolbar says so instead of inventing a change.
// Backend: one call to the writing model with the selection, the action and the whole email as context, streamed.

export type RewriteAction = "improve" | "shorten" | "friendlier" | "formal" | "grammar";

type Rule = [RegExp, string];

const IMPROVE: Rule[] = [
  [/has launched a new range of/g, "has launched"],
  [/\bmade for\b/g, "built for"],
  [/they don't stain, fade or grow mould/g, "they resist stains, fading and mould"],
  [/\bhad a look at\b/g, "looked at"],
  [/The easiest next step is to see them in person: /g, "They're best judged in person: "],
  [/\bCould I\b/g, "Can I"],
  [/\bShall I\b/g, "Can I"],
  [/\bJust reply\b/g, "Reply"],
  [/A 2-page sheet covers/g, "A short 2-page sheet shows"],
  [/\b(really|very|just|actually) /gi, ""],
];

const SHORTEN: Rule[] = [
  [/\s*\([^)]*\)/g, ""],
  [/\b(really|very|just|actually|quite|simply) /gi, ""],
  [/\bin order to\b/g, "to"],
  [/has launched a new range of glazed wall tiles/g, "has new glazed wall tiles"],
  [/, and they're easy to clean between guests/g, ""],
  [/ Reply with an address and it goes out tomorrow\./g, ""],
  [/ covers how the glaze holds up in sea air and how fast we deliver/g, " covers the glaze and delivery"],
  [/The easiest next step is to see them in person: I can/g, "I can"],
  [/ of the white gloss and the stone finish/g, " of both finishes"],
  [/ Just reply with the address\./g, ""],
  [/, and samples are free for hotels/g, "; samples are free"],
];

const FRIENDLIER: Rule[] = [
  [/^Hello,/gm, "Hi there,"],
  [/\bCould I\b/g, "Can I"],
  [/\bShall I\b/g, "Want me to"],
  [/\bShould I\b/g, "Want me to"],
  [/\bI can send\b/g, "I'd be happy to send"],
  [/\bThe easiest next step is\b/g, "The easiest thing is"],
  [/\bReply with\b/g, "Just reply with"],
  [/\bdo not\b/g, "don't"],
  [/\bI am\b/g, "I'm"],
  [/\bit is\b/g, "it's"],
  [/\bwe are\b/g, "we're"],
];

const FORMAL: Rule[] = [
  [/^(Hi there|Hi|Hello),/gm, "Dear team,"],
  [/\bdon't\b/g, "do not"],
  [/\bdoesn't\b/g, "does not"],
  [/\bthey're\b/g, "they are"],
  [/\bit's\b/g, "it is"],
  [/\bI'll\b/g, "I will"],
  [/\bI'm\b/g, "I am"],
  [/\bwe're\b/g, "we are"],
  [/\b(w|W)e'll\b/g, "$1e will"],
  [/\bI'd\b/g, "I would"],
  [/\bcan't\b/g, "cannot"],
  [/\b(Can|Could) I\b/g, "May I"],
  [/\b(Shall|Should) I\b/g, "Would you like me to"],
  [/\bWant a\b/g, "Would you like a"],
  [/\bJust reply\b/g, "Please reply"],
  [/(^|\. )Reply with\b/g, "$1Please reply with"],
  [/\bhad a look at\b/g, "reviewed"],
  [/\bsee them in person\b/g, "see them first-hand"],
  [/\bgoes out tomorrow\b/g, "will be dispatched tomorrow"],
  [/\bI can send\b/g, "I would be glad to send"],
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
