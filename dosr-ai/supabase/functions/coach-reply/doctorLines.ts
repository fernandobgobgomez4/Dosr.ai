// No referral lines on normal answers (his call C9, 12-12: stop adding them to normal answers; keep the
// refusal for dosing questions). The prompt says so; this is the light net behind it.
//
// stripDoctorLines(reply) drops any sentence that sends the user to a physician / provider / healthcare
// professional, and changes nothing else. It leaves the whole reply alone when it is:
//   - a dosing refusal (the one place the prompt sends them to a licensed provider), or
//   - a safety reply (symptoms, a reaction, an emergency: "stop and seek care" must stay).
// Pure and dependency-free so doctorLines.check.ts can run it with plain node.

/** Someone medical the reply could send them to. */
const WHO = /\b(doctors?|physicians?|clinicians?|GP|pharmacists?|prescribers?|(?:health ?care|medical) (?:provider|professional|team)s?|providers?)\b/i;
/** The stock "go ask them" verbs. */
const SEND = /\b(talk|speak|consult|ask|check|discuss|run (?:it|this|that|them) (?:by|past)|loop in|work with|see|reach out|get (?:the )?(?:ok|okay|green light|clearance))\b/i;
/** A dosing refusal: a "can't / won't" near a dosing word. */
const DOSING_REFUSAL = /\b(can(?:'|’)?t|cannot|won(?:'|’)?t|not able to|not something I|I don(?:'|’)?t)\b[^.!?\n]{0,100}\b(dose|doses|dosing|dosage|schedule|titrat\w*|cycle|how much)\b/i;
/** A safety reply: symptoms, a reaction, an emergency. */
const SAFETY = /\b(stop (?:taking|using|the)|seek (?:medical )?(?:care|help|attention)|emergency|911|urgent care|ER\b|adverse|allergic|reaction|chest pain|trouble breathing|poison control)\b/i;

const isReferral = (sentence: string) => WHO.test(sentence) && SEND.test(sentence);

export function stripDoctorLines(reply: string): string {
  if (DOSING_REFUSAL.test(reply) || SAFETY.test(reply)) return reply;
  if (!reply.split('\n').some((l) => l.split(/(?<=[.!?])\s+/).some(isReferral))) return reply;
  const lines = reply.split('\n').map((line) => {
    const parts = line.split(/(?<=[.!?])\s+/);
    const kept = parts.filter((s) => !isReferral(s));
    if (kept.length === parts.length) return line;
    const rest = kept.join(' ').trim();
    // A list item that was only the referral goes whole (its "- " marker included).
    return /^[\s\-*•\d.)]*$/.test(rest) ? null : rest;
  });
  const out = lines
    .filter((l): l is string => l !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Never return nothing: a reply that was only a referral stays as it was.
  return out || reply;
}
