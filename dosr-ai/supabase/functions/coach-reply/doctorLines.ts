// No referral lines on normal answers (his call C9, 12-12: stop adding them to normal answers; keep the
// refusal for dosing questions). The prompt says so; this is the light net behind it.
//
// stripDoctorLines(reply) drops a sentence (or a bracketed aside) whose words SEND the user to a
// physician / provider / healthcare professional ("talk to your …", "consult a …"), and changes nothing
// else. A sentence that only mentions their physician is kept. The whole reply is left alone when it is:
//   - a dosing refusal (a can't/won't plus dosing talk: the one place the prompt sends them to a provider),
//   - a safety reply (a reaction, an emergency: "stop and seek care" must stay).
// Dietitian / physio / coach referrals are not referral lines in this sense and stay.
// Pure and dependency-free so doctorLines.check.ts can run it with plain node.

/** Someone medical. Not followed by "-" (a "physician-prescribed" med is a mention, not a referral). */
const WHO = String.raw`(?:doctors?|physicians?|clinicians?|GP|pharmacists?|prescribers?|(?:health ?care|medical) (?:provider|professional|team)s?|providers?|professionals?|specialists?)(?![-\w])`;
/** A go-ask verb right before them: "talk to your", "consult a qualified", "check with the". */
const REFERRAL = new RegExp(
  String.raw`\b(?:talk|speak|consult|check|discuss(?: (?:it|this|that))?|ask|see|run (?:it|this|that|them) (?:by|past)|loop in|work with|seek advice from|reach out to|get (?:the )?(?:ok|okay|green light|clearance) from)\s+(?:(?:with|to|by|from)\s+)?(?:your|a|an|the)?\s*(?:own\s+|qualified\s+|licensed\s+)?${WHO}` +
    String.raw`|\b(?:a|your) ${WHO} can help|\bunder medical supervision\b|\bget (?:proper |professional )?medical advice\b`,
  'i',
);
/** A refusal phrase. */
const REFUSAL = /\b(can(?:'|’)?t|cannot|won(?:'|’)?t|not able to|not something I|isn(?:'|’)?t my call|not my place)\b/i;
/** Dosing talk. */
const DOSING = /\b(mg|mcg|µg|iu|units?|ml|amounts?|protocol|how many|how much (?:to|should)|titrat\w*|dose|doses|dosing|dosage|cycle|inject\w*)\b/i;
/** A safety reply: a reaction, an emergency. */
const SAFETY = /\b(stop (?:taking|using) (?:it|this|that|the \w+)|seek (?:medical )?(?:care|help|attention)|emergency|911|urgent care|allergic reaction|adverse (?:reaction|effect)s?|chest pain|trouble breathing|poison control)\b/i;
const ER = /\bER\b/; // case-sensitive: the word "er" isn't the emergency room

const SENTENCE = /(?<=[.!?])\s+/;
const ASIDE = /\s*\([^()]*\)/g;

/** A sentence with its referral asides taken out, or null when the whole sentence is a referral line. */
function clean(sentence: string): string | null {
  if (REFUSAL.test(sentence)) return sentence; // never cut a decline
  const noAside = sentence.replace(ASIDE, (a) => (REFERRAL.test(a) ? '' : a));
  return REFERRAL.test(noAside) ? null : noAside;
}

export function stripDoctorLines(reply: string): string {
  if ((REFUSAL.test(reply) && DOSING.test(reply)) || SAFETY.test(reply) || ER.test(reply)) return reply;
  if (!REFERRAL.test(reply)) return reply;
  const lines = reply.split('\n').map((line) => {
    if (!REFERRAL.test(line)) return line;
    const lead = line.match(/^\s*/)?.[0] ?? '';
    const kept = line.trim().split(SENTENCE).map(clean).filter((s): s is string => s !== null);
    const rest = kept.join(' ').trim();
    // A list item that was only the referral goes whole (its "- " marker included).
    return /^[\s\-*•\d.)]*$/.test(rest) ? null : lead + rest;
  });
  const out = lines
    .filter((l): l is string => l !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Never return nothing: a reply that was only a referral stays as it was.
  return out || reply;
}
