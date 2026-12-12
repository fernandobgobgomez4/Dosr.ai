// No referral lines on normal answers (C9). Run: node supabase/functions/coach-reply/doctorLines.check.ts
import { stripDoctorLines } from './doctorLines.ts';

let fails = 0;
const check = (what: string, got: string, want: string) => {
  const ok = got === want;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) {
    console.log(`     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`);
    fails++;
  }
};
const same = (what: string, s: string) => check(what, stripDoctorLines(s), s);

// Stripped: a stock referral sentence on a normal answer.
check(
  'training answer: trailing referral goes',
  stripDoctorLines('Hit 3 sets of 8 on squat Monday, then add 2.5 kg next week. As always, consult your physician before starting a new program.'),
  'Hit 3 sets of 8 on squat Monday, then add 2.5 kg next week.',
);
check(
  'food answer: referral in the middle goes, the rest stays word for word',
  stripDoctorLines('You are 40 g short on protein today. Talk to a healthcare professional about your diet. A 200 g chicken breast at dinner closes it.'),
  'You are 40 g short on protein today. A 200 g chicken breast at dinner closes it.',
);
check(
  'list item that is only a referral goes whole',
  stripDoctorLines('Tonight:\n- Lights out by 23:00\n- Ask your GP if poor sleep continues\n- Log your weight at 7:00'),
  'Tonight:\n- Lights out by 23:00\n- Log your weight at 7:00',
);
check(
  'general compound info: provider line goes',
  stripDoctorLines('BPC-157 is a peptide fragment studied mostly in animals for tissue repair. Check with your medical provider before using it.'),
  'BPC-157 is a peptide fragment studied mostly in animals for tissue repair.',
);

// Kept as is.
same('dosing refusal keeps its provider line', "I can't tell you what dose to take. That's a call for a licensed healthcare provider. What I can do is show you how your logged doses line up week to week.");
same('symptoms reply keeps "seek care"', 'Chest pain after a dose is not something to push through. Stop taking it and seek medical care now, or call 911 if it is severe. Talk to your doctors before your next dose.');
same('no referral: untouched', 'Your streak is 6 days. Log a meal before 20:00 to keep the flame.');
same('a provider named without a "go ask" verb stays', 'Your physician-prescribed TRT shows up on the Stack card every Monday.');
same('a reply that is only a referral is never emptied', 'Please consult your physician.');
check('plural "doctors" is caught too', stripDoctorLines('Rest 2 min between sets. Doctors say to check with your doctors first.'), 'Rest 2 min between sets.');

console.log(fails ? `\n${fails} FAIL` : '\nall passed');
if (fails) process.exit(1);
