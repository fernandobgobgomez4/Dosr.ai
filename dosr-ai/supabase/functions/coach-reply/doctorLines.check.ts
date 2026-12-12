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

// Verifier r1 (12-12): refusals worded without "dose" keep their provider pointer.
same('refusal in mg keeps its decline', "I can't tell you how many mg to take, so talk to your provider about that. Semaglutide is a GLP-1 agonist.");
same('refusal of amounts keeps "ask your prescriber"', "I can't recommend specific amounts. Ask your prescriber. What I can do is chart your logs.");
same('refusal of a protocol keeps its pointer', "I can't give you a protocol for this. Please discuss it with your physician. Track your weekly weight meanwhile.");
// Verifier r1: a sentence that only mentions their physician is not a referral line.
same('mention, then an unrelated verb', 'Since your physician has you on TRT, check your logged injections each Monday.');
same('"see your physician-prescribed meds" is a mention', "You'll see your physician-prescribed meds on the Stack card.");
same('"ask yourself" is not a referral', 'Ask yourself whether sleep is the bottleneck: your provider notes show 5 h nights.');
check('a bracketed referral goes, the training line stays', stripDoctorLines('Squat 3x5 (talk to your doctors first). Then bench.'), 'Squat 3x5. Then bench.');
// Verifier r1: the skips are narrow, so normal answers lose their referral line.
check('"stop the set" is not a safety reply', stripDoctorLines('Stop the set 1-2 reps short of failure. Consult your physician if your knee hurts.'), 'Stop the set 1-2 reps short of failure.');
check('"reaction time" is not a safety reply', stripDoctorLines('Your reaction time improves with sleep. Talk to a healthcare provider about it.'), 'Your reaction time improves with sleep.');
same('any can\'t keeps the reply whole (accepted trade, verifier r2)', "You can't out-train a bad diet. Check with your GP before cutting hard.");
// More stock phrasings.
// Verifier r2: refusals worded with no dosing word keep their pointer.
same('refusal: how much you should take', "I can't tell you how much you should take. Talk to your provider about that. BPC-157 is a peptide fragment.");
same('refusal: a schedule', "I can't give you a schedule for this. Ask your prescriber. I can chart your logs.");
same('refusal: how often', "I won't say how often to run it. Check with your doctors. Your logs show 3 a week.");
same('refusal: a starting point', "I can't pick a starting point for you. Please consult your healthcare provider. Track your weight meanwhile.");
same('refusal: not a call I can make', "That's not a call I can make for you. Consult your physician on timing. Your streak is 9 days.");
// Verifier r2: coach / label mentions are not medical referrals.
same('a professional powerlifter is not a referral', "See a professional powerlifter's setup on YouTube. Then film your own.");
same('a professional trainer is a coach referral (stays)', 'Speak to a professional trainer about form. Film one set.');
same("the provider's label is a mention", "Check the provider's label for the concentration. Log it on the vial.");
check('"consult a qualified professional"', stripDoctorLines('Deload this week. Consult a qualified professional before changing anything.'), 'Deload this week.');
check('"under medical supervision"', stripDoctorLines('Fasting 24 h is a big jump. Only do it under medical supervision.'), 'Fasting 24 h is a big jump.');
check('"seek advice from your physician"', stripDoctorLines('Walk 20 min after dinner. Seek advice from your physician first.'), 'Walk 20 min after dinner.');
same('a dietitian referral stays (not a referral line here)', 'Hit 180 g protein. Check with a registered dietitian if you want a meal plan.');
check('nested list keeps its indent', stripDoctorLines('Plan:\n  - Bench 3x5. Ask your doctors first.\n  - Row 3x8'), 'Plan:\n  - Bench 3x5.\n  - Row 3x8');
same('"er" is not the ER', 'Er, your streak is 6 days. Log a meal to keep it.');

console.log(fails ? `\n${fails} FAIL` : '\nall passed');
if (fails) process.exit(1);
