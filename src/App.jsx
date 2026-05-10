import { useState, useEffect, useRef } from "react";

// ─── HAPTICS ──────────────────────────────────────────────────────────────────
// Browser vibration API. Works on Android Chrome/Edge/Firefox. iOS Safari
// blocks it for privacy reasons — calls are silently no-op there.
// When porting to native iOS via Capacitor/RN, swap impl for Haptics.impactAsync().
const haptic = (intensity = "light") => {
  if (typeof navigator === "undefined" || !navigator.vibrate) return;
  const patterns = {
    tick:    [3],          // sub-perceptual, used for hover transitions
    light:   [8],          // FAB tap, sector hover
    medium:  [14],         // sector commit, stack add
    heavy:   [22],         // dose log success, important confirms
    soft:    [6],          // close / cancel
    double:  [8, 40, 8],   // success bursts
    success: [10, 60, 22], // double-tap then a confirming pulse — submission success
    error:   [40, 60, 40], // long-short-long warning pattern
  };
  try { navigator.vibrate(patterns[intensity] || patterns.light); } catch {}
};

// ─── PERSISTENCE ──────────────────────────────────────────────────────────────
// Wraps useState with localStorage backing. In environments where storage is
// blocked (Anthropic artifact preview, sandboxed iframes), it silently falls
// back to in-memory state. Same code works unchanged in any real deployment.
const usePersistentState = (key, initial) => {
  const storageKey = `dosr_${key}`;
  const [value, setValue] = useState(() => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = window.localStorage?.getItem(storageKey);
      if (raw === null || raw === undefined) return initial;
      const parsed = JSON.parse(raw);
      // Restore Set instances (for things like favorites)
      if (parsed && parsed.__set === true && Array.isArray(parsed.values)) {
        return new Set(parsed.values);
      }
      return parsed;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const serializable = value instanceof Set
        ? { __set: true, values: [...value] }
        : value;
      window.localStorage?.setItem(storageKey, JSON.stringify(serializable));
    } catch {
      // Storage blocked — silently no-op. Hook still functions as plain useState.
    }
  }, [storageKey, value]);
  return [value, setValue];
};

const C = {
  bg:      "#070709",
  surface: "#0e0e11",
  card:    "#15151a",
  cardHi:  "#1a1a20",
  border:  "#22222a",
  borderHi:"#2d2d36",
  em:      "#10b981",
  emHi:    "#34d399",
  emGlow:  "rgba(16,185,129,0.35)",
  emDim:   "rgba(16,185,129,0.12)",
  emLine:  "rgba(16,185,129,0.28)",
  red:     "#ef4444",
  redDim:  "rgba(239,68,68,0.12)",
  redLine: "rgba(239,68,68,0.28)",
  amber:   "#f59e0b",
  amberDim:"rgba(245,158,11,0.12)",
  amberLine:"rgba(245,158,11,0.28)",
  violet:  "#a78bfa",
  cyan:    "#22d3ee",
  white:   "#ffffff",
  text:    "#dcdce0",
  muted:   "#52525b",
  mutedHi: "#71717a",
  sub:     "#1c1c22",
  font:    "'Geist', 'Inter', -apple-system, sans-serif",
  mono:    "'Geist Mono', 'JetBrains Mono', ui-monospace, monospace",
};

// Category color tags — research: distinctive iconography/color triggers curiosity (UXDA dopamine design)
const CAT_COLOR = {
  healing: C.em, gut: C.em, tendon: C.em,
  recovery: C.cyan, inflammation: C.cyan,
  "GH pulse": C.violet, sleep: C.violet, "GH release": C.violet, anabolic: C.violet,
  anxiety: C.amber, cognition: C.amber,
  immune: C.cyan, antiviral: C.cyan,
};

// ─── DATA ─────────────────────────────────────────────────────────────────────
const PEPTIDES = [
  { id:1, name:"BPC-157",          dose:"250mcg", freq:"2x daily",  hl:"~4h",  status:"on-track", warn:null,               tags:["healing","gut","tendon"]   },
  { id:2, name:"TB-500",           dose:"2mg",    freq:"2x / week", hl:"~48h", status:"due",      warn:"Dose due now",     tags:["recovery","inflammation"]  },
  { id:3, name:"Ipamorelin",       dose:"200mcg", freq:"3x daily",  hl:"~2h",  status:"on-track", warn:null,               tags:["GH pulse","sleep"]         },
  { id:4, name:"CJC-1295 no DAC",  dose:"100mcg", freq:"3x daily",  hl:"~30m", status:"missed",   warn:"Missed — log now", tags:["GH release","anabolic"]    },
  { id:5, name:"Selank",           dose:"300mcg", freq:"2x daily",  hl:"~1h",  status:"on-track", warn:null,               tags:["anxiety","cognition"]      },
  { id:6, name:"Thymosin Alpha-1", dose:"1.5mg",  freq:"2x / week", hl:"~2h",  status:"logged",   warn:null,               tags:["immune","antiviral"]       },
];

// ─── COMPOUND LIBRARY — 200+ compounds across 12 categories ───────────────────
// cat: peptide | sarm | steroid | glp1 | ai | prolactin | fgfr3 | hormone | medication | vitamin | supplement
// route: SubQ, IM, oral, sublingual, transdermal, IV, intranasal, topical
// Each compound has: id, name, cat, cls, hl (half-life), risk, unit, defaultRoute, desc
const LIBRARY = [
  // ── PEPTIDES ──
  { id:1,   name:"BPC-157",          cat:"peptide", cls:"Stable peptide",     hl:"~4h",    risk:"Low",    unit:"mcg", route:"SubQ",       desc:"Body protection compound. Accelerates healing of tendons, gut lining, and muscle tissue via growth factor signalling." },
  { id:2,   name:"TB-500",           cat:"peptide", cls:"Thymosin β4 frag",   hl:"~48h",   risk:"Low",    unit:"mg",  route:"SubQ",       desc:"Promotes cell migration and angiogenesis. Used for soft-tissue injury recovery and anti-inflammatory effects." },
  { id:3,   name:"Ipamorelin",       cat:"peptide", cls:"GHRP",               hl:"~2h",    risk:"Low",    unit:"mcg", route:"SubQ",       desc:"Selective GH secretagogue with minimal cortisol or prolactin bleed. Ideal for long-term pulsatile GH support." },
  { id:4,   name:"CJC-1295 no DAC",  cat:"peptide", cls:"GHRH analogue",      hl:"~30min", risk:"Low",    unit:"mcg", route:"SubQ",       desc:"Amplifies natural GH pulses. Stack with Ipamorelin for synergistic GH release." },
  { id:5,   name:"CJC-1295 DAC",     cat:"peptide", cls:"GHRH analogue",      hl:"~8d",    risk:"Low",    unit:"mcg", route:"SubQ",       desc:"DAC-linked variant with extended half-life. Once-weekly dosing creates a 'GH bleed' effect." },
  { id:6,   name:"GHRP-2",           cat:"peptide", cls:"GHRP",               hl:"~17min", risk:"Low",    unit:"mcg", route:"SubQ",       desc:"Strong GH secretagogue. Higher cortisol and prolactin response than Ipamorelin. Hunger pang is common." },
  { id:7,   name:"GHRP-6",           cat:"peptide", cls:"GHRP",               hl:"~30min", risk:"Low",    unit:"mcg", route:"SubQ",       desc:"Older GHRP with strong appetite stimulation. Useful for bulking phases or appetite issues." },
  { id:8,   name:"Sermorelin",       cat:"peptide", cls:"GHRH analogue",      hl:"~12min", risk:"Low",    unit:"mcg", route:"SubQ",       desc:"GHRH 1-29. Stimulates pituitary GH release. Often prescribed for adult GH deficiency." },
  { id:9,   name:"Tesamorelin",      cat:"peptide", cls:"GHRH analogue",      hl:"~26min", risk:"Low",    unit:"mg",  route:"SubQ",       desc:"FDA-approved for HIV-related lipodystrophy. Strong visceral fat reduction." },
  { id:10,  name:"HGH (Somatropin)", cat:"peptide", cls:"Growth hormone",     hl:"~3h",    risk:"Medium", unit:"IU",  route:"SubQ",       desc:"Recombinant human GH. Powerful for body composition and recovery; can cause water retention and IGF-1 elevation." },
  { id:11,  name:"IGF-1 LR3",        cat:"peptide", cls:"Growth factor",      hl:"~20h",   risk:"Medium", unit:"mcg", route:"SubQ",       desc:"Long-Arg3 IGF-1 with extended activity. Site-specific muscle growth potential; risk of hypoglycaemia." },
  { id:12,  name:"Hexarelin",        cat:"peptide", cls:"GHRP",               hl:"~55min", risk:"Low",    unit:"mcg", route:"SubQ",       desc:"Strongest GH-releasing GHRP. Tachyphylaxis can develop quickly — short cycles only." },
  { id:13,  name:"PT-141",           cat:"peptide", cls:"Melanocortin",       hl:"~6h",    risk:"Medium", unit:"mg",  route:"SubQ",       desc:"Bremelanotide. Central-acting peptide for libido. Monitor blood pressure — transient increases are common." },
  { id:14,  name:"Melanotan II",     cat:"peptide", cls:"Melanocortin",       hl:"~2h",    risk:"Medium", unit:"mcg", route:"SubQ",       desc:"Activates MC1R for tanning and appetite suppression. Careful titration required — nausea common." },
  { id:15,  name:"Epithalon",        cat:"peptide", cls:"Tetrapeptide",       hl:"~1h",    risk:"Low",    unit:"mg",  route:"SubQ",       desc:"Telomerase activator associated with longevity research and circadian rhythm normalisation." },
  { id:16,  name:"Selank",           cat:"peptide", cls:"Anxiolytic",         hl:"~1h",    risk:"Low",    unit:"mg",  route:"intranasal", desc:"Synthetic tuftsin analogue. Reduces anxiety and improves cognitive clarity without sedation or dependency." },
  { id:17,  name:"Semax",            cat:"peptide", cls:"Nootropic",          hl:"~1h",    risk:"Low",    unit:"mg",  route:"intranasal", desc:"ACTH analogue. Boosts BDNF, focus, and resilience to stress. Russian-developed, intranasal-administered." },
  { id:18,  name:"LL-37",            cat:"peptide", cls:"Antimicrobial",      hl:"~2h",    risk:"Medium", unit:"mcg", route:"SubQ",       desc:"Cathelicidin-derived peptide with broad antimicrobial and immunomodulatory properties." },
  { id:19,  name:"Thymosin Alpha-1", cat:"peptide", cls:"Immunomodulator",    hl:"~2h",    risk:"Low",    unit:"mg",  route:"SubQ",       desc:"Modulates T-cell function. Used for chronic infections, autoimmune support, and immune resilience." },
  { id:20,  name:"DSIP",             cat:"peptide", cls:"Neuropeptide",       hl:"~1h",    risk:"Low",    unit:"mg",  route:"SubQ",       desc:"Delta sleep-inducing peptide. Modulates sleep architecture, reduces cortisol, may improve REM quality." },
  { id:21,  name:"AOD-9604",         cat:"peptide", cls:"GH fragment",        hl:"~4h",    risk:"Low",    unit:"mcg", route:"SubQ",       desc:"hGH 176-191 fragment. Lipolytic without IGF-1 elevation. Slow but clean fat-loss effect." },
  { id:22,  name:"5-Amino-1MQ",      cat:"peptide", cls:"NNMT inhibitor",     hl:"~6h",    risk:"Low",    unit:"mg",  route:"oral",       desc:"NNMT inhibitor that increases NAD+ in adipocytes. Anti-obesity research focus." },
  { id:23,  name:"GHK-Cu",           cat:"peptide", cls:"Copper peptide",     hl:"~1h",    risk:"Low",    unit:"mg",  route:"SubQ",       desc:"Stimulates collagen synthesis, wound healing, and anti-inflammatory pathways. Popular in skin and hair protocols." },
  { id:24,  name:"KPV",              cat:"peptide", cls:"α-MSH fragment",     hl:"~1h",    risk:"Low",    unit:"mcg", route:"SubQ",       desc:"Tripeptide derived from α-MSH. Anti-inflammatory, particularly in gut and skin." },
  { id:25,  name:"MOTS-c",           cat:"peptide", cls:"Mitochondrial",      hl:"~2h",    risk:"Low",    unit:"mg",  route:"SubQ",       desc:"Mitochondrial-derived peptide. Supports metabolic health, exercise capacity, and insulin sensitivity." },
  { id:26,  name:"SS-31",            cat:"peptide", cls:"Mitochondrial",      hl:"~3h",    risk:"Low",    unit:"mg",  route:"SubQ",       desc:"Elamipretide. Targets cardiolipin to restore mitochondrial function. Researched in heart failure." },
  { id:27,  name:"Adipotide",        cat:"peptide", cls:"Anti-angiogenic",    hl:"~3h",    risk:"High",   unit:"mg",  route:"SubQ",       desc:"Targets adipose vasculature. Significant fat loss but raised concerns over kidney safety." },
  { id:28,  name:"Cagrilintide",     cat:"peptide", cls:"Amylin analogue",    hl:"~7d",    risk:"Medium", unit:"mg",  route:"SubQ",       desc:"Long-acting amylin analogue. Often paired with semaglutide for synergistic appetite control." },

  // ── SARMs ──
  { id:40,  name:"Ostarine (MK-2866)", cat:"sarm", cls:"SARM",               hl:"~24h",   risk:"Medium", unit:"mg",  route:"oral",       desc:"Mild SARM, popular for cutting and recomp. Suppression possible at higher doses or longer cycles." },
  { id:41,  name:"Ligandrol (LGD-4033)", cat:"sarm", cls:"SARM",             hl:"~24h",   risk:"Medium", unit:"mg",  route:"oral",       desc:"Strong anabolic SARM. Notable suppression of natural test. Often used for bulking." },
  { id:42,  name:"RAD-140 (Testolone)", cat:"sarm", cls:"SARM",              hl:"~16h",   risk:"High",   unit:"mg",  route:"oral",       desc:"Potent SARM with hepatotoxicity reports. Aggressive strength gains, significant suppression." },
  { id:43,  name:"Cardarine (GW-501516)", cat:"sarm", cls:"PPARδ agonist",   hl:"~24h",   risk:"Medium", unit:"mg",  route:"oral",       desc:"Endurance-focused. Animal studies showed cancer concerns at very high doses; human risk debated." },
  { id:44,  name:"MK-677 (Ibutamoren)", cat:"sarm", cls:"GH secretagogue",   hl:"~24h",   risk:"Medium", unit:"mg",  route:"oral",       desc:"Oral GH secretagogue. Drives appetite, sleep depth, and IGF-1; can cause water retention and insulin resistance." },
  { id:45,  name:"Andarine (S4)",    cat:"sarm", cls:"SARM",                 hl:"~4h",    risk:"Medium", unit:"mg",  route:"oral",       desc:"Older SARM with vision side effects (yellow-tint, night blindness) due to retinal binding." },
  { id:46,  name:"YK-11",            cat:"sarm", cls:"Myostatin inhibitor", hl:"~12h",    risk:"High",   unit:"mg",  route:"oral",       desc:"Myostatin inhibitor with strong anabolic effects. Hepatotoxicity and joint stiffness reported." },
  { id:47,  name:"S23",              cat:"sarm", cls:"SARM",                 hl:"~12h",   risk:"High",   unit:"mg",  route:"oral",       desc:"Most suppressive SARM. Used in animal contraceptive studies — full HPTA shutdown likely." },
  { id:48,  name:"ACP-105",          cat:"sarm", cls:"SARM",                 hl:"~9h",    risk:"Medium", unit:"mg",  route:"oral",       desc:"Newer non-steroidal SARM. Limited long-term data. Mild on lipids in early reports." },
  { id:49,  name:"SR9009 (Stenabolic)", cat:"sarm", cls:"REV-ERB agonist",   hl:"~4h",    risk:"Medium", unit:"mg",  route:"oral",       desc:"REV-ERB agonist for endurance. Poor oral bioavailability — practical results often disappointing." },

  // ── STEROIDS ──
  { id:60,  name:"Testosterone Cypionate",   cat:"steroid", cls:"Androgen",  hl:"~8d",    risk:"Medium", unit:"mg", route:"IM",   desc:"Long-ester test. Standard TRT compound. Twice-weekly dosing keeps levels stable." },
  { id:61,  name:"Testosterone Enanthate",   cat:"steroid", cls:"Androgen",  hl:"~7d",    risk:"Medium", unit:"mg", route:"IM",   desc:"Similar to Cyp with slightly shorter half-life. Common in Europe and bodybuilding circles." },
  { id:62,  name:"Testosterone Propionate",  cat:"steroid", cls:"Androgen",  hl:"~2d",    risk:"Medium", unit:"mg", route:"IM",   desc:"Short-ester test. EOD dosing required. Less water retention than long esters." },
  { id:63,  name:"Testosterone Undecanoate", cat:"steroid", cls:"Androgen",  hl:"~21d",   risk:"Medium", unit:"mg", route:"IM",   desc:"Very long-ester test. Used in clinical TRT (Aveed). Monthly+ dosing." },
  { id:64,  name:"Testosterone Suspension",  cat:"steroid", cls:"Androgen",  hl:"~1d",    risk:"Medium", unit:"mg", route:"IM",   desc:"Unesterified test in water. Daily injection. Pre-workout use in some bodybuilding contexts." },
  { id:65,  name:"Sustanon 250",             cat:"steroid", cls:"Androgen blend", hl:"~varies", risk:"Medium", unit:"mg", route:"IM", desc:"Four-ester test blend. Designed for clinical monthly dosing; bodybuilding uses weekly+." },
  { id:66,  name:"Trenbolone Acetate",       cat:"steroid", cls:"19-nor",    hl:"~3d",    risk:"High",   unit:"mg", route:"IM",   desc:"Highly potent 19-nor. Strong recomposition; significant side effects — sweating, anxiety, BP." },
  { id:67,  name:"Trenbolone Enanthate",     cat:"steroid", cls:"19-nor",    hl:"~7d",    risk:"High",   unit:"mg", route:"IM",   desc:"Long-ester tren. Smoother blood levels than Ace, but side effects equally serious." },
  { id:68,  name:"Nandrolone Decanoate (Deca)", cat:"steroid", cls:"19-nor", hl:"~14d",   risk:"Medium", unit:"mg", route:"IM",   desc:"Classic mass-builder. Slow ester. Risk of progestogenic side effects and 'deca dick'." },
  { id:69,  name:"Nandrolone Phenylpropionate (NPP)", cat:"steroid", cls:"19-nor", hl:"~3d", risk:"Medium", unit:"mg", route:"IM", desc:"Short-ester nandrolone. Faster on/off than Deca. EOD dosing typical." },
  { id:70,  name:"Masteron (Drostanolone)",  cat:"steroid", cls:"DHT-derivative", hl:"~2d", risk:"Medium", unit:"mg", route:"IM",  desc:"Aesthetic compound. Hardening, mild anti-estrogen activity. Popular for cuts." },
  { id:71,  name:"Primobolan (Methenolone)", cat:"steroid", cls:"DHT-derivative", hl:"~10d", risk:"Low", unit:"mg", route:"IM",   desc:"Mild long-ester. Minimal side effects but expensive and frequently faked." },
  { id:72,  name:"Equipoise (Boldenone)",    cat:"steroid", cls:"Bold derivative", hl:"~14d", risk:"Medium", unit:"mg", route:"IM", desc:"Veterinary-origin. Slow lean gains, increased appetite and red blood cell count." },
  { id:73,  name:"Anavar (Oxandrolone)",     cat:"steroid", cls:"DHT-derivative", hl:"~9h", risk:"Low", unit:"mg", route:"oral",   desc:"Mild oral DHT-derivative. Strength and recomp. Mild hepatotoxicity at doses >40mg." },
  { id:74,  name:"Dianabol (Methandrostenolone)", cat:"steroid", cls:"17aa", hl:"~5h", risk:"High", unit:"mg", route:"oral",      desc:"Classic bulking oral. Strong water retention, hepatotoxic, aromatises significantly." },
  { id:75,  name:"Anadrol (Oxymetholone)",   cat:"steroid", cls:"17aa",      hl:"~9h",    risk:"High",   unit:"mg", route:"oral", desc:"Strongest oral. Massive water and strength but very harsh on liver, BP, and lipids." },
  { id:76,  name:"Winstrol (Stanozolol)",    cat:"steroid", cls:"17aa",      hl:"~9h",    risk:"High",   unit:"mg", route:"oral", desc:"Cutting oral or injectable. Hepatotoxic; joint dryness common." },
  { id:77,  name:"Turinabol",                cat:"steroid", cls:"17aa",      hl:"~16h",   risk:"Medium", unit:"mg", route:"oral", desc:"Mild oral with minimal estrogen conversion. Famous for East German athletic doping era." },
  { id:78,  name:"Halotestin (Fluoxymesterone)", cat:"steroid", cls:"17aa",  hl:"~9h",    risk:"High",   unit:"mg", route:"oral", desc:"Extreme strength and aggression compound. Highly hepatotoxic — short-term only." },
  { id:79,  name:"Superdrol",                cat:"steroid", cls:"17aa",      hl:"~8h",    risk:"High",   unit:"mg", route:"oral", desc:"Methasterone. Massive strength and dryness; among the harshest orals on the liver." },
  { id:80,  name:"Proviron (Mesterolone)",   cat:"steroid", cls:"DHT-derivative", hl:"~13h", risk:"Low", unit:"mg", route:"oral", desc:"DHT-derivative. Lowers SHBG, increases free test, mild hardening effect. No significant suppression." },
  { id:81,  name:"DHB (1-Test Cyp)",         cat:"steroid", cls:"DHB",       hl:"~7d",    risk:"Medium", unit:"mg", route:"IM",   desc:"Dihydroboldenone. Strong recomp without aromatisation. Notorious for painful injections." },

  // ── GLP-1s ──
  { id:100, name:"Semaglutide",      cat:"glp1", cls:"GLP-1 agonist",       hl:"~7d",    risk:"Medium", unit:"mg", route:"SubQ", desc:"Long-acting GLP-1 agonist. Ozempic/Wegovy. Strong weight loss; nausea common during titration." },
  { id:101, name:"Tirzepatide",      cat:"glp1", cls:"GIP/GLP-1 dual",      hl:"~5d",    risk:"Medium", unit:"mg", route:"SubQ", desc:"Mounjaro/Zepbound. Dual GIP/GLP-1 agonist. Stronger weight loss than semaglutide in trials." },
  { id:102, name:"Retatrutide",      cat:"glp1", cls:"GIP/GLP-1/GCG triple", hl:"~6d",   risk:"Medium", unit:"mg", route:"SubQ", desc:"Triple agonist (GIP/GLP-1/glucagon). Phase 3 — strongest weight loss seen so far." },
  { id:103, name:"Liraglutide",      cat:"glp1", cls:"GLP-1 agonist",       hl:"~13h",   risk:"Medium", unit:"mg", route:"SubQ", desc:"Saxenda/Victoza. Daily-dosed GLP-1. Less effective than weekly options but fewer late-cycle peaks." },
  { id:104, name:"Dulaglutide",      cat:"glp1", cls:"GLP-1 agonist",       hl:"~5d",    risk:"Medium", unit:"mg", route:"SubQ", desc:"Trulicity. Weekly GLP-1 with smoother appetite suppression than semaglutide." },

  // ── AIs / SERMs ──
  { id:120, name:"Anastrozole",      cat:"ai", cls:"Aromatase inhibitor",   hl:"~46h",   risk:"Medium", unit:"mg", route:"oral", desc:"Arimidex. Reversible AI. Most common during AAS cycles to control E2." },
  { id:121, name:"Exemestane",       cat:"ai", cls:"Aromatase inhibitor",   hl:"~24h",   risk:"Medium", unit:"mg", route:"oral", desc:"Aromasin. Suicide AI — irreversibly inactivates the aromatase enzyme." },
  { id:122, name:"Letrozole",        cat:"ai", cls:"Aromatase inhibitor",   hl:"~48h",   risk:"High",   unit:"mg", route:"oral", desc:"Femara. Most potent AI. Easy to crash E2 — used for severe gyno or extreme aromatisers." },
  { id:123, name:"Tamoxifen",        cat:"ai", cls:"SERM",                  hl:"~7d",    risk:"Medium", unit:"mg", route:"oral", desc:"Nolvadex. SERM used for PCT and gyno prevention. Blocks estrogen at breast tissue." },
  { id:124, name:"Clomiphene",       cat:"ai", cls:"SERM",                  hl:"~5d",    risk:"Medium", unit:"mg", route:"oral", desc:"Clomid. PCT staple. Mood side effects (anxiety, vision issues) at higher doses." },
  { id:125, name:"Enclomiphene",     cat:"ai", cls:"SERM",                  hl:"~10h",   risk:"Low",    unit:"mg", route:"oral", desc:"Trans-isomer of clomid. Cleaner side effect profile. Used in TRT alternative protocols." },
  { id:126, name:"Raloxifene",       cat:"ai", cls:"SERM",                  hl:"~32h",   risk:"Low",    unit:"mg", route:"oral", desc:"Strong SERM at breast tissue. Effective for established gyno where Nolva fails." },

  // ── Prolactin control ──
  { id:140, name:"Cabergoline",      cat:"prolactin", cls:"Dopamine agonist", hl:"~65h",  risk:"Medium", unit:"mg", route:"oral", desc:"Lowers prolactin via D2 agonism. Useful with 19-nors. High doses associated with valvulopathy." },
  { id:141, name:"Bromocriptine",    cat:"prolactin", cls:"Dopamine agonist", hl:"~6h",   risk:"Medium", unit:"mg", route:"oral", desc:"Older D2 agonist. Shorter half-life means more frequent dosing. More side effects than caber." },

  // ── FGFR3 inhibitors ──
  { id:160, name:"Vosoritide",       cat:"fgfr3", cls:"CNP analogue",       hl:"~28min", risk:"Medium", unit:"mcg", route:"SubQ", desc:"FDA-approved for achondroplasia in children. Promotes endochondral bone growth." },
  { id:161, name:"Infigratinib",     cat:"fgfr3", cls:"FGFR inhibitor",     hl:"~33h",   risk:"High",   unit:"mg",  route:"oral", desc:"Pan-FGFR inhibitor. Approved for cholangiocarcinoma. Off-label height research." },
  { id:162, name:"Erdafitinib",      cat:"fgfr3", cls:"FGFR inhibitor",     hl:"~59h",   risk:"High",   unit:"mg",  route:"oral", desc:"Approved for FGFR-altered urothelial cancer. Dermatologic and ophthalmic side effects." },
  { id:163, name:"Pemigatinib",      cat:"fgfr3", cls:"FGFR1-3 inhibitor",  hl:"~15h",   risk:"High",   unit:"mg",  route:"oral", desc:"Selective FGFR1-3 inhibitor approved for cholangiocarcinoma." },
  { id:164, name:"Futibatinib",      cat:"fgfr3", cls:"Irreversible FGFR",  hl:"~3h",    risk:"High",   unit:"mg",  route:"oral", desc:"Irreversible FGFR1-4 inhibitor. Newest in class. Phosphate elevation common." },
  { id:165, name:"Derazantinib",     cat:"fgfr3", cls:"FGFR inhibitor",     hl:"~78h",   risk:"High",   unit:"mg",  route:"oral", desc:"Investigational FGFR1-3 inhibitor. Cholangiocarcinoma trials." },

  // ── HORMONES ──
  { id:180, name:"Liothyronine (T3)",cat:"hormone", cls:"Thyroid hormone",  hl:"~1d",    risk:"Medium", unit:"mcg", route:"oral", desc:"Active thyroid hormone. Faster onset than T4. Used in cuts; risk of muscle loss and tachycardia." },
  { id:181, name:"Levothyroxine (T4)", cat:"hormone", cls:"Thyroid hormone", hl:"~7d",   risk:"Low",    unit:"mcg", route:"oral", desc:"Standard thyroid replacement. Body converts to T3 at the appropriate rate." },
  { id:182, name:"Insulin (Humalog)",cat:"hormone", cls:"Rapid insulin",    hl:"~4h",    risk:"High",   unit:"IU",  route:"SubQ", desc:"Rapid-acting. Bodybuilding peri-workout use is dangerous — hypoglycaemia risk is severe." },
  { id:183, name:"Insulin (Humulin R)", cat:"hormone", cls:"Regular insulin", hl:"~6h",  risk:"High",   unit:"IU",  route:"SubQ", desc:"Standard regular insulin. Slower onset than rapid analogues. Same hypo risk." },
  { id:184, name:"Estradiol",        cat:"hormone", cls:"Estrogen",         hl:"~1-7d",  risk:"Medium", unit:"mg",  route:"transdermal", desc:"For HRT and gender-affirming care. Routes: oral, transdermal, IM, SubQ." },
  { id:185, name:"Progesterone",     cat:"hormone", cls:"Progestin",        hl:"~5min",  risk:"Low",    unit:"mg",  route:"oral", desc:"Bioidentical progesterone. Sleep, mood, and luteal-phase support." },
  { id:186, name:"DHEA",             cat:"hormone", cls:"Adrenal hormone",  hl:"~12h",   risk:"Low",    unit:"mg",  route:"oral", desc:"Precursor to test and estrogens. Effects modest in younger people; meaningful in 40+." },
  { id:187, name:"Pregnenolone",     cat:"hormone", cls:"Neurosteroid",     hl:"~1h",    risk:"Low",    unit:"mg",  route:"oral", desc:"Mother of all steroid hormones. Cognitive and mood effects reported." },
  { id:188, name:"Melatonin",        cat:"hormone", cls:"Hormone",          hl:"~40min", risk:"Low",    unit:"mg",  route:"oral", desc:"Pineal hormone. Sleep latency aid. Most users overdose — 0.3-1mg is sufficient." },
  { id:189, name:"HCG",              cat:"hormone", cls:"Gonadotropin",     hl:"~33h",   risk:"Low",    unit:"IU",  route:"SubQ", desc:"Mimics LH at the testes. Maintains testicular size and fertility on TRT or during PCT." },

  // ── MEDICATIONS ──
  { id:210, name:"Metformin",        cat:"medication", cls:"Biguanide",     hl:"~6h",    risk:"Low",    unit:"mg",  route:"oral", desc:"First-line diabetic med. Improves insulin sensitivity. Mild GI issues; B12 depletion long-term." },
  { id:211, name:"Finasteride",      cat:"medication", cls:"5α-reductase",  hl:"~8h",    risk:"Medium", unit:"mg",  route:"oral", desc:"Blocks Type 2 5α-reductase. Hair retention. Sexual side effects in a minority — controversial." },
  { id:212, name:"Dutasteride",      cat:"medication", cls:"5α-reductase",  hl:"~5wk",   risk:"Medium", unit:"mg",  route:"oral", desc:"Blocks Types 1 and 2 5α-reductase. More potent than finasteride. Long washout." },
  { id:213, name:"Tadalafil",        cat:"medication", cls:"PDE5 inhibitor", hl:"~17h",  risk:"Low",    unit:"mg",  route:"oral", desc:"Cialis. Long-acting PDE5. Daily low-dose used for ED, BPH, and cardiovascular benefits." },
  { id:214, name:"Sildenafil",       cat:"medication", cls:"PDE5 inhibitor", hl:"~4h",   risk:"Low",    unit:"mg",  route:"oral", desc:"Viagra. Short-acting PDE5. Pre-activity use only. Common side effect: facial flushing." },
  { id:215, name:"Minoxidil",        cat:"medication", cls:"Vasodilator",   hl:"~4h",    risk:"Low",    unit:"mg",  route:"topical", desc:"Topical or oral. Vasodilator originally for BP. Hair-loss treatment via increased follicle perfusion." },
  { id:216, name:"Modafinil",        cat:"medication", cls:"Wakefulness agent", hl:"~13h", risk:"Medium", unit:"mg", route:"oral", desc:"Provigil. Eugeroic. Used off-label for focus and shift-work. Dependence rare but possible." },
  { id:217, name:"Rapamycin",        cat:"medication", cls:"mTOR inhibitor", hl:"~62h",  risk:"Medium", unit:"mg",  route:"oral", desc:"Sirolimus. mTOR inhibitor. Longevity research focus; immunosuppressant at high doses." },
  { id:218, name:"Acarbose",         cat:"medication", cls:"α-glucosidase inhibitor", hl:"~2h", risk:"Low", unit:"mg", route:"oral", desc:"Slows carb absorption. Reduces postprandial glucose spikes. GI side effects common." },
  { id:219, name:"Desmopressin",     cat:"medication", cls:"Vasopressin analogue", hl:"~3h", risk:"Medium", unit:"mcg", route:"sublingual", desc:"Synthetic vasopressin. Used for nocturia, von Willebrand disease, and bodybuilding for muscle 'fullness'." },
  { id:220, name:"Telmisartan",      cat:"medication", cls:"ARB / PPARγ partial agonist", hl:"~24h", risk:"Low", unit:"mg", route:"oral", desc:"Angiotensin II receptor blocker with metabolic benefits beyond BP. Common BP support during AAS cycles, especially tren." },
  { id:221, name:"Lisinopril",       cat:"medication", cls:"ACE inhibitor", hl:"~12h", risk:"Low", unit:"mg", route:"oral", desc:"First-line BP medication. Widely used. ACE-cough side effect common; switch to ARB if it appears." },

  // ── VITAMINS & MINERALS ──
  { id:240, name:"Vitamin D3",       cat:"vitamin", cls:"Fat-soluble vitamin", hl:"~weeks", risk:"Low",  unit:"IU",  route:"oral", desc:"Cholecalciferol. Most are deficient. Co-factor with K2 for bone and cardiovascular health." },
  { id:241, name:"Vitamin K2 (MK-7)", cat:"vitamin", cls:"Fat-soluble vitamin", hl:"~3d", risk:"Low",   unit:"mcg", route:"oral", desc:"Directs calcium to bones. Essential alongside high-dose D3 to prevent arterial calcification." },
  { id:242, name:"Vitamin C",        cat:"vitamin", cls:"Water-soluble vitamin", hl:"~30min", risk:"Low", unit:"mg", route:"oral", desc:"Ascorbic acid. Antioxidant, collagen synthesis. High doses cause GI upset." },
  { id:243, name:"Vitamin B12",      cat:"vitamin", cls:"Water-soluble vitamin", hl:"~6d", risk:"Low",  unit:"mcg", route:"sublingual", desc:"Methylcobalamin preferred. Energy and neurological function. Vegans and metformin users at risk." },
  { id:244, name:"Vitamin B6",       cat:"vitamin", cls:"Water-soluble vitamin", hl:"~25d", risk:"Low", unit:"mg", route:"oral", desc:"P5P preferred form. Critical for neurotransmitter synthesis. >100mg/d long-term causes neuropathy." },
  { id:245, name:"Folate (Methylated)", cat:"vitamin", cls:"Water-soluble vitamin", hl:"~3h", risk:"Low", unit:"mcg", route:"oral", desc:"L-methylfolate (5-MTHF). Bypasses MTHFR variants. Critical for methylation cycles." },
  { id:246, name:"Magnesium Glycinate", cat:"vitamin", cls:"Mineral",       hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Highly bioavailable form. Calming, sleep-supporting. Preferred over oxide for absorption." },
  { id:247, name:"Zinc Picolinate",  cat:"vitamin", cls:"Mineral",          hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Immune, hormonal, and reproductive function. >40mg/d long-term causes copper deficiency." },
  { id:248, name:"Boron",            cat:"vitamin", cls:"Trace mineral",    hl:"~21h",   risk:"Low",    unit:"mg",  route:"oral", desc:"May increase free testosterone via SHBG modulation. Bone and joint health support." },

  // ── SUPPLEMENTS ──
  { id:270, name:"Omega-3 (EPA/DHA)",cat:"supplement", cls:"Essential fatty acid", hl:"~varies", risk:"Low", unit:"mg", route:"oral", desc:"Fish oil. Anti-inflammatory, cardiovascular, brain health. EPA-heavy for mood, DHA-heavy for cognition." },
  { id:271, name:"Creatine Monohydrate", cat:"supplement", cls:"Performance", hl:"~3h",  risk:"Low",    unit:"g",   route:"oral", desc:"Most-researched supplement. Strength, power, hydration, neurological support. Daily 5g." },
  { id:272, name:"Ashwagandha",      cat:"supplement", cls:"Adaptogen",     hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"KSM-66 or Sensoril extracts. Cortisol-lowering, mild test-supportive, anxiolytic." },
  { id:273, name:"Turkesterone",     cat:"supplement", cls:"Ecdysteroid",   hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Ajuga turkestanica extract. Anabolic claims weak in humans; modest performance benefits." },
  { id:274, name:"Berberine",        cat:"supplement", cls:"Alkaloid",      hl:"~5h",    risk:"Low",    unit:"mg",  route:"oral", desc:"Glucose disposal, AMPK activation, lipid improvements. Often called 'nature's metformin'." },
  { id:275, name:"NAC",              cat:"supplement", cls:"Amino acid",    hl:"~6h",    risk:"Low",    unit:"mg",  route:"oral", desc:"N-acetylcysteine. Glutathione precursor. Liver support, mucolytic, mental health applications." },
  { id:276, name:"TUDCA",            cat:"supplement", cls:"Bile acid",     hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Tauroursodeoxycholic acid. Liver protective, especially during oral steroid use." },
  { id:277, name:"CoQ10 (Ubiquinol)",cat:"supplement", cls:"Antioxidant",   hl:"~33h",   risk:"Low",    unit:"mg",  route:"oral", desc:"Mitochondrial cofactor. Particularly relevant for those on statins or over 40." },
  { id:278, name:"NMN",              cat:"supplement", cls:"NAD+ precursor", hl:"~varies", risk:"Low",  unit:"mg",  route:"oral", desc:"Nicotinamide mononucleotide. NAD+ precursor. Sinclair-popularised longevity protocol." },
  { id:279, name:"NR (Nicotinamide Riboside)", cat:"supplement", cls:"NAD+ precursor", hl:"~varies", risk:"Low", unit:"mg", route:"oral", desc:"Alternative NAD+ precursor. Tru Niagen. Better-tolerated than niacin." },
  { id:280, name:"Tongkat Ali",      cat:"supplement", cls:"Botanical",     hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Eurycoma longifolia. Eurycomanone-standardised extract. Modest test-supportive, libido benefits." },
  { id:281, name:"Fadogia Agrestis", cat:"supplement", cls:"Botanical",     hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Often paired with Tongkat. Some test-elevation claims; long-term safety data limited." },
  { id:282, name:"Cistanche",        cat:"supplement", cls:"Botanical",     hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Cistanche tubulosa. Echinacosides; libido, energy, cognitive claims." },
  { id:283, name:"Alpha GPC",        cat:"supplement", cls:"Choline source", hl:"~4h",   risk:"Low",    unit:"mg",  route:"oral", desc:"Highly bioavailable choline. Acute focus and acetylcholine support. Pre-workout or AM use." },
  { id:284, name:"Apigenin",         cat:"supplement", cls:"Flavonoid",     hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Found in chamomile. Mild aromatase inhibition; sleep and anxiolytic effects." },
  { id:285, name:"Inositol (Myo)",   cat:"supplement", cls:"Pseudovitamin", hl:"~varies", risk:"Low",   unit:"g",   route:"oral", desc:"Insulin sensitivity, ovarian function (PCOS), anxiety. Typically dosed in grams." },
  { id:286, name:"L-Carnitine",      cat:"supplement", cls:"Amino acid",    hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Fat oxidation, mitochondrial function. ALCAR for cognitive use; tartrate for performance." },
  { id:287, name:"Taurine",          cat:"supplement", cls:"Amino acid",    hl:"~1h",    risk:"Low",    unit:"g",   route:"oral", desc:"Cardio-protective amino acid. Counters cramping on cycles; recent longevity research interest." },
  { id:288, name:"Glycine",          cat:"supplement", cls:"Amino acid",    hl:"~varies", risk:"Low",   unit:"g",   route:"oral", desc:"Inhibitory neurotransmitter. 3g pre-bed for sleep depth. Methylation buffer." },
  { id:289, name:"Spermidine",       cat:"supplement", cls:"Polyamine",     hl:"~varies", risk:"Low",   unit:"mg",  route:"oral", desc:"Polyamine. Promotes autophagy. Wheat-germ-derived; longevity research interest." },
];

// Category metadata — used for filtering UI and color coding
const CATEGORIES = [
  { id:"peptide",    l:"Peptides",     c:"#10b981" },
  { id:"sarm",       l:"SARMs",        c:"#a78bfa" },
  { id:"steroid",    l:"Steroids",     c:"#ef4444" },
  { id:"glp1",       l:"GLP-1s",       c:"#22d3ee" },
  { id:"ai",         l:"AIs / SERMs",  c:"#f59e0b" },
  { id:"prolactin",  l:"Prolactin",    c:"#ec4899" },
  { id:"fgfr3",      l:"FGFR3",        c:"#8b5cf6" },
  { id:"hormone",    l:"Hormones",     c:"#fb923c" },
  { id:"medication", l:"Medications",  c:"#3b82f6" },
  { id:"vitamin",    l:"Vitamins",     c:"#84cc16" },
  { id:"supplement", l:"Supplements",  c:"#06b6d4" },
];

// ─── DEEP COMPOUND DETAILS ────────────────────────────────────────────────────
// Rich data keyed by compound name. Fields:
//   mechanism: 1-2 sentence explanation of how it works
//   dosing: typical dose ranges + protocols
//   benefits: array of bullet-style claims
//   sideEffects: array of bullet-style adverse effects
//   studies: array of {year, finding, journal}
// Compounds not present here fall back to the basic LIBRARY entry.
const COMPOUND_DETAILS = {
  "BPC-157": {
    mechanism: "Pentadecapeptide derived from human gastric juice. Promotes angiogenesis (new blood vessel formation), accelerates fibroblast proliferation, and modulates the nitric oxide / dopamine systems for systemic healing effects.",
    dosing: "250-500 mcg SubQ 1-2× daily. Inject as close to the injury site as practical. 4-8 week cycles standard. Some users dose orally for gut issues (lower bioavailability).",
    benefits: [
      "Accelerated tendon and ligament healing",
      "Improved gut lining repair (used in IBD and ulcer research)",
      "Reduced systemic inflammation",
      "Joint pain relief, especially knee and elbow",
      "Faster post-surgical recovery in animal models",
    ],
    sideEffects: [
      "Generally very well tolerated — one of the cleanest peptides",
      "Mild injection site irritation",
      "Rare reports of dizziness or nausea at higher doses",
      "No documented long-term human safety data",
    ],
    studies: [
      { year:2018, finding:"Significantly accelerated Achilles tendon healing in rat model versus saline control", journal:"J Orthop Res" },
      { year:2014, finding:"Demonstrated protective effect on gastric mucosa from NSAID-induced damage", journal:"Curr Pharm Des" },
      { year:2011, finding:"Counteracted muscle crush injury and improved functional recovery", journal:"Med Sci Monit" },
    ],
  },
  "TB-500": {
    mechanism: "Synthetic version of Thymosin Beta-4's active region. Binds to actin and promotes cell migration, accelerating tissue repair and reducing inflammation systemically rather than locally.",
    dosing: "2-2.5 mg SubQ or IM 2× weekly during loading phase (4-6 weeks), then 2 mg weekly maintenance. Effects are systemic, so injection site matters less than with BPC-157.",
    benefits: [
      "Systemic soft-tissue and connective tissue repair",
      "Improved flexibility and reduced muscle stiffness",
      "Hair regrowth (anecdotal)",
      "Anti-inflammatory effects",
      "Often paired with BPC-157 for synergy ('Wolverine stack')",
    ],
    sideEffects: [
      "Lethargy and head fog during loading (commonly reported)",
      "Mild flu-like symptoms first week",
      "Theoretical cancer risk — TB-4 promotes cell migration, which is why it's banned in WADA sports",
      "Limited human safety data",
    ],
    studies: [
      { year:2010, finding:"Improved cardiac function recovery after myocardial infarction in mouse model", journal:"Ann NY Acad Sci" },
      { year:2008, finding:"Promoted dermal wound healing through angiogenesis", journal:"Wound Repair Regen" },
    ],
  },
  "Ipamorelin": {
    mechanism: "Pentapeptide ghrelin-receptor agonist (GHSR1a). Selectively triggers pulsatile GH release from the pituitary without significantly elevating cortisol, prolactin, or aldosterone — distinguishing it from older GHRPs.",
    dosing: "200-300 mcg SubQ 2-3× daily. Common protocol: AM, post-workout, before bed. Often stacked with CJC-1295 no DAC for synergistic GH amplification. 12-week cycles typical.",
    benefits: [
      "Increased natural GH pulses without IGF-1 spikes",
      "Improved sleep depth and REM",
      "Better recovery and fat metabolism",
      "Cleaner side-effect profile than GHRP-2 or GHRP-6",
      "No appetite stimulation (unlike GHRP-6)",
    ],
    sideEffects: [
      "Tingling/numbness in extremities (transient)",
      "Mild head rush after injection",
      "Water retention at higher doses",
      "Tachyphylaxis if dosed too frequently",
    ],
    studies: [
      { year:2003, finding:"Selectively stimulated GH release without affecting cortisol or prolactin in healthy humans", journal:"Eur J Endocrinol" },
      { year:1998, finding:"Initial characterization showing high specificity for ghrelin receptor", journal:"Peptides" },
    ],
  },
  "CJC-1295 no DAC": {
    mechanism: "Modified GHRH analogue (1-29 fragment). Stimulates the pituitary's somatotrophs to release GH in natural pulses. The 'no DAC' variant has a short half-life, preserving pulsatile signaling.",
    dosing: "100 mcg SubQ 1-3× daily, typically alongside Ipamorelin (same syringe). Empty stomach for best response. 12-week cycles common.",
    benefits: [
      "Amplifies natural GH pulses synergistically with GHRPs",
      "Short half-life preserves natural pulse pattern",
      "Improved body composition and recovery",
      "No DAC modification means cleaner pharmacokinetics",
    ],
    sideEffects: [
      "Site irritation (rare)",
      "Headache early in cycle",
      "Fatigue if dosed too late in day",
    ],
    studies: [
      { year:2006, finding:"Pulsatile GH release patterns preserved with short-acting GHRH analogues", journal:"J Clin Endocrinol Metab" },
    ],
  },
  "Semaglutide": {
    mechanism: "GLP-1 receptor agonist. Slows gastric emptying, increases insulin secretion in response to glucose, suppresses glucagon, and acts centrally on hypothalamic appetite circuits to reduce hunger and food noise.",
    dosing: "Titration: 0.25 mg/wk SubQ × 4 weeks → 0.5 mg/wk × 4 → 1.0 mg/wk × 4 → 1.7 mg/wk → 2.4 mg/wk maintenance. Same day each week. Inject in abdomen, thigh, or upper arm.",
    benefits: [
      "Average 15% body weight loss over 68 weeks (STEP 1 trial)",
      "Significant reduction in food noise / cravings",
      "Improved glycemic control and HbA1c",
      "Cardiovascular risk reduction in patients with established CV disease",
      "Reduced inflammation markers",
    ],
    sideEffects: [
      "Nausea, especially during titration (most common)",
      "Constipation or diarrhea",
      "Gallbladder issues at higher doses",
      "Muscle loss if protein intake inadequate",
      "Pancreatitis risk (rare)",
      "Black box warning: thyroid C-cell tumors in rodents",
    ],
    studies: [
      { year:2021, finding:"STEP 1 trial: 14.9% mean body weight loss vs 2.4% placebo over 68 weeks", journal:"NEJM" },
      { year:2016, finding:"SUSTAIN-6 trial showed reduced cardiovascular events in T2D patients", journal:"NEJM" },
    ],
  },
  "Tirzepatide": {
    mechanism: "Dual GIP and GLP-1 receptor agonist. The GIP component appears to enhance GLP-1's metabolic and weight-loss effects synergistically, producing greater outcomes than GLP-1 monotherapy.",
    dosing: "Titration: 2.5 mg/wk SubQ × 4 weeks → 5 mg/wk × 4 → 7.5 mg/wk → 10 mg/wk → 12.5 mg/wk → 15 mg/wk maintenance. Weekly injection same day, rotate sites.",
    benefits: [
      "Average 22.5% body weight loss at 15 mg in SURMOUNT-1 trial",
      "Stronger appetite suppression than semaglutide",
      "Significant HbA1c reduction in T2D (>2% drops common)",
      "Lipid profile improvements",
      "Some users report better tolerability than semaglutide",
    ],
    sideEffects: [
      "Same GI side effect profile as semaglutide (nausea, constipation)",
      "Lean mass loss without resistance training",
      "Possible gallbladder issues",
      "Same C-cell tumor warning as semaglutide",
    ],
    studies: [
      { year:2022, finding:"SURMOUNT-1: 20.9% weight loss at 15 mg vs 3.1% placebo over 72 weeks", journal:"NEJM" },
      { year:2021, finding:"SURPASS-2: superior HbA1c and weight outcomes vs semaglutide 1 mg", journal:"NEJM" },
    ],
  },
  "Testosterone Cypionate": {
    mechanism: "Long-ester ester of testosterone. Once injected, slowly releases free testosterone over 7-10 days as enzymes cleave the cypionate ester. Activates androgen receptors throughout the body.",
    dosing: "TRT: 100-200 mg/wk IM or SubQ, often split twice weekly for stable levels. Cycle use: 300-600 mg/wk (advanced 600-1000 mg/wk). Monitor with bloodwork every 8-12 weeks.",
    benefits: [
      "Restored libido, energy, and mood at TRT levels",
      "Increased muscle mass and strength",
      "Improved bone density",
      "Better recovery and red blood cell production",
      "Cognitive and emotional benefits at proper E2",
    ],
    sideEffects: [
      "Hematocrit elevation (donate blood if >52%)",
      "E2 elevation requiring AI in some users",
      "Acne, oily skin, accelerated hair loss in genetically prone individuals",
      "Testicular atrophy (mitigate with HCG)",
      "Suppressed natural production",
      "Cardiovascular risks if E2/lipids/BP poorly managed",
    ],
    studies: [
      { year:2018, finding:"TRT in hypogonadal men associated with reduced cardiovascular events vs untreated", journal:"Eur Heart J" },
      { year:2010, finding:"Testosterone replacement improved insulin sensitivity in T2D men", journal:"Eur J Endocrinol" },
    ],
  },
  "Trenbolone Acetate": {
    mechanism: "19-nor steroid with extreme androgen receptor binding (~5x testosterone). Does not aromatize but activates progesterone receptors. Was originally a veterinary cattle implant (Finaplix-H, 200 mg pellets) — never approved for human use; pharma-grade Parabolan was pulled from the human market in 1997. Acetate ester gives ~3-day half-life.",
    dosing: "Reasonable users run 50-100 mg EOD (200-400 mg/wk) IM with testosterone base. Many bodybuilders run 400-600 mg/wk on first tren cycle — flatly excessive given the original clinical Parabolan dose was ~50 mg active hormone every 10 days. Short cycles only (6-8 weeks). Never a first or second cycle.",
    benefits: [
      "Aggressive recomposition — simultaneous fat loss and lean tissue gain",
      "Strength gains disproportionate to mass gains",
      "No water retention ('dry' look)",
      "Strong nutrient partitioning effects",
      "Hardening, vascularity, and cosmetic 'look' pre-contest",
    ],
    sideEffects: [
      "Severe insomnia and night sweats",
      "Anxiety, irritability, aggression ('tren rage') — animal models showed degraded cognition and Aβ42 (amyloid-beta-42) accumulation in male rat brains",
      "Hypertension, severely reduced cardio capacity, endothelial dysfunction",
      "Prolactin elevation (caber on standby)",
      "Tren cough on injection",
      "Crashed HDL, elevated kidney stress markers",
      "No human clinical trial data — entire risk/benefit picture is veterinary + anecdote",
    ],
    studies: [
      { year:2010, finding:"Greater anabolic-to-androgenic ratio than testosterone in animal models — but never tested clinically in humans", journal:"Endocrinology" },
      { year:2018, finding:"Male rats given trenbolone injections accumulated Aβ42 in brain tissue — implication for cognitive risk in chronic users", journal:"Behav. Brain Res." },
    ],
  },
  "Anavar (Oxandrolone)": {
    mechanism: "DHT-derived oral steroid with mild anabolic activity and very low androgenic effect. Resists aromatization. The 17-alpha alkylation makes it orally bioavailable but mildly hepatotoxic.",
    dosing: "Men: 30-80 mg/day split twice. Women: 5-10 mg/day. Cycle 6-8 weeks. TUDCA + NAC liver support recommended.",
    benefits: [
      "Strength gains without significant water retention",
      "Mild on side effects compared to other orals",
      "Suitable for cuts and lean recomp",
      "Generally safer for women",
      "Improves muscle hardness",
    ],
    sideEffects: [
      "Liver enzyme elevation (mild but real)",
      "Lipid disruption (HDL crash)",
      "HPTA suppression",
      "Mild androgenic sides at higher doses",
      "Often counterfeited — testing recommended",
    ],
    studies: [
      { year:2003, finding:"Oxandrolone improved nitrogen retention and lean mass in burn patients", journal:"J Burn Care Rehabil" },
    ],
  },
  "Anastrozole": {
    mechanism: "Reversible non-steroidal aromatase inhibitor. Blocks the aromatase enzyme that converts androgens to estrogens. Used to manage E2 during testosterone-based protocols.",
    dosing: "TRT: 0.125-0.5 mg twice weekly (titrate based on E2 bloodwork). Cycles: up to 1 mg/wk depending on aromatization. Never dose blind without bloods.",
    benefits: [
      "Effective E2 control during testosterone use",
      "Prevents gynecomastia development",
      "Reduces water retention",
      "Reversible binding (unlike Aromasin)",
    ],
    sideEffects: [
      "Joint pain if E2 crashed",
      "Mood / libido tank with low E2",
      "Lipid worsening",
      "Bone density concerns long-term",
      "Easily over-dosed — most users use too much",
    ],
    studies: [
      { year:2008, finding:"Anastrozole improved testosterone levels in older men with low T", journal:"J Clin Endocrinol Metab" },
    ],
  },
  "Cabergoline": {
    mechanism: "Long-acting dopamine D2 receptor agonist. Suppresses prolactin secretion from the anterior pituitary. Useful for prolactin-related side effects from 19-nor compounds.",
    dosing: "0.25-0.5 mg twice weekly (e.g. Mon/Thu). Take with food. Start low to assess tolerance for nausea / hypotension.",
    benefits: [
      "Effective prolactin suppression",
      "Improves libido and erectile quality (low prolactin enables both)",
      "Useful during 19-nor cycles (tren, deca)",
      "Long half-life — twice weekly dosing only",
    ],
    sideEffects: [
      "Nausea (common, especially first doses)",
      "Orthostatic hypotension",
      "Headache",
      "Nasal congestion",
      "Cardiac valve issues at high cumulative doses (concern in Parkinson's research)",
      "Mood changes",
    ],
    studies: [
      { year:1994, finding:"Cabergoline reduced prolactin levels for >14 days from a single dose", journal:"J Clin Endocrinol Metab" },
    ],
  },
  "MK-677 (Ibutamoren)": {
    mechanism: "Oral non-peptide growth hormone secretagogue and ghrelin receptor agonist. Does NOT increase the number of GH pulses per day — it amplifies the strength of each natural pulse. Single oral dose elevates GH and IGF-1 for ~24 h. Not a SARM (commonly miscategorized) and does not suppress endogenous testosterone or HPTA.",
    dosing: "10-25 mg/day oral, single dose. Pre-bed dosing is common because GH spike causes lethargy. No PCT needed. Cycle off periodically — clinical data shows IGF-1 response peaks around month 1 then gradually declines over the next 11 months (diminishing returns).",
    benefits: [
      "Sustained 24 h IGF-1 elevation from a single oral dose — no injection or refrigeration",
      "Cheaper, more convenient than injectable HGH for similar IGF-1 outcomes in many users",
      "Improved sleep depth, skin, hair, and connective-tissue feel",
      "Anti-catabolic — preserves nitrogen balance even in steep caloric deficits",
      "Strong appetite stimulation (useful for hardgainers)",
    ],
    sideEffects: [
      "Raises fasting blood glucose ~5 mg/dL on average and decreases insulin sensitivity — the #1 reason to monitor with a glucose meter",
      "Reactive hypoglycemia possible in users with developing insulin resistance",
      "Significant water retention, especially first 4-6 weeks",
      "Numbness/tingling in extremities (median nerve compression from edema)",
      "Lethargy if dosed at the wrong time of day",
      "Long-term use in those with poor glucose control accelerates progression toward type 2 diabetes",
    ],
    studies: [
      { year:2008, finding:"2-year MK-677 in elderly: GH/IGF-1 increased to young-adult levels, modest lean mass gain. Fasting glucose rose ~5 mg/dL and insulin sensitivity fell.", journal:"Ann Intern Med" },
      { year:1997, finding:"In healthy adults on a 14-day caloric deficit (18 kcal/kg/day), 25 mg MK-677 prevented the negative nitrogen balance seen with placebo", journal:"J Clin Endocrinol Metab" },
    ],
  },
  "Ostarine (MK-2866)": {
    mechanism: "Selective androgen receptor modulator (SARM). Binds to androgen receptors with tissue-selectivity, promoting muscle and bone effects with reduced androgenic effects vs anabolic steroids.",
    dosing: "12.5-25 mg/day oral, 8-12 week cycles. Anti-doping authorities can detect for months — never use in tested sports.",
    benefits: [
      "Mild lean muscle gains",
      "Joint healing properties",
      "Strength preservation in cuts",
      "Less suppressive than other SARMs",
      "Oral, no injections",
    ],
    sideEffects: [
      "HPTA suppression at higher doses (mild PCT may be needed)",
      "Liver enzyme elevation possible",
      "Vision changes (yellow tint, rare)",
      "Long detection window for tested athletes",
      "Counterfeit products common",
    ],
    studies: [
      { year:2013, finding:"Ostarine preserved lean mass in cancer cachexia patients", journal:"J Cachexia Sarcopenia Muscle" },
    ],
  },
  "Rapamycin": {
    mechanism: "mTOR inhibitor. Suppresses the mTORC1 complex involved in cell growth and metabolism. Originally an immunosuppressant, now researched for longevity due to its effects on autophagy and cellular senescence.",
    dosing: "Longevity protocols: 5-10 mg orally once weekly. Cycle on/off. Not for daily use outside transplant medicine.",
    benefits: [
      "Extended lifespan in mice (most replicated longevity intervention)",
      "Improved cognitive markers in aging research",
      "Enhanced autophagy",
      "May reduce age-related inflammation",
      "Cardioprotective effects in animal studies",
    ],
    sideEffects: [
      "Mouth sores (most common)",
      "Insulin resistance (transient)",
      "Lipid panel changes",
      "Immunosuppression at higher doses",
      "Potential for opportunistic infections",
      "Long-term human longevity data limited",
    ],
    studies: [
      { year:2009, finding:"Rapamycin extended median lifespan in genetically heterogeneous mice", journal:"Nature" },
      { year:2018, finding:"Improved immune function in elderly humans (PEARL trial framework)", journal:"Sci Transl Med" },
    ],
  },
  "Metformin": {
    mechanism: "Biguanide that activates AMPK, suppresses hepatic gluconeogenesis, and improves peripheral insulin sensitivity. Decreases mitochondrial Complex I activity slightly, which may underlie longevity effects.",
    dosing: "500-2000 mg/day oral, split with meals. Start low (500 mg with dinner) to minimize GI distress. Build over 2-3 weeks.",
    benefits: [
      "Improves insulin sensitivity and glycemic control",
      "Modest weight loss",
      "May reduce cancer risk in epidemiologic data",
      "Cardiovascular protective in T2D",
      "Longevity research applications",
    ],
    sideEffects: [
      "GI upset, especially early (diarrhea, nausea)",
      "B12 depletion long-term — supplement",
      "Lactic acidosis (rare, in renal impairment)",
      "May blunt training adaptations slightly",
    ],
    studies: [
      { year:2014, finding:"Metformin users had lower all-cause mortality than non-diabetic controls in retrospective study", journal:"Diabetes Obes Metab" },
      { year:2017, finding:"TAME trial framework: targeting aging with metformin", journal:"JAGS" },
    ],
  },
  "HGH (Somatropin)": {
    mechanism: "Recombinant 191-amino acid human growth hormone, identical to pituitary-secreted GH. Stimulates IGF-1 production from the liver, which mediates most growth and metabolic effects.",
    dosing: "Anti-aging: 1-2 IU/day SubQ. Athletic: 2-4 IU/day. Bodybuilding: 4-10 IU/day (split AM/post-workout). 5-on-2-off common scheduling.",
    benefits: [
      "Increased lean mass and reduced body fat",
      "Improved skin elasticity and hair quality",
      "Enhanced sleep depth",
      "Faster injury recovery",
      "Bone density improvements",
      "Increased IGF-1 levels",
    ],
    sideEffects: [
      "Carpal tunnel syndrome (very common at higher doses)",
      "Water retention and bloating",
      "Insulin resistance / elevated fasting glucose",
      "Joint pain",
      "Potential acromegaly features at sustained high doses",
      "Cancer concerns for those with active malignancy",
      "Expensive and frequently counterfeit",
    ],
    studies: [
      { year:2007, finding:"GH replacement in deficient adults improved body composition and quality of life", journal:"Endocr Rev" },
      { year:2003, finding:"GH in healthy elderly increased lean mass but adverse effects outweighed benefits", journal:"Ann Intern Med" },
    ],
  },
  "PT-141": {
    mechanism: "Bremelanotide — synthetic melanocortin receptor agonist (MC3R/MC4R). Acts centrally on brain pathways involved in sexual arousal, distinct from PDE5 inhibitors which act vascularly.",
    dosing: "1-2 mg SubQ 30-45 min before sexual activity. Don't exceed 2 mg/dose. Limit to 1-2 doses per week. Test small dose first for tolerance.",
    benefits: [
      "Works on libido directly (not just erectile mechanics)",
      "Effective in both men and women",
      "Centrally acting — useful when PDE5 inhibitors fail",
      "Increased arousal and sensitivity",
    ],
    sideEffects: [
      "Nausea (very common, especially first doses)",
      "Transient blood pressure spikes",
      "Headache and facial flushing",
      "Lasting erection / arousal beyond preferred time",
      "Skin darkening with frequent use (melanocyte effect)",
    ],
    studies: [
      { year:2019, finding:"FDA-approved (as Vyleesi) for hypoactive sexual desire disorder in premenopausal women", journal:"FDA Approval" },
    ],
  },
  "Selank": {
    mechanism: "Heptapeptide derived from tuftsin. Modulates GABA and serotonin systems for anxiolytic effects without sedation or addiction potential. Russian-developed nootropic.",
    dosing: "250-500 mcg intranasal or SubQ daily. Most users prefer intranasal for convenience. 2-week cycles with breaks.",
    benefits: [
      "Anxiolytic without sedation",
      "Cognitive clarity and focus",
      "No tolerance development",
      "Antidepressant-like effects in research",
      "Non-addictive",
      "Stable mood in stressful periods",
    ],
    sideEffects: [
      "Generally extremely well-tolerated",
      "Mild fatigue (rare)",
      "Limited Western clinical data",
    ],
    studies: [
      { year:2015, finding:"Selank demonstrated anxiolytic activity comparable to medazepam without sedation", journal:"Bull Exp Biol Med (Russian)" },
    ],
  },
  "Semax": {
    mechanism: "ACTH(4-10) analogue with neuroprotective and nootropic effects. Increases BDNF and modulates dopamine, serotonin, and noradrenaline systems.",
    dosing: "300-600 mcg intranasal daily. Acute use only — 2-3 week cycles. Stronger / faster onset than Selank.",
    benefits: [
      "Improved focus and cognitive performance",
      "Increased BDNF expression",
      "Neuroprotective in stroke research",
      "Stress resilience",
      "May benefit ADHD-style focus issues",
      "Russian medical use for ischemic stroke recovery",
    ],
    sideEffects: [
      "Overstimulation if dosed too late",
      "Mild headache",
      "Nasal irritation (intranasal route)",
      "Limited long-term data",
    ],
    studies: [
      { year:2013, finding:"Semax improved neurological recovery in acute ischemic stroke patients", journal:"Cerebrovasc Dis" },
    ],
  },
  "GHK-Cu": {
    mechanism: "Copper-binding tripeptide naturally found in human plasma. Promotes wound healing, collagen synthesis, and modulates gene expression involved in aging and DNA repair.",
    dosing: "1-3 mg SubQ daily, or topical application for skin and hair. Often used in cosmetic protocols.",
    benefits: [
      "Increased collagen and elastin synthesis",
      "Hair regrowth research",
      "Wound healing acceleration",
      "Skin tightness and quality",
      "Reduced inflammation",
      "Antioxidant effects",
    ],
    sideEffects: [
      "Generally well tolerated",
      "Site irritation possible",
      "Theoretical copper accumulation concerns at very high doses",
      "Greenish-blue discoloration of solution is normal",
    ],
    studies: [
      { year:2015, finding:"GHK-Cu reset gene expression patterns in aged fibroblasts toward youthful state", journal:"Biomed Res Int" },
    ],
  },
  "Tadalafil": {
    mechanism: "Long-acting PDE5 inhibitor. Blocks degradation of cGMP, enhancing nitric oxide-mediated vasodilation. Effects last up to 36 hours, far longer than sildenafil.",
    dosing: "Daily low-dose: 2.5-5 mg. As-needed: 10-20 mg before activity. Daily protocols also benefit BPH and possibly cardiovascular health.",
    benefits: [
      "Reliable erectile function support",
      "BPH symptom improvement",
      "Cardiovascular benefits at low daily doses",
      "Long duration of action",
      "Useful during AAS cycles for blood flow",
    ],
    sideEffects: [
      "Headache (most common)",
      "Facial flushing",
      "Back pain (specific to tadalafil)",
      "Nasal congestion",
      "Dyspepsia",
      "Rare: vision or hearing changes",
    ],
    studies: [
      { year:2008, finding:"Daily tadalafil 5 mg improved erectile function and lower urinary tract symptoms", journal:"Eur Urol" },
    ],
  },
  "Finasteride": {
    mechanism: "Type II 5-alpha reductase inhibitor. Blocks the enzyme that converts testosterone to DHT (the more potent androgen responsible for hair loss and prostate growth).",
    dosing: "Hair loss: 1 mg/day oral. BPH: 5 mg/day. Topical formulations available with reduced systemic side effects.",
    benefits: [
      "Effective hair loss prevention and partial regrowth",
      "BPH symptom improvement",
      "Reduced risk of low-grade prostate cancer",
      "Once-daily oral dosing",
    ],
    sideEffects: [
      "Sexual side effects in a minority (libido, erectile)",
      "Post-finasteride syndrome (controversial, potentially persistent)",
      "Mood changes and depression risk",
      "Gynecomastia (rare)",
      "Reduced semen volume",
      "May mask PSA in prostate cancer screening",
    ],
    studies: [
      { year:1998, finding:"Finasteride 1 mg daily produced sustained hair regrowth in men with androgenetic alopecia", journal:"J Am Acad Dermatol" },
      { year:2003, finding:"PCPT trial: 25% reduction in prostate cancer risk on finasteride", journal:"NEJM" },
    ],
  },
  "Modafinil": {
    mechanism: "Wakefulness-promoting agent that modulates dopamine, histamine, and orexin signaling. Mechanism not fully understood but distinct from traditional stimulants.",
    dosing: "100-200 mg in morning. Avoid afternoon dosing (long half-life ~12-15h). Tolerance can develop with daily use.",
    benefits: [
      "Sustained wakefulness without traditional stimulant side effects",
      "Improved cognitive performance in sleep-deprived states",
      "Approved for narcolepsy and shift work disorder",
      "Lower abuse potential than amphetamines",
      "No significant rebound fatigue",
    ],
    sideEffects: [
      "Insomnia if dosed late",
      "Headache (common)",
      "Anxiety / irritability",
      "Decreased appetite",
      "Stevens-Johnson syndrome (rare but serious — discontinue if rash)",
      "Reduces oral contraceptive effectiveness",
    ],
    studies: [
      { year:2003, finding:"Modafinil improved alertness and performance in sleep-deprived military personnel", journal:"J Sleep Res" },
    ],
  },
  "NMN": {
    mechanism: "Nicotinamide mononucleotide — direct NAD+ precursor. NAD+ levels decline with age, impacting mitochondrial function, sirtuin activity, and DNA repair. NMN supplementation aims to restore those levels.",
    dosing: "250-1000 mg/day oral or sublingual. Sublingual may improve bioavailability. Cycle on/off not necessarily required.",
    benefits: [
      "Restored NAD+ levels in older individuals",
      "Improved mitochondrial function in research",
      "Endurance and metabolic improvements in animal models",
      "Sirtuin pathway activation",
      "Promising longevity research",
    ],
    sideEffects: [
      "Generally very well tolerated",
      "Mild GI upset at high doses",
      "Effectiveness debated — IV NMN may be required for major effects",
      "Long-term human data limited",
    ],
    studies: [
      { year:2021, finding:"NMN improved muscle insulin sensitivity in prediabetic women", journal:"Science" },
      { year:2016, finding:"Oral NMN was bioavailable and increased NAD+ levels in mice", journal:"Cell Metab" },
    ],
  },
  "Vitamin D3": {
    mechanism: "Cholecalciferol — fat-soluble secosteroid hormone. Converted to active calcitriol via liver and kidney hydroxylation. Modulates calcium absorption, immune function, and gene expression at thousands of sites.",
    dosing: "5,000-10,000 IU/day with fat-containing meal. Co-factor with K2-MK7 (100-200 mcg) and magnesium for proper utilization. Test 25-OH-D levels every 6 months.",
    benefits: [
      "Bone health and calcium absorption",
      "Immune system modulation",
      "Mood support (especially seasonal)",
      "Lower risk of multiple chronic diseases",
      "Athletic performance correlation",
      "Hormone modulation including testosterone",
    ],
    sideEffects: [
      "Hypercalcemia at extreme doses (>40,000 IU/day for months)",
      "Without K2 cofactor, calcium may deposit in arteries",
      "Kidney stones risk if hypercalcemia present",
      "Nausea at very high doses",
    ],
    studies: [
      { year:2017, finding:"Vitamin D supplementation reduced acute respiratory infection risk", journal:"BMJ" },
      { year:2011, finding:"D3 supplementation increased testosterone in deficient men", journal:"Horm Metab Res" },
    ],
  },
  "RAD-140 (Testolone)": {
    mechanism: "Non-steroidal SARM with very high androgen receptor affinity (Ki ~7 nM — stronger than testosterone or DHT). Tissue-selective: strong anabolic action in muscle and bone, partial antagonist at prostate and seminal vesicles. Anabolic:androgenic ratio reportedly ~90:1. No conversion to estrogen or DHT. As of 2025 still in early clinical development (vosilasarm) for AR+ breast cancer; NEVER approved for human bodybuilding use.",
    dosing: "Bodybuilding doses commonly 10-20 mg/day oral, 8-12 week cycles. Phase 1 oncology trial used 50-150 mg/day with 100 mg/day identified as max tolerated. Always run with full PCT support — reports of significant HPTA suppression. WADA-banned and detectable for months.",
    benefits: [
      "Strong, dry lean tissue gains — frequently described as 'the SARM equivalent of testosterone'",
      "Strength jumps disproportionate to mass",
      "No injections, no aromatization, no DHT conversion",
      "Neuroprotective signal in preclinical models",
      "Animal data: 10% lean mass gain in primates over 28 days",
    ],
    sideEffects: [
      "Hepatotoxicity — elevated ALT/AST/GGT documented in users; oncology trial reports liver injury",
      "Significant HPTA suppression — natural T crash, requires PCT",
      "Crashed HDL and elevated LDL on most users",
      "Aggression, irritability, sleep disruption",
      "Visual disturbances reported anecdotally at higher doses",
      "FDA warning letters issued; quality of black-market product is highly inconsistent",
    ],
    studies: [
      { year:2011, finding:"Outperformed testosterone propionate in myotrophic-to-androgenic selectivity in castrated rat model", journal:"ACS Med Chem Lett" },
      { year:2022, finding:"Phase 1 trial in postmenopausal AR+ breast cancer: 100 mg/day max tolerated; liver enzyme elevations dose-limiting", journal:"Clin Cancer Res" },
    ],
  },
  "Cardarine (GW-501516)": {
    mechanism: "PPARδ agonist — NOT a SARM despite usually being grouped with them. Activates the PPAR-delta nuclear receptor, shifting muscle fiber metabolism toward fatty acid oxidation and improving endurance markers. No effect on androgen receptors and no HPTA suppression.",
    dosing: "Common bodybuilding doses 10-20 mg/day oral, 8-12 week cycles. No PCT needed. Half-life ~24 h, single daily dose sufficient. Discontinued from clinical development by GSK in 2007 due to animal carcinogenicity findings.",
    benefits: [
      "Dramatic endurance/cardio capacity increases — often the standout subjective effect",
      "Improved fat oxidation, especially in deficits",
      "Lipid profile improvements (raised HDL, lowered LDL/triglycerides)",
      "No suppression, no aromatization, no DHT conversion",
      "Can be stacked with anything",
    ],
    sideEffects: [
      "Animal carcinogenicity at supra-physiologic, long-duration doses (~3x human equivalents for 2 years) — debated relevance to short bodybuilding cycles",
      "Long-term human safety data essentially absent",
      "Theoretical concern about accelerating existing tumors",
      "WADA-banned and detectable; never use in tested sport",
    ],
    studies: [
      { year:2008, finding:"Increased running endurance in mice via PPARδ-driven shift in muscle fiber type and mitochondrial biogenesis", journal:"Cell" },
      { year:2007, finding:"Two-year rodent study showed multi-organ tumor formation at high chronic doses — basis for GSK halting development", journal:"GSK regulatory disclosure" },
    ],
  },
  "Anadrol (Oxymetholone)": {
    mechanism: "17α-alkylated DHT-derived oral steroid. Aromatizes weakly but acts as direct estrogen agonist at receptor — paradoxical estrogenic effects without classical AI response. Strong androgen receptor activity; rapid water and glycogen retention.",
    dosing: "Typical 50-100 mg/day for 4-6 weeks. Comparison data exists for 50 vs 100 mg dose-response — diminishing returns above 50 mg with proportionally worse sides. Always with test base. TUDCA + NAC mandatory; full lipid + liver panel mid-cycle.",
    benefits: [
      "Massive strength and size gains within first 2 weeks (water + glycogen + true tissue)",
      "Useful for breaking through plateaus or kickstarting longer cycles",
      "Mood lift in many users (early)",
      "Powerful pumps and training tolerance",
    ],
    sideEffects: [
      "Significant hepatotoxicity — among the most liver-stressful orals available",
      "Severe HDL crash, elevated BP, water retention",
      "Estrogenic side effects despite weak aromatization (gyno, bloating)",
      "Headaches, lethargy, appetite suppression in many users",
      "Significant HPTA suppression even on test base",
    ],
    studies: [
      { year:2003, finding:"50 vs 100 mg/day Anadrol in HIV-wasting patients: similar lean mass gain at both doses, more side effects at 100 mg", journal:"AIDS" },
    ],
  },
  "Dianabol (Methandrostenolone)": {
    mechanism: "17α-alkylated oral steroid derived from testosterone. Strong androgen receptor activity plus aromatization to a 17α-methylated estrogen. The original 'Ciba pink pill' from the 1950s — ushered in modern bodybuilding.",
    dosing: "Common 20-40 mg/day for 4-6 weeks as a kickstart to longer-ester injectable cycles. Half-life ~5 h — split doses or single pre-workout. Always with test, AI on hand, TUDCA + NAC.",
    benefits: [
      "Rapid mass and strength gains (5-15 lb in 4 weeks typical)",
      "Excellent for breaking strength plateaus",
      "Pumps and training intensity boost",
      "Long history of use means effects are well-characterized",
    ],
    sideEffects: [
      "Hepatotoxicity (less than Anadrol but real)",
      "Aromatization → gyno risk; AI usually required",
      "Water retention, blood pressure elevation",
      "Crashed HDL, LDL elevation",
      "Acne, hair shed in genetically predisposed",
      "HPTA suppression",
    ],
    studies: [
      { year:1996, finding:"Methandrostenolone increased lean mass and strength in supraphysiologic dose study", journal:"NEJM" },
    ],
  },
  "Enclomiphene": {
    mechanism: "The trans-isomer of clomiphene. Pure SERM at the hypothalamus — blocks estrogen negative feedback, increases LH and FSH, raises endogenous testosterone. Lacks the zuclomiphene isomer responsible for most of clomid's mood and visual side effects.",
    dosing: "12.5-25 mg daily or every-other-day for TRT alternative; up to 25 mg/day for PCT. Cleaner SERM choice when natural testosterone restoration matters more than hard estrogen blockade.",
    benefits: [
      "Restores natural testosterone production via LH/FSH stimulation",
      "Maintains fertility (unlike exogenous TRT)",
      "Cleaner side-effect profile than racemic clomiphene",
      "Useful for younger men wanting a TRT alternative",
      "Used in PCT to recover HPTA after suppressive cycles",
    ],
    sideEffects: [
      "Mood changes (less than clomid but possible)",
      "Visual disturbances rare but reported",
      "Estrogen elevation (because total testosterone rises)",
      "Headaches in some users",
      "Long-term safety data still limited",
    ],
    studies: [
      { year:2014, finding:"Enclomiphene increased testosterone while preserving sperm parameters in hypogonadal men", journal:"BJU Int" },
    ],
  },
  "Turkesterone": {
    mechanism: "Phytoecdysteroid extracted from Ajuga turkestanica. Proposed to act through estrogen receptor β (NOT androgen receptor) and MAPK pathways. Anabolic claims rest almost entirely on a single 1988 Soviet study with methodological issues; modern human data is essentially absent.",
    dosing: "Bottle labels often 500-1000 mg/day, but actual ecdysteroid concentration in commercial extracts is usually a tiny fraction of label claim. Quality control is the dominant variable — most products are functionally placebo.",
    benefits: [
      "No HPTA suppression, no androgenic side effects, no PCT needed",
      "Anecdotal recovery and mild lean tissue support",
      "Adaptogen-like — handles stress and energy claims",
      "Safe profile based on what data exists",
    ],
    sideEffects: [
      "Mild GI upset in a minority of users",
      "Sleep disturbance at high doses",
      "Most commercial products underdosed or contain non-ecdysteroid plant material",
    ],
    studies: [
      { year:1988, finding:"Soviet rat study claimed anabolic effects of Ajuga turkestanica extract — methodologically thin and never well-replicated", journal:"Soviet pharmacology literature" },
      { year:2019, finding:"Ecdysteroids elevated protein synthesis in rodent muscle but human translation remains speculative", journal:"Arch Toxicol" },
    ],
  },
  "Tongkat Ali": {
    mechanism: "Eurycoma longifolia root extract. Active constituents — eurycomanone, eurypeptides, glycosaponins — appear to inhibit aromatase and free SHBG-bound testosterone, raising free T modestly. Also adaptogenic effects on cortisol.",
    dosing: "200-400 mg/day of standardized extract (look for eurycomanone-quantified products like Physta or LJ100). Take in the AM. Cycle 8 weeks on / 2-4 off.",
    benefits: [
      "Modest free testosterone elevation in clinical studies",
      "Improved erectile function and libido",
      "Reduced cortisol and improved stress markers",
      "Lean mass and strength benefits in older men",
      "Decades of human research behind it (unlike most botanicals)",
    ],
    sideEffects: [
      "Insomnia if taken too late in day",
      "Restlessness, jitteriness in some users",
      "Increased aggression in a minority",
      "Quality varies wildly — non-standardized products are largely useless",
    ],
    studies: [
      { year:2013, finding:"Tongkat Ali raised testosterone and reduced cortisol in moderately stressed adults", journal:"J Int Soc Sports Nutr" },
      { year:2014, finding:"Improved sexual function and well-being in older men in placebo-controlled trial", journal:"Andrologia" },
    ],
  },
  "Fadogia Agrestis": {
    mechanism: "West African shrub stem extract. Animal data suggests luteinizing hormone and testosterone elevation via direct testicular stimulation. Human data is essentially absent — popularized largely by podcast culture rather than clinical evidence.",
    dosing: "Typical bottle dose 600 mg/day, often paired 1:1 with Tongkat Ali. Cycle 8-10 weeks on / 4 weeks off. Don't run continuously given absent long-term safety data.",
    benefits: [
      "Possible LH and testosterone elevation (extrapolated from rodent studies)",
      "Often pair-stacked with Tongkat — synergy is anecdotal but widely reported",
      "Subjective libido and energy improvements",
    ],
    sideEffects: [
      "Animal study (2023) showed liver necrosis, kidney inflammation, and testicular damage at study doses — translation to human dose unclear",
      "No human clinical trials whatsoever",
      "Quality control extremely poor in supplement market",
      "Long-term safety unknown — bias toward conservative cycling and bloodwork",
    ],
    studies: [
      { year:2008, finding:"Rat study showed elevated serum testosterone after Fadogia Agrestis administration", journal:"Asian J Androl" },
      { year:2023, finding:"Animal study reported organ toxicity at study doses — methodology debated", journal:"Toxicology Reports" },
    ],
  },
  "Ashwagandha": {
    mechanism: "Withania somnifera root extract. Withanolides modulate the HPA axis — primary action is cortisol reduction. Secondary effects on GABA-ergic signaling explain anxiolytic activity. KSM-66 (root only) and Sensoril (root + leaf) are the two well-studied standardized extracts.",
    dosing: "KSM-66: 600 mg/day. Sensoril: 250-500 mg/day. With food. Cycle 8-12 weeks on / 2-4 off — long-term continuous use blunts benefits and can cause emotional flattening.",
    benefits: [
      "Robust cortisol reduction in chronically stressed individuals",
      "Mild but real testosterone elevation in stressed men",
      "Improved sleep quality and onset latency",
      "Anxiolytic without sedation",
      "Strength and endurance benefits in resistance-trained users",
    ],
    sideEffects: [
      "Emotional blunting on long-term high doses (the 'ashwa zombie' effect)",
      "Possible GI upset",
      "May worsen hyperthyroid conditions",
      "Can reduce libido in some users despite raising T",
      "Drug interactions with thyroid medication and immunosuppressants",
    ],
    studies: [
      { year:2019, finding:"KSM-66 ashwagandha reduced cortisol and raised testosterone in stressed men", journal:"Am J Mens Health" },
      { year:2015, finding:"Improved strength and recovery in resistance-trained men over 8 weeks", journal:"J Int Soc Sports Nutr" },
    ],
  },
  "Tirzepatide": {
    mechanism: "Synthetic 39-amino-acid peptide acting as dual agonist at both GIP (glucose-dependent insulinotropic polypeptide) and GLP-1 receptors. The GIP component appears to enhance GLP-1's metabolic effects synergistically — outcomes consistently exceed GLP-1 monotherapy across SURPASS and SURMOUNT trials. Brand names: Mounjaro (T2D), Zepbound (obesity).",
    dosing: "Standard titration: 2.5 mg weekly SubQ → step up monthly to maintenance of 5-15 mg. Inject abdomen, thigh, or upper arm. Rotate sites. Pause titration if GI side effects intolerable; do not skip steps.",
    benefits: [
      "Strongest GLP-1-class weight loss to date — ~22.5% body weight at 15 mg (SURMOUNT-1)",
      "Glycemic control superior to semaglutide head-to-head (SURPASS-2)",
      "Cardiovascular and BP benefits documented in trials",
      "Single weekly injection",
      "Significant reduction in MASLD/MAFLD markers",
    ],
    sideEffects: [
      "Nausea, vomiting, diarrhea — most common during titration; usually resolves with slower step-up",
      "Muscle loss (~25-40% of weight lost is lean mass without resistance training and protein focus)",
      "Gallbladder issues (cholelithiasis) — class effect of rapid weight loss",
      "Pancreatitis risk (rare but documented)",
      "Black-box: thyroid C-cell tumors in rodents (not yet observed in humans)",
      "Rebound weight gain on discontinuation in most users",
    ],
    studies: [
      { year:2022, finding:"SURMOUNT-1: 20.9% mean weight loss at 15 mg vs 3.1% placebo over 72 weeks", journal:"NEJM" },
      { year:2021, finding:"SURPASS-2: superior HbA1c and weight outcomes vs semaglutide 1 mg in T2D", journal:"NEJM" },
    ],
  },
  "Retatrutide": {
    mechanism: "Triple agonist at GIP, GLP-1, and glucagon receptors. Glucagon component adds direct hepatic lipolysis on top of the GIP/GLP-1 metabolic effects — the strongest weight loss profile observed in human trials so far. Phase 3 as of 2025; not yet FDA-approved.",
    dosing: "Trial titration: 2 mg → up to 12 mg weekly SubQ over 6+ months. Dose-response is steep; titration is critical to manage GI side effects.",
    benefits: [
      "~24% body weight reduction at 12 mg over 48 weeks (Phase 2 — strongest seen in any trial)",
      "Triple-incretin profile may exceed dual agonists for visceral fat and MASLD",
      "Lipid and BP improvements in trials",
      "Once-weekly dosing",
    ],
    sideEffects: [
      "GI side effects more pronounced than tirzepatide at matched effect size",
      "Glucagon component can elevate fasting glucose transiently — concerning in T2D, requires monitoring",
      "Heart rate elevation observed in trials",
      "Long-term safety data not yet mature",
      "Same muscle-loss and rebound concerns as other GLP-1s",
    ],
    studies: [
      { year:2023, finding:"Phase 2 obesity trial: 24.2% weight loss at 12 mg vs 2.1% placebo at 48 weeks", journal:"NEJM" },
    ],
  },
  "Creatine Monohydrate": {
    mechanism: "Phosphocreatine stored in muscle is the rate-limiting fuel for explosive ATP regeneration during high-intensity work. Supplementation raises intramuscular creatine ~20%, increasing capacity for repeat efforts. Also has documented neurological, cellular hydration, and emerging cognitive benefits.",
    dosing: "5 g/day, every day, indefinitely. No loading needed unless you want fast saturation (then 20 g/day for 5 days). Take with food or simple carbs for slightly better uptake — but timing isn't critical. Third-party tested powder (Creapure or NSF-certified) is the gold standard.",
    benefits: [
      "Most extensively researched supplement in sports nutrition",
      "Strength, power, and lean mass gains documented across age groups",
      "Improved cognition under sleep deprivation or stress",
      "Neuroprotective signal in aging research",
      "Cellular hydration supports recovery",
      "Cheap, safe, effective",
    ],
    sideEffects: [
      "Mild GI upset in some users — solved by switching to creatine HCl or taking with food",
      "Water-weight gain (1-2 kg) early on — desirable in muscle, may concern weigh-in athletes",
      "Older 'kidney damage' fears were never substantiated in healthy adults",
      "Raises creatinine artifactually on bloodwork — flag this to your doctor",
    ],
    studies: [
      { year:2017, finding:"Creatine monohydrate is the most effective ergogenic supplement for high-intensity exercise (ISSN position stand)", journal:"J Int Soc Sports Nutr" },
      { year:2021, finding:"Cognitive benefit demonstrated under sleep deprivation in healthy adults", journal:"Exp Brain Res" },
    ],
  },
  "Omega-3 (EPA/DHA)": {
    mechanism: "EPA and DHA are long-chain omega-3 fatty acids that incorporate into cell membranes, displacing arachidonic acid and shifting prostaglandin production toward less inflammatory series-3 forms. Cardiovascular, neurological, and joint benefits all derive from this fundamental mechanism.",
    dosing: "Aim for ≥4 g combined EPA + DHA per day during AAS cycles or chronic inflammation; 2-3 g for general health. Read the label — many fish oils are ~30% EPA/DHA, so a 1000 mg capsule may only deliver 300 mg actual omega-3. Choose third-party tested brands; rancidity is common.",
    benefits: [
      "Modestly raises HDL and lowers triglycerides — important counterweight to AAS lipid impact",
      "Documented anti-inflammatory effects in joints",
      "Cognitive and mood benefits, particularly DHA-heavy formulas",
      "Cardiovascular protection: lower CV mortality in supplemented populations",
      "Helps offset endothelial dysfunction during cycles",
    ],
    sideEffects: [
      "Fishy burps from poor-quality or oxidized product",
      "Mild blood-thinning — discuss with surgeon before procedures",
      "GI upset at very high doses (>5 g/day)",
      "Quality is everything — rancid product is pro-oxidant, not anti-inflammatory",
    ],
    studies: [
      { year:2018, finding:"REDUCE-IT: high-dose EPA reduced major cardiovascular events vs placebo in high-risk patients", journal:"NEJM" },
      { year:2012, finding:"Omega-3 reduced inflammatory markers in resistance-trained men", journal:"Br J Nutr" },
    ],
  },
  "Berberine": {
    mechanism: "Plant alkaloid that activates AMPK (the cellular energy-sensor pathway) similarly to metformin. Improves glucose disposal, lipid profile, and gut microbiome. Often called 'nature's metformin' — comparable HbA1c reduction in head-to-head trials.",
    dosing: "500 mg three times daily with meals, total 1500 mg/day. Half-life is short — split dosing matters. Berberine + dihydroberberine (the more bioavailable metabolite) at lower doses is gaining traction.",
    benefits: [
      "Comparable glucose-lowering effect to metformin in T2D trials",
      "LDL cholesterol and triglyceride reduction",
      "Gut microbiome modulation (positive in metabolic syndrome)",
      "Inflammation reduction",
      "May potentiate insulin sensitivity for those on growth-hormone-elevating compounds",
    ],
    sideEffects: [
      "GI upset, especially constipation or diarrhea — start at half dose",
      "Strongly inhibits CYP3A4 — major drug interactions (statins, calcium-channel blockers, immunosuppressants)",
      "Lowers blood sugar — can compound with insulin/sulfonylureas",
      "Pregnancy: avoid",
    ],
    studies: [
      { year:2008, finding:"Berberine vs metformin in T2D: comparable HbA1c, FBG, and lipid improvements over 3 months", journal:"Metabolism" },
    ],
  },
};

// ─── PROTOCOL TEMPLATES ──────────────────────────────────────────────────────
const PROTOCOL_TEMPLATES = [
  {
    id:"trt-base", name:"TRT Base", category:"Hormone replacement", weeks:null, // ongoing
    desc:"Standard testosterone replacement with HCG and AI safety net.",
    items:[
      { compound:"Testosterone Cypionate", dose:"100mg", freq:"2x weekly" },
      { compound:"HCG",                    dose:"500 IU", freq:"2x weekly" },
      { compound:"Anastrozole",            dose:"0.25mg", freq:"As needed" },
    ],
  },
  {
    id:"healing", name:"Peptide Healing Stack", category:"Recovery", weeks:6,
    desc:"BPC-157 + TB-500 protocol for tendon, ligament, and gut healing.",
    items:[
      { compound:"BPC-157", dose:"250mcg", freq:"2x daily" },
      { compound:"TB-500",  dose:"2mg",    freq:"2x weekly" },
    ],
  },
  {
    id:"glp1-cut", name:"GLP-1 Weight Loss", category:"Body composition", weeks:16,
    desc:"Standard semaglutide titration for fat loss.",
    items:[
      { compound:"Semaglutide", dose:"0.25→2.4mg", freq:"Weekly (titrated)" },
      { compound:"Vitamin B12", dose:"1000mcg",    freq:"Weekly" },
      { compound:"Creatine Monohydrate", dose:"5g", freq:"Daily" },
    ],
  },
  {
    id:"longevity", name:"Longevity Stack", category:"Longevity", weeks:null,
    desc:"Daily-driver longevity protocol with sleep and mitochondrial support.",
    items:[
      { compound:"Rapamycin",  dose:"6mg",   freq:"Weekly" },
      { compound:"Metformin",  dose:"500mg", freq:"2x daily" },
      { compound:"NMN",        dose:"500mg", freq:"AM daily" },
      { compound:"Epithalon",  dose:"10mg",  freq:"Cycled (10 days)" },
    ],
  },
  {
    id:"gh-pulse", name:"GH Pulse Stack", category:"Performance", weeks:12,
    desc:"Ipamorelin + CJC-1295 no DAC for clean GH pulses 3x daily.",
    items:[
      { compound:"Ipamorelin",     dose:"200mcg", freq:"3x daily" },
      { compound:"CJC-1295 no DAC",dose:"100mcg", freq:"3x daily" },
    ],
  },
  {
    id:"recomp", name:"Recomp", category:"Body composition", weeks:8,
    desc:"Mild SARM/peptide recomposition stack.",
    items:[
      { compound:"Ostarine (MK-2866)", dose:"15mg", freq:"Daily" },
      { compound:"MK-677",             dose:"10mg", freq:"Daily" },
      { compound:"Cardarine (GW-501516)", dose:"10mg", freq:"Daily" },
    ],
  },
];

const genCal = () => {
  const out = {};
  const t = new Date();
  for (let i = 0; i < 35; i++) {
    const d = new Date(t); d.setDate(t.getDate() - i);
    const k = d.toISOString().split("T")[0];
    if (Math.random() > 0.28) out[k] = Math.floor(Math.random() * 4) + 1;
  }
  return out;
};
const CAL = genCal();

// ─── ICONS ────────────────────────────────────────────────────────────────────
const Ic = ({ n, s = 20, col = "currentColor", sw = 1.7, filled = false }) => {
  // Filled variants — for active states. Falls back to outline if not in filledP.
  const filledP = {
    home:    <><path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 01-1.5 1.5h-4V14h-7v7.5h-4A1.5 1.5 0 013 20v-9.5z" fill={col} stroke="none"/></>,
    cal:     <><rect x="3" y="4" width="18" height="18" rx="2.5" fill={col} stroke="none"/><line x1="3" y1="10" x2="21" y2="10" stroke="#0e0e11"/><line x1="8" y1="2" x2="8" y2="6" stroke={col} strokeWidth="2.5"/><line x1="16" y1="2" x2="16" y2="6" stroke={col} strokeWidth="2.5"/></>,
    user:    <><circle cx="12" cy="7" r="4" fill={col} stroke="none"/><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" fill={col} stroke="none"/></>,
    users:   <><circle cx="9" cy="7" r="4" fill={col} stroke="none"/><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" fill={col} stroke="none"/><path d="M23 21v-2a4 4 0 00-3-3.87" fill="none"/><path d="M16 3.13a4 4 0 010 7.75" fill="none"/></>,
    lib:     <><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" fill={col} stroke="none"/></>,
    heart:   <><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" fill={col} stroke="none"/></>,
    star:    <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill={col} stroke="none"/></>,
    badge:   <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill={col} stroke="none"/></>,
    vial:    <><path d="M16 2H8" stroke={col} strokeWidth={sw}/><path d="M9 2v15a3 3 0 006 0V2" fill={col} stroke="none"/></>,
    flask:   <><path d="M9 3h6" stroke={col} strokeWidth={sw}/><path d="M10 3v6.5L4.5 18a2 2 0 001.7 3h11.6a2 2 0 001.7-3L14 9.5V3" fill={col} stroke="none"/></>,
    droplet: <><path d="M12 2.5s-6 7-6 11.5a6 6 0 0012 0c0-4.5-6-11.5-6-11.5z" fill={col} stroke="none"/></>,
    book:    <><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" fill={col} stroke="none"/></>,
    feed:    <><rect x="3" y="5" width="18" height="2.5" rx="1" fill={col} stroke="none"/><rect x="3" y="11" width="18" height="2.5" rx="1" fill={col} stroke="none"/><rect x="3" y="17" width="11" height="2.5" rx="1" fill={col} stroke="none"/></>,
    comment: <><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" fill={col} stroke="none"/></>,
    bell:    <><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" fill={col} stroke="none"/><path d="M13.73 21a2 2 0 01-3.46 0" stroke="#0e0e11" strokeWidth="1.5"/></>,
    flame:   <><path d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 11-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 002.5 2.5z" fill={col} stroke="none"/></>,
    spark:   <><path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z" fill={col} stroke="none"/></>,
    shield:  <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" fill={col} stroke="none"/></>,
    check:   <><circle cx="12" cy="12" r="10" fill={col} stroke="none"/><polyline points="17 9 11 15 7 12" stroke="#0e0e11" strokeWidth="2.5" fill="none"/></>,
    face:    <><circle cx="12" cy="12" r="10" fill={col} stroke="none"/><circle cx="9" cy="10.5" r="1.2" fill="#0e0e11"/><circle cx="15" cy="10.5" r="1.2" fill="#0e0e11"/><path d="M9 14.5 Q12 16.8 15 14.5" stroke="#0e0e11" strokeWidth="1.6" fill="none" strokeLinecap="round"/></>,
  };
  const p = {
    home:   <><path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 01-1.5 1.5h-4V14h-7v7.5h-4A1.5 1.5 0 013 20v-9.5z"/></>,
    cal:    <><rect x="3" y="4" width="18" height="18" rx="2.5"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="16" y1="2" x2="16" y2="6"/></>,
    calc:   <><rect x="4" y="2" width="16" height="20" rx="2.5"/><line x1="8" y1="7" x2="16" y2="7"/><circle cx="8.5" cy="12" r="0.9" fill={col}/><circle cx="12" cy="12" r="0.9" fill={col}/><circle cx="15.5" cy="12" r="0.9" fill={col}/><circle cx="8.5" cy="16.5" r="0.9" fill={col}/><circle cx="12" cy="16.5" r="0.9" fill={col}/><circle cx="15.5" cy="16.5" r="0.9" fill={col}/></>,
    lib:    <><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></>,
    user:   <><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    warn:   <><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17" strokeWidth="2.5" strokeLinecap="round"/></>,
    check:  <><polyline points="20 6 9 17 4 12"/></>,
    chevR:  <><polyline points="9 18 15 12 9 6"/></>,
    chevL:  <><polyline points="15 18 9 12 15 6"/></>,
    search: <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
    x:      <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    bell:   <><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></>,
    flame:  <><path d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 11-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 002.5 2.5z"/></>,
    plus:   <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    spark:  <><path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z"/></>,
    trend:  <><polyline points="3 17 9 11 13 15 21 7"/><polyline points="14 7 21 7 21 14"/></>,
    menu:   <><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="14" y2="17"/></>,
    edit:   <><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4z"/></>,
    face:   <><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10.5" r="0.9" fill={col} stroke="none"/><circle cx="15" cy="10.5" r="0.9" fill={col} stroke="none"/><path d="M9 14.5 Q12 16.5 15 14.5"/></>,
    flask:  <><path d="M9 3h6"/><path d="M10 3v6.5L4.5 18a2 2 0 001.7 3h11.6a2 2 0 001.7-3L14 9.5V3"/><line x1="7" y1="14" x2="17" y2="14"/></>,
    droplet:<><path d="M12 2.5s-6 7-6 11.5a6 6 0 0012 0c0-4.5-6-11.5-6-11.5z"/></>,
    vial:   <><path d="M16 2H8"/><path d="M9 2v15a3 3 0 006 0V2"/><line x1="9" y1="9" x2="15" y2="9"/></>,
    pill:   <><rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><line x1="8.5" y1="8.5" x2="15.5" y2="15.5"/></>,
    chart:  <><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></>,
    star:   <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    arrowR: <><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
    save:   <><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></>,
    heart:  <><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></>,
    comment:<><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></>,
    send:   <><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></>,
    users:  <><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></>,
    badge:  <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    feed:   <><path d="M4 6h16M4 12h16M4 18h10"/></>,
    book:   <><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></>,
    share:  <><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></>,
    moreH:  <><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="18" cy="12" r="1.5" fill="currentColor"/></>,
    upload: <><polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3"/></>,
    activity:<><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
    dna:    <><path d="M2 15c6.667-6 13.333 0 20-6"/><path d="M9 22c1.798-1.998 2.518-3.995 2.807-5.993"/><path d="M2 9c6.667-6 13.333 0 20-6"/><path d="M15 2c-1.798 1.998-2.518 3.995-2.807 5.993"/></>,
    chevD:  <><polyline points="6 9 12 15 18 9"/></>,
    userPlus:<><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></>,
    msg:    <><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></>,
    camera: <><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></>,
    file:   <><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></>,
    info:   <><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8" strokeWidth="2.5"/></>,
    reply:  <><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 00-4-4H4"/></>,
    body:   <><circle cx="12" cy="4" r="2"/><path d="M10 6h4v6h2l-1 8h-2v-4h-2v4H9l-1-8h2z"/></>,
    rotate: <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></>,
    clock:  <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    eye:    <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={col} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {filled && filledP[n] ? filledP[n] : p[n]}
    </svg>
  );
};

// ─── MASCOT ───────────────────────────────────────────────────────────────────
// "Doc" — a friendly molecule mascot for empty states and loading screens.
// Pose: idle | searching | empty | scanning | success | thinking | sleeping
// ─── DOSR.AI BRAND LOGO — "Halo" final mark ─────────────────────────────────
// Six radial blades (5 neutral + 1 brand-green accent at the 300° position),
// dark pupil iris, brand-green dot at center. No outer halo glow — the iris
// is the entire mark. Reads cleanly at any scale.
const DosrLogo = ({ size = 96, accent = "#5BE49B", neutral = "#E8F0EA", pupil = "#0B0F0C" }) => {
  const uid = `dosrBlade_${Math.random().toString(36).slice(2,8)}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ display:"block" }}>
      <g transform="translate(50 50)">
        <g id={uid}>
          <path d="M 0 -36 L 22 -14 L 12 -2 Z" fill={neutral}/>
        </g>
        <use href={`#${uid}`} transform="rotate(60)"/>
        <use href={`#${uid}`} transform="rotate(120)"/>
        <use href={`#${uid}`} transform="rotate(180)"/>
        <use href={`#${uid}`} transform="rotate(240)"/>
        {/* The one charged blade — at 300° (upper-left from center) */}
        <path d="M 0 -36 L 22 -14 L 12 -2 Z" fill={accent} transform="rotate(300)"/>
        <circle r="9" fill={pupil}/>
        <circle r="2.5" fill={accent}/>
      </g>
    </svg>
  );
};

// Wordmark: uppercase "DOSR" with a mono lowercase ".ai" suffix in accent.
// Matches the Halo lockup spec — DOSR sans, .ai mono, color split.
const DosrWordmark = ({ size = 14, color = "#E8F0EA", accent = "var(--accent)" }) => (
  <span style={{
    display:"inline-flex", alignItems:"baseline",
    fontSize: size,
    fontWeight: 700,
    fontFamily: "'Geist', 'Inter', -apple-system, sans-serif",
    color,
    letterSpacing: "-0.045em",
    lineHeight: 1,
    whiteSpace: "nowrap",
  }}>
    DOSR<span style={{
      color: accent,
      fontSize: size * 0.42,
      fontFamily: "'Geist Mono', ui-monospace, monospace",
      fontWeight: 500,
      letterSpacing: 0,
      marginLeft: size * 0.08,
    }}>.ai</span>
  </span>
);

const Mascot = ({ pose = "idle", size = 96, accent = "var(--accent)" }) => {
  // Common body — rounded vial-shape with face
  const Body = ({ tilt = 0 }) => (
    <g transform={`rotate(${tilt} 50 60)`}>
      {/* Soft glow halo */}
      <circle cx="50" cy="60" r="38" fill={accent} opacity="0.08"/>
      <circle cx="50" cy="60" r="30" fill={accent} opacity="0.12"/>
      {/* Body — rounded capsule shape */}
      <path
        d="M30 32 Q30 22 40 22 L60 22 Q70 22 70 32 L70 78 Q70 90 50 90 Q30 90 30 78 Z"
        fill="url(#mascotBody)"
        stroke={accent}
        strokeWidth="1.2"
        opacity="0.95"
      />
      {/* Liquid level inside (subtle) */}
      <path
        d="M32 70 Q40 67 50 70 Q60 73 68 70 L68 78 Q68 88 50 88 Q32 88 32 78 Z"
        fill={accent}
        opacity="0.22"
      />
      {/* Cap */}
      <rect x="36" y="14" width="28" height="10" rx="3" fill="#22222a" stroke={accent} strokeWidth="1" opacity="0.95"/>
      <line x1="40" y1="19" x2="60" y2="19" stroke={accent} strokeWidth="0.8" opacity="0.6"/>
    </g>
  );

  const Face = ({ pose }) => {
    // Eyes change with pose
    if (pose === "sleeping") {
      return (
        <g>
          <path d="M40 50 Q42 48 44 50" stroke="#0e0e11" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
          <path d="M56 50 Q58 48 60 50" stroke="#0e0e11" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
          {/* zzz */}
          <text x="68" y="40" fontSize="8" fill={accent} fontFamily="monospace" fontWeight="700" opacity="0.7">z</text>
          <text x="74" y="34" fontSize="6" fill={accent} fontFamily="monospace" fontWeight="700" opacity="0.5">z</text>
        </g>
      );
    }
    if (pose === "searching") {
      return (
        <g>
          {/* Looking up-right with magnifying glass */}
          <circle cx="42" cy="50" r="2" fill="#0e0e11"/>
          <circle cx="42.5" cy="49.5" r="0.6" fill="#fff"/>
          <circle cx="58" cy="50" r="2" fill="#0e0e11"/>
          <circle cx="58.5" cy="49.5" r="0.6" fill="#fff"/>
          {/* Mouth — small o */}
          <circle cx="50" cy="62" r="2" fill="none" stroke="#0e0e11" strokeWidth="1.2"/>
          {/* Magnifying glass */}
          <g transform="translate(72 32) rotate(-15)">
            <circle cx="0" cy="0" r="6" fill="none" stroke={accent} strokeWidth="1.6"/>
            <circle cx="0" cy="0" r="6" fill={accent} opacity="0.15"/>
            <line x1="4" y1="4" x2="9" y2="9" stroke={accent} strokeWidth="2" strokeLinecap="round"/>
          </g>
        </g>
      );
    }
    if (pose === "scanning") {
      return (
        <g>
          {/* Concentrated face */}
          <path d="M40 50 L44 50" stroke="#0e0e11" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M56 50 L60 50" stroke="#0e0e11" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M46 62 Q50 60 54 62" stroke="#0e0e11" strokeWidth="1.4" fill="none" strokeLinecap="round"/>
          {/* Scan beam */}
          <line x1="20" y1="45" x2="80" y2="45" stroke={accent} strokeWidth="1" strokeDasharray="2,2" opacity="0.6">
            <animate attributeName="y1" values="35;75;35" dur="2s" repeatCount="indefinite"/>
            <animate attributeName="y2" values="35;75;35" dur="2s" repeatCount="indefinite"/>
          </line>
        </g>
      );
    }
    if (pose === "success") {
      return (
        <g>
          {/* Happy closed eyes */}
          <path d="M40 50 Q42 47 44 50" stroke="#0e0e11" strokeWidth="1.6" fill="none" strokeLinecap="round"/>
          <path d="M56 50 Q58 47 60 50" stroke="#0e0e11" strokeWidth="1.6" fill="none" strokeLinecap="round"/>
          {/* Big smile */}
          <path d="M42 60 Q50 68 58 60" stroke="#0e0e11" strokeWidth="1.6" fill="none" strokeLinecap="round"/>
          {/* Sparkles */}
          <g opacity="0.8">
            <circle cx="22" cy="35" r="1.5" fill={accent}/>
            <circle cx="78" cy="38" r="1.2" fill={accent}/>
            <circle cx="20" cy="62" r="1" fill={accent}/>
            <circle cx="82" cy="58" r="1.4" fill={accent}/>
          </g>
        </g>
      );
    }
    if (pose === "thinking") {
      return (
        <g>
          {/* Looking up */}
          <circle cx="42" cy="48" r="2" fill="#0e0e11"/>
          <circle cx="58" cy="48" r="2" fill="#0e0e11"/>
          <path d="M46 62 L54 62" stroke="#0e0e11" strokeWidth="1.4" strokeLinecap="round"/>
          {/* Question mark cloud */}
          <g transform="translate(72 32)">
            <circle cx="0" cy="0" r="7" fill={accent} opacity="0.18"/>
            <text x="0" y="3" textAnchor="middle" fontSize="9" fill={accent} fontFamily="monospace" fontWeight="800">?</text>
          </g>
        </g>
      );
    }
    if (pose === "empty") {
      return (
        <g>
          {/* Curious eyes */}
          <circle cx="42" cy="50" r="2" fill="#0e0e11"/>
          <circle cx="42.5" cy="49.5" r="0.6" fill="#fff"/>
          <circle cx="58" cy="50" r="2" fill="#0e0e11"/>
          <circle cx="58.5" cy="49.5" r="0.6" fill="#fff"/>
          {/* Small neutral mouth */}
          <line x1="46" y1="62" x2="54" y2="62" stroke="#0e0e11" strokeWidth="1.4" strokeLinecap="round"/>
        </g>
      );
    }
    // idle — default friendly
    return (
      <g>
        <circle cx="42" cy="50" r="2.2" fill="#0e0e11"/>
        <circle cx="42.5" cy="49.5" r="0.7" fill="#fff"/>
        <circle cx="58" cy="50" r="2.2" fill="#0e0e11"/>
        <circle cx="58.5" cy="49.5" r="0.7" fill="#fff"/>
        <path d="M44 60 Q50 64 56 60" stroke="#0e0e11" strokeWidth="1.4" fill="none" strokeLinecap="round"/>
        {/* Cheek blush */}
        <ellipse cx="36" cy="58" rx="2.5" ry="1.4" fill={accent} opacity="0.35"/>
        <ellipse cx="64" cy="58" rx="2.5" ry="1.4" fill={accent} opacity="0.35"/>
      </g>
    );
  };

  // Subtle float animation
  const floatStyle = pose === "sleeping" || pose === "scanning"
    ? { animation: "mascotFloat 3.2s ease-in-out infinite" }
    : { animation: "mascotFloat 4s ease-in-out infinite" };

  return (
    <div style={{ display:"inline-block", ...floatStyle }}>
      <svg width={size} height={size * 1.05} viewBox="0 0 100 100">
        <defs>
          <linearGradient id="mascotBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"  stopColor="#1a1a22"/>
            <stop offset="100%" stopColor="#101015"/>
          </linearGradient>
        </defs>
        <Body/>
        <Face pose={pose}/>
      </svg>
    </div>
  );
};

// ─── SHARED ───────────────────────────────────────────────────────────────────
const pill = (status) => {
  const m = {
    "on-track": { t:"On Track", bg:C.emDim,    c:C.emHi,  border:C.emLine,    dot:C.em },
    "logged":   { t:"Logged",   bg:"#1a1a20",  c:C.mutedHi, border:C.border,  dot:C.muted },
    "due":      { t:"Due Now",  bg:C.amberDim, c:C.amber, border:C.amberLine, dot:C.amber },
    "missed":   { t:"Missed",   bg:C.redDim,   c:C.red,   border:C.redLine,   dot:C.red },
  };
  const s = m[status] || m["on-track"];
  return (
    <span style={{ background:s.bg, color:s.c, border:`1px solid ${s.border}`, fontSize:9.5, fontWeight:700, padding:"4px 9px 4px 7px", borderRadius:7, letterSpacing:"0.05em", textTransform:"uppercase", whiteSpace:"nowrap", fontFamily:C.font, display:"inline-flex", alignItems:"center", gap:5 }}>
      <span style={{ width:5, height:5, borderRadius:"50%", background:s.dot, boxShadow: status==="due"||status==="missed" ? `0 0 6px ${s.dot}` : "none", animation: status==="due" ? "pulseDot 1.4s ease-in-out infinite" : "none" }}/>
      {s.t}
    </span>
  );
};

const label = (txt, accent) => (
  <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font, marginBottom:10, display:"flex", alignItems:"center", gap:8 }}>
    {accent && <div style={{ width:14, height:1, background:`linear-gradient(90deg, ${C.em}, transparent)` }}/>}
    {txt}
  </div>
);

// Animated count-up — micro-interaction reward
const useCountUp = (target, duration = 800) => {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = 0; const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [target, duration]);
  return val;
};

// ─── HOME ─────────────────────────────────────────────────────────────────────
// Derive the list of compounds scheduled today from active stacks, deduped.
// Uses freq + protocol startDate to determine if today qualifies.
function getScheduledToday(protocols) {
  if (!protocols || protocols.length === 0) return [];
  const today = new Date();
  const todayDow = today.getDay();
  const out = new Map();

  protocols.forEach(stack => {
    const startDate = stack.startDate ? new Date(stack.startDate) : today;
    const daysSinceStart = Math.max(0, Math.floor((today - startDate) / 86400000));

    stack.items.forEach(item => {
      // Custom structured freq object: { type:"interval", hoursBetween:8 } or { type:"weekday", days:["mon","wed"] }
      if (item.freq && typeof item.freq === "object") {
        if (item.freq.type === "interval") {
          // Multi-dose-per-day: divide 24 by hoursBetween
          const dosesPerDay = Math.max(1, Math.floor(24 / item.freq.hoursBetween));
          const slots = [];
          for (let d = 0; d < dosesPerDay; d++) {
            const h = (item.freq.startHour || 8) + d * item.freq.hoursBetween;
            slots.push(`${String(h % 24).padStart(2,"0")}:00`);
          }
          if (!out.has(item.compound)) {
            out.set(item.compound, {
              compound: item.compound, dose: item.dose,
              freq: `Every ${item.freq.hoursBetween}h`,
              slot: dosesPerDay > 1 ? `${dosesPerDay}×/day` : "anytime",
              slots, stackName: stack.name,
            });
          }
          return;
        }
        if (item.freq.type === "weekday") {
          const dowMap = { sun:0, mon:1, tue:2, wed:3, thu:4, fri:5, sat:6 };
          const todayKey = ["sun","mon","tue","wed","thu","fri","sat"][todayDow];
          if (item.freq.days?.includes(todayKey)) {
            if (!out.has(item.compound)) {
              out.set(item.compound, {
                compound: item.compound, dose: item.dose,
                freq: `${item.freq.days.length}× weekly`,
                slot: "anytime", stackName: stack.name,
              });
            }
          }
          return;
        }
      }

      // Legacy string-based frequencies
      const f = (item.freq || "Daily").toLowerCase();
      let scheduled = false;
      let slot = "anytime";
      if (f === "daily" || f === "1x daily")  { scheduled = true; }
      else if (f === "am daily")              { scheduled = true; slot = "AM"; }
      else if (f === "pm daily")              { scheduled = true; slot = "PM"; }
      else if (f === "2x daily")              { scheduled = true; slot = "AM/PM"; }
      else if (f === "3x daily")              { scheduled = true; slot = "3x"; }
      else if (f === "every other day" || f === "eod") {
        scheduled = daysSinceStart % 2 === 0;
      }
      else if (f === "2x weekly")  { scheduled = todayDow === 1 || todayDow === 4; }
      else if (f === "3x weekly")  { scheduled = todayDow === 1 || todayDow === 3 || todayDow === 5; }
      else if (f === "weekly")     { scheduled = todayDow === 1; }
      else if (f === "as needed")  { scheduled = false; }
      else                          { scheduled = true; }

      if (scheduled) {
        if (!out.has(item.compound)) {
          out.set(item.compound, {
            compound: item.compound, dose: item.dose, freq: item.freq, slot, stackName: stack.name,
          });
        }
      }
    });
  });
  return [...out.values()];
}

function Home({ onLog, streak, userName, protocols, renameProtocol, addProtocol, removeProtocol, updateProtocol, duplicateProtocol, reorderProtocol, customCompounds, doses, sections }) {
  const [showStacks, setShowStacks] = useState(false);
  const [editingStackId, setEditingStackId] = useState(null);
  const [scanningStackId, setScanningStackId] = useState(null);

  // Greeting based on time of day
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Late night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : hour < 22 ? "Good evening" : "Late night";

  const todayStr = new Date().toISOString().split("T")[0];
  const scheduled = getScheduledToday(protocols);

  // Today's logged doses (compound names)
  const loggedTodayCompounds = (doses || [])
    .filter(d => d.date === todayStr)
    .map(d => d.peptide);
  const loggedTodaySet = new Set(loggedTodayCompounds);

  // Adherence this week: ratio of logged to scheduled, rough approximation
  // (count how many of last 7 days have any dose logged)
  const last7DaysWithDose = (() => {
    const setOfDays = new Set((doses || []).map(d => d.date));
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      if (setOfDays.has(d.toISOString().split("T")[0])) count++;
    }
    return count;
  })();
  const adherencePct = Math.round((last7DaysWithDose / 7) * 100);

  const pendingScheduled = scheduled.filter(s => !loggedTodaySet.has(s.compound));
  const completedScheduled = scheduled.filter(s => loggedTodaySet.has(s.compound));

  // Color helper for slot pill
  const slotColor = (slot) => slot === "AM" ? "#fbbf24" : slot === "PM" ? "#a78bfa" : slot === "AM/PM" ? "#22d3ee" : C.mutedHi;

  // ── Section renderers — keyed by id matching HOME_SECTIONS_DEFAULT ───────
  // Each one returns a fragment for the named block. Iterating `sections` lets
  // the user reorder and hide blocks via Settings → Home Layout.
  const renderSection = (id) => {
    if (id === "greeting") {
      return (
        <div key="greeting" style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", paddingTop:6 }}>
          <div>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>{greeting}</div>
            <div style={{ fontSize:26, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>{userName || "Friend"}</div>
          </div>
          {streak > 0 && (
            <div style={{ display:"flex", alignItems:"baseline", gap:4, paddingLeft:10 }}>
              <span style={{ fontSize:18, fontWeight:800, color:"var(--accent)", fontFamily:C.mono, letterSpacing:"-0.02em" }}>{streak}</span>
              <span style={{ fontSize:10.5, color:C.mutedHi, fontWeight:600, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>{streak === 1 ? "day" : "days"}</span>
            </div>
          )}
        </div>
      );
    }
    if (id === "today") {
      return (
        <div key="today">
          <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:9 }}>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font }}>Today</div>
            {scheduled.length > 0 && (
              <span style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, fontWeight:500 }}>
                {completedScheduled.length}/{scheduled.length} done
              </span>
            )}
          </div>
          {scheduled.length === 0 ? (
            <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"20px 16px 24px", textAlign:"center" }}>
              <div style={{ display:"flex", justifyContent:"center", marginBottom:10 }}>
                <Mascot pose="idle" size={84}/>
              </div>
              <div style={{ fontSize:13, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>
                {(!protocols || protocols.length === 0) ? "No stacks yet" : "Nothing scheduled today"}
              </div>
              <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>
                {(!protocols || protocols.length === 0)
                  ? <>Add a stack below to see today's doses here.</>
                  : <>Your stacks have nothing scheduled for today's day-of-week.</>}
              </div>
            </div>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
              {pendingScheduled.map((s, i) => (
                <div key={s.compound} style={{
                  background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
                  padding:"11px 12px", display:"flex", alignItems:"center", gap:10,
                  animation:`pageEnter 320ms ${i * 35}ms var(--ease-out-expo) backwards`,
                }}>
                  <div style={{ width:22, height:22, borderRadius:"50%", border:`1.5px solid ${C.border}`, flexShrink:0, background:"transparent" }}/>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{s.compound}</div>
                    <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{s.dose} · {s.stackName}</div>
                  </div>
                  {s.slot && s.slot !== "anytime" && (
                    <span style={{ fontSize:9, color:slotColor(s.slot), background:`${slotColor(s.slot)}1a`, border:`1px solid ${slotColor(s.slot)}33`, padding:"2.5px 7px", borderRadius:5, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font, flexShrink:0 }}>{s.slot}</span>
                  )}
                  <button onClick={()=>{ haptic("light"); onLog({ compound: s.compound, dose: s.dose }); }} style={{
                    background:"var(--accent-dim)", color:"var(--accent)", border:"1px solid var(--accent-line)", borderRadius:8,
                    padding:"6px 10px", cursor:"pointer", flexShrink:0,
                    fontSize:11, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.005em",
                    display:"flex", alignItems:"center", gap:4,
                  }}>Log</button>
                </div>
              ))}
              {completedScheduled.map((s, i) => (
                <div key={s.compound} style={{
                  background:"transparent", border:`1px solid ${C.border}`, borderRadius:11,
                  padding:"10px 12px", display:"flex", alignItems:"center", gap:10,
                  opacity:0.55,
                  animation:`pageEnter 320ms ${(pendingScheduled.length + i) * 35}ms var(--ease-out-expo) backwards`,
                }}>
                  <div style={{ width:22, height:22, borderRadius:"50%", background:"var(--accent)", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 0 6px var(--accent-glow)" }}>
                    <Ic n="check" s={11} col="#000" sw={3}/>
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12.5, color:C.text, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em", textDecoration:"line-through", textDecorationColor:C.muted }}>{s.compound}</div>
                    <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>Logged</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }
    if (id === "glance") {
      return (
        <div key="glance" style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:8 }}>
          <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 12px" }}>
            <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>This week</div>
            <div style={{ display:"flex", alignItems:"baseline", gap:4, marginTop:5 }}>
              <span style={{ fontSize:24, color:C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1 }}>{adherencePct}</span>
              <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>%</span>
            </div>
            <div style={{ fontSize:10, color:C.mutedHi, marginTop:3, fontFamily:C.font, fontWeight:500 }}>{last7DaysWithDose} of last 7 days</div>
          </div>
          <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 12px" }}>
            <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Pending</div>
            <div style={{ display:"flex", alignItems:"baseline", gap:4, marginTop:5 }}>
              <span style={{ fontSize:24, color: pendingScheduled.length > 0 ? C.white : "var(--accent)", fontWeight:800, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1 }}>{pendingScheduled.length}</span>
              <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>{pendingScheduled.length === 1 ? "dose" : "doses"}</span>
            </div>
            <div style={{ fontSize:10, color: pendingScheduled.length > 0 ? C.mutedHi : "var(--accent)", marginTop:3, fontFamily:C.font, fontWeight:500 }}>
              {pendingScheduled.length === 0 ? "All done for today" : "remaining today"}
            </div>
          </div>
        </div>
      );
    }
    if (id === "stacks") {
      return (
        <button key="stacks" onClick={()=>{ haptic("light"); setShowStacks(true); }} style={{
          background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
          padding:"11px 13px", cursor:"pointer",
          display:"flex", alignItems:"center", justifyContent:"space-between", gap:10,
          textAlign:"left", color:"inherit",
          transition:"border-color 180ms",
        }}
          onMouseEnter={e=>e.currentTarget.style.borderColor = "var(--accent-line)"}
          onMouseLeave={e=>e.currentTarget.style.borderColor = C.border}
        >
          <div style={{ flex:1 }}>
            <div style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>Your stacks</div>
            <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>
              {(protocols || []).length === 0
                ? "Tap to set up your first stack"
                : `${protocols.length} ${protocols.length === 1 ? "stack" : "stacks"} · tap to manage`}
            </div>
          </div>
          <Ic n="chevR" s={14} col={C.mutedHi}/>
        </button>
      );
    }
    return null;
  };

  // Default order if no sections prop passed
  const orderedSections = (sections && sections.length > 0)
    ? sections.filter(s => s.visible !== false)
    : HOME_SECTIONS_DEFAULT.filter(s => s.visible !== false);

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:18, animation:"pageEnter 320ms var(--ease-out-expo)" }}>
      {/* Brand mark — always at top, not part of reorderable sections */}
      <div style={{ display:"flex", alignItems:"center", gap:8, paddingTop:2, marginBottom:-6 }}>
        <DosrLogo size={26}/>
        <DosrWordmark size={14}/>
      </div>

      {orderedSections.map(s => renderSection(s.id))}

      {showStacks && (
        <StacksManageSheet
          protocols={protocols || []}
          onClose={()=>setShowStacks(false)}
          renameProtocol={renameProtocol}
          addProtocol={addProtocol}
          removeProtocol={removeProtocol}
          duplicateProtocol={duplicateProtocol}
          reorderProtocol={reorderProtocol}
          onEditStack={(id)=>{ setShowStacks(false); setEditingStackId(id); }}
          onScanStack={(id)=>{ setShowStacks(false); setScanningStackId(id); }}
        />
      )}

      {editingStackId && (
        <EditStackModal
          stack={(protocols || []).find(p => p.id === editingStackId)}
          customCompounds={customCompounds || []}
          onClose={()=>setEditingStackId(null)}
          updateProtocol={updateProtocol}
        />
      )}

      {scanningStackId && (
        <ScanStackModal
          stack={(protocols || []).find(p => p.id === scanningStackId)}
          onClose={()=>setScanningStackId(null)}
        />
      )}
    </div>
  );
}

function StacksManageSheet({ protocols, onClose, renameProtocol, addProtocol, removeProtocol, duplicateProtocol, reorderProtocol, onEditStack, onScanStack }) {
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");

  const STACK_COLORS = ["var(--accent)", "#a78bfa", "#22d3ee", "#fbbf24", "#fb7185", "#a855f7"];

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"85%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Manage</div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>Your stacks</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {protocols.length === 0 ? (
          <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:13, padding:"22px 16px", textAlign:"center", marginBottom:11 }}>
            <div style={{ display:"flex", justifyContent:"center", marginBottom:10 }}>
              <Mascot pose="empty" size={72}/>
            </div>
            <div style={{ fontSize:12.5, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>No stacks yet</div>
            <div style={{ fontSize:11, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>Add a stack below or copy one from Templates.</div>
          </div>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:7, marginBottom:11 }}>
            {protocols.map((p, i) => {
              const isEditing = renamingId === p.id;
              const accent = STACK_COLORS[i % STACK_COLORS.length];
              return (
                <div key={p.id} style={{
                  background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
                  border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 12px",
                  position:"relative", overflow:"hidden",
                }}>
                  <div style={{ position:"absolute", left:0, top:11, bottom:11, width:3, background:accent, borderRadius:"0 2px 2px 0", boxShadow:`0 0 8px ${accent}88` }}/>
                  <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", paddingLeft:7, gap:8, marginBottom:6 }}>
                    {isEditing ? (
                      <input
                        autoFocus value={renameDraft} onChange={e=>setRenameDraft(e.target.value)}
                        onBlur={()=>{ const v = renameDraft.trim(); if (v) renameProtocol(p.id, v); setRenamingId(null); }}
                        onKeyDown={e=>{ if (e.key==="Enter") e.currentTarget.blur(); if (e.key==="Escape") setRenamingId(null); }}
                        style={{ flex:1, background:C.surface, border:`1px solid ${accent}`, borderRadius:8, padding:"6px 9px", color:C.white, fontSize:13, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.015em", outline:"none", boxShadow:`0 0 8px ${accent}44`, minWidth:0, boxSizing:"border-box" }}
                      />
                    ) : (
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.015em" }}>{p.name}</div>
                        <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>
                          {p.items.length} compound{p.items.length!==1?"s":""}
                        </div>
                      </div>
                    )}
                    {!isEditing && (
                      <div style={{ display:"flex", gap:4, alignItems:"center" }}>
                        {/* Reorder arrows — touch-friendly drag substitute */}
                        {reorderProtocol && protocols.length > 1 && (
                          <div style={{ display:"flex", flexDirection:"column", gap:2, marginRight:2 }}>
                            <button onClick={()=>{ haptic("light"); reorderProtocol(p.id, -1); }} disabled={i===0} style={{ background:"none", border:"none", padding:1, cursor:i===0?"default":"pointer", opacity:i===0?0.25:0.7, color:C.mutedHi }}>
                              <svg width="13" height="8" viewBox="0 0 14 8" fill="none"><polyline points="2 6 7 2 12 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                            </button>
                            <button onClick={()=>{ haptic("light"); reorderProtocol(p.id, 1); }} disabled={i===protocols.length-1} style={{ background:"none", border:"none", padding:1, cursor:i===protocols.length-1?"default":"pointer", opacity:i===protocols.length-1?0.25:0.7, color:C.mutedHi }}>
                              <svg width="13" height="8" viewBox="0 0 14 8" fill="none"><polyline points="2 2 7 6 12 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                            </button>
                          </div>
                        )}
                        <button onClick={()=>{ haptic("light"); onEditStack(p.id); }} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 9px", cursor:"pointer", display:"flex", alignItems:"center", gap:4, color:C.mutedHi, fontSize:10, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em" }}>
                          <Ic n="vial" s={10} col={C.mutedHi}/>
                          Edit
                        </button>
                        <button onClick={()=>{ setRenameDraft(p.name); setRenamingId(p.id); }} title="Rename" style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
                          <Ic n="edit" s={11} col={C.mutedHi}/>
                        </button>
                        {duplicateProtocol && (
                          <button onClick={()=>{ haptic("medium"); duplicateProtocol(p.id); }} title="Duplicate" style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
                            <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
                              <rect x="3" y="3" width="8" height="8" rx="1.5" stroke={C.mutedHi} strokeWidth="1.4" fill="none"/>
                              <rect x="6" y="6" width="6.5" height="6.5" rx="1.2" stroke={C.mutedHi} strokeWidth="1.4" fill={C.surface}/>
                            </svg>
                          </button>
                        )}
                        <button onClick={()=>{ haptic("light"); removeProtocol(p.id); }} title="Delete" style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
                          <Ic n="x" s={11} col={C.mutedHi}/>
                        </button>
                      </div>
                    )}
                  </div>
                  {p.items.length > 0 && (
                    <div style={{ display:"flex", gap:5, flexWrap:"wrap", paddingLeft:7 }}>
                      {p.items.slice(0,5).map((it, idx) => (
                        <span key={idx} style={{ fontSize:9, padding:"2px 6px", background:`${accent}1a`, color:accent, border:`1px solid ${accent}33`, borderRadius:4, fontWeight:700, fontFamily:C.font, letterSpacing:"0.005em" }}>{it.compound}</span>
                      ))}
                      {p.items.length > 5 && (
                        <span style={{ fontSize:9, padding:"2px 6px", background:C.surface, color:C.mutedHi, border:`1px solid ${C.border}`, borderRadius:4, fontWeight:700, fontFamily:C.mono }}>+{p.items.length-5}</span>
                      )}
                    </div>
                  )}
                  {p.items.length > 0 && onScanStack && (
                    <button onClick={()=>{ haptic("light"); onScanStack(p.id); }} style={{
                      width:"calc(100% - 7px)", marginLeft:7, marginTop:8,
                      background:"linear-gradient(135deg, rgba(34,211,238,0.18), rgba(167,139,250,0.18))",
                      color:"#22d3ee", border:"1px solid rgba(34,211,238,0.35)",
                      borderRadius:8, padding:"7px 11px", cursor:"pointer",
                      fontSize:10.5, fontWeight:800, fontFamily:C.font, letterSpacing:"0.04em", textTransform:"uppercase",
                      display:"flex", alignItems:"center", justifyContent:"center", gap:6,
                      transition:"transform 180ms var(--ease-spring)",
                    }}
                      onMouseDown={e=>e.currentTarget.style.transform="scale(0.97)"}
                      onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}
                      onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
                    >
                      <Ic n="spark" s={11} col="#22d3ee" sw={2.2}/>
                      Scan with AI
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <button onClick={()=>{
          haptic("light");
          const n = protocols.length + 1;
          addProtocol({ id:`s${Date.now()}`, name:`Stack ${n}`, items:[], weeks:8, startDate:new Date().toISOString() });
        }} style={{
          width:"100%", background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`, color:"#000",
          padding:"12px", borderRadius:11, border:"none", cursor:"pointer",
          fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          display:"flex", alignItems:"center", justifyContent:"center", gap:7,
          boxShadow:"0 0 14px var(--accent-glow)",
        }}>
          <Ic n="plus" s={13} col="#000" sw={2.5}/>
          New stack
        </button>
      </div>
    </div>
  );
}

function ScanStackModal({ stack, onClose }) {
  const [stage, setStage] = useState("scanning"); // scanning | results
  const [analysis, setAnalysis] = useState(null);

  useEffect(() => {
    if (!stack) return;
    // Simulate async analysis
    const timer = setTimeout(() => {
      setAnalysis(analyzeStack(stack));
      setStage("results");
      haptic("medium");
    }, 1500);
    return () => clearTimeout(timer);
  }, [stack]);

  if (!stack) return null;

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.88)", backdropFilter:"blur(10px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 360ms var(--ease-spring)", maxHeight:"92%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              <Ic n="spark" s={13} col="#22d3ee" sw={2.2}/>
              <div style={{ fontSize:11, color:"#22d3ee", fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>AI scan</div>
            </div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>{stack.name}</div>
            <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{stack.items.length} compound{stack.items.length !== 1 ? "s" : ""}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {stage === "scanning" && (
          <div style={{ padding:"40px 0 20px", display:"flex", flexDirection:"column", alignItems:"center" }}>
            <Mascot pose="scanning" size={96}/>
            <div style={{ fontSize:14, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.015em", marginTop:18 }}>Analyzing your stack…</div>
            <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, marginTop:5, fontWeight:500 }}>Cross-referencing {stack.items.length} compound{stack.items.length !== 1 ? "s" : ""}</div>
            <div style={{ width:200, height:3, background:C.card, borderRadius:2, overflow:"hidden", marginTop:18, position:"relative" }}>
              <div style={{ position:"absolute", inset:0, background:"linear-gradient(90deg, transparent, #22d3ee, transparent)", animation:"shimmer 1.4s linear infinite" }}/>
            </div>
          </div>
        )}

        {stage === "results" && analysis && (
          <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
            {/* Verdict header */}
            <div style={{
              background: analysis.verdictColor === "green"
                ? "rgba(16,185,129,0.10)"
                : analysis.verdictColor === "amber"
                ? "rgba(251,191,36,0.10)"
                : "rgba(251,113,133,0.10)",
              border: `1px solid ${
                analysis.verdictColor === "green" ? "rgba(16,185,129,0.35)"
                : analysis.verdictColor === "amber" ? "rgba(251,191,36,0.35)"
                : "rgba(251,113,133,0.35)"
              }`,
              borderRadius:12, padding:"12px 13px",
            }}>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <div style={{ fontSize:18 }}>{analysis.verdictColor === "green" ? "✓" : analysis.verdictColor === "amber" ? "⚠" : "⚠"}</div>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:12.5, color: analysis.verdictColor === "green" ? "#10b981" : analysis.verdictColor === "amber" ? "#fbbf24" : "#fb7185", fontWeight:800, fontFamily:C.font, letterSpacing:"-0.005em" }}>{analysis.verdict}</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, marginTop:2, lineHeight:1.4 }}>{analysis.verdictDetail}</div>
                </div>
              </div>
            </div>

            {/* Composition */}
            <ScanSection title="Composition" icon="vial" iconColor="#a78bfa">
              <div style={{ display:"flex", gap:5, flexWrap:"wrap", marginBottom:7 }}>
                {Object.entries(analysis.composition).map(([cat, count]) => {
                  const c = CATEGORIES.find(x => x.id === cat);
                  const col = c?.c || C.muted;
                  return (
                    <span key={cat} style={{ fontSize:10, color:col, background:`${col}1a`, border:`1px solid ${col}33`, padding:"3px 7px", borderRadius:5, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font }}>
                      {count} × {c?.l || cat}
                    </span>
                  );
                })}
              </div>
              <div style={{ fontSize:11, color:C.text, fontFamily:C.font, lineHeight:1.55 }}>{analysis.compositionNote}</div>
            </ScanSection>

            {/* Expected effects */}
            <ScanSection title="What this should do" icon="trend" iconColor="#10b981">
              <ul style={{ margin:0, padding:0, listStyle:"none", display:"flex", flexDirection:"column", gap:5 }}>
                {analysis.benefits.map((b, i) => (
                  <li key={i} style={{ display:"flex", alignItems:"flex-start", gap:7, fontSize:11.5, color:C.text, fontFamily:C.font, lineHeight:1.5, fontWeight:500 }}>
                    <span style={{ color:"#10b981", flexShrink:0, marginTop:1 }}>✓</span>
                    {b}
                  </li>
                ))}
              </ul>
            </ScanSection>

            {/* Side effects */}
            <ScanSection title="Side effects to watch" icon="warn" iconColor="#fb7185">
              <ul style={{ margin:0, padding:0, listStyle:"none", display:"flex", flexDirection:"column", gap:5 }}>
                {analysis.sideEffects.map((s, i) => (
                  <li key={i} style={{ display:"flex", alignItems:"flex-start", gap:7, fontSize:11.5, color:C.text, fontFamily:C.font, lineHeight:1.5, fontWeight:500 }}>
                    <span style={{ color:"#fb7185", flexShrink:0, marginTop:1 }}>•</span>
                    {s}
                  </li>
                ))}
              </ul>
            </ScanSection>

            {/* Cycle length */}
            <ScanSection title="Safe to run for" icon="check" iconColor="#22d3ee">
              <div style={{ display:"flex", alignItems:"baseline", gap:6, marginBottom:4 }}>
                <span style={{ fontSize:24, color:C.white, fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.03em", lineHeight:1 }}>{analysis.cycleLength.weeks}</span>
                <span style={{ fontSize:13, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>weeks max</span>
              </div>
              <div style={{ fontSize:11, color:C.text, fontFamily:C.font, lineHeight:1.5, fontWeight:500 }}>{analysis.cycleLength.note}</div>
            </ScanSection>

            {/* Specific concerns */}
            {analysis.concerns.length > 0 && (
              <ScanSection title="Specific concerns" icon="warn" iconColor="#fb7185">
                <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                  {analysis.concerns.map((c, i) => (
                    <div key={i} style={{ background:"rgba(251,113,133,0.06)", border:"1px solid rgba(251,113,133,0.2)", borderRadius:8, padding:"8px 11px" }}>
                      <div style={{ fontSize:11, color:"#fb7185", fontWeight:800, fontFamily:C.font, letterSpacing:"-0.005em", marginBottom:3 }}>{c.title}</div>
                      <div style={{ fontSize:10.5, color:C.text, fontFamily:C.font, lineHeight:1.5, fontWeight:500 }}>{c.detail}</div>
                    </div>
                  ))}
                </div>
              </ScanSection>
            )}

            {/* Disclaimer */}
            <div style={{ background:"rgba(34,211,238,0.06)", border:"1px solid rgba(34,211,238,0.18)", borderRadius:9, padding:"8px 11px", display:"flex", alignItems:"flex-start", gap:7 }}>
              <Ic n="warn" s={11} col="#22d3ee"/>
              <span style={{ fontSize:10, color:"#22d3ee", fontFamily:C.font, fontWeight:600, lineHeight:1.45 }}>
                Mock analysis — pattern-matched against compound database. Real version uses Claude API with full medical literature context. Not medical advice.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ScanSection({ title, icon, iconColor, children }) {
  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:7 }}>
        <Ic n={icon} s={12} col={iconColor} sw={2}/>
        <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font }}>{title}</div>
      </div>
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:10, padding:"11px 12px" }}>
        {children}
      </div>
    </div>
  );
}

// Pattern-matched stack analyzer. Returns sectioned analysis based on stack contents.
function analyzeStack(stack) {
  const items = stack.items;
  const compoundData = items.map(it => {
    const lib = LIBRARY.find(c => c.name === it.compound);
    const details = COMPOUND_DETAILS[it.compound];
    return { ...it, lib, details };
  });

  // Composition: count by category
  const composition = {};
  compoundData.forEach(c => {
    if (c.lib) composition[c.lib.cat] = (composition[c.lib.cat] || 0) + 1;
  });

  // Composition note: describe the structural shape of the stack
  let compositionNote = "";
  if (Object.keys(composition).length === 1) {
    const onlyCat = Object.keys(composition)[0];
    compositionNote = `Single-category stack. All ${items.length} compound${items.length !== 1 ? "s are" : " is"} ${onlyCat}-class — relatively focused profile.`;
  } else if (composition.aas && composition.peptide) {
    compositionNote = `Mixed AAS + peptide protocol. The peptides will support recovery and joint health while the steroids drive composition changes. Make sure your support compounds (AI, SERM, blood pressure mgmt) match the AAS load.`;
  } else if (composition.peptide && composition.peptide >= 2) {
    compositionNote = `Multi-peptide stack. Watch for synergistic stacking on the GH axis if you've combined GHRPs and GHRH analogues — concentrations multiply, not add.`;
  } else {
    compositionNote = `Mixed-class stack with ${Object.keys(composition).length} compound categories. Compounds may interact in non-obvious ways; review the specific concerns section below.`;
  }

  // Benefits: union of top 1-2 from each compound, deduped, capped at 6
  const allBenefits = compoundData.flatMap(c => (c.details?.benefits || []).slice(0, 2));
  const benefits = [...new Set(allBenefits)].slice(0, 6);
  if (benefits.length === 0) {
    benefits.push("Compound-specific effects not in our deep database — refer to the Library entries for each compound.");
  }

  // Side effects: union of top side effects, deduped, capped at 6
  const allSideEffects = compoundData.flatMap(c => (c.details?.sideEffects || []).slice(0, 2));
  const sideEffects = [...new Set(allSideEffects)].slice(0, 6);
  if (sideEffects.length === 0) {
    sideEffects.push("Refer to the Library entries for each compound's individual safety profile.");
  }

  // Cycle length — bounded by shortest reasonable duration of any compound class
  // Heuristic: AAS = 12wk, SARMs = 8wk, peptides = 12-16wk, GLP-1 = ongoing, GH = 12wk
  const hasAAS    = compoundData.some(c => c.lib?.cat === "aas");
  const hasSARM   = compoundData.some(c => c.lib?.cat === "sarm");
  const hasGLP1   = compoundData.some(c => c.lib?.cat === "glp1");
  const hasGH     = compoundData.some(c => c.compound === "HGH (Somatropin)" || c.compound === "IGF-1 LR3");
  let cycleWeeks = 16;
  let cycleNote = "Peptide-only stacks can typically run for extended periods, though cycling 8-12 weeks on / 4 weeks off prevents receptor desensitization.";
  if (hasAAS) {
    cycleWeeks = 12;
    cycleNote = "Bounded by the AAS in this stack. Standard cycle length is 8-12 weeks; longer creates HPTA suppression that takes proportionally longer to recover from. Plan PCT before starting.";
  } else if (hasSARM) {
    cycleWeeks = 8;
    cycleNote = "SARMs require 8-week limits to manage suppression and lipid profile changes. Mini-PCT recommended after.";
  } else if (hasGH) {
    cycleWeeks = 16;
    cycleNote = "GH/IGF-1 protocols can run 12-24 weeks. Longer is feasible but watch IGF-1 levels and joint discomfort. Cycle off 4-8 weeks before restarting.";
  } else if (hasGLP1) {
    cycleWeeks = 999;
    cycleNote = "GLP-1 agonists are typically run continuously for weight management. Taper off slowly to avoid rebound; muscle preservation requires high protein + resistance training.";
  }

  // Specific concerns — rule-based pattern matching
  const concerns = [];
  const compoundNames = items.map(i => i.compound.toLowerCase());

  // Test + Tren cardiovascular load
  const hasTest = compoundNames.some(n => n.includes("test"));
  const hasTren = compoundNames.some(n => n.includes("tren"));
  if (hasTest && hasTren) {
    concerns.push({
      title: "Test + Tren cardiovascular load",
      detail: "This combination significantly elevates blood pressure, hematocrit, and LDL. Get a blood pressure cuff and check 2× weekly. Consider donating blood every 8-10 weeks. Cardio capacity will drop; don't ignore that signal.",
    });
  }

  // Multi-axis GH stacking
  const ghAxisCount = compoundData.filter(c =>
    c.compound === "HGH (Somatropin)" ||
    c.compound === "IGF-1 LR3" ||
    c.compound === "MK-677" ||
    (c.lib?.cls === "GHRP") ||
    (c.lib?.cls === "GHRH analogue")
  ).length;
  if (ghAxisCount >= 3) {
    concerns.push({
      title: "Multiple GH-axis compounds",
      detail: `You have ${ghAxisCount} compounds acting on the GH/IGF-1 pathway. Effects multiply, not add. Watch for insulin resistance, water retention, carpal tunnel symptoms, and elevated fasting glucose. Consider an oral glucose tolerance test before starting.`,
    });
  }

  // 19-nor without prolactin support
  const has19nor = compoundNames.some(n => n.includes("tren") || n.includes("deca") || n.includes("nandrolone"));
  const hasCaber = compoundNames.some(n => n.includes("caber") || n.includes("pramipexole"));
  if (has19nor && !hasCaber) {
    concerns.push({
      title: "19-nor compound without prolactin management",
      detail: "Trenbolone and Deca raise prolactin which can cause gyno, libido crash, and emotional volatility. Cabergoline 0.25-0.5mg twice weekly is the standard support. Have it on hand before you need it, not after symptoms appear.",
    });
  }

  // PT-141 + cardiovascular
  if (compoundNames.includes("pt-141") && (hasTest || hasTren)) {
    concerns.push({
      title: "PT-141 with AAS — BP stacking",
      detail: "PT-141 transiently raises blood pressure for 1-3 hours post-dose. Combined with AAS-elevated baseline BP, this can push you into hypertensive territory. Don't dose if your resting BP is already elevated.",
    });
  }

  // Single SARM/AAS without estrogen management on long cycles
  if ((hasAAS || hasSARM) && !compoundNames.some(n => n.includes("aromasin") || n.includes("anastrozole") || n.includes("arimidex") || n.includes("tamoxifen") || n.includes("nolvadex") || n.includes("clomid"))) {
    concerns.push({
      title: "No AI/SERM in stack",
      detail: "If you experience high E2 symptoms (water retention, mood swings, gyno onset), have an aromatase inhibitor available. Don't run AI prophylactically — let bloodwork drive the decision.",
    });
  }

  // Verdict — overall risk read
  let verdict, verdictDetail, verdictColor;
  if (concerns.length === 0 && composition.peptide && !hasAAS && !hasSARM) {
    verdict = "Low-risk stack";
    verdictDetail = "Peptide-only protocol with well-tolerated compounds. Standard precautions apply.";
    verdictColor = "green";
  } else if (concerns.length === 0) {
    verdict = "Reasonable stack";
    verdictDetail = "No major red flags from automated review. Standard bloodwork and cycle support recommended.";
    verdictColor = "amber";
  } else if (concerns.length <= 2) {
    verdict = "Stack has notable concerns";
    verdictDetail = `${concerns.length} concern${concerns.length !== 1 ? "s" : ""} flagged below — readable and manageable with proper support compounds.`;
    verdictColor = "amber";
  } else {
    verdict = "High-complexity stack";
    verdictDetail = `${concerns.length} concerns flagged. This is an advanced protocol that needs a coach or doctor in the loop, not just an app.`;
    verdictColor = "red";
  }

  return {
    verdict, verdictDetail, verdictColor,
    composition, compositionNote,
    benefits, sideEffects,
    cycleLength: { weeks: cycleWeeks === 999 ? "∞" : cycleWeeks, note: cycleNote },
    concerns,
  };
}

function EditStackModal({ stack, customCompounds, onClose, updateProtocol }) {
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState("");
  if (!stack) return null;

  const all = [...LIBRARY, ...customCompounds];
  const filtered = search
    ? all.filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.cls?.toLowerCase().includes(search.toLowerCase())).slice(0, 25)
    : all.slice(0, 30);

  const addCompound = (cmp) => {
    const item = {
      compound: cmp.name,
      dose: cmp.unit === "mcg" ? "250mcg" : cmp.unit === "mg" ? "10mg" : cmp.unit === "IU" ? "2IU" : "100mg",
      freq: "Daily",
    };
    updateProtocol(stack.id, p => ({ ...p, items: [...p.items, item] }));
    setShowAdd(false);
    setSearch("");
  };

  const removeItem = (idx) => {
    updateProtocol(stack.id, p => ({ ...p, items: p.items.filter((_, i) => i !== idx) }));
  };

  const updateItemField = (idx, field, value) => {
    updateProtocol(stack.id, p => ({ ...p, items: p.items.map((it, i) => i === idx ? { ...it, [field]: value } : it) }));
  };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"92%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Edit stack</div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>{stack.name}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {!showAdd ? (
          <>
            {/* Cycle on/off configuration */}
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 12px", marginBottom:11 }}>
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:8, fontFamily:C.font, display:"flex", alignItems:"center", gap:6 }}>
                <Ic n="rotate" s={11} col={C.mutedHi} sw={2}/>
                Cycle on/off
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:9, color:C.mutedHi, fontWeight:600, marginBottom:3, letterSpacing:"0.05em", textTransform:"uppercase" }}>Weeks on</div>
                  <input
                    type="number" min="0" max="52"
                    value={stack.cycleOnWeeks ?? ""}
                    onChange={e=>updateProtocol(stack.id, p => ({ ...p, cycleOnWeeks: e.target.value === "" ? null : parseInt(e.target.value) }))}
                    placeholder="—"
                    style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:7, padding:"7px 9px", color:C.white, fontSize:13, fontFamily:C.mono, fontWeight:700, outline:"none", boxSizing:"border-box", textAlign:"center" }}
                  />
                </div>
                <div style={{ color:C.muted, fontSize:14 }}>·</div>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:9, color:C.mutedHi, fontWeight:600, marginBottom:3, letterSpacing:"0.05em", textTransform:"uppercase" }}>Weeks rest</div>
                  <input
                    type="number" min="0" max="52"
                    value={stack.cycleOffWeeks ?? ""}
                    onChange={e=>updateProtocol(stack.id, p => ({ ...p, cycleOffWeeks: e.target.value === "" ? null : parseInt(e.target.value) }))}
                    placeholder="—"
                    style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:7, padding:"7px 9px", color:C.white, fontSize:13, fontFamily:C.mono, fontWeight:700, outline:"none", boxSizing:"border-box", textAlign:"center" }}
                  />
                </div>
              </div>
              <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.font, marginTop:7, lineHeight:1.4 }}>
                Leave blank for continuous use. Common: 8 on / 4 off, 12 on / 6 off.
              </div>
            </div>

            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Compounds in this stack</div>
            {stack.items.length === 0 ? (
              <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:11, padding:"20px 16px", textAlign:"center", marginBottom:11 }}>
                <div style={{ fontSize:12, color:C.text, fontWeight:600, fontFamily:C.font, marginBottom:3 }}>No compounds yet</div>
                <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5 }}>Tap below to add from your library.</div>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:6, marginBottom:11 }}>
                {stack.items.map((it, idx) => (
                  <div key={idx} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:7 }}>
                      <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em", flex:1, minWidth:0 }}>{it.compound}</div>
                      <button onClick={()=>removeItem(idx)} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:6, padding:"4px 6px", cursor:"pointer", color:C.mutedHi }}>
                        <Ic n="x" s={11} col={C.mutedHi}/>
                      </button>
                    </div>
                    <div style={{ display:"flex", gap:5, marginBottom:6 }}>
                      <input value={it.dose} onChange={e=>updateItemField(idx, "dose", e.target.value)} style={{ flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:7, padding:"6px 9px", color:C.text, fontSize:11, fontFamily:C.mono, fontWeight:600, outline:"none", boxSizing:"border-box" }}/>
                      <select value={it.freq} onChange={e=>updateItemField(idx, "freq", e.target.value)} style={{ flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:7, padding:"6px 9px", color:C.text, fontSize:11, fontFamily:C.font, fontWeight:600, outline:"none" }}>
                        {["Daily","2x daily","Every other day","2x weekly","3x weekly","Weekly","As needed"].map(f => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                    {/* Per-compound start/end dates */}
                    <div style={{ display:"flex", gap:5, marginBottom:6 }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:8.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", marginBottom:3 }}>Start</div>
                        <input type="date"
                          value={it.startDate ? it.startDate.substring(0,10) : ""}
                          onChange={e=>updateItemField(idx, "startDate", e.target.value ? new Date(e.target.value).toISOString() : null)}
                          style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", color:C.text, fontSize:10.5, fontFamily:C.mono, fontWeight:600, outline:"none", boxSizing:"border-box" }}
                        />
                      </div>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:8.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", marginBottom:3 }}>End</div>
                        <input type="date"
                          value={it.endDate ? it.endDate.substring(0,10) : ""}
                          onChange={e=>updateItemField(idx, "endDate", e.target.value ? new Date(e.target.value).toISOString() : null)}
                          style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", color:C.text, fontSize:10.5, fontFamily:C.mono, fontWeight:600, outline:"none", boxSizing:"border-box" }}
                        />
                      </div>
                    </div>
                    {/* Titration */}
                    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                      <label style={{ display:"flex", alignItems:"center", gap:6, cursor:"pointer" }}>
                        <input type="checkbox"
                          checked={!!it.titration}
                          onChange={e=>updateItemField(idx, "titration", e.target.checked ? (it.titration || "Ramp 0.25 → target over 4 wk") : null)}
                          style={{ accentColor:"var(--accent)", cursor:"pointer", width:14, height:14 }}
                        />
                        <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>Titration</span>
                      </label>
                      {it.titration && (
                        <input
                          value={typeof it.titration === "string" ? it.titration : ""}
                          onChange={e=>updateItemField(idx, "titration", e.target.value)}
                          placeholder="e.g. 0.25 → 1.0 mg over 4 weeks"
                          style={{ flex:1, background:C.bg, border:"1px solid rgba(34,211,238,0.3)", borderRadius:7, padding:"5px 7px", color:C.cyan, fontSize:10.5, fontFamily:C.mono, fontWeight:600, outline:"none", boxSizing:"border-box" }}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button onClick={()=>setShowAdd(true)} style={{
              width:"100%", background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`, color:"#000",
              padding:"12px", borderRadius:11, border:"none", cursor:"pointer",
              fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              display:"flex", alignItems:"center", justifyContent:"center", gap:7,
              boxShadow:"0 0 14px var(--accent-glow)",
            }}>
              <Ic n="plus" s={14} col="#000" sw={2.5}/>
              Add compound from library
            </button>
            <button onClick={onClose} style={{
              width:"100%", marginTop:8, background:"none", border:"none", color:C.mutedHi,
              fontSize:11.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
              padding:"10px", cursor:"pointer",
            }}>Done</button>
          </>
        ) : (
          <>
            <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:11 }}>
              <button onClick={()=>{ setShowAdd(false); setSearch(""); }} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 9px", cursor:"pointer", color:C.mutedHi, fontSize:11, fontWeight:700, fontFamily:C.font, display:"flex", alignItems:"center", gap:4 }}>
                <Ic n="chevL" s={11} col={C.mutedHi}/>
                Back
              </button>
              <input autoFocus value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search library…" style={{
                flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:9,
                padding:"9px 12px", color:C.white, fontSize:12.5, outline:"none", boxSizing:"border-box",
                fontFamily:C.font,
              }}/>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:5, maxHeight:380, overflowY:"auto" }}>
              {filtered.map(cmp => {
                const inStack = stack.items.some(it => it.compound === cmp.name);
                const catColor = CATEGORIES.find(cat => cat.id === cmp.cat)?.c || C.muted;
                return (
                  <button key={cmp.id} onClick={()=>!inStack && addCompound(cmp)} disabled={inStack} style={{
                    background: inStack ? "var(--accent-dim)" : C.card,
                    border:`1px solid ${inStack ? "var(--accent-line)" : C.border}`,
                    borderRadius:9, padding:"9px 11px", cursor: inStack ? "not-allowed" : "pointer",
                    display:"flex", justifyContent:"space-between", alignItems:"center",
                    textAlign:"left", color:"inherit",
                    transition:"all 180ms ease",
                  }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:12, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em" }}>{cmp.name}</div>
                      <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{cmp.cls} · t½ {cmp.hl || "?"}</div>
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:6, flexShrink:0 }}>
                      <span style={{ fontSize:8.5, color:catColor, background:`${catColor}1a`, border:`1px solid ${catColor}33`, padding:"2px 6px", borderRadius:4, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{cmp.cat}</span>
                      {inStack && <Ic n="check" s={13} col="var(--accent)" sw={2.5}/>}
                    </div>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div style={{ fontSize:11, color:C.mutedHi, textAlign:"center", padding:"24px 0" }}>No compounds match "{search}"</div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── LOG MODAL — with celebration ─────────────────────────────────────────────
function LogModal({ onClose, onSave, customCompounds=[], prefill=null }) {
  const today = new Date().toISOString().split("T")[0];
  // Parse prefill dose like "250mcg" → amount:"250", unit:"mcg"
  const parsedPrefill = (() => {
    if (!prefill) return {};
    const m = prefill.dose?.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU|mL)/i);
    return {
      peptide: prefill.compound || "",
      amount:  m ? m[1] : "",
      unit:    m ? m[2] : "mcg",
    };
  })();
  const [f, setF] = useState({ peptide:"", amount:"", unit:"mcg", date:today, time:"08:00", route:"SubQ", notes:"", ...parsedPrefill });
  const [done, setDone] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));

  const allCompounds = [...LIBRARY, ...customCompounds];
  const filtered = search
    ? allCompounds.filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.cls.toLowerCase().includes(search.toLowerCase())).slice(0,30)
    : allCompounds.slice(0,40);

  const pickCompound = (c) => {
    setF(p => ({ ...p, peptide:c.name, unit:c.unit||p.unit, route:c.route||p.route }));
    setPickerOpen(false);
    setSearch("");
  };

  const save = () => {
    if (!f.peptide) return;
    haptic("double");
    setDone(true);
    setTimeout(() => {
      onSave({ id: Date.now(), ...f });
      onClose();
    }, 1400);
  };

  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"11px 13px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500, transition:"border 0.15s" };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:6, fontFamily:C.font };

  const particles = Array.from({length:18}, (_,i)=>({
    id:i, angle: (i / 18) * Math.PI * 2, delay: i * 0.02,
    color: [C.em, C.emHi, C.amber, C.cyan][i%4],
  }));

  return (
    <div style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 0.2s ease" }}>
      <div style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 32px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)", maxHeight:"86%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 18px" }}/>

        {pickerOpen ? (
          <div>
            <div style={{ display:"flex", alignItems:"center", gap:9, marginBottom:14 }}>
              <button onClick={()=>setPickerOpen(false)} style={{ background:"none", border:"none", padding:4, cursor:"pointer", color:C.mutedHi }}>
                <Ic n="chevL" s={16}/>
              </button>
              <div style={{ position:"relative", flex:1 }}>
                <div style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }}>
                  <Ic n="search" s={13} col={C.mutedHi}/>
                </div>
                <input autoFocus value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search 200+ compounds…" style={{...IS, paddingLeft:34}}/>
              </div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:5, maxHeight:380, overflowY:"auto" }}>
              {filtered.map(c => {
                const cmeta = CATEGORIES.find(cat=>cat.id===c.cat) || { c:C.muted, l:c.cat };
                return (
                  <button key={c.id} onClick={()=>pickCompound(c)} style={{
                    background:C.card, border:`1px solid ${C.border}`, borderRadius:10,
                    padding:"9px 11px", cursor:"pointer", textAlign:"left",
                    display:"flex", alignItems:"center", gap:8,
                  }}>
                    <div style={{ width:6, height:6, borderRadius:"50%", background:c.custom?C.violet:cmeta.c, flexShrink:0 }}/>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{c.name}</div>
                      <div style={{ fontSize:10, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>{cmeta.l} · {c.cls} · {c.unit}</div>
                    </div>
                  </button>
                );
              })}
              {filtered.length === 0 && <div style={{ padding:"24px 12px", textAlign:"center", fontSize:12, color:C.muted, fontFamily:C.font }}>No compounds match "{search}"</div>}
            </div>
          </div>
        ) : (
          <>
            {!done && (
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:18 }}>
                <div>
                  <div style={{ fontSize:20, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Log Dose</div>
                  <div style={{ fontSize:12, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Record your administration</div>
                </div>
                <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:32, height:32, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
                  <Ic n="x" s={14}/>
                </button>
              </div>
            )}

            {done ? (
              <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"32px 0 20px", gap:14, position:"relative" }}>
                {particles.map(p => (
                  <div key={p.id} style={{
                    position:"absolute", top:60, left:"50%",
                    width:8, height:8, borderRadius:2, background:p.color,
                    animation:`confetti 1.2s ease-out ${0.18 + p.delay}s forwards`,
                    "--angle": `${p.angle}rad`, opacity:0,
                  }}/>
                ))}
                <div style={{
                  width:64, height:64, borderRadius:"50%",
                  background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  animation:"successPop 0.55s cubic-bezier(0.34, 1.56, 0.64, 1)",
                  boxShadow:"0 0 30px var(--accent-glow)",
                }}>
                  <div style={{ animation:"successCheckmark 0.6s 0.2s cubic-bezier(0.22, 1, 0.36, 1) backwards" }}>
                    <Ic n="check" s={28} col="#000" sw={3}/>
                  </div>
                </div>
                <div style={{ fontSize:18, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.02em", animation:"successText 0.4s 0.35s var(--ease-out-expo) backwards" }}>Nice work!</div>
                <div style={{ fontSize:12, color:"var(--accent)", fontWeight:600, fontFamily:C.font, animation:"successText 0.4s 0.5s var(--ease-out-expo) backwards" }}>+1 dose · streak extended 🔥</div>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
                <div>
                  <label style={LS}>Compound</label>
                  <button onClick={()=>setPickerOpen(true)} style={{
                    ...IS, textAlign:"left", cursor:"pointer",
                    color: f.peptide ? C.white : C.muted,
                    display:"flex", alignItems:"center", justifyContent:"space-between",
                  }}>
                    <span>{f.peptide || "Select compound…"}</span>
                    <Ic n="chevR" s={13} col={C.mutedHi}/>
                  </button>
                </div>
                <div style={{ display:"flex", gap:10 }}>
                  <div style={{ flex:2 }}>
                    <label style={LS}>Amount</label>
                    <input value={f.amount} onChange={set("amount")} placeholder="e.g. 250" style={IS}/>
                  </div>
                  <div style={{ flex:1 }}>
                    <label style={LS}>Unit</label>
                    <select value={f.unit} onChange={set("unit")} style={{ ...IS, cursor:"pointer" }}>
                      {["mcg","mg","g","IU","mL"].map(u=><option key={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label style={LS}>Method / Route</label>
                  <select value={f.route} onChange={set("route")} style={{ ...IS, cursor:"pointer" }}>
                    {ROUTES.map(r=><option key={r}>{r}</option>)}
                  </select>
                </div>
                <div style={{ display:"flex", gap:10 }}>
                  <div style={{ flex:1 }}>
                    <label style={LS}>Date</label>
                    <input type="date" value={f.date} onChange={set("date")} style={IS}/>
                  </div>
                  <div style={{ flex:1 }}>
                    <label style={LS}>Time</label>
                    <input type="time" value={f.time} onChange={set("time")} style={IS}/>
                  </div>
                </div>
                <div>
                  <label style={LS}>Notes</label>
                  <input value={f.notes} onChange={set("notes")} placeholder="Pre-workout, post-injury, batch ref…" style={IS}/>
                </div>
                <button onClick={save} style={{
                  width:"100%",
                  background: f.peptide ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
                  color: f.peptide ? "#000" : C.muted,
                  fontWeight:800, padding:"15px", borderRadius:12, border:"none",
                  cursor:f.peptide?"pointer":"default",
                  fontSize:14, fontFamily:C.font, transition:"all 0.15s", marginTop:4,
                  boxShadow: f.peptide ? "0 0 20px var(--accent-glow)" : "none",
                  letterSpacing:"-0.01em",
                }}>
                  Save Entry
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── CALENDAR — heatmap style ─────────────────────────────────────────────────
function CalScreen() {
  const [sel, setSel] = useState(null);
  const today = new Date();
  const y = today.getFullYear(), m = today.getMonth();
  const first = new Date(y,m,1).getDay();
  const dmax  = new Date(y,m+1,0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({length:dmax},(_,i)=>i+1)];
  const key = d => new Date(y,m,d).toISOString().split("T")[0];

  // Calculate month adherence
  const logged = Object.values(CAL).filter(v=>v>0).length;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Tracking</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Calendar</div>
      </div>

      {/* Month summary banner */}
      <div style={{
        background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
        border:`1px solid ${C.border}`,
        borderRadius:14,
        padding:"14px 16px",
        display:"flex",
        justifyContent:"space-between",
        alignItems:"center",
        position:"relative",
        overflow:"hidden",
      }}>
        <div style={{ position:"absolute", top:-30, right:-30, width:120, height:120, background:`radial-gradient(circle, ${C.emGlow} 0%, transparent 70%)`, pointerEvents:"none" }}/>
        <div style={{ position:"relative" }}>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>This Month</div>
          <div style={{ fontSize:24, fontWeight:800, color:C.white, fontFamily:C.font, marginTop:2, letterSpacing:"-0.02em" }}>{logged} <span style={{ fontSize:13, color:C.mutedHi, fontWeight:600 }}>days logged</span></div>
        </div>
        <div style={{ display:"flex", gap:6, position:"relative" }}>
          {[0.4, 0.6, 0.8, 1].map((o,i) => (
            <div key={i} style={{ width:6, height:24+i*4, borderRadius:2, background:C.em, opacity:o, boxShadow:`0 0 6px ${C.emGlow}` }}/>
          ))}
        </div>
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <span style={{ fontSize:14, fontWeight:700, color:C.text, fontFamily:C.font, letterSpacing:"-0.01em" }}>
          {today.toLocaleDateString("en-US",{month:"long",year:"numeric"})}
        </span>
        <div style={{ display:"flex", gap:6 }}>
          {["chevL","chevR"].map(n => (
            <button key={n} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:8, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer" }}>
              <Ic n={n} s={13} col={C.mutedHi}/>
            </button>
          ))}
        </div>
      </div>

      {/* Day headers */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:3 }}>
        {["S","M","T","W","T","F","S"].map((d,i) => (
          <div key={i} style={{ textAlign:"center", fontSize:10, color:C.mutedHi, fontWeight:700, fontFamily:C.font, paddingBottom:4, letterSpacing:"0.06em" }}>{d}</div>
        ))}
        {cells.map((d,i) => {
          if (!d) return <div key={`e${i}`}/>;
          const k   = key(d);
          const cnt = CAL[k] || 0;
          const isTd  = d === today.getDate();
          const isSel = d === sel;
          // Heatmap intensity (GitHub-style)
          const intensity = cnt === 0 ? 0 : cnt === 1 ? 0.25 : cnt === 2 ? 0.5 : cnt === 3 ? 0.75 : 1;
          const bg = cnt === 0 ? C.sub : `rgba(16,185,129,${0.15 + intensity * 0.55})`;
          return (
            <div key={d} onClick={() => setSel(d === sel ? null : d)} style={{
              aspectRatio:"1",
              borderRadius:8,
              background: isSel ? C.emDim : bg,
              border:`1.5px solid ${isSel ? C.em : isTd ? C.emHi : "transparent"}`,
              display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
              cursor:"pointer", gap:2,
              boxShadow: isTd ? `0 0 8px ${C.emGlow}` : "none",
              transition: "all 0.15s",
            }}>
              <span style={{ fontSize:11, fontWeight:isTd||isSel?800:600, color:isSel?C.emHi:isTd?C.white:cnt>0?C.white:C.muted, fontFamily:C.font }}>{d}</span>
              {cnt > 0 && (
                <div style={{ display:"flex", gap:1.5 }}>
                  {[...Array(Math.min(cnt,3))].map((_,k) => (
                    <div key={k} style={{ width:3, height:3, borderRadius:"50%", background: cnt>=4 ? C.emHi : "rgba(255,255,255,0.7)" }}/>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {sel && (() => {
        const cnt = CAL[key(sel)] || 0;
        return (
          <div style={{
            background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
            border:`1px solid ${cnt>0?C.emLine:C.border}`,
            borderRadius:14,
            padding:"14px 15px",
            animation:"slideUp 0.25s ease",
          }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
              <div style={{ fontSize:13, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>
                {new Date(y,m,sel).toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"})}
              </div>
              {cnt > 0 && <div style={{ fontSize:10, color:C.em, fontWeight:700, background:C.emDim, padding:"3px 8px", borderRadius:5, border:`1px solid ${C.emLine}`, letterSpacing:"0.05em", textTransform:"uppercase" }}>{cnt} dose{cnt>1?"s":""}</div>}
            </div>
            {cnt === 0
              ? <div style={{ fontSize:12, color:C.muted, fontFamily:C.font }}>No doses logged this day.</div>
              : PEPTIDES.slice(0,cnt).map(p => (
                  <div key={p.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:`1px solid ${C.sub}` }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <div style={{ width:6, height:6, borderRadius:"50%", background:CAT_COLOR[p.tags[0]]||C.em }}/>
                      <span style={{ fontSize:12.5, color:C.text, fontWeight:600, fontFamily:C.font }}>{p.name}</span>
                    </div>
                    <span style={{ fontSize:11, color:C.mutedHi, fontFamily:C.mono, fontWeight:500 }}>{p.dose}</span>
                  </div>
                ))
            }
          </div>
        );
      })()}

      {/* Legend */}
      <div style={{ display:"flex", justifyContent:"center", alignItems:"center", gap:8, paddingTop:4 }}>
        <span style={{ fontSize:9.5, color:C.mutedHi, fontWeight:600, letterSpacing:"0.05em" }}>Less</span>
        {[0.15, 0.35, 0.55, 0.75, 0.95].map((o,i)=>(
          <div key={i} style={{ width:14, height:14, borderRadius:4, background:`rgba(16,185,129,${o})` }}/>
        ))}
        <span style={{ fontSize:9.5, color:C.mutedHi, fontWeight:600, letterSpacing:"0.05em" }}>More</span>
      </div>
    </div>
  );
}

// ─── CALCULATOR ───────────────────────────────────────────────────────────────
// ─── CALCULATOR — multi-tool ──────────────────────────────────────────────────
// Shared input/label styles
const calcIS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"11px 13px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.mono, fontWeight:500 };
const calcLS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:6, fontFamily:C.font };

// ── Visual syringe SVG with marked draw zone ──
function SyringeSVG({ mLDraw, mLMax, label }) {
  if (!mLDraw || mLDraw <= 0 || !mLMax) return null;
  const fillPct = Math.min(100, (mLDraw / mLMax) * 100);
  const overFill = mLDraw > mLMax;
  // 10 tick marks across the barrel
  const ticks = Array.from({length:11}, (_,i)=>i);
  const W = 280, H = 56;
  const barrelX = 24, barrelW = 200, barrelY = 20, barrelH = 22;
  const drawW = (fillPct / 100) * barrelW;

  return (
    <div style={{ width:"100%", marginTop:6 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}>
        <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font }}>{label}</span>
        <span style={{ fontSize:10, color:overFill?C.red:C.em, fontWeight:700, letterSpacing:"0.05em", fontFamily:C.mono }}>{overFill ? "exceeds capacity" : `fills ${Math.round(fillPct)}%`}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display:"block" }}>
        {/* Plunger flange */}
        <rect x="0" y="14" width="6" height="34" rx="1.5" fill={C.borderHi}/>
        {/* Plunger rod */}
        <rect x="6" y="26" width="18" height="10" fill={C.muted}/>
        {/* Barrel outline */}
        <rect x={barrelX} y={barrelY} width={barrelW} height={barrelH} rx="2" fill={C.bg} stroke={C.borderHi} strokeWidth="1"/>
        {/* Filled portion */}
        {!overFill && (
          <rect x={barrelX} y={barrelY+1} width={drawW} height={barrelH-2} rx="1.5"
            fill={`url(#syringeFill)`}/>
        )}
        {overFill && (
          <rect x={barrelX} y={barrelY+1} width={barrelW-2} height={barrelH-2} rx="1.5" fill="rgba(239,68,68,0.35)"/>
        )}
        <defs>
          <linearGradient id="syringeFill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={C.emHi} stopOpacity="0.9"/>
            <stop offset="100%" stopColor={C.em} stopOpacity="0.5"/>
          </linearGradient>
        </defs>
        {/* Tick marks */}
        {ticks.map(i => {
          const x = barrelX + (i/10)*barrelW;
          const tall = i % 5 === 0;
          return (
            <line key={i} x1={x} y1={barrelY-2} x2={x} y2={barrelY + (tall?-7:-4)} stroke={C.mutedHi} strokeWidth="1"/>
          );
        })}
        {/* Tick labels at 0, 50%, 100% */}
        <text x={barrelX} y={barrelY-9} fontSize="7" fill={C.muted} fontFamily="monospace" textAnchor="middle">0</text>
        <text x={barrelX + barrelW/2} y={barrelY-9} fontSize="7" fill={C.muted} fontFamily="monospace" textAnchor="middle">{(mLMax/2).toFixed(mLMax<1?2:1)}</text>
        <text x={barrelX + barrelW} y={barrelY-9} fontSize="7" fill={C.muted} fontFamily="monospace" textAnchor="middle">{mLMax}</text>
        {/* Draw line indicator */}
        {!overFill && drawW > 0 && (
          <>
            <line x1={barrelX + drawW} y1={barrelY-3} x2={barrelX + drawW} y2={barrelY + barrelH + 3} stroke={C.emHi} strokeWidth="1.5"/>
            <circle cx={barrelX + drawW} cy={barrelY + barrelH + 6} r="2" fill={C.emHi}/>
          </>
        )}
        {/* Needle */}
        <rect x={barrelX + barrelW} y={barrelY + barrelH/2 - 2} width="14" height="4" fill={C.borderHi}/>
        <line x1={barrelX + barrelW + 14} y1={barrelY + barrelH/2} x2={W - 6} y2={barrelY + barrelH/2} stroke={C.muted} strokeWidth="1.5"/>
      </svg>
    </div>
  );
}

// ── Reconstitution Calculator ──
function ReconCalc({ presets, savePreset, deletePreset }) {
  const [r, setR] = useState({ vialSize:"10", vialUnit:"mg", bac:"2", dose:"250", doseUnit:"mcg", name:"" });
  const [showSave, setShowSave] = useState(false);

  // Normalize everything to mcg for math
  const vialMcg = parseFloat(r.vialSize) * (r.vialUnit==="mg"?1000:1);
  const doseMcg = parseFloat(r.dose) * (r.doseUnit==="mg"?1000:1);
  const bacMl   = parseFloat(r.bac);
  const valid   = vialMcg>0 && doseMcg>0 && bacMl>0;

  const concPerMl = valid ? vialMcg / bacMl : 0;             // mcg / mL
  const mlDraw    = valid ? doseMcg / concPerMl : 0;         // mL needed

  // Syringe unit calculations
  // U-100, U-50, U-30 are all U-100 calibrated, just different physical sizes
  // U-40 has 40 units = 1 mL
  const u100 = mlDraw * 100;   // works for U-100 / U-50 / U-30 (same calibration, different max)
  const u40  = mlDraw * 40;
  const syringes = [
    { id:"u100",  l:"U-100 (1 mL)",   units:u100, max:100, mLMax:1.0, fits:mlDraw<=1.0 },
    { id:"u50",   l:"U-50 (0.5 mL)",  units:u100, max:50,  mLMax:0.5, fits:mlDraw<=0.5 },
    { id:"u40",   l:"U-40 (1 mL)",    units:u40,  max:40,  mLMax:1.0, fits:mlDraw<=1.0, dif:true },
    { id:"u30",   l:"U-30 (0.3 mL)",  units:u100, max:30,  mLMax:0.3, fits:mlDraw<=0.3 },
  ];
  const reg = [
    { id:"1ml",   l:"1 mL syringe",   mLMax:1.0, fits:mlDraw<=1.0 },
    { id:"3ml",   l:"3 mL syringe",   mLMax:3.0, fits:mlDraw<=3.0 },
    { id:"5ml",   l:"5 mL syringe",   mLMax:5.0, fits:mlDraw<=5.0 },
  ];

  const [activeSyr, setActiveSyr] = useState("u100");
  const activeS = [...syringes, ...reg].find(s=>s.id===activeSyr) || syringes[0];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      {/* Big result card */}
      <div style={{ background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`, border:`1px solid ${C.emLine}`, borderRadius:16, padding:"20px 18px 16px", textAlign:"center", position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:"-30%", left:"50%", transform:"translateX(-50%)", width:"120%", height:"120%", background:`radial-gradient(ellipse at top, ${C.emGlow} 0%, transparent 60%)`, pointerEvents:"none" }}/>
        <div style={{ position:"relative" }}>
          <div style={{ fontSize:10, color:C.em, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:4 }}>Draw Volume</div>
          <div style={{ fontSize:50, fontWeight:800, color:C.white, lineHeight:1, letterSpacing:"-0.04em", fontFamily:C.font, textShadow:`0 0 30px ${C.emGlow}` }}>
            {valid ? mlDraw.toFixed(3) : "—"}
          </div>
          <div style={{ fontSize:11, color:C.mutedHi, marginTop:4, fontWeight:600, letterSpacing:"0.06em" }}>mL per dose</div>
          {valid && (
            <div style={{ marginTop:10, display:"inline-flex", alignItems:"center", gap:8, padding:"5px 12px", borderRadius:8, background:C.emDim, border:`1px solid ${C.emLine}` }}>
              <span style={{ fontSize:11, color:C.em, fontWeight:700, fontFamily:C.mono }}>{(concPerMl/1000).toFixed(2)} mg/mL</span>
              <span style={{ width:3, height:3, borderRadius:"50%", background:C.em }}/>
              <span style={{ fontSize:11, color:C.em, fontWeight:700, fontFamily:C.mono }}>{Math.round(concPerMl)} mcg/mL</span>
            </div>
          )}
        </div>
      </div>

      {/* Syringe selector */}
      <div>
        <div style={calcLS}>Choose syringe</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:6 }}>
          {[...syringes, ...reg].map(s => {
            const sel = activeSyr === s.id;
            const display = s.units !== undefined
              ? `${valid ? s.units.toFixed(s.units<10?2:1) : "—"} u`
              : `${valid ? mlDraw.toFixed(3) : "—"} mL`;
            return (
              <button key={s.id} onClick={()=>setActiveSyr(s.id)} style={{
                background: sel ? C.emDim : C.card,
                border:`1px solid ${sel ? C.em : !s.fits && valid ? C.redLine : C.border}`,
                borderRadius:10,
                padding:"9px 11px",
                cursor:"pointer",
                textAlign:"left",
                opacity: !s.fits && valid ? 0.55 : 1,
                transition:"all 0.15s",
              }}>
                <div style={{ fontSize:10, color:sel?C.em:C.mutedHi, fontWeight:700, letterSpacing:"0.04em", marginBottom:2, fontFamily:C.font }}>{s.l}</div>
                <div style={{ fontSize:14, color:C.white, fontWeight:700, fontFamily:C.mono, letterSpacing:"-0.01em" }}>{display}</div>
                {s.dif && <div style={{ fontSize:8, color:C.amber, fontWeight:600, marginTop:1, fontFamily:C.font, letterSpacing:"0.04em" }}>different calibration</div>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Visual syringe */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:"12px 14px" }}>
        <SyringeSVG mLDraw={mlDraw} mLMax={activeS.mLMax} label={activeS.l}/>
      </div>

      {/* Inputs */}
      <div>
        <label style={calcLS}>Vial Strength</label>
        <div style={{ display:"flex", gap:8 }}>
          <input value={r.vialSize} onChange={e=>setR({...r,vialSize:e.target.value})} placeholder="10" style={{...calcIS, flex:2}}/>
          <select value={r.vialUnit} onChange={e=>setR({...r,vialUnit:e.target.value})} style={{...calcIS, flex:1, cursor:"pointer", fontFamily:C.font}}>
            <option>mg</option><option>mcg</option>
          </select>
        </div>
      </div>
      <div>
        <label style={calcLS}>Bacteriostatic Water</label>
        <div style={{ display:"flex", gap:8 }}>
          <input value={r.bac} onChange={e=>setR({...r,bac:e.target.value})} placeholder="2" style={{...calcIS, flex:2}}/>
          <div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, color:C.mutedHi, fontSize:13, fontFamily:C.font, fontWeight:600 }}>mL</div>
        </div>
      </div>
      <div>
        <label style={calcLS}>Target Dose</label>
        <div style={{ display:"flex", gap:8 }}>
          <input value={r.dose} onChange={e=>setR({...r,dose:e.target.value})} placeholder="250" style={{...calcIS, flex:2}}/>
          <select value={r.doseUnit} onChange={e=>setR({...r,doseUnit:e.target.value})} style={{...calcIS, flex:1, cursor:"pointer", fontFamily:C.font}}>
            <option>mcg</option><option>mg</option>
          </select>
        </div>
      </div>

      {/* Save preset */}
      <div style={{ display:"flex", gap:8 }}>
        <button onClick={()=>setShowSave(s=>!s)} style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, color:C.text, padding:"11px", borderRadius:10, cursor:"pointer", fontSize:12, fontWeight:700, fontFamily:C.font, display:"flex", alignItems:"center", justifyContent:"center", gap:6 }}>
          <Ic n="save" s={13} col={C.em}/>
          Save preset
        </button>
      </div>
      {showSave && (
        <div style={{ background:C.card, border:`1px solid ${C.emLine}`, borderRadius:12, padding:"12px 14px", display:"flex", flexDirection:"column", gap:10, animation:"slideUp 0.2s ease" }}>
          <div>
            <label style={calcLS}>Compound name</label>
            <input value={r.name} onChange={e=>setR({...r, name:e.target.value})} placeholder="e.g. BPC-157 10mg" style={{...calcIS, fontFamily:C.font}}/>
          </div>
          <button disabled={!r.name||!valid} onClick={()=>{ savePreset({ name:r.name, vialSize:r.vialSize, vialUnit:r.vialUnit, bac:r.bac, dose:r.dose, doseUnit:r.doseUnit }); setShowSave(false); setR({...r, name:""}); }} style={{
            background: r.name && valid ? `linear-gradient(135deg, ${C.em}, ${C.emHi})` : C.sub,
            color: r.name && valid ? "#000" : C.muted,
            padding:"10px", borderRadius:9, border:"none", cursor:r.name&&valid?"pointer":"default",
            fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          }}>Save</button>
        </div>
      )}

      {presets.length > 0 && (
        <div>
          <div style={calcLS}>Saved presets</div>
          <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
            {presets.map((p,i) => (
              <div key={i} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"10px 12px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <div onClick={()=>setR({...p, name:""})} style={{ cursor:"pointer", flex:1 }}>
                  <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{p.name}</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{p.vialSize}{p.vialUnit} · {p.bac}mL bac · {p.dose}{p.doseUnit}</div>
                </div>
                <button onClick={()=>deletePreset(i)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", padding:6 }}>
                  <Ic n="x" s={13}/>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Multi-Peptide Blend Calculator ──
const BLEND_PRESETS = {
  "GLOW":      [{n:"GHK-Cu", mg:50}, {n:"BPC-157", mg:10}, {n:"TB-500", mg:10}],
  "KLOW":      [{n:"GHK-Cu", mg:50}, {n:"KPV", mg:10}, {n:"BPC-157", mg:10}, {n:"TB-500", mg:10}],
  "Wolverine": [{n:"BPC-157", mg:10}, {n:"TB-500", mg:10}, {n:"GHK-Cu", mg:50}],
};

function BlendCalc() {
  const [bac, setBac] = useState("3");
  const [draw, setDraw] = useState("0.2");
  const [comps, setComps] = useState([
    { n:"GHK-Cu", mg:"50" },
    { n:"BPC-157", mg:"10" },
    { n:"TB-500", mg:"10" },
    { n:"", mg:"" },
  ]);

  const bacN = parseFloat(bac);
  const drawN = parseFloat(draw);
  const valid = bacN > 0 && drawN > 0;

  const setComp = (i, k, v) => setComps(p => p.map((c,j)=>j===i?{...c,[k]:v}:c));

  const loadPreset = (name) => {
    const p = BLEND_PRESETS[name];
    if (!p) return;
    const padded = [...p, ...Array(4-p.length).fill({n:"", mg:""})].slice(0,4);
    setComps(padded.map(c => ({ n:c.n, mg:String(c.mg) })));
  };

  const filled = comps.filter(c => c.n && parseFloat(c.mg) > 0);

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      {/* Preset chips */}
      <div>
        <div style={calcLS}>Quick load</div>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
          {Object.keys(BLEND_PRESETS).map(name => (
            <button key={name} onClick={()=>loadPreset(name)} style={{
              background:`linear-gradient(135deg, rgba(167,139,250,0.15), rgba(167,139,250,0.05))`,
              border:`1px solid rgba(167,139,250,0.35)`,
              color:C.violet,
              padding:"7px 12px", borderRadius:8, cursor:"pointer",
              fontSize:11, fontWeight:700, letterSpacing:"0.04em", fontFamily:C.font,
            }}>{name}</button>
          ))}
        </div>
      </div>

      {/* Vial config */}
      <div style={{ display:"flex", gap:10 }}>
        <div style={{ flex:1 }}>
          <label style={calcLS}>Bac Water (mL)</label>
          <input value={bac} onChange={e=>setBac(e.target.value)} placeholder="3" style={calcIS}/>
        </div>
        <div style={{ flex:1 }}>
          <label style={calcLS}>Draw per dose (mL)</label>
          <input value={draw} onChange={e=>setDraw(e.target.value)} placeholder="0.2" style={calcIS}/>
        </div>
      </div>

      {/* Components grid */}
      <div>
        <div style={calcLS}>Compounds in vial · up to 4</div>
        <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
          {comps.map((c,i) => {
            const mgN = parseFloat(c.mg);
            const dosePerInjMcg = (mgN > 0 && valid) ? (mgN * 1000 / bacN) * drawN : 0;
            const isPrimary = i === 0;
            return (
              <div key={i} style={{
                background: isPrimary ? `linear-gradient(135deg, ${C.card}, ${C.cardHi})` : C.card,
                border:`1px solid ${isPrimary && c.n ? C.emLine : C.border}`,
                borderRadius:11, padding:"10px 11px",
              }}>
                <div style={{ display:"flex", gap:7, alignItems:"center" }}>
                  <div style={{ width:18, height:18, borderRadius:6, background:isPrimary?C.em:C.sub, color:isPrimary?"#000":C.muted, display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:800, fontFamily:C.font, flexShrink:0 }}>{i+1}</div>
                  <input value={c.n} onChange={e=>setComp(i,"n",e.target.value)} placeholder={isPrimary?"Primary compound":`Compound ${i+1}`} style={{ ...calcIS, flex:2, fontFamily:C.font, padding:"8px 10px", fontSize:12.5 }}/>
                  <input value={c.mg} onChange={e=>setComp(i,"mg",e.target.value)} placeholder="mg" style={{ ...calcIS, flex:1, padding:"8px 10px", fontSize:12.5 }}/>
                </div>
                {c.n && mgN>0 && valid && (
                  <div style={{ marginTop:7, paddingTop:7, borderTop:`1px solid ${C.sub}`, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <span style={{ fontSize:10, color:C.mutedHi, fontWeight:600, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>per draw</span>
                    <span style={{ fontSize:13, color:isPrimary?C.em:C.white, fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.01em" }}>
                      {dosePerInjMcg >= 1000 ? `${(dosePerInjMcg/1000).toFixed(2)} mg` : `${Math.round(dosePerInjMcg)} mcg`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {filled.length > 0 && valid && (
        <div style={{ background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`, border:`1px solid rgba(167,139,250,0.35)`, borderRadius:14, padding:"14px 16px", position:"relative", overflow:"hidden" }}>
          <div style={{ position:"absolute", top:-30, right:-30, width:120, height:120, background:`radial-gradient(circle, rgba(167,139,250,0.2) 0%, transparent 70%)`, pointerEvents:"none" }}/>
          <div style={{ fontSize:10, color:C.violet, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:8, position:"relative" }}>Single Injection Delivers</div>
          <div style={{ display:"flex", flexDirection:"column", gap:6, position:"relative" }}>
            {filled.map((c,i) => {
              const mgN = parseFloat(c.mg);
              const mcg = (mgN * 1000 / bacN) * drawN;
              return (
                <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <span style={{ fontSize:12.5, color:C.text, fontWeight:600, fontFamily:C.font }}>{c.n}</span>
                  <span style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.mono }}>
                    {mcg >= 1000 ? `${(mcg/1000).toFixed(2)} mg` : `${Math.round(mcg)} mcg`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Unit Conversion ──
function ConvertCalc() {
  const [mode, setMode] = useState("mass"); // mass | hgh | hcg | insulin
  // Mass conversions
  const [m, setM] = useState({ val:"5", from:"mg", to:"mcg" });
  const massConv = { mg:1, mcg:0.001, ng:0.000001, pg:0.000000001, g:1000 };
  const massResult = m.val && massConv[m.from] && massConv[m.to]
    ? (parseFloat(m.val) * massConv[m.from] / massConv[m.to]) : null;

  // HGH conversion: 1 IU ≈ 0.333 mg (standard)
  const [hgh, setHgh] = useState({ val:"4", from:"iu" });
  const hghMg = hgh.from==="iu" ? parseFloat(hgh.val)*0.333 : parseFloat(hgh.val)/0.333;

  // HCG conversion: typically 5000 IU/mL after reconstitution with 1mL bac for a 5000 IU vial
  const [hcg, setHcg] = useState({ vialIU:"5000", bac:"1", dose:"500" });
  const hcgConcPerMl = parseFloat(hcg.vialIU) / parseFloat(hcg.bac);
  const hcgMl = parseFloat(hcg.dose) / hcgConcPerMl;

  // Insulin syringe converter
  const [ins, setIns] = useState({ ml:"0.25", syr:"u100" });
  const insMl = parseFloat(ins.ml);
  const insUnits = ins.syr==="u100" ? insMl*100 : ins.syr==="u50" ? insMl*100 : ins.syr==="u40" ? insMl*40 : insMl*100;

  const MODES = [
    { id:"mass",    l:"Mass",    sub:"mg ↔ mcg ↔ ng" },
    { id:"hgh",     l:"HGH",     sub:"IU ↔ mg" },
    { id:"hcg",     l:"HCG",     sub:"IU dosing" },
    { id:"insulin", l:"Syringe", sub:"mL ↔ units" },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:5, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}` }}>
        {MODES.map(x => (
          <button key={x.id} onClick={()=>setMode(x.id)} style={{
            background: mode===x.id ? `linear-gradient(135deg, ${C.em}, ${C.emHi})` : "transparent",
            color: mode===x.id ? "#000" : C.mutedHi,
            border:"none", borderRadius:8, padding:"7px 2px", cursor:"pointer",
            fontSize:10.5, fontWeight:700, fontFamily:C.font, letterSpacing:"0.02em",
            boxShadow: mode===x.id ? `0 0 10px ${C.emGlow}` : "none",
          }}>{x.l}</button>
        ))}
      </div>

      {/* Result hero */}
      <div style={{ background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`, border:`1px solid ${C.emLine}`, borderRadius:16, padding:"22px 16px", textAlign:"center", position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:"-30%", left:"50%", transform:"translateX(-50%)", width:"120%", height:"120%", background:`radial-gradient(ellipse at top, ${C.emGlow} 0%, transparent 60%)`, pointerEvents:"none" }}/>
        <div style={{ position:"relative" }}>
          {mode==="mass" && (
            <>
              <div style={{ fontSize:10, color:C.em, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:6 }}>Result</div>
              <div style={{ fontSize:42, fontWeight:800, color:C.white, lineHeight:1, fontFamily:C.font, letterSpacing:"-0.03em", textShadow:`0 0 30px ${C.emGlow}`, wordBreak:"break-all" }}>
                {massResult !== null ? massResult.toLocaleString(undefined,{maximumFractionDigits:6}) : "—"}
              </div>
              <div style={{ fontSize:12, color:C.mutedHi, marginTop:6, fontWeight:600, letterSpacing:"0.06em" }}>{m.to}</div>
            </>
          )}
          {mode==="hgh" && (
            <>
              <div style={{ fontSize:10, color:C.em, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:6 }}>HGH Equivalent</div>
              <div style={{ fontSize:38, fontWeight:800, color:C.white, lineHeight:1, fontFamily:C.font, letterSpacing:"-0.03em", textShadow:`0 0 30px ${C.emGlow}` }}>
                {hgh.from==="iu"
                  ? <>{hghMg.toFixed(2)} <span style={{ fontSize:18, color:C.mutedHi }}>mg</span></>
                  : <>{hghMg.toFixed(2)} <span style={{ fontSize:18, color:C.mutedHi }}>IU</span></>}
              </div>
              <div style={{ fontSize:11, color:C.mutedHi, marginTop:8, fontFamily:C.font, fontWeight:500 }}>Standard: 1 IU ≈ 0.333 mg somatropin</div>
            </>
          )}
          {mode==="hcg" && (
            <>
              <div style={{ fontSize:10, color:C.em, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:6 }}>Draw for {hcg.dose} IU</div>
              <div style={{ fontSize:42, fontWeight:800, color:C.white, lineHeight:1, fontFamily:C.font, letterSpacing:"-0.03em", textShadow:`0 0 30px ${C.emGlow}` }}>
                {isFinite(hcgMl) ? hcgMl.toFixed(3) : "—"}
              </div>
              <div style={{ fontSize:12, color:C.mutedHi, marginTop:6, fontWeight:600, letterSpacing:"0.06em" }}>mL</div>
              {isFinite(hcgConcPerMl) && (
                <div style={{ fontSize:11, color:C.em, marginTop:8, fontWeight:600 }}>{Math.round(hcgConcPerMl)} IU/mL · {Math.round(hcgMl*100)} units on U-100</div>
              )}
            </>
          )}
          {mode==="insulin" && (
            <>
              <div style={{ fontSize:10, color:C.em, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:6 }}>Syringe Reading</div>
              <div style={{ fontSize:50, fontWeight:800, color:C.white, lineHeight:1, fontFamily:C.font, letterSpacing:"-0.04em", textShadow:`0 0 30px ${C.emGlow}` }}>
                {isFinite(insUnits) ? insUnits.toFixed(insUnits<10?2:1) : "—"}
              </div>
              <div style={{ fontSize:12, color:C.mutedHi, marginTop:6, fontWeight:600, letterSpacing:"0.06em" }}>units</div>
            </>
          )}
        </div>
      </div>

      {/* Inputs per mode */}
      {mode==="mass" && <>
        <div><label style={calcLS}>Value</label><input value={m.val} onChange={e=>setM({...m, val:e.target.value})} style={calcIS}/></div>
        <div style={{ display:"flex", gap:8, alignItems:"flex-end" }}>
          <div style={{ flex:1 }}>
            <label style={calcLS}>From</label>
            <select value={m.from} onChange={e=>setM({...m,from:e.target.value})} style={{...calcIS, fontFamily:C.font, cursor:"pointer"}}>
              {Object.keys(massConv).map(k=><option key={k}>{k}</option>)}
            </select>
          </div>
          <button onClick={()=>setM({val:String(massResult||""), from:m.to, to:m.from})} style={{ width:36, height:42, borderRadius:9, background:C.card, border:`1px solid ${C.border}`, color:C.em, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <Ic n="arrowR" s={14} col={C.em}/>
          </button>
          <div style={{ flex:1 }}>
            <label style={calcLS}>To</label>
            <select value={m.to} onChange={e=>setM({...m,to:e.target.value})} style={{...calcIS, fontFamily:C.font, cursor:"pointer"}}>
              {Object.keys(massConv).map(k=><option key={k}>{k}</option>)}
            </select>
          </div>
        </div>
      </>}

      {mode==="hgh" && <>
        <div><label style={calcLS}>Value</label><input value={hgh.val} onChange={e=>setHgh({...hgh, val:e.target.value})} style={calcIS}/></div>
        <div>
          <label style={calcLS}>Convert from</label>
          <select value={hgh.from} onChange={e=>setHgh({...hgh, from:e.target.value})} style={{...calcIS, fontFamily:C.font, cursor:"pointer"}}>
            <option value="iu">IU → mg</option>
            <option value="mg">mg → IU</option>
          </select>
        </div>
      </>}

      {mode==="hcg" && <>
        <div><label style={calcLS}>Vial Strength (IU)</label><input value={hcg.vialIU} onChange={e=>setHcg({...hcg, vialIU:e.target.value})} style={calcIS}/></div>
        <div><label style={calcLS}>Bac Water (mL)</label><input value={hcg.bac} onChange={e=>setHcg({...hcg, bac:e.target.value})} style={calcIS}/></div>
        <div><label style={calcLS}>Target Dose (IU)</label><input value={hcg.dose} onChange={e=>setHcg({...hcg, dose:e.target.value})} style={calcIS}/></div>
      </>}

      {mode==="insulin" && <>
        <div><label style={calcLS}>Volume (mL)</label><input value={ins.ml} onChange={e=>setIns({...ins, ml:e.target.value})} style={calcIS}/></div>
        <div>
          <label style={calcLS}>Syringe Type</label>
          <select value={ins.syr} onChange={e=>setIns({...ins, syr:e.target.value})} style={{...calcIS, fontFamily:C.font, cursor:"pointer"}}>
            <option value="u100">U-100 (100 units = 1 mL)</option>
            <option value="u50">U-50 (50 units = 0.5 mL)</option>
            <option value="u40">U-40 (40 units = 1 mL · veterinary)</option>
          </select>
        </div>
        <div style={{ background:C.card, border:`1px solid ${C.amberLine}`, borderRadius:10, padding:"10px 12px", display:"flex", gap:9, alignItems:"flex-start" }}>
          <Ic n="warn" s={14} col={C.amber}/>
          <span style={{ fontSize:11, color:C.amber, fontFamily:C.font, fontWeight:500, lineHeight:1.4 }}>
            U-40 has different calibration. Always match syringe type to your protocol.
          </span>
        </div>
      </>}
    </div>
  );
}

// ── Premixed Vial Calculator ──
function PremixCalc() {
  const [p, setP] = useState({ conc:"250", concUnit:"mg", per:"mL", dose:"500", doseUnit:"mg", vialSize:"10" });

  // normalize concentration to mcg/mL
  const concMcgMl = (parseFloat(p.conc) * (p.concUnit==="mg"?1000:p.concUnit==="g"?1000000:1));
  const doseMcg = parseFloat(p.dose) * (p.doseUnit==="mg"?1000:p.doseUnit==="g"?1000000:1);
  const mlDraw = doseMcg / concMcgMl;
  const valid = isFinite(mlDraw) && mlDraw > 0;
  const dosesPerVial = parseFloat(p.vialSize) > 0 && mlDraw > 0 ? Math.floor(parseFloat(p.vialSize) / mlDraw) : 0;

  const QUICK = [
    { l:"Lipo-C",       conc:"250", concUnit:"mg", dose:"500", doseUnit:"mg", vialSize:"30" },
    { l:"Lipo-B12",     conc:"5",   concUnit:"mg", dose:"1",   doseUnit:"mg", vialSize:"30" },
    { l:"Test Cyp 200", conc:"200", concUnit:"mg", dose:"100", doseUnit:"mg", vialSize:"10" },
    { l:"Test E 250",   conc:"250", concUnit:"mg", dose:"125", doseUnit:"mg", vialSize:"10" },
    { l:"Mounjaro 5mg", conc:"5",   concUnit:"mg", dose:"2.5", doseUnit:"mg", vialSize:"3"  },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      {/* Quick presets */}
      <div>
        <div style={calcLS}>Common Premixed</div>
        <div style={{ display:"flex", gap:6, overflowX:"auto", paddingBottom:4 }}>
          {QUICK.map(q => (
            <button key={q.l} onClick={()=>setP({...q, per:"mL"})} style={{
              background:`linear-gradient(135deg, rgba(34,211,238,0.12), rgba(34,211,238,0.04))`,
              border:`1px solid rgba(34,211,238,0.3)`,
              color:C.cyan,
              padding:"7px 12px", borderRadius:8, cursor:"pointer", whiteSpace:"nowrap",
              fontSize:11, fontWeight:700, letterSpacing:"0.04em", fontFamily:C.font, flexShrink:0,
            }}>{q.l}</button>
          ))}
        </div>
      </div>

      {/* Hero result */}
      <div style={{ background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`, border:`1px solid ${C.emLine}`, borderRadius:16, padding:"20px 16px 16px", textAlign:"center", position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:"-30%", left:"50%", transform:"translateX(-50%)", width:"120%", height:"120%", background:`radial-gradient(ellipse at top, ${C.emGlow} 0%, transparent 60%)`, pointerEvents:"none" }}/>
        <div style={{ position:"relative" }}>
          <div style={{ fontSize:10, color:C.em, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:4 }}>Draw Volume</div>
          <div style={{ fontSize:50, fontWeight:800, color:C.white, lineHeight:1, fontFamily:C.font, letterSpacing:"-0.04em", textShadow:`0 0 30px ${C.emGlow}` }}>
            {valid ? mlDraw.toFixed(3) : "—"}
          </div>
          <div style={{ fontSize:11, color:C.mutedHi, marginTop:4, fontWeight:600, letterSpacing:"0.06em" }}>mL per dose</div>
          {valid && (
            <div style={{ display:"flex", justifyContent:"center", gap:10, marginTop:11 }}>
              <div style={{ background:C.emDim, border:`1px solid ${C.emLine}`, padding:"4px 11px", borderRadius:7 }}>
                <span style={{ fontSize:10.5, color:C.em, fontWeight:700, fontFamily:C.mono }}>{(mlDraw*100).toFixed(1)} u on U-100</span>
              </div>
              {dosesPerVial > 0 && (
                <div style={{ background:C.emDim, border:`1px solid ${C.emLine}`, padding:"4px 11px", borderRadius:7 }}>
                  <span style={{ fontSize:10.5, color:C.em, fontWeight:700, fontFamily:C.mono }}>{dosesPerVial} doses/vial</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div>
        <label style={calcLS}>Concentration</label>
        <div style={{ display:"flex", gap:7 }}>
          <input value={p.conc} onChange={e=>setP({...p, conc:e.target.value})} style={{...calcIS, flex:2}}/>
          <select value={p.concUnit} onChange={e=>setP({...p, concUnit:e.target.value})} style={{...calcIS, flex:1, fontFamily:C.font, cursor:"pointer"}}>
            <option>mg</option><option>mcg</option><option>g</option>
          </select>
          <div style={{ flex:0.6, display:"flex", alignItems:"center", justifyContent:"center", color:C.mutedHi, fontSize:13, fontWeight:600 }}>per</div>
          <select value={p.per} onChange={e=>setP({...p, per:e.target.value})} style={{...calcIS, flex:1, fontFamily:C.font, cursor:"pointer"}}>
            <option>mL</option>
          </select>
        </div>
      </div>
      <div>
        <label style={calcLS}>Target Dose</label>
        <div style={{ display:"flex", gap:7 }}>
          <input value={p.dose} onChange={e=>setP({...p, dose:e.target.value})} style={{...calcIS, flex:2}}/>
          <select value={p.doseUnit} onChange={e=>setP({...p, doseUnit:e.target.value})} style={{...calcIS, flex:1, fontFamily:C.font, cursor:"pointer"}}>
            <option>mg</option><option>mcg</option><option>g</option>
          </select>
        </div>
      </div>
      <div>
        <label style={calcLS}>Vial Size (mL)</label>
        <input value={p.vialSize} onChange={e=>setP({...p, vialSize:e.target.value})} style={calcIS}/>
      </div>
    </div>
  );
}

// ── Cost Calculator ──
function CostCalc() {
  const [c, setC] = useState({ price:"45", vialSize:"10", vialUnit:"mg", bac:"2", dose:"250", doseUnit:"mcg", perWeek:"7", cycleWeeks:"8" });

  const vialMcg = parseFloat(c.vialSize) * (c.vialUnit==="mg"?1000:1);
  const doseMcg = parseFloat(c.dose) * (c.doseUnit==="mg"?1000:1);
  const bacMl   = parseFloat(c.bac);
  const price   = parseFloat(c.price);
  const valid   = vialMcg>0 && doseMcg>0 && bacMl>0 && price>0;

  const dosesPerVial = valid ? Math.floor(vialMcg / doseMcg) : 0;
  const costPerDose  = valid && dosesPerVial>0 ? price / dosesPerVial : 0;
  const dosesPerWeek = parseFloat(c.perWeek);
  const cycleWeeks   = parseFloat(c.cycleWeeks);
  const costPerWeek  = costPerDose * dosesPerWeek;
  const costPerMonth = costPerWeek * 4.33;
  const costPerCycle = costPerWeek * cycleWeeks;
  // Days per vial
  const dosesPerDay  = dosesPerWeek / 7;
  const daysPerVial  = dosesPerVial > 0 && dosesPerDay > 0 ? dosesPerVial / dosesPerDay : 0;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      {/* Hero */}
      <div style={{ background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`, border:`1px solid ${C.emLine}`, borderRadius:16, padding:"18px 16px 14px", position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:"-30%", left:"50%", transform:"translateX(-50%)", width:"120%", height:"120%", background:`radial-gradient(ellipse at top, ${C.emGlow} 0%, transparent 60%)`, pointerEvents:"none" }}/>
        <div style={{ position:"relative", display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
          <div style={{ textAlign:"center" }}>
            <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>Per Dose</div>
            <div style={{ fontSize:30, fontWeight:800, color:C.white, marginTop:4, fontFamily:C.font, letterSpacing:"-0.03em" }}>{valid?`$${costPerDose.toFixed(2)}`:"—"}</div>
          </div>
          <div style={{ textAlign:"center", borderLeft:`1px solid ${C.border}`, paddingLeft:14 }}>
            <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>Per Month</div>
            <div style={{ fontSize:30, fontWeight:800, color:C.em, marginTop:4, fontFamily:C.font, letterSpacing:"-0.03em", textShadow:`0 0 18px ${C.emGlow}` }}>{valid?`$${costPerMonth.toFixed(0)}`:"—"}</div>
          </div>
        </div>
      </div>

      {/* Detail row */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:7 }}>
        {[
          { l:"Per Week",  v: valid?`$${costPerWeek.toFixed(2)}`:"—", c:C.cyan },
          { l:"Per Cycle", v: valid?`$${costPerCycle.toFixed(0)}`:"—", c:C.violet },
          { l:"Vial lasts",v: valid && daysPerVial>0?`${Math.round(daysPerVial)}d`:"—", c:C.amber },
        ].map(s => (
          <div key={s.l} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"10px 8px", textAlign:"center" }}>
            <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>{s.l}</div>
            <div style={{ fontSize:15, fontWeight:800, color:s.c, marginTop:4, fontFamily:C.font, letterSpacing:"-0.02em" }}>{s.v}</div>
          </div>
        ))}
      </div>

      {/* Doses per vial readout */}
      {valid && (
        <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"10px 14px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.04em", textTransform:"uppercase", fontFamily:C.font }}>Doses per vial</span>
          <span style={{ fontSize:14, color:C.white, fontWeight:800, fontFamily:C.mono }}>{dosesPerVial}</span>
        </div>
      )}

      <div>
        <label style={calcLS}>Product Price ($)</label>
        <input value={c.price} onChange={e=>setC({...c, price:e.target.value})} style={calcIS}/>
      </div>
      <div>
        <label style={calcLS}>Vial Strength</label>
        <div style={{ display:"flex", gap:8 }}>
          <input value={c.vialSize} onChange={e=>setC({...c, vialSize:e.target.value})} style={{...calcIS, flex:2}}/>
          <select value={c.vialUnit} onChange={e=>setC({...c, vialUnit:e.target.value})} style={{...calcIS, flex:1, fontFamily:C.font, cursor:"pointer"}}>
            <option>mg</option><option>mcg</option>
          </select>
        </div>
      </div>
      <div>
        <label style={calcLS}>Bac Water (mL)</label>
        <input value={c.bac} onChange={e=>setC({...c, bac:e.target.value})} style={calcIS}/>
      </div>
      <div>
        <label style={calcLS}>Target Dose</label>
        <div style={{ display:"flex", gap:8 }}>
          <input value={c.dose} onChange={e=>setC({...c, dose:e.target.value})} style={{...calcIS, flex:2}}/>
          <select value={c.doseUnit} onChange={e=>setC({...c, doseUnit:e.target.value})} style={{...calcIS, flex:1, fontFamily:C.font, cursor:"pointer"}}>
            <option>mcg</option><option>mg</option>
          </select>
        </div>
      </div>
      <div style={{ display:"flex", gap:8 }}>
        <div style={{ flex:1 }}>
          <label style={calcLS}>Doses / week</label>
          <input value={c.perWeek} onChange={e=>setC({...c, perWeek:e.target.value})} style={calcIS}/>
        </div>
        <div style={{ flex:1 }}>
          <label style={calcLS}>Cycle (weeks)</label>
          <input value={c.cycleWeeks} onChange={e=>setC({...c, cycleWeeks:e.target.value})} style={calcIS}/>
        </div>
      </div>
    </div>
  );
}

// ── Calculator shell ──
function CalcScreen() {
  const [tab, setTab] = useState("recon");
  const [presets, setPresets] = useState([]);

  const TABS = [
    { id:"recon",   l:"Reconstitution", ic:"vial"    },
    { id:"blend",   l:"Blend",          ic:"flask"   },
    { id:"convert", l:"Convert",        ic:"calc"    },
    { id:"premix",  l:"Premixed",       ic:"droplet" },
    { id:"cost",    l:"Cost",           ic:"chart"   },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Tools</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Calculator</div>
      </div>

      {/* Horizontally scrollable tab strip — 5 doesn't fit equally on 390 */}
      <div style={{ display:"flex", gap:6, overflowX:"auto", paddingBottom:4, margin:"0 -18px", padding:"0 18px 4px" }}>
        {TABS.map(t => {
          const active = tab===t.id;
          return (
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              flexShrink:0,
              background: active ? `linear-gradient(135deg, ${C.em}, ${C.emHi})` : C.card,
              color: active ? "#000" : C.mutedHi,
              border:`1px solid ${active ? "transparent" : C.border}`,
              borderRadius:11,
              padding:"9px 14px 9px 11px",
              cursor:"pointer",
              fontSize:12,
              fontWeight:700,
              letterSpacing:"-0.01em",
              fontFamily:C.font,
              boxShadow: active ? `0 0 14px ${C.emGlow}` : "none",
              display:"flex",
              alignItems:"center",
              gap:7,
              transition:"all 0.2s",
            }}>
              <Ic n={t.ic} s={14} col={active?"#000":C.mutedHi} sw={active?2.2:1.8} filled={active}/>
              {t.l}
            </button>
          );
        })}
      </div>

      {tab==="recon"   && <ReconCalc presets={presets} savePreset={p=>setPresets(s=>[...s,p])} deletePreset={i=>setPresets(s=>s.filter((_,j)=>j!==i))}/>}
      {tab==="blend"   && <BlendCalc/>}
      {tab==="convert" && <ConvertCalc/>}
      {tab==="premix"  && <PremixCalc/>}
      {tab==="cost"    && <CostCalc/>}
    </div>
  );
}

// ─── BLOODWORK (placeholder for future) ───────────────────────────────────────
// ─── SOCIAL ───────────────────────────────────────────────────────────────────
const COMMUNITY_TEMPLATES = [
  { id:"trt-base",   name:"TRT Base",            cat:"Hormone replacement", adopters:12847, items:[{compound:"Testosterone Cypionate",dose:"100mg",freq:"2x weekly"},{compound:"Anastrozole",dose:"0.25mg",freq:"As needed"},{compound:"HCG",dose:"500 IU",freq:"2x weekly"}], desc:"Standard TRT framework with E2 control and fertility preservation." },
  { id:"glp1-cut",   name:"GLP-1 Weight Loss",   cat:"Body composition",    adopters:9421,  items:[{compound:"Semaglutide",dose:"0.25→2.4mg",freq:"Weekly"},{compound:"Vitamin B12",dose:"1000mcg",freq:"Weekly"}], desc:"Standard semaglutide titration schedule with B12 support." },
  { id:"recovery",   name:"Recovery Stack",      cat:"Recovery",            adopters:8132,  items:[{compound:"BPC-157",dose:"250mcg",freq:"2x daily"},{compound:"TB-500",dose:"2mg",freq:"2x weekly"}], desc:"Foundational soft-tissue and gut healing protocol." },
  { id:"gh-pulse",   name:"GH Optimization",     cat:"Performance",         adopters:6904,  items:[{compound:"Ipamorelin",dose:"200mcg",freq:"3x daily"},{compound:"CJC-1295 no DAC",dose:"100mcg",freq:"3x daily"}], desc:"Clean pulsatile GH release without IGF-1 spikes." },
  { id:"longevity",  name:"Longevity Basics",    cat:"Longevity",           adopters:5847,  items:[{compound:"Rapamycin",dose:"6mg",freq:"Weekly"},{compound:"NMN",dose:"500mg",freq:"AM daily"},{compound:"Metformin",dose:"500mg",freq:"2x daily"}], desc:"Daily-driver longevity stack." },
  { id:"brain",      name:"Brain Boost",         cat:"Cognition",           adopters:4521,  items:[{compound:"Selank",dose:"300mcg",freq:"2x daily"},{compound:"Semax",dose:"600mcg",freq:"2x daily"},{compound:"Alpha GPC",dose:"600mg",freq:"AM daily"}], desc:"Focus, BDNF, and cognitive resilience." },
  { id:"sleep",      name:"Sleep Optimization",  cat:"Sleep",               adopters:3987,  items:[{compound:"Apigenin",dose:"50mg",freq:"PM"},{compound:"Glycine",dose:"3g",freq:"PM"},{compound:"Magnesium Glycinate",dose:"400mg",freq:"PM"}], desc:"Non-hormonal sleep architecture support." },
  { id:"skin-hair",  name:"Skin & Hair",         cat:"Aesthetic",           adopters:3412,  items:[{compound:"GHK-Cu",dose:"2mg",freq:"Daily"},{compound:"Biotin",dose:"5000mcg",freq:"Daily"},{compound:"Collagen",dose:"15g",freq:"Daily"}], desc:"Topical and systemic support for collagen and follicle health." },
  { id:"wolverine",  name:"Wolverine",           cat:"Recovery",            adopters:2841,  items:[{compound:"BPC-157",dose:"250mcg",freq:"2x daily"},{compound:"TB-500",dose:"2mg",freq:"2x weekly"},{compound:"GHK-Cu",dose:"2mg",freq:"Daily"}], desc:"Aggressive recovery stack for injury rehab." },
  { id:"glow",       name:"GLOW Blend",          cat:"Aesthetic",           adopters:2105,  items:[{compound:"GHK-Cu",dose:"2mg",freq:"Daily"},{compound:"BPC-157",dose:"250mcg",freq:"Daily"},{compound:"TB-500",dose:"2mg",freq:"2x weekly"}], desc:"Multi-peptide blend for skin, hair, and connective tissue." },
  { id:"klow",       name:"KLOW Blend",          cat:"Aesthetic",           adopters:1632,  items:[{compound:"KPV",dose:"500mcg",freq:"Daily"},{compound:"GHK-Cu",dose:"2mg",freq:"Daily"},{compound:"BPC-157",dose:"250mcg",freq:"Daily"},{compound:"TB-500",dose:"2mg",freq:"2x weekly"}], desc:"Anti-inflammatory variant of GLOW with KPV." },
];

const SAMPLE_CREATORS = [
  { id:"c1", handle:"@longevity_dad",    name:"Marcus T.",    bio:"3yrs on rapa. Obsessive about sleep, glucose, and HRV.",  followers:14200, protocols:7,  verified:true,  color:"#10b981", initials:"MT", featured:["longevity","sleep","brain"] },
  { id:"c2", handle:"@trt_optimizer",    name:"Dr. Elena R.", bio:"Hormone-replacement clinician. TRT done correctly.",       followers:23100, protocols:12, verified:true,  color:"#a78bfa", initials:"ER", featured:["trt-base","gh-pulse"] },
  { id:"c3", handle:"@peptide_research", name:"Sam Wei",      bio:"Recovery and soft-tissue rehab. Ex-NCAA strength coach.",  followers:8732,  protocols:9,  verified:true,  color:"#22d3ee", initials:"SW", featured:["recovery","wolverine","gh-pulse"] },
  { id:"c4", handle:"@glp1_cut",         name:"Jess Park",    bio:"Tracking GLP-1 weight loss publicly. Down 47lb so far.",   followers:5219,  protocols:3,  verified:true,  color:"#f59e0b", initials:"JP", featured:["glp1-cut"] },
  { id:"c5", handle:"@neuro_stack",      name:"Alex K.",      bio:"Cognitive enhancement, sleep, and circadian protocols.",   followers:3741,  protocols:6,  verified:false, color:"#ef4444", initials:"AK", featured:["brain","sleep"] },
];

const SAMPLE_POSTS = [
  { id:"p1", authorId:"c1", time:"2h", body:"6 weeks into the longevity stack. Resting HR down from 62 to 54. Sleep deeper across the board. Anyone else seeing HRV improvements?", likes:142, comments:23, attached:"longevity" },
  { id:"p2", authorId:"c2", time:"5h", body:"Reminder for TRT folks: get your E2 tested with the LC/MS sensitive assay, not the standard. Standard assay overestimates and leads to over-AI'ing. I've seen more patients crashed than high.", likes:387, comments:62, attached:null },
  { id:"p3", authorId:"c3", time:"1d", body:"Wolverine plus cold therapy is genuinely changing how my Achilles tendinopathy responds. 3 weeks of BPC-157, TB-500, GHK-Cu, ice every other morning, light eccentric loading. Pain down 70%.", likes:218, comments:34, attached:"wolverine" },
  { id:"p4", authorId:"c4", time:"1d", body:"Week 14 update: 47lb down. Tirzepatide at 7.5mg now. The food noise is gone — that's the part that's hardest to convey to people who haven't experienced it. Not willpower. Just quiet.", likes:512, comments:88, attached:"glp1-cut" },
  { id:"p5", authorId:"c5", time:"2d", body:"Selank plus Semax stack question for the group: anyone running them simultaneously? My intranasal protocol has them spaced 4 hours apart but I'm wondering if there's compounding benefit to overlap.", likes:67,  comments:19, attached:"brain" },
  { id:"p6", authorId:"c1", time:"3d", body:"Hot take: most people 'on a longevity protocol' are missing the fundamentals — Zone 2 cardio, sleep consistency, protein. The compounds are the last 10%, not the first.", likes:894, comments:147, attached:null },
];

function SocialScreen({ creators, posts, addPost, toggleLike, likedPosts, addProtocol, openCreator, comments, addComment, friends, toggleFriend, threads, addMessage, userProtocols }) {
  const [tab, setTab] = useState("feed");
  const [showCompose, setShowCompose] = useState(false);
  const [openThread, setOpenThread] = useState(null);

  const TABS = [
    { id:"feed",      l:"Feed",      ic:"feed"     },
    { id:"discover",  l:"Discover",  ic:"search"   },
    { id:"messages",  l:"Messages",  ic:"msg"      },
    { id:"templates", l:"Templates", ic:"book"     },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end" }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Community</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Social</div>
        </div>
        {tab==="feed" && (
          <button onClick={()=>setShowCompose(true)} style={{
            background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
            color:"#000", border:"none", borderRadius:10, padding:"8px 12px", cursor:"pointer",
            fontSize:11.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
            display:"flex", alignItems:"center", gap:5,
            boxShadow:"0 0 12px var(--accent-glow)",
            transition:"transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
            onMouseDown={e=>e.currentTarget.style.transform="scale(0.96)"}
            onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}
            onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
          >
            <Ic n="plus" s={13} col="#000" sw={2.5}/>
            Post
          </button>
        )}
      </div>

      <div style={{ display:"flex", gap:4, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}`, overflowX:"auto" }}>
        {TABS.map(t => {
          const active = tab===t.id;
          return (
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              flex:1, minWidth:75,
              background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
              color: active ? "#000" : C.mutedHi,
              border:"none", borderRadius:8, padding:"9px 4px", cursor:"pointer",
              fontSize:11, fontWeight:700, letterSpacing:"-0.01em", fontFamily:C.font,
              boxShadow: active ? "0 0 12px var(--accent-glow)" : "none",
              transition:"background 220ms ease, color 220ms ease, box-shadow 220ms ease",
              display:"flex", alignItems:"center", justifyContent:"center", gap:5,
              whiteSpace:"nowrap",
            }}>
              <Ic n={t.ic} s={13} col={active?"#000":C.mutedHi} sw={active?2.2:1.8} filled={active}/>
              {t.l}
            </button>
          );
        })}
      </div>

      <div key={tab} style={{ animation:"pageEnter 280ms cubic-bezier(0.16, 1, 0.3, 1)" }}>
        {tab==="feed"      && <FeedTab posts={posts} creators={creators} toggleLike={toggleLike} likedPosts={likedPosts} openCreator={openCreator} comments={comments} addComment={addComment}/>}
        {tab==="discover"  && <DiscoverTab creators={creators} openCreator={openCreator} friends={friends} toggleFriend={toggleFriend} openThread={(id)=>setOpenThread(id)}/>}
        {tab==="messages"  && <MessagesTab creators={creators} threads={threads} friends={friends} openThread={(id)=>setOpenThread(id)}/>}
        {tab==="templates" && <TemplatesTab addProtocol={addProtocol} userProtocols={userProtocols}/>}
      </div>

      {showCompose && <PostComposer onClose={()=>setShowCompose(false)} onSave={(body, attached)=>{ addPost({ id:`u${Date.now()}`, authorId:"self", time:"now", body, likes:0, comments:0, attached }); setShowCompose(false); }}/>}
      {openThread && <MessageThread creatorId={openThread} creators={creators} onClose={()=>setOpenThread(null)} thread={threads[openThread]||[]} addMessage={(text)=>addMessage(openThread, text)}/>}
    </div>
  );
}

function FeedTab({ posts, creators, toggleLike, likedPosts, openCreator, comments, addComment }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:10, marginTop:10 }}>
      {posts.length === 0 ? (
        <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"24px 16px 28px", textAlign:"center" }}>
          <div style={{ display:"flex", justifyContent:"center", marginBottom:10 }}><Mascot pose="empty" size={88}/></div>
          <div style={{ fontSize:13, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>Feed is empty</div>
          <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font }}>Be the first to post.</div>
        </div>
      ) : posts.map((p, i) => (
        <PostCard
          key={p.id}
          post={p}
          creators={creators}
          toggleLike={toggleLike}
          liked={likedPosts.has(p.id)}
          openCreator={openCreator}
          delay={i*50}
          comments={comments[p.id] || []}
          addComment={(text)=>addComment(p.id, text)}
        />
      ))}
    </div>
  );
}

function PostCard({ post, creators, toggleLike, liked, openCreator, delay=0, comments=[], addComment }) {
  const author = post.authorId === "self"
    ? { name:"You", initials:"YOU", color:"#10b981", verified:false, handle:"@you" }
    : creators.find(c => c.id === post.authorId) || { name:"Unknown", initials:"?", color:C.muted, verified:false, handle:"@unknown" };

  const attachedTemplate = post.attached ? COMMUNITY_TEMPLATES.find(t=>t.id===post.attached) : null;
  const [liking, setLiking]               = useState(false);
  const [showComments, setShowComments]   = useState(false);
  const [draft, setDraft]                 = useState("");
  const handleLike = () => {
    setLiking(true);
    toggleLike(post.id);
    setTimeout(()=>setLiking(false), 400);
  };

  const submitComment = () => {
    if (!draft.trim() || !addComment) return;
    addComment(draft.trim());
    setDraft("");
  };

  const totalComments = post.comments + comments.length;

  return (
    <div style={{
      background:C.card, border:`1px solid ${C.border}`, borderRadius:14,
      padding:"13px 14px",
      animation:`pageEnter 380ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms backwards`,
    }}>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
        <button onClick={()=>post.authorId!=="self" && openCreator(post.authorId)} style={{
          background:"none", border:"none", padding:0, cursor: post.authorId==="self"?"default":"pointer", display:"flex", alignItems:"center", gap:10, flex:1, textAlign:"left",
        }}>
          <div style={{
            width:36, height:36, borderRadius:11,
            background:`linear-gradient(135deg, ${author.color}, ${author.color}aa)`,
            display:"flex", alignItems:"center", justifyContent:"center",
            fontSize:11, fontWeight:800, color:"#000", flexShrink:0, fontFamily:C.font, letterSpacing:"-0.02em",
          }}>{author.initials}</div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ display:"flex", alignItems:"center", gap:5 }}>
              <span style={{ fontSize:13, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{author.name}</span>
              {author.verified && <div style={{ width:13, height:13, borderRadius:"50%", background:"var(--accent)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                <Ic n="check" s={8} col="#000" sw={3.5}/>
              </div>}
            </div>
            <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{author.handle} · {post.time}</div>
          </div>
        </button>
        <button style={{ background:"none", border:"none", padding:6, cursor:"pointer", color:C.mutedHi }}>
          <Ic n="moreH" s={16}/>
        </button>
      </div>

      <div style={{ fontSize:13.5, color:C.text, lineHeight:1.55, fontFamily:C.font, marginBottom:10, letterSpacing:"-0.005em" }}>
        {post.body}
      </div>

      {attachedTemplate && (
        <div style={{
          background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
          border:`1px solid var(--accent-line)`,
          borderRadius:10, padding:"9px 11px", marginBottom:10,
          display:"flex", alignItems:"center", gap:9,
        }}>
          <div style={{ width:28, height:28, borderRadius:8, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
            <Ic n="vial" s={14} col="var(--accent)"/>
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:9.5, color:"var(--accent)", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font }}>Sharing protocol</div>
            <div style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, marginTop:1, letterSpacing:"-0.01em" }}>{attachedTemplate.name}</div>
          </div>
          <span style={{ fontSize:10, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>{attachedTemplate.items.length} items</span>
        </div>
      )}

      <div style={{ display:"flex", alignItems:"center", gap:18, paddingTop:8, borderTop:`1px solid ${C.sub}` }}>
        <button onClick={handleLike} style={{
          background:"none", border:"none", padding:0, cursor:"pointer",
          display:"flex", alignItems:"center", gap:6,
          color: liked ? "#fb7185" : C.mutedHi,
          transition:"color 200ms ease, transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          transform: liking ? "scale(1.18)" : "scale(1)",
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill={liked?"#fb7185":"none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transition:"fill 200ms ease" }}>
            <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>
          </svg>
          <span style={{ fontSize:11.5, fontWeight:600, fontFamily:C.mono }}>{post.likes + (liked?1:0)}</span>
        </button>
        <button onClick={()=>setShowComments(v=>!v)} style={{
          background:"none", border:"none", padding:0, cursor:"pointer",
          display:"flex", alignItems:"center", gap:6,
          color: showComments ? "var(--accent)" : C.mutedHi,
          transition:"color 200ms ease",
        }}>
          <Ic n="comment" s={16} sw={1.8}/>
          <span style={{ fontSize:11.5, fontWeight:600, fontFamily:C.mono }}>{totalComments}</span>
        </button>
        <button style={{ background:"none", border:"none", padding:0, cursor:"pointer", display:"flex", alignItems:"center", gap:6, color:C.mutedHi, marginLeft:"auto" }}>
          <Ic n="share" s={15} sw={1.8}/>
        </button>
      </div>

      {showComments && (
        <div style={{ marginTop:11, paddingTop:11, borderTop:`1px solid ${C.sub}`, animation:"slideUp 220ms ease" }}>
          {/* Existing user comments */}
          {comments.length > 0 && (
            <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:10 }}>
              {comments.map((cm, idx) => (
                <div key={idx} style={{ display:"flex", gap:9 }}>
                  <div style={{
                    width:28, height:28, borderRadius:9,
                    background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                    display:"flex", alignItems:"center", justifyContent:"center",
                    fontSize:9.5, fontWeight:800, color:"#000", flexShrink:0, fontFamily:C.font,
                  }}>YOU</div>
                  <div style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"7px 10px" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:2 }}>
                      <span style={{ fontSize:11.5, fontWeight:700, color:C.white, fontFamily:C.font }}>You</span>
                      <span style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono }}>· {cm.time}</span>
                    </div>
                    <div style={{ fontSize:12.5, color:C.text, lineHeight:1.45, fontFamily:C.font }}>{cm.body}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sample existing comments to feel real */}
          {comments.length === 0 && post.comments > 0 && (
            <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:10 }}>
              <SampleComment post={post}/>
            </div>
          )}

          {/* Reply composer */}
          <div style={{ display:"flex", gap:8, alignItems:"flex-end" }}>
            <input
              value={draft}
              onChange={e=>setDraft(e.target.value)}
              onKeyDown={e=>{ if (e.key === "Enter") submitComment(); }}
              placeholder="Write a reply…"
              style={{
                flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:10,
                padding:"9px 12px", color:C.white, fontSize:12.5, outline:"none",
                fontFamily:C.font, fontWeight:500,
              }}
            />
            <button
              onClick={submitComment}
              disabled={!draft.trim()}
              style={{
                background: draft.trim() ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
                color: draft.trim() ? "#000" : C.muted,
                border:"none", borderRadius:10,
                width:36, height:36, cursor: draft.trim()?"pointer":"default",
                display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0,
                boxShadow: draft.trim() ? "0 0 10px var(--accent-glow)" : "none",
                transition:"all 200ms ease",
              }}
            >
              <Ic n="send" s={14} col={draft.trim()?"#000":C.muted} sw={2.2}/>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Lightweight sample comment to make threads feel populated
function SampleComment({ post }) {
  // Deterministic sample based on post id so it's stable per post
  const samples = [
    { name:"Marcus T.", handle:"@longevity_dad", initials:"MT", color:"#10b981", body:"Solid breakdown. Same experience here on the recovery side.", time:"1h" },
    { name:"Dr. Elena R.", handle:"@trt_optimizer", initials:"ER", color:"#a78bfa", body:"Worth flagging — this varies a lot by individual response. YMMV.", time:"3h" },
    { name:"Sam Wei", handle:"@peptide_research", initials:"SW", color:"#22d3ee", body:"Have you tested timing relative to feeding? Curious.", time:"5h" },
  ];
  const idx = (post.id.charCodeAt(post.id.length-1) || 0) % samples.length;
  const s = samples[idx];
  return (
    <div style={{ display:"flex", gap:9 }}>
      <div style={{
        width:28, height:28, borderRadius:9,
        background:`linear-gradient(135deg, ${s.color}, ${s.color}aa)`,
        display:"flex", alignItems:"center", justifyContent:"center",
        fontSize:9.5, fontWeight:800, color:"#000", flexShrink:0, fontFamily:C.font,
      }}>{s.initials}</div>
      <div style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"7px 10px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:2 }}>
          <span style={{ fontSize:11.5, fontWeight:700, color:C.white, fontFamily:C.font }}>{s.name}</span>
          <span style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono }}>{s.handle} · {s.time}</span>
        </div>
        <div style={{ fontSize:12.5, color:C.text, lineHeight:1.45, fontFamily:C.font }}>{s.body}</div>
      </div>
    </div>
  );
}

function TemplatesTab({ addProtocol, userProtocols }) {
  const [adopted, setAdopted] = useState(new Set());
  // User-published stacks live in component state. They prepend to the list.
  const [userPublished, setUserPublished] = useState([]);
  // Per-template likes (id -> bool) and counters
  const [liked, setLiked] = useState(new Set());
  const [showPublish, setShowPublish] = useState(false);

  // Build initial counters from each template + user-published; store in single map
  const [counts, setCounts] = useState(() => {
    const init = {};
    COMMUNITY_TEMPLATES.forEach(t => {
      init[t.id] = { likes: t.likes ?? Math.floor(800 + Math.random() * 4200), copies: t.adopters ?? Math.floor(400 + Math.random() * 3600) };
    });
    return init;
  });

  const allTemplates = [...userPublished, ...COMMUNITY_TEMPLATES];

  const adopt = (t) => {
    addProtocol({ id:Date.now(), name:t.name, items:t.items, weeks:null, startDate:new Date().toISOString() });
    setAdopted(s => new Set([...s, t.id]));
    setCounts(prev => ({ ...prev, [t.id]: { ...prev[t.id], copies: (prev[t.id]?.copies || 0) + 1 } }));
    setTimeout(()=>setAdopted(s => { const out = new Set(s); out.delete(t.id); return out; }), 1800);
  };

  const toggleLike = (id) => {
    setLiked(s => {
      const out = new Set(s);
      if (out.has(id)) out.delete(id); else out.add(id);
      return out;
    });
    setCounts(prev => ({
      ...prev,
      [id]: { ...prev[id], likes: (prev[id]?.likes || 0) + (liked.has(id) ? -1 : 1) }
    }));
  };

  const publishStack = (protocol, desc, cat) => {
    const newId = `up_${Date.now()}`;
    const t = {
      id: newId,
      name: protocol.name,
      desc: desc || `Published by you · ${protocol.items.length} compound stack`,
      cat: cat || "Custom",
      items: protocol.items,
      adopters: 0,
      likes: 0,
      mine: true,
    };
    setUserPublished(prev => [t, ...prev]);
    setCounts(prev => ({ ...prev, [newId]: { likes: 0, copies: 0 } }));
    setShowPublish(false);
  };

  const formatNum = (n) => n >= 1000 ? `${(n/1000).toFixed(1)}k` : `${n}`;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:10, marginTop:10 }}>
      {/* Publish CTA */}
      <button onClick={()=>setShowPublish(true)} disabled={!userProtocols || userProtocols.length === 0} style={{
        background: (!userProtocols || userProtocols.length === 0) ? C.card : `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
        color: (!userProtocols || userProtocols.length === 0) ? C.mutedHi : "#000",
        border: (!userProtocols || userProtocols.length === 0) ? `1px dashed ${C.border}` : "none",
        borderRadius:12, padding:"12px 14px",
        cursor: (!userProtocols || userProtocols.length === 0) ? "not-allowed" : "pointer",
        fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
        display:"flex", alignItems:"center", justifyContent:"center", gap:7,
        boxShadow: (!userProtocols || userProtocols.length === 0) ? "none" : "0 0 14px var(--accent-glow)",
      }}>
        <Ic n="share" s={14} col={(!userProtocols || userProtocols.length === 0) ? C.mutedHi : "#000"} sw={2.4}/>
        {(!userProtocols || userProtocols.length === 0) ? "Create a stack to publish" : "Publish your own stack"}
      </button>

      {allTemplates.map((t, i) => {
        const just = adopted.has(t.id);
        const isLiked = liked.has(t.id);
        const c = counts[t.id] || { likes:0, copies:0 };
        return (
          <div key={t.id} style={{
            background:C.card, border:`1px solid ${just?"var(--accent)":(t.mine ? "var(--accent-line)" : C.border)}`, borderRadius:13,
            padding:"13px 14px",
            transition:"border-color 240ms ease, box-shadow 240ms ease, transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            boxShadow: just ? "0 0 16px var(--accent-glow)" : "none",
            transform: just ? "scale(1.015)" : "scale(1)",
            animation:`pageEnter 360ms cubic-bezier(0.16, 1, 0.3, 1) ${i*40}ms backwards`,
          }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:10 }}>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <div style={{ fontSize:14, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{t.name}</div>
                  {t.mine && <span style={{ fontSize:8.5, color:"var(--accent)", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", padding:"1.5px 5px", borderRadius:3, fontWeight:800, letterSpacing:"0.08em", textTransform:"uppercase" }}>YOURS</span>}
                </div>
                <div style={{ fontSize:11, color:C.mutedHi, marginTop:2, fontFamily:C.font, lineHeight:1.45 }}>{t.desc}</div>
                <div style={{ display:"flex", gap:5, marginTop:8, flexWrap:"wrap" }}>
                  <span style={{ fontSize:9.5, color:"var(--accent)", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", padding:"2px 7px", borderRadius:4, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{t.cat}</span>
                  <span style={{ fontSize:9.5, color:C.mutedHi, background:C.surface, border:`1px solid ${C.border}`, padding:"2px 7px", borderRadius:4, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{t.items.length} compounds</span>
                </div>
                {/* Likes + Copies row */}
                <div style={{ display:"flex", gap:12, marginTop:9, alignItems:"center" }}>
                  <button onClick={()=>toggleLike(t.id)} style={{
                    background:"none", border:"none", cursor:"pointer", padding:"3px 0",
                    display:"flex", alignItems:"center", gap:4,
                    color: isLiked ? "#fb7185" : C.mutedHi,
                    transition:"color 200ms",
                  }}>
                    <Ic n="heart" s={13} col={isLiked ? "#fb7185" : C.mutedHi} sw={isLiked ? 0 : 1.8} filled={isLiked}/>
                    <span style={{ fontSize:11, fontWeight:700, fontFamily:C.mono }}>{formatNum(c.likes)}</span>
                  </button>
                  <div style={{ display:"flex", alignItems:"center", gap:4, color:C.mutedHi }}>
                    <Ic n="users" s={12} col={C.mutedHi} sw={1.9}/>
                    <span style={{ fontSize:11, fontWeight:700, fontFamily:C.mono }}>{formatNum(c.copies)} copied</span>
                  </div>
                </div>
              </div>
              <button onClick={()=>adopt(t)} disabled={just} style={{
                background: just ? "var(--accent-dim)" : `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                color: just ? "var(--accent)" : "#000",
                border: just ? "1px solid var(--accent-line)" : "none",
                borderRadius:9, padding:"7px 11px", cursor: just?"default":"pointer",
                fontSize:11, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                display:"flex", alignItems:"center", gap:4, flexShrink:0,
                boxShadow: just ? "none" : "0 0 10px var(--accent-glow)",
                transition:"transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
                onMouseDown={e=>!just && (e.currentTarget.style.transform="scale(0.94)")}
                onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}
                onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
              >
                {just ? <><Ic n="check" s={11} col="var(--accent)" sw={3}/>Added</> : <>Copy<Ic n="arrowR" s={11} col="#000" sw={2.5}/></>}
              </button>
            </div>
          </div>
        );
      })}

      {showPublish && <PublishStackModal onClose={()=>setShowPublish(false)} userProtocols={userProtocols} onPublish={publishStack}/>}
    </div>
  );
}

function PublishStackModal({ onClose, userProtocols, onPublish }) {
  const [picked, setPicked] = useState(userProtocols && userProtocols.length === 1 ? userProtocols[0] : null);
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState("Cutting");
  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"90%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Publish stack</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Share this stack with the community</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          <div>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Pick a stack</div>
            <div style={{ display:"flex", flexDirection:"column", gap:6, maxHeight:180, overflowY:"auto" }}>
              {(userProtocols || []).map(p => {
                const sel = picked?.id === p.id;
                return (
                  <button key={p.id} onClick={()=>setPicked(p)} style={{
                    background: sel ? "var(--accent-dim)" : C.card,
                    border:`1px solid ${sel ? "var(--accent-line)" : C.border}`,
                    borderRadius:10, padding:"10px 12px", cursor:"pointer",
                    display:"flex", justifyContent:"space-between", alignItems:"center",
                    fontFamily:C.font,
                  }}>
                    <div style={{ textAlign:"left" }}>
                      <div style={{ fontSize:12.5, color: sel ? "var(--accent)" : C.white, fontWeight:700, letterSpacing:"-0.01em" }}>{p.name}</div>
                      <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{p.items.length} compounds</div>
                    </div>
                    {sel && <Ic n="check" s={14} col="var(--accent)" sw={2.5}/>}
                  </button>
                );
              })}
              {(!userProtocols || userProtocols.length === 0) && (
                <div style={{ fontSize:11, color:C.mutedHi, padding:"12px 0", textAlign:"center" }}>You don't have any stacks to publish yet.</div>
              )}
            </div>
          </div>
          <div>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Category</div>
            <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
              {["Cutting","Bulking","Recomp","Recovery","Anti-aging","Custom"].map(c => {
                const sel = cat === c;
                return (
                  <button key={c} onClick={()=>setCat(c)} style={{
                    background: sel ? "var(--accent-dim)" : C.card,
                    color: sel ? "var(--accent)" : C.mutedHi,
                    border:`1px solid ${sel ? "var(--accent-line)" : C.border}`,
                    borderRadius:8, padding:"6px 11px", cursor:"pointer",
                    fontSize:10.5, fontWeight:700, fontFamily:C.font, letterSpacing:"0.04em", textTransform:"uppercase",
                  }}>{c}</button>
                );
              })}
            </div>
          </div>
          <div>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Description (optional)</div>
            <textarea value={desc} onChange={e=>setDesc(e.target.value)} rows={3} placeholder="Tell people what this stack is for and how it worked for you…" style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, resize:"vertical" }}/>
          </div>
          <button onClick={()=>picked && onPublish(picked, desc, cat)} disabled={!picked} style={{
            background: picked ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.card,
            color: picked ? "#000" : C.mutedHi,
            padding:"13px", borderRadius:11, border: picked ? "none" : `1px solid ${C.border}`, cursor: picked ? "pointer" : "not-allowed",
            fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
            boxShadow: picked ? "0 0 16px var(--accent-glow)" : "none",
          }}>
            {picked ? "Publish to community" : "Pick a stack first"}
          </button>
        </div>
      </div>
    </div>
  );
}

function DiscoverTab({ creators, openCreator, friends, toggleFriend, openThread }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all"); // all | friends | following

  const ql = q.toLowerCase().trim();
  const matches = creators.filter(c => {
    if (!ql) return true;
    return c.name.toLowerCase().includes(ql) ||
           c.handle.toLowerCase().includes(ql) ||
           c.bio.toLowerCase().includes(ql);
  });

  const list = filter === "friends"
    ? matches.filter(c => friends.has(c.id))
    : filter === "following"
      ? matches.filter(c => friends.has(c.id)) // friends == following in this model
      : matches;

  const FILTERS = [
    { id:"all",       l:"All people"  },
    { id:"friends",   l:`Friends (${friends.size})` },
    { id:"following", l:"Following"   },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:11, marginTop:10 }}>
      {/* Search bar */}
      <div style={{ position:"relative" }}>
        <div style={{ position:"absolute", top:"50%", left:13, transform:"translateY(-50%)", pointerEvents:"none" }}>
          <Ic n="search" s={15} col={C.mutedHi}/>
        </div>
        <input
          value={q}
          onChange={e=>setQ(e.target.value)}
          placeholder="Search by name, handle, or bio…"
          style={{
            width:"100%", background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
            padding:"11px 13px 11px 38px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box",
            fontFamily:C.font, fontWeight:500,
          }}
        />
        {q && (
          <button onClick={()=>setQ("")} style={{
            position:"absolute", top:"50%", right:10, transform:"translateY(-50%)",
            background:C.sub, border:"none", borderRadius:6, width:22, height:22,
            display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer",
          }}>
            <Ic n="x" s={11} col={C.mutedHi}/>
          </button>
        )}
      </div>

      {/* Filter chips */}
      <div style={{ display:"flex", gap:6, overflowX:"auto", paddingBottom:2 }}>
        {FILTERS.map(f => {
          const active = filter===f.id;
          return (
            <button key={f.id} onClick={()=>setFilter(f.id)} style={{
              flexShrink:0,
              background: active ? "var(--accent-dim)" : C.card,
              color: active ? "var(--accent)" : C.mutedHi,
              border:`1px solid ${active ? "var(--accent-line)" : C.border}`,
              borderRadius:8, padding:"6px 11px", cursor:"pointer",
              fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
              transition:"all 200ms ease", whiteSpace:"nowrap",
            }}>{f.l}</button>
          );
        })}
      </div>

      {/* Result count */}
      {ql && (
        <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, fontWeight:600, padding:"0 2px" }}>
          {list.length} result{list.length===1?"":"s"} for "{q}"
        </div>
      )}

      {/* User list */}
      {list.length === 0 ? (
        <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"32px 16px", textAlign:"center" }}>
          <Ic n="search" s={28} col={C.muted}/>
          <div style={{ fontSize:13, color:C.text, fontWeight:600, fontFamily:C.font, marginTop:8 }}>No people found</div>
          <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font }}>Try a different search term.</div>
        </div>
      ) : list.map((c, i) => {
        const isFriend = friends.has(c.id);
        return (
          <div key={c.id} style={{
            background:C.card, border:`1px solid ${isFriend?"var(--accent-line)":C.border}`, borderRadius:14,
            padding:"13px 14px", display:"flex", alignItems:"center", gap:12,
            animation:`pageEnter 360ms cubic-bezier(0.16, 1, 0.3, 1) ${i*45}ms backwards`,
            transition:"border-color 220ms ease",
          }}>
            <button onClick={()=>openCreator(c.id)} style={{
              background:"none", border:"none", padding:0, cursor:"pointer", display:"flex", alignItems:"center", gap:12, flex:1, minWidth:0, textAlign:"left",
            }}>
              <div style={{ position:"relative", flexShrink:0 }}>
                <div style={{
                  width:46, height:46, borderRadius:13,
                  background:`linear-gradient(135deg, ${c.color}, ${c.color}aa)`,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  fontSize:14, fontWeight:800, color:"#000", fontFamily:C.font, letterSpacing:"-0.02em",
                  boxShadow:`0 0 14px ${c.color}55`,
                }}>{c.initials}</div>
                {c.verified && <div style={{
                  position:"absolute", bottom:-2, right:-2,
                  width:18, height:18, borderRadius:"50%",
                  background:"var(--accent)",
                  border:`2px solid ${C.card}`,
                  display:"flex", alignItems:"center", justifyContent:"center",
                }}>
                  <Ic n="check" s={9} col="#000" sw={3.5}/>
                </div>}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                  <span style={{ fontSize:13.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{c.name}</span>
                  {isFriend && <span style={{ fontSize:8.5, color:"var(--accent)", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", padding:"1.5px 5px", borderRadius:4, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase" }}>Friend</span>}
                </div>
                <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{c.handle}</div>
                <div style={{ fontSize:11, color:C.text, marginTop:5, fontFamily:C.font, lineHeight:1.4, opacity:0.85, overflow:"hidden", display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical" }}>{c.bio}</div>
                <div style={{ display:"flex", gap:10, marginTop:6 }}>
                  <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>{(c.followers/1000).toFixed(1)}k followers</span>
                  <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>{c.protocols} protocols</span>
                </div>
              </div>
            </button>
            <div style={{ display:"flex", flexDirection:"column", gap:5, flexShrink:0 }}>
              <button onClick={()=>toggleFriend(c.id)} style={{
                background: isFriend ? "transparent" : `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                color: isFriend ? C.text : "#000",
                border: isFriend ? `1px solid ${C.border}` : "none",
                borderRadius:9, padding:"6px 10px", cursor:"pointer",
                fontSize:10.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                boxShadow: isFriend ? "none" : "0 0 10px var(--accent-glow)",
                transition:"all 220ms ease",
                display:"flex", alignItems:"center", justifyContent:"center", gap:4,
                whiteSpace:"nowrap",
              }}>
                {isFriend ? "Friends" : <><Ic n="userPlus" s={11} col="#000" sw={2.2}/>Add</>}
              </button>
              {isFriend && (
                <button onClick={()=>openThread(c.id)} style={{
                  background:C.surface, border:`1px solid ${C.border}`,
                  color:C.text, borderRadius:9, padding:"6px 10px", cursor:"pointer",
                  fontSize:10.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
                  display:"flex", alignItems:"center", justifyContent:"center", gap:4,
                  whiteSpace:"nowrap",
                }}>
                  <Ic n="msg" s={11} col={C.text} sw={2}/>Message
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MessagesTab({ creators, threads, friends, openThread }) {
  const friendList = creators.filter(c => friends.has(c.id));

  if (friendList.length === 0) {
    return (
      <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"32px 16px", textAlign:"center", marginTop:10 }}>
        <Ic n="msg" s={28} col={C.muted}/>
        <div style={{ fontSize:13, color:C.text, fontWeight:600, fontFamily:C.font, marginTop:8 }}>No conversations yet</div>
        <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.45 }}>Add friends from the Discover tab to start messaging.</div>
      </div>
    );
  }

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:8, marginTop:10 }}>
      {friendList.map((c, i) => {
        const thread = threads[c.id] || [];
        const lastMsg = thread[thread.length - 1];
        const preview = lastMsg
          ? (lastMsg.fromSelf ? "You: " : "") + lastMsg.body
          : "Tap to start a conversation";
        return (
          <button key={c.id} onClick={()=>openThread(c.id)} style={{
            background:C.card, border:`1px solid ${C.border}`, borderRadius:13,
            padding:"12px 14px", cursor:"pointer", display:"flex", alignItems:"center", gap:12,
            textAlign:"left", animation:`pageEnter 320ms cubic-bezier(0.16, 1, 0.3, 1) ${i*40}ms backwards`,
            transition:"border-color 200ms ease",
          }}>
            <div style={{ position:"relative", flexShrink:0 }}>
              <div style={{
                width:42, height:42, borderRadius:12,
                background:`linear-gradient(135deg, ${c.color}, ${c.color}aa)`,
                display:"flex", alignItems:"center", justifyContent:"center",
                fontSize:13, fontWeight:800, color:"#000", fontFamily:C.font, letterSpacing:"-0.02em",
              }}>{c.initials}</div>
              {c.verified && <div style={{
                position:"absolute", bottom:-2, right:-2,
                width:16, height:16, borderRadius:"50%",
                background:"var(--accent)",
                border:`2px solid ${C.card}`,
                display:"flex", alignItems:"center", justifyContent:"center",
              }}>
                <Ic n="check" s={8} col="#000" sw={3.5}/>
              </div>}
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ display:"flex", justifyContent:"space-between", gap:8 }}>
                <span style={{ fontSize:13, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{c.name}</span>
                {lastMsg && <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:500, flexShrink:0 }}>{lastMsg.time}</span>}
              </div>
              <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{preview}</div>
            </div>
            <Ic n="chevR" s={14} col={C.muted}/>
          </button>
        );
      })}
    </div>
  );
}

function MessageThread({ creatorId, creators, onClose, thread, addMessage }) {
  const c = creators.find(x => x.id === creatorId);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thread.length]);

  if (!c) return null;

  const send = () => {
    if (!draft.trim()) return;
    addMessage(draft.trim());
    setDraft("");
  };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:55, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:C.surface, borderRadius:"24px 24px 0 0",
        padding:"20px 16px 18px",
        border:`1px solid ${C.border}`, borderBottom:"none",
        animation:"slideUp 320ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        height:"82%", display:"flex", flexDirection:"column",
      }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 12px" }}/>

        {/* Header */}
        <div style={{ display:"flex", alignItems:"center", gap:11, paddingBottom:14, borderBottom:`1px solid ${C.sub}`, marginBottom:14 }}>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
            <Ic n="chevL" s={14}/>
          </button>
          <div style={{ position:"relative", flexShrink:0 }}>
            <div style={{
              width:38, height:38, borderRadius:11,
              background:`linear-gradient(135deg, ${c.color}, ${c.color}aa)`,
              display:"flex", alignItems:"center", justifyContent:"center",
              fontSize:12, fontWeight:800, color:"#000", fontFamily:C.font, letterSpacing:"-0.02em",
            }}>{c.initials}</div>
            {c.verified && <div style={{
              position:"absolute", bottom:-2, right:-2,
              width:15, height:15, borderRadius:"50%",
              background:"var(--accent)",
              border:`2px solid ${C.surface}`,
              display:"flex", alignItems:"center", justifyContent:"center",
            }}>
              <Ic n="check" s={8} col="#000" sw={3.5}/>
            </div>}
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:14, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.02em" }}>{c.name}</div>
            <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{c.handle}</div>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} style={{ flex:1, overflowY:"auto", display:"flex", flexDirection:"column", gap:8, paddingBottom:6 }}>
          {thread.length === 0 ? (
            <div style={{ flex:1, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center", textAlign:"center", padding:"20px" }}>
              <div style={{
                width:54, height:54, borderRadius:14,
                background:`linear-gradient(135deg, ${c.color}, ${c.color}aa)`,
                display:"flex", alignItems:"center", justifyContent:"center",
                fontSize:18, fontWeight:800, color:"#000", fontFamily:C.font,
                marginBottom:14,
              }}>{c.initials}</div>
              <div style={{ fontSize:14, color:C.white, fontWeight:700, fontFamily:C.font, marginBottom:4 }}>Start a conversation</div>
              <div style={{ fontSize:11.5, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5, maxWidth:240 }}>
                Send a message to {c.name.split(" ")[0]} to talk about protocols, results, or ask questions.
              </div>
            </div>
          ) : thread.map((m, i) => (
            <div key={i} style={{
              display:"flex",
              justifyContent: m.fromSelf ? "flex-end" : "flex-start",
              animation:"slideUp 240ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}>
              <div style={{
                maxWidth:"78%",
                background: m.fromSelf
                  ? `linear-gradient(135deg, var(--accent), var(--accent-hi))`
                  : C.card,
                color: m.fromSelf ? "#000" : C.text,
                border: m.fromSelf ? "none" : `1px solid ${C.border}`,
                borderRadius: m.fromSelf ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                padding:"8px 12px",
                fontSize:13, lineHeight:1.45, fontFamily:C.font, fontWeight:500,
                boxShadow: m.fromSelf ? "0 0 10px var(--accent-glow)" : "none",
              }}>
                <div>{m.body}</div>
                <div style={{ fontSize:9.5, marginTop:3, opacity: m.fromSelf?0.55:0.6, fontFamily:C.mono, textAlign:m.fromSelf?"right":"left" }}>{m.time}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Composer */}
        <div style={{ display:"flex", gap:8, alignItems:"flex-end", paddingTop:12, borderTop:`1px solid ${C.sub}` }}>
          <input
            value={draft}
            onChange={e=>setDraft(e.target.value)}
            onKeyDown={e=>{ if (e.key==="Enter") send(); }}
            placeholder={`Message ${c.name.split(" ")[0]}…`}
            style={{
              flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:11,
              padding:"11px 13px", color:C.white, fontSize:13, outline:"none",
              fontFamily:C.font, fontWeight:500,
            }}
          />
          <button
            onClick={send}
            disabled={!draft.trim()}
            style={{
              background: draft.trim() ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
              color: draft.trim() ? "#000" : C.muted,
              border:"none", borderRadius:11,
              width:42, height:42, cursor: draft.trim()?"pointer":"default",
              display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0,
              boxShadow: draft.trim() ? "0 0 10px var(--accent-glow)" : "none",
              transition:"all 200ms ease",
            }}
          >
            <Ic n="send" s={16} col={draft.trim()?"#000":C.muted} sw={2.2}/>
          </button>
        </div>
      </div>
    </div>
  );
}

function PostComposer({ onClose, onSave }) {
  const [body, setBody] = useState("");
  const [attached, setAttached] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const valid = body.trim().length > 0;
  const save = () => valid && onSave(body.trim(), attached);
  const attachedTemplate = attached ? COMMUNITY_TEMPLATES.find(t=>t.id===attached) : null;

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms cubic-bezier(0.34, 1.56, 0.64, 1)", maxHeight:"80%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>

        {pickerOpen ? (
          <div>
            <div style={{ display:"flex", alignItems:"center", gap:9, marginBottom:14 }}>
              <button onClick={()=>setPickerOpen(false)} style={{ background:"none", border:"none", padding:4, cursor:"pointer", color:C.mutedHi }}>
                <Ic n="chevL" s={16}/>
              </button>
              <div style={{ fontSize:14, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>Attach a protocol</div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:6, maxHeight:380, overflowY:"auto" }}>
              {COMMUNITY_TEMPLATES.map(t => (
                <button key={t.id} onClick={()=>{ setAttached(t.id); setPickerOpen(false); }} style={{
                  background:C.card, border:`1px solid ${C.border}`, borderRadius:10,
                  padding:"10px 12px", cursor:"pointer", textAlign:"left",
                  transition:"border-color 200ms ease",
                }}>
                  <div style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{t.name}</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{t.cat} · {t.items.length} compounds</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
              <div>
                <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>New Post</div>
                <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Share with the community</div>
              </div>
              <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
                <Ic n="x" s={13}/>
              </button>
            </div>

            <textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="What are you thinking about? Share an update, ask a question, request feedback…" rows={5} style={{
              width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:11,
              padding:"12px 13px", color:C.white, fontSize:13.5, outline:"none", boxSizing:"border-box",
              fontFamily:C.font, fontWeight:500, resize:"none", lineHeight:1.5,
              transition:"border-color 200ms ease",
            }}/>

            {attachedTemplate ? (
              <div style={{
                background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
                border:`1px solid var(--accent-line)`,
                borderRadius:10, padding:"9px 11px", marginTop:10,
                display:"flex", alignItems:"center", gap:9,
              }}>
                <div style={{ width:26, height:26, borderRadius:7, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                  <Ic n="vial" s={13} col="var(--accent)"/>
                </div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:9, color:"var(--accent)", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>Attached</div>
                  <div style={{ fontSize:12, color:C.white, fontWeight:700, fontFamily:C.font, marginTop:1 }}>{attachedTemplate.name}</div>
                </div>
                <button onClick={()=>setAttached(null)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", padding:4 }}>
                  <Ic n="x" s={12}/>
                </button>
              </div>
            ) : (
              <button onClick={()=>setPickerOpen(true)} style={{
                width:"100%", background:C.card, border:`1px dashed ${C.border}`, borderRadius:10,
                padding:"10px 12px", cursor:"pointer", marginTop:10,
                display:"flex", alignItems:"center", gap:8, color:C.mutedHi, fontFamily:C.font,
                fontSize:11.5, fontWeight:600, letterSpacing:"-0.01em",
                transition:"border-color 200ms ease",
              }}>
                <Ic n="plus" s={13} col={C.mutedHi} sw={2}/>
                Attach a protocol (optional)
              </button>
            )}

            <button onClick={save} disabled={!valid} style={{
              width:"100%", marginTop:14,
              background: valid ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
              color: valid ? "#000" : C.muted,
              padding:"13px", borderRadius:11, border:"none", cursor:valid?"pointer":"default",
              fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow: valid ? "0 0 16px var(--accent-glow)" : "none",
              display:"flex", alignItems:"center", justifyContent:"center", gap:7,
              transition:"transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
              onMouseDown={e=>valid && (e.currentTarget.style.transform="scale(0.97)")}
              onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}
              onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
            >
              <Ic n="send" s={13} col={valid?"#000":C.muted} sw={2.2}/>
              Post
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function CreatorSheet({ creatorId, creators, onClose, addProtocol }) {
  const c = creators.find(x => x.id === creatorId);
  if (!c) return null;
  const [following, setFollowing] = useState(false);
  const [adopted, setAdopted] = useState(new Set());
  const featured = c.featured.map(id => COMMUNITY_TEMPLATES.find(t=>t.id===id)).filter(Boolean);

  const adopt = (t) => {
    addProtocol({ id:Date.now(), name:t.name, items:t.items, weeks:null, startDate:new Date().toISOString() });
    setAdopted(s => new Set([...s, t.id]));
    setTimeout(()=>setAdopted(s => { const out = new Set(s); out.delete(t.id); return out; }), 1800);
  };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms cubic-bezier(0.34, 1.56, 0.64, 1)", maxHeight:"86%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:18 }}>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        <div style={{ display:"flex", flexDirection:"column", alignItems:"center", textAlign:"center", marginBottom:16 }}>
          <div style={{ position:"relative", marginBottom:11 }}>
            <div style={{
              width:74, height:74, borderRadius:18,
              background:`linear-gradient(135deg, ${c.color}, ${c.color}aa)`,
              display:"flex", alignItems:"center", justifyContent:"center",
              fontSize:22, fontWeight:800, color:"#000", fontFamily:C.font, letterSpacing:"-0.02em",
              boxShadow:`0 0 22px ${c.color}66`,
            }}>{c.initials}</div>
            {c.verified && <div style={{
              position:"absolute", bottom:-3, right:-3,
              width:24, height:24, borderRadius:"50%",
              background:"var(--accent)",
              border:`3px solid ${C.surface}`,
              display:"flex", alignItems:"center", justifyContent:"center",
            }}>
              <Ic n="check" s={12} col="#000" sw={3.5}/>
            </div>}
          </div>
          <div style={{ fontSize:18, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>{c.name}</div>
          <div style={{ fontSize:12, color:C.mutedHi, fontFamily:C.mono, marginTop:2, fontWeight:500 }}>{c.handle}</div>
          <div style={{ fontSize:13, color:C.text, marginTop:11, fontFamily:C.font, lineHeight:1.5, maxWidth:280 }}>{c.bio}</div>

          <div style={{ display:"flex", gap:18, marginTop:14 }}>
            <div style={{ textAlign:"center" }}>
              <div style={{ fontSize:18, color:C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.02em" }}>{(c.followers/1000).toFixed(1)}k</div>
              <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", marginTop:2 }}>Followers</div>
            </div>
            <div style={{ width:1, background:C.border }}/>
            <div style={{ textAlign:"center" }}>
              <div style={{ fontSize:18, color:C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.02em" }}>{c.protocols}</div>
              <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", marginTop:2 }}>Protocols</div>
            </div>
          </div>

          <button onClick={()=>setFollowing(f=>!f)} style={{
            width:"100%", marginTop:16,
            background: following ? "transparent" : `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
            color: following ? C.text : "#000",
            border: following ? `1px solid ${C.border}` : "none",
            borderRadius:11, padding:"12px", cursor:"pointer",
            fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
            boxShadow: following ? "none" : "0 0 14px var(--accent-glow)",
            transition:"all 220ms ease",
          }}>
            {following ? "Following" : "Follow"}
          </button>
        </div>

        <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font, marginBottom:9, marginTop:6 }}>Featured Protocols</div>

        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {featured.map(t => {
            const just = adopted.has(t.id);
            return (
              <div key={t.id} style={{
                background:C.card, border:`1px solid ${just?"var(--accent)":C.border}`, borderRadius:12,
                padding:"11px 12px",
                transition:"border-color 240ms ease, box-shadow 240ms ease",
                boxShadow: just ? "0 0 14px var(--accent-glow)" : "none",
              }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10 }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{t.name}</div>
                    <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{t.items.length} compounds · {(t.adopters/1000).toFixed(1)}k adopters</div>
                  </div>
                  <button onClick={()=>adopt(t)} disabled={just} style={{
                    background: just ? "var(--accent-dim)" : `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                    color: just ? "var(--accent)" : "#000",
                    border: just ? "1px solid var(--accent-line)" : "none",
                    borderRadius:8, padding:"6px 10px", cursor: just?"default":"pointer",
                    fontSize:10.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                    boxShadow: just ? "none" : "0 0 8px var(--accent-glow)",
                    display:"flex", alignItems:"center", gap:4, flexShrink:0,
                    transition:"transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                  }}>
                    {just ? <><Ic n="check" s={10} col="var(--accent)" sw={3}/>Added</> : "Adopt"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── BLOODWORK ────────────────────────────────────────────────────────────────
// BLOODWORK_DRAWS holds reference panels for marker definitions.
// User-saved draws are stored in BloodworkScreen state. By default we render
// from saved uploads only — no demo/seed data.
const BLOODWORK_DRAWS = [];

const BLOODWORK_PANELS = [
  {
    id:"hormones", label:"Hormones", color:"#a78bfa", icon:"activity",
    markers:[
      { id:"tt",  name:"Total Testosterone", unit:"ng/dL",  range:[300, 1000], priority:true },
      { id:"ft",  name:"Free Testosterone",  unit:"pg/mL",  range:[47, 244],   priority:true },
      { id:"e2",  name:"Estradiol (E2)",     unit:"pg/mL",  range:[8, 35],     priority:true, alert:"E2 trending high — consider AI adjustment" },
      { id:"lh",  name:"LH",                 unit:"mIU/mL", range:[1.7, 8.6] },
      { id:"fsh", name:"FSH",                unit:"mIU/mL", range:[1.5, 12.4] },
      { id:"dht", name:"DHT",                unit:"ng/dL",  range:[16, 79] },
      { id:"prl", name:"Prolactin",          unit:"ng/mL",  range:[2, 18] },
      { id:"shbg",name:"SHBG",               unit:"nmol/L", range:[16, 56] },
      { id:"prg", name:"Progesterone",       unit:"ng/mL",  range:[0.1, 0.84] },
    ]
  },
  {
    id:"metabolic", label:"Metabolic", color:"#22d3ee", icon:"trend",
    markers:[
      { id:"glu",  name:"Fasting Glucose", unit:"mg/dL",   range:[70, 99] },
      { id:"a1c",  name:"HbA1c",           unit:"%",       range:[4.0, 5.6] },
      { id:"ins",  name:"Insulin",         unit:"μIU/mL",  range:[2.6, 24.9] },
      { id:"homa", name:"HOMA-IR",         unit:"",        range:[0.5, 1.4] },
    ]
  },
  {
    id:"lipids", label:"Lipids", color:"#f59e0b", icon:"droplet",
    markers:[
      { id:"ldl", name:"LDL Cholesterol",   unit:"mg/dL", range:[0, 100] },
      { id:"hdl", name:"HDL Cholesterol",   unit:"mg/dL", range:[40, 100] },
      { id:"tc",  name:"Total Cholesterol", unit:"mg/dL", range:[125, 200] },
      { id:"tg",  name:"Triglycerides",     unit:"mg/dL", range:[0, 150] },
      { id:"apb", name:"ApoB",              unit:"mg/dL", range:[40, 100] },
    ]
  },
  {
    id:"liver", label:"Liver", color:"#ef4444", icon:"shield",
    markers:[
      { id:"alt", name:"ALT",       unit:"U/L",    range:[7, 56],   alert:"ALT elevated on cycle — monitor and consider TUDCA" },
      { id:"ast", name:"AST",       unit:"U/L",    range:[10, 40] },
      { id:"ggt", name:"GGT",       unit:"U/L",    range:[8, 61] },
      { id:"bil", name:"Bilirubin", unit:"mg/dL",  range:[0.1, 1.2] },
    ]
  },
  {
    id:"kidney", label:"Kidney", color:"#10b981", icon:"flask",
    markers:[
      { id:"crt",  name:"Creatinine", unit:"mg/dL",   range:[0.7, 1.3] },
      { id:"bun",  name:"BUN",        unit:"mg/dL",   range:[7, 20] },
      { id:"egfr", name:"eGFR",       unit:"mL/min",  range:[60, 200] },
      { id:"cyc",  name:"Cystatin C", unit:"mg/L",    range:[0.5, 1.0] },
    ]
  },
  {
    id:"cbc", label:"CBC", color:"#fb7185", icon:"chart",
    markers:[
      { id:"hct", name:"Hematocrit", unit:"%",    range:[38.3, 48.6], priority:true, alert:"HCT trending high — common on TRT, consider donation" },
      { id:"hgb", name:"Hemoglobin", unit:"g/dL", range:[13.5, 17.5] },
      { id:"rbc", name:"RBC",        unit:"M/μL", range:[4.5, 5.9] },
      { id:"wbc", name:"WBC",        unit:"K/μL", range:[4.5, 11.0] },
      { id:"plt", name:"Platelets",  unit:"K/μL", range:[150, 450] },
    ]
  },
  {
    id:"inflame", label:"Inflammation", color:"#fbbf24", icon:"flame",
    markers:[
      { id:"crp",  name:"CRP",          unit:"mg/L",   range:[0, 3.0] },
      { id:"hcrp", name:"hs-CRP",       unit:"mg/L",   range:[0, 1.0] },
      { id:"hcy",  name:"Homocysteine", unit:"μmol/L", range:[5, 15] },
    ]
  },
  {
    id:"thyroid", label:"Thyroid", color:"#60a5fa", icon:"spark",
    markers:[
      { id:"tsh", name:"TSH",        unit:"μIU/mL", range:[0.4, 4.0] },
      { id:"ft3", name:"Free T3",    unit:"pg/mL",  range:[2.0, 4.4] },
      { id:"ft4", name:"Free T4",    unit:"ng/dL",  range:[0.8, 1.8] },
      { id:"rt3", name:"Reverse T3", unit:"ng/dL",  range:[8, 25] },
    ]
  },
  {
    id:"vitamins", label:"Vitamins", color:"#84cc16", icon:"pill",
    markers:[
      { id:"vd",  name:"Vitamin D",  unit:"ng/mL", range:[30, 100] },
      { id:"b12", name:"Vitamin B12",unit:"pg/mL", range:[200, 1100] },
      { id:"fol", name:"Folate",     unit:"ng/mL", range:[5, 25] },
      { id:"frt", name:"Ferritin",   unit:"ng/mL", range:[30, 400] },
      { id:"irn", name:"Iron",       unit:"μg/dL", range:[60, 170] },
    ]
  },
];

// Marker status logic
function markerStatus(value, range) {
  const [min, max] = range;
  const span = max - min;
  if (value < min) return value < min - span * 0.1 ? "low-far" : "low";
  if (value > max) return value > max + span * 0.1 ? "high-far" : "high";
  // Borderline: within 10% of edges
  if (value < min + span * 0.1) return "borderline-low";
  if (value > max - span * 0.1) return "borderline-high";
  return "ok";
}
function statusColor(s) {
  if (s === "ok") return "#10b981";
  if (s === "borderline-low" || s === "borderline-high") return "#f59e0b";
  return "#ef4444";
}
function statusLabel(s) {
  if (s === "ok") return "In range";
  if (s === "borderline-high") return "Borderline high";
  if (s === "borderline-low")  return "Borderline low";
  if (s === "high" || s === "high-far") return "High";
  if (s === "low" || s === "low-far")   return "Low";
  return s;
}

// ─── SIDE EFFECT & SYMPTOM TRACKING ───────────────────────────────────────────
// Predefined symptom library, organized by system
const SYMPTOMS = [
  // Mood & cognition
  { id:"mood",          name:"Mood",                system:"mood",  e:"😶", related:["TRT","SSRI","Selank","Semax"] },
  { id:"anxiety",       name:"Anxiety",             system:"mood",  e:"😰", related:["Trenbolone","Selank","Apigenin"] },
  { id:"irritability",  name:"Irritability",        system:"mood",  e:"😤", related:["Trenbolone","TRT"] },
  { id:"focus",         name:"Focus / Cognition",   system:"mood",  e:"🧠", related:["Modafinil","Alpha GPC","Semax"] },
  // Sleep & energy
  { id:"sleep",         name:"Sleep Quality",       system:"sleep", e:"🌙", related:["DSIP","Apigenin","Glycine","Trenbolone"] },
  { id:"energy",        name:"Energy",              system:"sleep", e:"⚡", related:["TRT","T3","B12"] },
  { id:"fatigue",       name:"Fatigue",             system:"sleep", e:"😴", related:["TRT","Anastrozole","T3"] },
  // Body / physical
  { id:"joint_pain",    name:"Joint Pain",          system:"body",  e:"🦴", related:["Anastrozole","Letrozole","Winstrol"] },
  { id:"headache",      name:"Headache",            system:"body",  e:"🤕", related:["Anastrozole","PT-141","Cabergoline"] },
  { id:"nausea",        name:"Nausea",              system:"body",  e:"🤢", related:["Semaglutide","Tirzepatide","Melanotan II","Cabergoline"] },
  { id:"water_ret",     name:"Water Retention",     system:"body",  e:"💧", related:["Dianabol","Anadrol","Test","HGH","MK-677"] },
  { id:"acne",          name:"Acne",                system:"skin",  e:"🩹", related:["TRT","DHT","Trenbolone"] },
  { id:"hair_shed",     name:"Hair Shedding",       system:"skin",  e:"💇", related:["DHT","TRT","Finasteride"] },
  // Hormonal / sexual
  { id:"libido",        name:"Libido",              system:"sex",   e:"❤️", related:["TRT","E2","Cabergoline","PT-141"] },
  { id:"erectile",      name:"Erectile Function",   system:"sex",   e:"💪", related:["TRT","E2","Tadalafil","Trenbolone"] },
  { id:"gyno_sens",     name:"Gyno Sensitivity",    system:"sex",   e:"⚠️",  related:["Estradiol","Anastrozole","Raloxifene","19-nor"] },
  // CV / metabolic
  { id:"bp_high",       name:"Blood Pressure (High)", system:"cv", e:"🫀",  related:["Trenbolone","Anadrol","Tadalafil"] },
  { id:"cardio_red",    name:"Cardio Capacity",     system:"cv",    e:"🏃", related:["TRT","Trenbolone","Anadrol"] },
  { id:"appetite",      name:"Appetite",            system:"meta",  e:"🍽", related:["GLP-1","MK-677","GHRP-6","Trenbolone"] },
  // Injection
  { id:"inj_pain",      name:"Injection Pain",      system:"inj",   e:"💉", related:["Test","Trenbolone","DHB"] },
  { id:"inj_swell",     name:"Injection Swelling",  system:"inj",   e:"🟥", related:["Test","Trenbolone","BPC-157"] },
  { id:"hot_flush",     name:"Hot Flush / Sweat",   system:"misc",  e:"🥵", related:["Trenbolone","Clomid","Tamoxifen"] },
];

const SYMPTOM_SYSTEMS = [
  { id:"mood",  l:"Mood",      c:"#a78bfa" },
  { id:"sleep", l:"Sleep",     c:"#3b82f6" },
  { id:"body",  l:"Body",      c:"#f59e0b" },
  { id:"skin",  l:"Skin",      c:"#ec4899" },
  { id:"sex",   l:"Sexual",    c:"#fb7185" },
  { id:"cv",    l:"CV",        c:"#ef4444" },
  { id:"meta",  l:"Metabolic", c:"#22d3ee" },
  { id:"inj",   l:"Injection", c:"#84cc16" },
  { id:"misc",  l:"Other",     c:"#71717a" },
];

// Sample seed entries so the heatmap has data on first run
const SAMPLE_SYMPTOMS = (() => {
  const out = [];
  const today = new Date();
  let id = 1000;
  for (let d = 0; d < 21; d++) {
    const date = new Date(today); date.setDate(today.getDate() - d);
    const dateStr = date.toISOString().split("T")[0];
    if (Math.random() > 0.3) {
      const picks = ["sleep","energy","mood","joint_pain","libido","focus","acne"];
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const sym = picks[Math.floor(Math.random() * picks.length)];
        out.push({
          id:`s${id++}`, date:dateStr, time:"08:30", symptomId:sym,
          severity: 1 + Math.floor(Math.random() * 8),
          notes: "", linkedDoseId: null,
        });
      }
    }
  }
  return out;
})();

function SymptomsScreen({ entries, addEntry, customSymptoms, addCustomSymptom, doses }) {
  const [showLog,    setShowLog]    = useState(false);
  const [view,       setView]       = useState("heatmap"); // heatmap | history | patterns
  const [openDetail, setOpenDetail] = useState(null);

  const allSymptoms = [...SYMPTOMS, ...customSymptoms];

  // Sort by date desc for history
  const sortedEntries = [...entries].sort((a,b) => (b.date+b.time).localeCompare(a.date+a.time));

  // Heatmap: rows = top 8 most-logged symptoms in last 30 days
  const last30 = entries.filter(e => {
    const d = new Date(e.date);
    return (Date.now() - d.getTime()) < 30 * 86400000;
  });
  const tally = {};
  last30.forEach(e => { tally[e.symptomId] = (tally[e.symptomId]||0) + 1; });
  const topSymptoms = Object.entries(tally)
    .sort((a,b)=>b[1]-a[1])
    .slice(0,8)
    .map(([id]) => allSymptoms.find(s=>s.id===id))
    .filter(Boolean);

  // Build day columns for heatmap (last 21 days)
  const days = [];
  for (let i = 20; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().split("T")[0]);
  }
  const cellSeverity = (symId, day) => {
    const entriesOnDay = last30.filter(e => e.symptomId === symId && e.date === day);
    if (!entriesOnDay.length) return 0;
    return Math.max(...entriesOnDay.map(e => e.severity));
  };

  // Pattern detection: for each symptom, find compound from active doses with strongest correlation
  const patterns = topSymptoms.map(sym => {
    const symEntries = last30.filter(e => e.symptomId === sym.id);
    if (symEntries.length < 3) return null;
    // For each compound in user's recent doses, count how often a symptom occurred 1-3 days after
    const compoundScores = {};
    doses.forEach(dose => {
      symEntries.forEach(se => {
        const dayDiff = Math.round(
          (new Date(se.date).getTime() - new Date(dose.date || 0).getTime()) / 86400000
        );
        if (dayDiff >= 1 && dayDiff <= 3) {
          compoundScores[dose.peptide] = (compoundScores[dose.peptide] || 0) + se.severity;
        }
      });
    });
    const best = Object.entries(compoundScores).sort((a,b)=>b[1]-a[1])[0];
    if (!best || best[1] < 6) return null;
    return { symptom:sym, compound:best[0], score:best[1] };
  }).filter(Boolean);

  // Avg severity per symptom
  const avgSev = (symId) => {
    const e = last30.filter(x => x.symptomId === symId);
    if (!e.length) return 0;
    return e.reduce((s,x)=>s+x.severity,0) / e.length;
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end" }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Health</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Symptoms</div>
        </div>
        <button onClick={()=>setShowLog(true)} style={{
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          color:"#000", border:"none", borderRadius:10, padding:"8px 12px", cursor:"pointer",
          fontSize:11.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          display:"flex", alignItems:"center", gap:5,
          boxShadow:"0 0 12px var(--accent-glow)",
        }}>
          <Ic n="plus" s={13} col="#000" sw={2.5}/>
          Log
        </button>
      </div>

      {/* Hero summary */}
      <div style={{
        background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
        border:`1px solid ${C.border}`, borderRadius:16, padding:"15px 16px",
        position:"relative", overflow:"hidden",
      }}>
        <div style={{ position:"absolute", top:-30, right:-30, width:130, height:130, background:`radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)`, pointerEvents:"none" }}/>
        <div style={{ position:"relative", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>Last 30 days</div>
            <div style={{ fontSize:22, fontWeight:800, color:C.white, fontFamily:C.font, marginTop:3, letterSpacing:"-0.025em" }}>{last30.length} <span style={{ fontSize:13, color:C.mutedHi, fontWeight:600 }}>entries</span></div>
            <div style={{ fontSize:11, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>across {topSymptoms.length} symptom{topSymptoms.length!==1?"s":""}</div>
          </div>
          <div style={{ textAlign:"center" }}>
            <div style={{ fontSize:22, color:patterns.length>0?"var(--accent)":C.muted, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.025em" }}>{patterns.length}</div>
            <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", marginTop:2 }}>Patterns</div>
          </div>
        </div>
      </div>

      {/* Pattern detection card */}
      {patterns.length > 0 && (
        <div style={{
          background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
          border:`1px solid var(--accent-line)`, borderRadius:14, padding:"13px 14px",
          animation:"pageEnter 360ms var(--ease-out-expo)",
        }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
            <div style={{ width:24, height:24, borderRadius:7, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center" }}>
              <Ic n="spark" s={12} col="var(--accent)" sw={2.2}/>
            </div>
            <span style={{ fontSize:11, color:"var(--accent)", fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Detected Patterns</span>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
            {patterns.slice(0,3).map(p => (
              <div key={p.symptom.id} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"9px 11px" }}>
                <div style={{ fontSize:11.5, color:C.text, fontFamily:C.font, lineHeight:1.45, letterSpacing:"-0.005em" }}>
                  <span style={{ marginRight:5 }}>{p.symptom.e}</span>
                  <span style={{ color:C.white, fontWeight:700 }}>{p.symptom.name}</span> spikes within <span style={{ color:"var(--accent)", fontWeight:700 }}>1-3 days</span> of <span style={{ color:C.white, fontWeight:700 }}>{p.compound}</span>.
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* View toggle */}
      <div style={{ display:"flex", gap:5, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}` }}>
        {[{id:"heatmap",l:"Heatmap"},{id:"history",l:"History"},{id:"patterns",l:"Per-symptom"}].map(t => {
          const active = view===t.id;
          return (
            <button key={t.id} onClick={()=>setView(t.id)} style={{
              flex:1,
              background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
              color: active ? "#000" : C.mutedHi,
              border:"none", borderRadius:8, padding:"9px 4px", cursor:"pointer",
              fontSize:11.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow: active ? "0 0 10px var(--accent-glow)" : "none",
              transition:"background 220ms ease, color 220ms ease, box-shadow 220ms ease",
            }}>{t.l}</button>
          );
        })}
      </div>

      <div key={view} style={{ animation:"pageEnter 280ms var(--ease-out-expo)" }}>
      {view === "heatmap" && (
        topSymptoms.length === 0 ? (
          <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"22px 16px 26px", textAlign:"center" }}>
            <div style={{ display:"flex", justifyContent:"center", marginBottom:10 }}><Mascot pose="thinking" size={84}/></div>
            <div style={{ fontSize:13, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>No data yet</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font }}>Log a symptom to start building your heatmap.</div>
          </div>
        ) : (
          <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:13, padding:"12px 12px 14px" }}>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:10, paddingLeft:2, fontFamily:C.font }}>Severity Heatmap · 21 days</div>
            <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
              {topSymptoms.map(sym => {
                const sysMeta = SYMPTOM_SYSTEMS.find(s=>s.id===sym.system) || { c:C.muted };
                return (
                  <div key={sym.id} onClick={()=>setOpenDetail(sym.id)} style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer" }}>
                    <div style={{ flex:"0 0 90px", display:"flex", alignItems:"center", gap:5 }}>
                      <span style={{ fontSize:12 }}>{sym.e}</span>
                      <span style={{ fontSize:10.5, color:C.text, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.005em", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{sym.name}</span>
                    </div>
                    <div style={{ flex:1, display:"flex", gap:1.5 }}>
                      {days.map(d => {
                        const sev = cellSeverity(sym.id, d);
                        const opacity = sev === 0 ? 0.06 : 0.20 + (sev / 10) * 0.75;
                        return (
                          <div key={d} title={`${d}: ${sev||"none"}`} style={{
                            flex:1, height:14, borderRadius:2,
                            background: sev===0 ? C.sub : sysMeta.c,
                            opacity: sev===0 ? 0.3 : opacity,
                          }}/>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Legend */}
            <div style={{ display:"flex", justifyContent:"center", alignItems:"center", gap:6, marginTop:11 }}>
              <span style={{ fontSize:9, color:C.mutedHi, fontWeight:600, letterSpacing:"0.05em" }}>Mild</span>
              {[0.25, 0.45, 0.65, 0.85, 1].map((o,i)=>(
                <div key={i} style={{ width:14, height:8, borderRadius:2, background:"var(--accent)", opacity:o }}/>
              ))}
              <span style={{ fontSize:9, color:C.mutedHi, fontWeight:600, letterSpacing:"0.05em" }}>Severe</span>
            </div>
          </div>
        )
      )}

      {view === "history" && (
        sortedEntries.length === 0 ? (
          <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"24px 16px", textAlign:"center" }}>
            <div style={{ fontSize:13, color:C.text, fontWeight:600, fontFamily:C.font }}>No entries yet</div>
          </div>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            {sortedEntries.slice(0,30).map((e, i) => {
              const sym = allSymptoms.find(s=>s.id===e.symptomId);
              if (!sym) return null;
              const sysMeta = SYMPTOM_SYSTEMS.find(s=>s.id===sym.system) || { c:C.muted };
              const sevColor = e.severity >= 7 ? "#fb7185" : e.severity >= 4 ? "#fbbf24" : "#10b981";
              return (
                <div key={e.id} style={{
                  background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
                  padding:"10px 12px", position:"relative", overflow:"hidden",
                  animation:`pageEnter 320ms var(--ease-out-expo) ${Math.min(i,8)*30}ms backwards`,
                }}>
                  <div style={{ position:"absolute", left:0, top:10, bottom:10, width:3, background:sysMeta.c, borderRadius:"0 2px 2px 0", opacity:0.85 }}/>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", paddingLeft:7, gap:8 }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                        <span style={{ fontSize:14 }}>{sym.e}</span>
                        <span style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{sym.name}</span>
                      </div>
                      <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:2, fontWeight:500 }}>
                        {new Date(e.date).toLocaleDateString("en-US",{ month:"short", day:"numeric" })} · {e.time}
                      </div>
                      {e.notes && <div style={{ fontSize:11, color:C.text, marginTop:5, fontFamily:C.font, fontStyle:"italic", opacity:0.85, lineHeight:1.4 }}>"{e.notes}"</div>}
                    </div>
                    <div style={{ flexShrink:0, textAlign:"center" }}>
                      <div style={{ fontSize:18, color:sevColor, fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.02em", lineHeight:1 }}>{e.severity}</div>
                      <div style={{ fontSize:8, color:sevColor, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", marginTop:2 }}>/ 10</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {view === "patterns" && (
        <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
          {topSymptoms.map(sym => {
            const sysMeta = SYMPTOM_SYSTEMS.find(s=>s.id===sym.system) || { c:C.muted };
            const avg = avgSev(sym.id);
            const count = last30.filter(e=>e.symptomId===sym.id).length;
            return (
              <div key={sym.id} onClick={()=>setOpenDetail(sym.id)} style={{
                background:C.card, border:`1px solid ${C.border}`, borderRadius:12,
                padding:"11px 12px", cursor:"pointer", position:"relative", overflow:"hidden",
              }}>
                <div style={{ position:"absolute", left:0, top:11, bottom:11, width:3, background:sysMeta.c, borderRadius:"0 2px 2px 0", opacity:0.85 }}/>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", paddingLeft:7 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                    <span style={{ fontSize:18 }}>{sym.e}</span>
                    <div>
                      <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{sym.name}</div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>{count} entries · avg {avg.toFixed(1)}/10</div>
                    </div>
                  </div>
                  <Ic n="chevR" s={13} col={C.mutedHi}/>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {showLog && <LogSymptomModal onClose={()=>setShowLog(false)} onSave={(entry)=>{ addEntry(entry); setShowLog(false); }} customSymptoms={customSymptoms} addCustomSymptom={addCustomSymptom} doses={doses}/>}
      {openDetail && <SymptomDetailSheet symptomId={openDetail} entries={entries} customSymptoms={customSymptoms} onClose={()=>setOpenDetail(null)}/>}
    </div>
  );
}

function LogSymptomModal({ onClose, onSave, customSymptoms, addCustomSymptom, doses }) {
  const [step,     setStep]     = useState("pick"); // pick | detail | custom
  const [picked,   setPicked]   = useState(null);
  const [severity, setSeverity] = useState(5);
  const [notes,    setNotes]    = useState("");
  const [date,     setDate]     = useState(new Date().toISOString().split("T")[0]);
  const [time,     setTime]     = useState(new Date().toTimeString().slice(0,5));
  const [linkDose, setLinkDose] = useState(null);
  const [search,   setSearch]   = useState("");

  // Custom creation state
  const [customName, setCustomName] = useState("");
  const [customSys,  setCustomSys]  = useState("misc");
  const [customE,    setCustomE]    = useState("📌");

  const allSymptoms = [...SYMPTOMS, ...customSymptoms];
  const filtered = search
    ? allSymptoms.filter(s => s.name.toLowerCase().includes(search.toLowerCase()))
    : allSymptoms;

  // Recent doses from last 7 days for linking
  const recentDoses = (doses || []).filter(d => {
    const t = new Date(d.date || 0);
    return Date.now() - t.getTime() < 7 * 86400000;
  }).slice(-12).reverse();

  const save = () => {
    if (!picked) return;
    onSave({
      id:`s${Date.now()}`,
      date, time, symptomId:picked.id,
      severity, notes, linkedDoseId:linkDose,
    });
  };

  const saveCustom = () => {
    if (!customName.trim()) return;
    const newSym = { id:`csym${Date.now()}`, name:customName.trim(), system:customSys, e:customE, related:[], custom:true };
    addCustomSymptom(newSym);
    setPicked(newSym);
    setStep("detail");
  };

  const sevColor = severity >= 7 ? "#fb7185" : severity >= 4 ? "#fbbf24" : "#10b981";
  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"90%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
          <div style={{ display:"flex", alignItems:"center", gap:9 }}>
            {step !== "pick" && (
              <button onClick={()=>setStep("pick")} style={{ background:"none", border:"none", padding:4, cursor:"pointer", color:C.mutedHi }}>
                <Ic n="chevL" s={16}/>
              </button>
            )}
            <div>
              <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>
                {step==="pick" ? "Log Symptom" : step==="custom" ? "Custom Symptom" : (picked?.name || "Detail")}
              </div>
              <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>
                {step==="pick" ? "Choose what you're tracking" : step==="custom" ? "Add a new symptom" : "Severity 1-10"}
              </div>
            </div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {step === "pick" && (
          <>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search symptoms…" style={{...IS, marginBottom:10}}/>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:6, maxHeight:380, overflowY:"auto", marginBottom:10 }}>
              {filtered.map(s => {
                const sysMeta = SYMPTOM_SYSTEMS.find(x=>x.id===s.system) || { c:C.muted };
                return (
                  <button key={s.id} onClick={()=>{ setPicked(s); setStep("detail"); }} style={{
                    background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
                    padding:"10px 11px", cursor:"pointer", textAlign:"left",
                    display:"flex", alignItems:"center", gap:8,
                    transition:"border-color 200ms var(--ease-soft)",
                  }}>
                    <div style={{ width:28, height:28, borderRadius:8, background:`${sysMeta.c}22`, border:`1px solid ${sysMeta.c}55`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, flexShrink:0 }}>{s.e}</div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:11.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{s.name}</div>
                      {s.custom && <div style={{ fontSize:8, color:C.violet, fontFamily:C.font, fontWeight:700, letterSpacing:"0.06em", marginTop:1 }}>CUSTOM</div>}
                    </div>
                  </button>
                );
              })}
            </div>
            <button onClick={()=>setStep("custom")} style={{
              width:"100%", background:C.card, border:`1px dashed ${C.border}`, borderRadius:11,
              padding:"10px 12px", cursor:"pointer", color:C.mutedHi, fontFamily:C.font,
              fontSize:11.5, fontWeight:600, letterSpacing:"-0.01em",
              display:"flex", alignItems:"center", justifyContent:"center", gap:6,
            }}>
              <Ic n="plus" s={13} col={C.mutedHi} sw={2}/>
              Create custom symptom
            </button>
          </>
        )}

        {step === "custom" && (
          <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
            <div>
              <label style={LS}>Name *</label>
              <input value={customName} onChange={e=>setCustomName(e.target.value)} placeholder="e.g. Calf cramps" style={IS}/>
            </div>
            <div style={{ display:"flex", gap:10 }}>
              <div style={{ flex:2 }}>
                <label style={LS}>System</label>
                <select value={customSys} onChange={e=>setCustomSys(e.target.value)} style={{...IS, cursor:"pointer"}}>
                  {SYMPTOM_SYSTEMS.map(s=><option key={s.id} value={s.id}>{s.l}</option>)}
                </select>
              </div>
              <div style={{ flex:1 }}>
                <label style={LS}>Emoji</label>
                <input value={customE} onChange={e=>setCustomE(e.target.value.slice(0,2))} maxLength={2} style={{...IS, textAlign:"center", fontSize:18}}/>
              </div>
            </div>
            <button onClick={saveCustom} disabled={!customName.trim()} style={{
              background: customName.trim() ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
              color: customName.trim() ? "#000" : C.muted,
              padding:"13px", borderRadius:11, border:"none", cursor:customName.trim()?"pointer":"default",
              fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow: customName.trim() ? "0 0 16px var(--accent-glow)" : "none",
              marginTop:4,
            }}>Continue</button>
          </div>
        )}

        {step === "detail" && picked && (
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:"12px 14px", display:"flex", alignItems:"center", gap:11 }}>
              <div style={{ width:38, height:38, borderRadius:10, background:`${(SYMPTOM_SYSTEMS.find(s=>s.id===picked.system)?.c)||C.muted}22`, border:`1px solid ${(SYMPTOM_SYSTEMS.find(s=>s.id===picked.system)?.c)||C.muted}55`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, flexShrink:0 }}>{picked.e}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:14, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{picked.name}</div>
                <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, marginTop:1 }}>{(SYMPTOM_SYSTEMS.find(s=>s.id===picked.system)?.l) || picked.system}</div>
              </div>
            </div>

            {/* Severity slider */}
            <div>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
                <span style={LS}>Severity</span>
                <div style={{ display:"flex", alignItems:"baseline", gap:4 }}>
                  <span style={{ fontSize:24, color:sevColor, fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.02em", lineHeight:1 }}>{severity}</span>
                  <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>/ 10</span>
                </div>
              </div>
              <input type="range" min="1" max="10" step="1" value={severity} onChange={e=>setSeverity(parseInt(e.target.value))} style={{
                width:"100%", height:6, accentColor:sevColor, cursor:"pointer",
              }}/>
              <div style={{ display:"flex", justifyContent:"space-between", marginTop:5, fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>
                <span>1 Mild</span>
                <span>5 Moderate</span>
                <span>10 Severe</span>
              </div>
            </div>

            <div style={{ display:"flex", gap:10 }}>
              <div style={{ flex:1 }}>
                <label style={LS}>Date</label>
                <input type="date" value={date} onChange={e=>setDate(e.target.value)} style={IS}/>
              </div>
              <div style={{ flex:1 }}>
                <label style={LS}>Time</label>
                <input type="time" value={time} onChange={e=>setTime(e.target.value)} style={IS}/>
              </div>
            </div>

            {recentDoses.length > 0 && (
              <div>
                <label style={LS}>Link to recent dose (optional)</label>
                <select value={linkDose||""} onChange={e=>setLinkDose(e.target.value||null)} style={{...IS, cursor:"pointer"}}>
                  <option value="">None</option>
                  {recentDoses.map(d => (
                    <option key={d.id} value={d.id}>{d.peptide} · {d.amount}{d.unit} · {d.date}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label style={LS}>Notes</label>
              <input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Onset time, location, what triggered it…" style={IS}/>
            </div>

            <button onClick={save} style={{
              background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
              color:"#000", padding:"13px", borderRadius:11, border:"none", cursor:"pointer",
              fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow:"0 0 16px var(--accent-glow)",
              marginTop:4,
            }}>Save Entry</button>
          </div>
        )}
      </div>
    </div>
  );
}

function SymptomDetailSheet({ symptomId, entries, customSymptoms, onClose }) {
  const allSymptoms = [...SYMPTOMS, ...customSymptoms];
  const sym = allSymptoms.find(s=>s.id===symptomId);
  if (!sym) return null;
  const myEntries = entries.filter(e => e.symptomId === symptomId).sort((a,b) => (b.date+b.time).localeCompare(a.date+a.time));
  if (myEntries.length === 0) return null;
  const sysMeta = SYMPTOM_SYSTEMS.find(s=>s.id===sym.system) || { c:C.muted };

  // Trend chart: last 30 days
  const last30 = myEntries.filter(e => {
    const d = new Date(e.date);
    return Date.now() - d.getTime() < 30 * 86400000;
  });
  const data = last30.map(e => ({ date:e.date, sev:e.severity })).reverse();
  const W = 290, H = 100, padL = 24, padR = 8, padT = 8, padB = 18;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const xFor = (i) => padL + (data.length === 1 ? innerW/2 : (i / (data.length-1)) * innerW);
  const yFor = (v) => padT + innerH - ((v - 1) / 9) * innerH;
  const linePts = data.map((d,i) => `${xFor(i).toFixed(1)},${yFor(d.sev).toFixed(1)}`).join(" ");

  const avg = myEntries.reduce((s,e)=>s+e.severity,0) / myEntries.length;
  const peak = Math.max(...myEntries.map(e=>e.severity));

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:55, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"86%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div style={{ display:"flex", alignItems:"center", gap:11, flex:1, minWidth:0 }}>
            <div style={{ width:46, height:46, borderRadius:13, background:`${sysMeta.c}22`, border:`1px solid ${sysMeta.c}55`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0 }}>{sym.e}</div>
            <div>
              <div style={{ fontSize:9.5, color:sysMeta.c, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font }}>{(SYMPTOM_SYSTEMS.find(s=>s.id===sym.system)?.l) || sym.system}</div>
              <div style={{ fontSize:18, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>{sym.name}</div>
            </div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {/* Stats */}
        <div style={{ display:"flex", gap:7, marginBottom:13 }}>
          {[
            { l:"Entries", v:myEntries.length },
            { l:"Avg",     v:avg.toFixed(1) },
            { l:"Peak",    v:`${peak}/10`, c:peak>=7?"#fb7185":peak>=4?"#fbbf24":"#10b981" },
          ].map(s => (
            <div key={s.l} style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:10, padding:"9px 8px", textAlign:"center" }}>
              <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>{s.l}</div>
              <div style={{ fontSize:16, fontWeight:800, color:s.c||C.white, marginTop:3, fontFamily:C.mono, letterSpacing:"-0.02em" }}>{s.v}</div>
            </div>
          ))}
        </div>

        {/* Trend chart */}
        {data.length > 1 && (
          <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:"12px 10px 6px", marginBottom:13 }}>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:8, paddingLeft:4 }}>Trend · 30 days</div>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display:"block" }}>
              {/* Y gridlines */}
              {[1,5,10].map(v => (
                <g key={v}>
                  <line x1={padL} y1={yFor(v)} x2={W-padR} y2={yFor(v)} stroke={C.border} strokeWidth="0.5" opacity="0.5"/>
                  <text x={padL-3} y={yFor(v)+3} fontSize="8" fill={C.mutedHi} fontFamily="monospace" textAnchor="end">{v}</text>
                </g>
              ))}
              {data.length > 1 && <polyline points={linePts} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>}
              {data.map((d,i) => {
                const c = d.sev >= 7 ? "#fb7185" : d.sev >= 4 ? "#fbbf24" : "#10b981";
                return <circle key={i} cx={xFor(i)} cy={yFor(d.sev)} r="3" fill={c} stroke={C.surface} strokeWidth="1"/>;
              })}
            </svg>
          </div>
        )}

        {/* Entry history */}
        <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:9, fontFamily:C.font }}>History</div>
        <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
          {myEntries.slice(0,20).map(e => {
            const c = e.severity >= 7 ? "#fb7185" : e.severity >= 4 ? "#fbbf24" : "#10b981";
            return (
              <div key={e.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"9px 12px", background:C.card, border:`1px solid ${C.border}`, borderRadius:9 }}>
                <div>
                  <div style={{ fontSize:11.5, color:C.text, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em" }}>{new Date(e.date).toLocaleDateString("en-US",{ month:"short", day:"numeric" })} · {e.time}</div>
                  {e.notes && <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font, fontStyle:"italic", lineHeight:1.4 }}>"{e.notes}"</div>}
                </div>
                <div style={{ fontSize:14, color:c, fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.01em" }}>{e.severity}<span style={{ fontSize:10, color:C.mutedHi, fontWeight:500 }}>/10</span></div>
              </div>
            );
          })}
        </div>

        {/* Related compounds */}
        {sym.related && sym.related.length > 0 && (
          <>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", margin:"16px 0 8px", fontFamily:C.font }}>Commonly linked to</div>
            <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
              {sym.related.map(r => (
                <span key={r} style={{ fontSize:10.5, color:"var(--accent)", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", padding:"4px 9px", borderRadius:6, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{r}</span>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── INTERACTION & CONFLICT CHECKER ───────────────────────────────────────────
// Severity: high (red, blocks/strong warning), medium (amber, caution), low (info)
// match() returns true when both compounds (or one compound matching kind) are present.
const INTERACTIONS = [
  // 19-nors → prolactin
  { id:"19nor_prolactin", severity:"medium",
    match: (names) => names.some(n => /Trenbolone|Nandrolone|Deca|NPP/i.test(n)),
    title: "19-nor → prolactin elevation",
    detail: "19-nor compounds (tren, deca, NPP) raise prolactin. Bring cabergoline or P5P on hand and consider blood test ~4 weeks in.",
    counter: "Cabergoline 0.25mg twice weekly if symptomatic.",
    related: ["Trenbolone","Nandrolone","Cabergoline"],
  },
  // AAS + already low HDL
  { id:"aas_lipids", severity:"high",
    match: (names, ctx) => {
      const aas = names.some(n => /Trenbolone|Anavar|Winstrol|Anadrol|Dianabol|Superdrol|Halotestin|Test/i.test(n));
      const hdlLow = ctx?.labs?.hdl != null && ctx.labs.hdl < 40;
      return aas && hdlLow;
    },
    title: "AAS on already-low HDL",
    detail: "Your latest HDL is below the reference floor. AAS (especially orals + tren) further crash HDL. Address lipids first.",
    counter: "Add omega-3 (4g EPA+DHA), niacin (slow titrate), increase Zone 2 cardio. Recheck lipids in 6 weeks.",
    related: ["Trenbolone","Anavar","Winstrol"],
  },
  // Oral 17aa + liver
  { id:"oral_liver", severity:"high",
    match: (names) => {
      const orals = names.filter(n => /Anadrol|Dianabol|Winstrol|Halotestin|Superdrol|Turinabol|Anavar/i.test(n));
      return orals.length >= 2;
    },
    title: "Multiple 17α-alkylated orals",
    detail: "Stacking two or more orals magnifies hepatotoxicity. Liver enzymes will rise.",
    counter: "TUDCA 500mg daily + NAC 1200mg daily. Recheck ALT/AST/GGT mid-cycle. Avoid alcohol entirely.",
    related: ["TUDCA","NAC"],
  },
  // E2 control without AI awareness
  { id:"test_no_ai_awareness", severity:"low",
    match: (names) => {
      const test = names.some(n => /Testosterone|Sustanon/i.test(n));
      const hasAI = names.some(n => /Anastrozole|Aromasin|Letrozole|Exemestane/i.test(n));
      return test && !hasAI;
    },
    title: "Testosterone without AI on standby",
    detail: "Most TRT/cycle users tolerate test fine without an AI, but having one available is wise if E2 symptoms appear.",
    counter: "Have anastrozole 0.25mg or aromasin 12.5mg available. Don't dose blind — use bloods.",
    related: ["Anastrozole","Exemestane"],
  },
  // GLP-1 + insulin
  { id:"glp1_insulin", severity:"high",
    match: (names) => {
      const glp = names.some(n => /Semaglutide|Tirzepatide|Liraglutide|Retatrutide|Dulaglutide/i.test(n));
      const ins = names.some(n => /Insulin|Humalog|Humulin/i.test(n));
      return glp && ins;
    },
    title: "GLP-1 + insulin",
    detail: "GLP-1 agonists potentiate insulin's hypoglycemic effect. Severe hypoglycemia risk.",
    counter: "Reduce insulin dose. Discuss with your prescriber. Carry rescue glucose.",
    related: [],
  },
  // Tren + cardio
  { id:"tren_cardio", severity:"medium",
    match: (names) => names.some(n => /Trenbolone/i.test(n)),
    title: "Trenbolone — cardiovascular strain",
    detail: "Tren tanks cardio capacity, raises BP, and impairs endothelial function. Track BP weekly.",
    counter: "Telmisartan 40-80mg, citrulline malate, cardio. Stop tren if resting BP exceeds 140/90.",
    related: ["Telmisartan"],
  },
  // PT-141 + BP meds
  { id:"pt141_bp", severity:"medium",
    match: (names) => names.some(n => /PT-141|Bremelanotide/i.test(n)),
    title: "PT-141 — transient BP rise",
    detail: "PT-141 causes brief but real blood pressure spikes. Caution if hypertensive.",
    counter: "Start at 0.5mg test dose. Avoid stacking with other vasoactive compounds same day.",
    related: [],
  },
  // Modafinil + caffeine
  { id:"modafinil_caffeine", severity:"low",
    match: (names) => {
      const m = names.some(n => /Modafinil/i.test(n));
      // caffeine isn't tracked but warn anyway
      return m;
    },
    title: "Modafinil — stimulant stacking",
    detail: "Combining modafinil with caffeine can cause overstimulation, anxiety, and tachycardia. Pre-workout stims compound this.",
    counter: "Halve caffeine intake on modafinil days.",
    related: [],
  },
  // Cabergoline + dopamine compounds
  { id:"caber_dopa", severity:"medium",
    match: (names) => names.some(n => /Cabergoline/i.test(n)),
    title: "Cabergoline — orthostatic hypotension",
    detail: "Caber lowers BP and can cause dizziness/nausea on first doses. Take with food before bed.",
    counter: "Start at 0.125mg. Hydrate. Take at night your first 2 doses.",
    related: [],
  },
  // Finasteride + DHT-derivative (irony)
  { id:"finasteride_dhts", severity:"low",
    match: (names) => {
      const fin = names.some(n => /Finasteride|Dutasteride/i.test(n));
      const dht = names.some(n => /Anavar|Masteron|Proviron|Winstrol|Primobolan/i.test(n));
      return fin && dht;
    },
    title: "Finasteride + DHT-derived AAS",
    detail: "Finasteride only blocks 5-AR conversion of test → DHT. Direct DHT-derivatives bypass it entirely. Hair shedding may still occur.",
    counter: "Topical antiandrogens (RU58841, pyrilutamide) have stronger evidence for hair retention during DHT-derivative cycles.",
    related: [],
  },
  // Insulin + AAS (good control needed)
  { id:"insulin_aas", severity:"medium",
    match: (names) => {
      const ins = names.some(n => /Insulin|Humalog|Humulin/i.test(n));
      const aas = names.some(n => /Trenbolone|Test|Nandrolone|Anadrol|Dianabol/i.test(n));
      return ins && aas;
    },
    title: "Insulin + AAS — glucose volatility",
    detail: "AAS blunt insulin sensitivity differently per compound. Tren is the worst offender. Insulin dosing predictability suffers.",
    counter: "Test glucose more frequently (CGM ideal). Lower insulin doses on tren cycles.",
    related: [],
  },
  // SARM + hepatotoxicity
  { id:"sarm_liver", severity:"medium",
    match: (names) => {
      const sarms = names.filter(n => /RAD-140|YK-11|S23|LGD-4033/i.test(n));
      return sarms.length >= 1;
    },
    title: "Hepatotoxic SARMs in stack",
    detail: "RAD-140, YK-11, and S23 have documented hepatotoxicity. LGD-4033 less so but still measurable.",
    counter: "TUDCA 500mg daily during cycle. Liver panel mid- and post-cycle.",
    related: ["TUDCA"],
  },
  // Stim + sleep peptides on same day
  { id:"stim_sleep", severity:"low",
    match: (names) => {
      const stim = names.some(n => /Modafinil/i.test(n));
      const sleep = names.some(n => /DSIP|Apigenin/i.test(n));
      return stim && sleep;
    },
    title: "Timing: stimulant + sleep peptides",
    detail: "Modafinil's half-life is ~13h. Taking it after noon will fight your sleep peptide protocol.",
    counter: "Modafinil before 11am only. Sleep peptides 30-60 min pre-bed.",
    related: [],
  },
  // T3 + AAS (muscle preservation crucial)
  { id:"t3_aas", severity:"low",
    match: (names) => names.some(n => /T3|Liothyronine/i.test(n)),
    title: "T3 — protein turnover",
    detail: "T3 burns through muscle as readily as fat in a deficit. Always run with AAS or test base.",
    counter: "Higher protein intake. Don't run T3 in a clean PCT or natty phase.",
    related: [],
  },

  // ── DRUG ↔ SUPPLEMENT INTERACTIONS ──────────────────────────────────────────
  { id:"levo_calcium_iron", severity:"medium", category:"supplement",
    match: (names) => names.some(n => /Levothyroxine|T4|Synthroid/i.test(n)),
    title: "Levothyroxine ↔ calcium/iron",
    detail: "Calcium, iron, and magnesium supplements bind T4 in the gut and crash absorption.",
    counter: "Take T4 on an empty stomach. Separate any calcium/iron/Mg supplement by at least 4 hours.",
    timingHours: 4,
    related: [],
  },
  { id:"sjw_ssri", severity:"high", category:"supplement",
    match: (names) => {
      const sjw = names.some(n => /St\.?\s*John'?s\s*Wort|Hypericum/i.test(n));
      const ssri = names.some(n => /Sertraline|Fluoxetine|Escitalopram|Paroxetine|SSRI|MAOI/i.test(n));
      return sjw && ssri;
    },
    title: "St. John's Wort + SSRI",
    detail: "St. John's Wort is serotonergic. Combined with an SSRI/MAOI you risk serotonin syndrome (high HR, agitation, hyperthermia).",
    counter: "Do not combine. Discontinue one and wait 2 weeks before starting the other.",
    related: [],
  },
  { id:"grapefruit_statin", severity:"medium", category:"supplement",
    match: (names) => names.some(n => /Statin|Atorvastatin|Simvastatin|Lovastatin|Tadalafil|Sildenafil/i.test(n)),
    title: "Grapefruit ↔ CYP3A4 substrates",
    detail: "Grapefruit juice inhibits CYP3A4 and can dramatically increase plasma levels of statins, tadalafil, sildenafil, and many calcium-channel blockers.",
    counter: "Avoid grapefruit and grapefruit juice while on these compounds. Pomelo and Seville orange behave similarly.",
    related: [],
  },
  { id:"omega_aas_lipids", severity:"low", category:"supplement",
    match: (names) => names.some(n => /Trenbolone|Anavar|Winstrol|Anadrol|Dianabol|Superdrol/i.test(n)),
    title: "Omega-3 supports AAS lipid panels",
    detail: "AAS — particularly orals and tren — crash HDL and raise LDL. EPA/DHA blunts the damage modestly.",
    counter: "4 g combined EPA+DHA daily during cycle. Doesn't replace lifestyle/cardio, but measurable benefit on bloodwork.",
    related: ["Omega-3"],
  },
  { id:"vitk_warfarin", severity:"high", category:"supplement",
    match: (names) => names.some(n => /Warfarin|Coumadin/i.test(n)),
    title: "Vitamin K ↔ warfarin",
    detail: "Vitamin K supplements (and large amounts of leafy greens) reverse warfarin's anticoagulant effect.",
    counter: "Keep dietary vitamin K consistent week-to-week. Discuss any K supplement with your prescriber before starting.",
    related: [],
  },
  { id:"melatonin_bp", severity:"low", category:"supplement",
    match: (names) => names.some(n => /Melatonin/i.test(n)) && names.some(n => /Lisinopril|Telmisartan|Losartan|Amlodipine/i.test(n)),
    title: "Melatonin + antihypertensive",
    detail: "Melatonin can potentiate BP medications, occasionally producing morning hypotension or dizziness on standing.",
    counter: "Start melatonin at 0.3-1 mg, not 5-10 mg. Hold rails when getting up at night for the first week.",
    related: [],
  },

  // ── TIMING RECOMMENDATIONS — \"don't take X within Y hours of Z\" ─────────────
  { id:"timing_cjc_food", severity:"low", category:"timing",
    match: (names) => names.some(n => /CJC-1295|Ipamorelin|GHRP|Sermorelin|Tesamorelin/i.test(n)),
    title: "Timing: GH secretagogues and food",
    detail: "Carbohydrates and fats blunt GH pulse from secretagogues. Insulin (post-meal) directly suppresses the pulse.",
    counter: "Inject 30 min before food, or 2+ hours after a meal. Avoid carbs in the hour after dosing.",
    timingHours: 2,
    related: [],
  },
  { id:"timing_modafinil_sleep", severity:"medium", category:"timing",
    match: (names) => names.some(n => /Modafinil|Armodafinil/i.test(n)),
    title: "Timing: Modafinil cutoff",
    detail: "Modafinil's half-life is ~13 h. Dosing after noon will fight sleep onset and degrade quality.",
    counter: "Dose before 11 AM. Never within 12 h of bedtime.",
    timingHours: 12,
    related: [],
  },
  { id:"timing_thyroid_coffee", severity:"medium", category:"timing",
    match: (names) => names.some(n => /Levothyroxine|T4|Synthroid|T3|Liothyronine/i.test(n)),
    title: "Timing: thyroid hormone & coffee",
    detail: "Coffee reduces T4 absorption by up to 30% if taken too close to dosing.",
    counter: "Take thyroid hormone on waking. Wait 60 min before coffee or food.",
    timingHours: 1,
    related: [],
  },
  { id:"timing_19nor_caber", severity:"low", category:"timing",
    match: (names) => {
      const nor = names.some(n => /Trenbolone|Nandrolone|Deca|NPP/i.test(n));
      const cab = names.some(n => /Cabergoline/i.test(n));
      return nor && cab;
    },
    title: "Timing: cabergoline dosing",
    detail: "Caber is most tolerable at night with food because of its hypotensive and nausea profile.",
    counter: "Take cabergoline before bed, with a small snack. Don't dose pre-workout.",
    related: [],
  },
  { id:"timing_dsip_evening", severity:"low", category:"timing",
    match: (names) => names.some(n => /DSIP|Apigenin|Glycine/i.test(n)),
    title: "Timing: sleep peptides",
    detail: "DSIP and similar sleep peptides act on the descending leg of cortisol — early evening dosing fights anxiety, late dosing fights insomnia.",
    counter: "DSIP 30-60 min pre-bed. Don't co-dose with daytime stimulants.",
    timingHours: 1,
    related: [],
  },
  { id:"timing_pt141_sex", severity:"low", category:"timing",
    match: (names) => names.some(n => /PT-141|Bremelanotide/i.test(n)),
    title: "Timing: PT-141 onset",
    detail: "PT-141 takes 2-4 hours to peak; nasal forms slightly faster.",
    counter: "Dose 2-4 h ahead of expected need. Avoid stacking same-day with other vasoactive compounds.",
    timingHours: 4,
    related: [],
  },
];

// Compute interactions for a given list of compound names + optional context
const checkInteractions = (compoundNames, context) => {
  return INTERACTIONS.filter(i => i.match(compoundNames, context));
};

// Find counter-compound recommendations (subset of INTERACTIONS that suggest something useful)
const recommendCounters = (compoundNames) => {
  const recs = [];
  if (compoundNames.some(n => /Trenbolone|Nandrolone|Deca|NPP/i.test(n))) {
    recs.push({ compound:"Cabergoline", reason:"Prolactin control on 19-nor cycles" });
  }
  if (compoundNames.some(n => /Anadrol|Dianabol|Winstrol|Halotestin|Superdrol/i.test(n))) {
    recs.push({ compound:"TUDCA", reason:"Liver protection during oral 17aa use" });
    recs.push({ compound:"NAC",   reason:"Glutathione precursor for liver/oxidative stress" });
  }
  if (compoundNames.some(n => /Testosterone|Sustanon/i.test(n)) && !compoundNames.some(n => /HCG/i.test(n))) {
    recs.push({ compound:"HCG", reason:"Maintain testicular size and fertility on TRT" });
  }
  if (compoundNames.some(n => /Trenbolone/i.test(n))) {
    recs.push({ compound:"Telmisartan", reason:"BP and metabolic support during tren" });
  }
  if (compoundNames.some(n => /HGH \(Somatropin\)|MK-677|Ipamorelin/i.test(n))) {
    recs.push({ compound:"Metformin", reason:"Insulin sensitivity counter on GH-elevating compounds" });
  }
  return recs;
};

const sevColor = (s) => s === "high" ? "#fb7185" : s === "medium" ? "#fbbf24" : C.cyan;
const sevLabel = (s) => s === "high" ? "Caution" : s === "medium" ? "Watch" : "Note";
const sevDim = (s) => s === "high" ? "rgba(251,113,133,0.12)" : s === "medium" ? "rgba(251,191,36,0.12)" : "rgba(34,211,238,0.12)";
const sevLine = (s) => s === "high" ? "rgba(251,113,133,0.32)" : s === "medium" ? "rgba(251,191,36,0.32)" : "rgba(34,211,238,0.32)";

// Standalone screen — browse interaction database
function InteractionsScreen({ protocols, labs }) {
  const [search,   setSearch]   = useState("");
  const [filter,   setFilter]   = useState("all"); // all | high | medium | low | mine

  // "mine" — interactions relevant to the user's current protocols
  const myCompounds = [...new Set(protocols.flatMap(p => p.items.map(i => i.compound)))];
  const labsLatest = (() => {
    const dates = Object.keys(labs || {}).sort();
    return dates.length ? labs[dates[dates.length - 1]] : {};
  })();
  const myInteractions = checkInteractions(myCompounds, { labs:labsLatest });

  const counters = recommendCounters(myCompounds);

  const browse = INTERACTIONS.filter(i => {
    let match = true;
    if (filter === "mine") match = myInteractions.includes(i);
    else if (filter === "supplement") match = i.category === "supplement";
    else if (filter === "timing") match = i.category === "timing";
    else if (filter !== "all") match = i.severity === filter;
    const q = search.toLowerCase();
    const matchQ = !search || i.title.toLowerCase().includes(q) || i.detail.toLowerCase().includes(q);
    return match && matchQ;
  });

  const supplementCount = INTERACTIONS.filter(i => i.category === "supplement").length;
  const timingCount     = INTERACTIONS.filter(i => i.category === "timing").length;

  const FILTERS = [
    { id:"all",        l:"All"     },
    { id:"mine",       l:`My Stack · ${myInteractions.length}` },
    { id:"high",       l:"Caution" },
    { id:"medium",     l:"Watch"   },
    { id:"low",        l:"Note"    },
    { id:"supplement", l:`Supps · ${supplementCount}` },
    { id:"timing",     l:`Timing · ${timingCount}` },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Safety</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Interactions</div>
      </div>

      {/* My stack summary */}
      <div style={{
        background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
        border:`1px solid ${myInteractions.some(i=>i.severity==="high") ? "rgba(251,113,133,0.32)" : C.border}`,
        borderRadius:16, padding:"15px 16px",
        position:"relative", overflow:"hidden",
      }}>
        <div style={{ position:"absolute", top:-30, right:-30, width:130, height:130, background:`radial-gradient(circle, ${myInteractions.some(i=>i.severity==="high")?"rgba(251,113,133,0.18)":"var(--accent-glow)"} 0%, transparent 70%)`, pointerEvents:"none" }}/>
        <div style={{ position:"relative", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>Your Active Stacks</div>
            <div style={{ fontSize:18, fontWeight:800, color:C.white, fontFamily:C.font, marginTop:3, letterSpacing:"-0.025em" }}>{myCompounds.length} compounds across {protocols.length} protocol{protocols.length!==1?"s":""}</div>
            <div style={{ fontSize:11, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{myInteractions.length} interaction{myInteractions.length!==1?"s":""} flagged</div>
          </div>
          <div style={{ display:"flex", gap:10 }}>
            {["high","medium","low"].map(s => {
              const n = myInteractions.filter(i=>i.severity===s).length;
              if (n === 0) return null;
              return (
                <div key={s} style={{ textAlign:"center" }}>
                  <div style={{ fontSize:18, color:sevColor(s), fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.02em" }}>{n}</div>
                  <div style={{ fontSize:8.5, color:sevColor(s), fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", marginTop:1 }}>{sevLabel(s)}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Counter recommendations */}
      {counters.length > 0 && (
        <div style={{ background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`, border:`1px solid var(--accent-line)`, borderRadius:14, padding:"13px 14px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
            <div style={{ width:24, height:24, borderRadius:7, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center" }}>
              <Ic n="spark" s={12} col="var(--accent)" sw={2.2}/>
            </div>
            <span style={{ fontSize:11, color:"var(--accent)", fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Recommended Counters</span>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            {counters.map((r,i) => (
              <div key={i} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"9px 11px" }}>
                <div style={{ fontSize:12, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{r.compound}</div>
                <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font, lineHeight:1.4 }}>{r.reason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search + filters */}
      <div style={{ position:"relative" }}>
        <div style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }}>
          <Ic n="search" s={14} col={C.mutedHi}/>
        </div>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search interactions…"
          style={{ width:"100%", background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 12px 11px 36px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 }}/>
      </div>
      <div style={{ display:"flex", gap:5, overflowX:"auto", paddingBottom:4, margin:"0 -18px", padding:"0 18px 4px" }}>
        {FILTERS.map(f => {
          const active = filter === f.id;
          const c = f.id === "high" ? "#fb7185" : f.id === "medium" ? "#fbbf24" : f.id === "low" ? C.cyan : "var(--accent)";
          return (
            <button key={f.id} onClick={()=>setFilter(f.id)} style={{
              flexShrink:0,
              background: active ? `linear-gradient(135deg, ${c}, ${c}cc)` : C.card,
              color: active ? "#000" : C.text,
              border:`1px solid ${active ? "transparent" : C.border}`,
              borderRadius:9, padding:"7px 11px", cursor:"pointer",
              fontSize:11, fontWeight:700, letterSpacing:"-0.01em", fontFamily:C.font,
              boxShadow: active ? `0 0 10px ${c}66` : "none",
            }}>{f.l}</button>
          );
        })}
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
        {browse.map((i, idx) => {
          const inMine = myInteractions.includes(i);
          return (
            <div key={i.id} style={{
              background:C.card, border:`1px solid ${inMine ? sevLine(i.severity) : C.border}`, borderRadius:12,
              padding:"12px 13px", position:"relative", overflow:"hidden",
              animation:`pageEnter 320ms var(--ease-out-expo) ${Math.min(idx,8)*30}ms backwards`,
            }}>
              <div style={{ position:"absolute", left:0, top:12, bottom:12, width:3, background:sevColor(i.severity), borderRadius:"0 2px 2px 0", opacity:0.85 }}/>
              <div style={{ paddingLeft:7 }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:10, marginBottom:6 }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{i.title}</div>
                  </div>
                  <div style={{ display:"flex", gap:4, flexShrink:0, flexWrap:"wrap", justifyContent:"flex-end" }}>
                    {i.category === "supplement" && (
                      <span style={{ background:"rgba(132,204,22,0.12)", color:"#84cc16", border:"1px solid rgba(132,204,22,0.3)", fontSize:8.5, fontWeight:700, padding:"2.5px 6px", borderRadius:4, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>Supp</span>
                    )}
                    {i.category === "timing" && (
                      <span style={{ background:"rgba(167,139,250,0.12)", color:"#a78bfa", border:"1px solid rgba(167,139,250,0.3)", fontSize:8.5, fontWeight:700, padding:"2.5px 6px", borderRadius:4, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>Timing</span>
                    )}
                    {i.timingHours != null && (
                      <span style={{ background:C.surface, color:C.cyan, border:`1px solid ${C.border}`, fontSize:8.5, fontWeight:700, padding:"2.5px 6px", borderRadius:4, letterSpacing:"0.04em", fontFamily:C.mono, display:"inline-flex", alignItems:"center", gap:3 }}>
                        <Ic n="clock" s={9} col={C.cyan} sw={2}/>
                        {i.timingHours}h
                      </span>
                    )}
                    <span style={{
                      background:sevDim(i.severity), color:sevColor(i.severity), border:`1px solid ${sevLine(i.severity)}`,
                      fontSize:9, fontWeight:700, padding:"3px 7px", borderRadius:5, letterSpacing:"0.05em", textTransform:"uppercase",
                      fontFamily:C.font,
                    }}>{sevLabel(i.severity)}{inMine?" · In":""}</span>
                  </div>
                </div>
                <div style={{ fontSize:11.5, color:C.text, lineHeight:1.5, fontFamily:C.font, opacity:0.88, marginBottom:6, letterSpacing:"-0.005em" }}>{i.detail}</div>
                <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 10px" }}>
                  <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:3 }}>Counter</div>
                  <div style={{ fontSize:11.5, color:C.text, lineHeight:1.45, fontFamily:C.font }}>{i.counter}</div>
                </div>
              </div>
            </div>
          );
        })}
        {browse.length === 0 && (
          <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"24px 16px", textAlign:"center", fontSize:12, color:C.muted, fontFamily:C.font }}>
            No interactions match those filters.
          </div>
        )}
      </div>
    </div>
  );
}

// Inline warning component — shows interactions for a given compound list
function InteractionWarning({ compoundNames, labsLatest, onClose, onProceed, addedCompound }) {
  const interactions = checkInteractions(compoundNames, { labs:labsLatest });
  const counters = recommendCounters(compoundNames);

  if (interactions.length === 0 && counters.length === 0) return null;

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:60, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 24px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"86%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 14px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <div style={{ width:38, height:38, borderRadius:11, background:`linear-gradient(135deg, rgba(251,191,36,0.2), rgba(251,113,133,0.2))`, border:`1px solid rgba(251,191,36,0.4)`, display:"flex", alignItems:"center", justifyContent:"center" }}>
              <Ic n="warn" s={18} col="#fbbf24"/>
            </div>
            <div>
              <div style={{ fontSize:18, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>{interactions.length} flag{interactions.length!==1?"s":""} found</div>
              {addedCompound && <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Adding <span style={{ color:C.white, fontWeight:700 }}>{addedCompound}</span> to stack</div>}
            </div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        <div style={{ display:"flex", flexDirection:"column", gap:7, marginBottom:14 }}>
          {interactions.map(i => (
            <div key={i.id} style={{
              background:C.card, border:`1px solid ${sevLine(i.severity)}`, borderRadius:12,
              padding:"12px 13px", position:"relative", overflow:"hidden",
            }}>
              <div style={{ position:"absolute", left:0, top:12, bottom:12, width:3, background:sevColor(i.severity), borderRadius:"0 2px 2px 0", opacity:0.85 }}/>
              <div style={{ paddingLeft:7 }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:10, marginBottom:6 }}>
                  <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{i.title}</div>
                  <div style={{ display:"flex", gap:5, flexShrink:0, flexWrap:"wrap", justifyContent:"flex-end" }}>
                    {i.category === "supplement" && (
                      <span style={{ background:"rgba(132,204,22,0.12)", color:"#84cc16", border:"1px solid rgba(132,204,22,0.3)", fontSize:8.5, fontWeight:700, padding:"2.5px 6px", borderRadius:4, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>Supp</span>
                    )}
                    {i.category === "timing" && (
                      <span style={{ background:"rgba(167,139,250,0.12)", color:"#a78bfa", border:"1px solid rgba(167,139,250,0.3)", fontSize:8.5, fontWeight:700, padding:"2.5px 6px", borderRadius:4, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>Timing</span>
                    )}
                    {i.timingHours != null && (
                      <span style={{ background:C.surface, color:C.cyan, border:`1px solid ${C.border}`, fontSize:8.5, fontWeight:700, padding:"2.5px 6px", borderRadius:4, letterSpacing:"0.04em", fontFamily:C.mono, display:"inline-flex", alignItems:"center", gap:3 }}>
                        <Ic n="clock" s={9} col={C.cyan} sw={2}/>
                        {i.timingHours}h gap
                      </span>
                    )}
                    <span style={{
                      background:sevDim(i.severity), color:sevColor(i.severity), border:`1px solid ${sevLine(i.severity)}`,
                      fontSize:9, fontWeight:700, padding:"3px 7px", borderRadius:5, letterSpacing:"0.05em", textTransform:"uppercase",
                      fontFamily:C.font,
                    }}>{sevLabel(i.severity)}</span>
                  </div>
                </div>
                <div style={{ fontSize:11.5, color:C.text, lineHeight:1.5, fontFamily:C.font, opacity:0.88, marginBottom:6, letterSpacing:"-0.005em" }}>{i.detail}</div>
                <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 10px" }}>
                  <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:3 }}>Counter</div>
                  <div style={{ fontSize:11.5, color:C.text, lineHeight:1.45, fontFamily:C.font }}>{i.counter}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {counters.length > 0 && (
          <>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:8 }}>Suggested additions</div>
            <div style={{ display:"flex", flexDirection:"column", gap:6, marginBottom:14 }}>
              {counters.map((r,i) => (
                <div key={i} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:10, padding:"9px 11px" }}>
                  <div style={{ fontSize:11.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{r.compound}</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{r.reason}</div>
                </div>
              ))}
            </div>
          </>
        )}

        <div style={{ display:"flex", gap:8 }}>
          <button onClick={onClose} style={{
            flex:1, background:C.card, border:`1px solid ${C.border}`, color:C.text,
            padding:"12px", borderRadius:11, cursor:"pointer",
            fontSize:13, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
          }}>Review</button>
          {onProceed && <button onClick={onProceed} style={{
            flex:1, background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
            color:"#000", border:"none", padding:"12px", borderRadius:11, cursor:"pointer",
            fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
            boxShadow:"0 0 14px var(--accent-glow)",
          }}>Proceed anyway</button>}
        </div>
      </div>
    </div>
  );
}

// ─── PHARMACOKINETICS ─────────────────────────────────────────────────────────
// Parse a half-life string like "~4h", "~30min", "~8d", "~7d", "~13h" → hours
const parseHalfLife = (str) => {
  if (!str) return null;
  const m = str.match(/(\d+(?:\.\d+)?)\s*(min|h|d|wk)/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === "min") return n / 60;
  if (unit === "h")   return n;
  if (unit === "d")   return n * 24;
  if (unit === "wk")  return n * 24 * 7;
  return null;
};

// Parse dose amount (e.g. "250mcg", "100mg", "2mg") → mg
const parseDoseToMg = (amount, unit) => {
  const n = parseFloat(amount);
  if (isNaN(n)) return null;
  const u = (unit || "mg").toLowerCase();
  if (u === "mcg") return n / 1000;
  if (u === "mg")  return n;
  if (u === "g")   return n * 1000;
  if (u === "iu")  return n * 0.001; // rough — depends on compound; placeholder for visualization
  return n;
};

// Frequency parser → doses-per-day
const FREQ_TO_PER_DAY = {
  "Daily": 1, "AM daily": 1, "PM daily": 1, "1x daily": 1,
  "2x daily": 2, "3x daily": 3, "4x daily": 4,
  "Every other day": 0.5, "EOD": 0.5,
  "2x weekly": 2/7, "3x weekly": 3/7,
  "Weekly": 1/7, "Bi-weekly": 1/14, "Monthly": 1/30,
  "As needed": 0,
};

// Build synthetic dose events for chart from user's logged doses + active protocols
const buildDoseSchedule = (loggedDoses, protocols, daysBack = 7, daysForward = 7) => {
  const now = new Date();
  const events = [];
  // Real logged doses
  loggedDoses.forEach(d => {
    if (!d.peptide || !d.amount) return;
    const dt = new Date(`${d.date || now.toISOString().split("T")[0]}T${d.time || "08:00"}:00`);
    const ageHours = (now - dt) / 3600000;
    if (ageHours > daysBack * 24 || ageHours < -daysForward * 24) return;
    const cmp = LIBRARY.find(c => c.name === d.peptide);
    const halfLife = parseHalfLife(cmp?.hl);
    const doseMg = parseDoseToMg(d.amount, d.unit);
    if (!halfLife || !doseMg) return;
    events.push({
      compound: d.peptide,
      timeOffset: -ageHours,
      doseMg,
      halfLife,
      logged: true,
    });
  });
  // Protocol-projected doses (fill in past + future based on frequency)
  protocols.forEach(p => {
    p.items.forEach(item => {
      const cmp = LIBRARY.find(c => c.name === item.compound);
      const halfLife = parseHalfLife(cmp?.hl);
      if (!halfLife) return;
      // parse first numeric value out of dose string
      const m = item.dose.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU)/i);
      if (!m) return;
      const doseMg = parseDoseToMg(m[1], m[2]);
      const perDay = FREQ_TO_PER_DAY[item.freq] || 1;
      if (perDay === 0 || !doseMg) return;
      // Generate dose events from -daysBack to +daysForward at intervals of 24/perDay hours
      const intervalH = 24 / perDay;
      for (let h = -daysBack * 24; h <= daysForward * 24; h += intervalH) {
        // Skip events that overlap with a real logged dose for the same compound on the same day
        const sameDayLogged = events.some(e =>
          e.compound === item.compound && e.logged &&
          Math.abs(e.timeOffset - h) < 12
        );
        if (sameDayLogged) continue;
        events.push({
          compound: item.compound,
          timeOffset: h,
          doseMg,
          halfLife,
          logged: false,
        });
      }
    });
  });
  return events;
};

// Compute concentration at offset t (hours from now) given dose events
const concentrationAt = (events, t, weightKg = 80) => {
  let total = 0;
  const byCompound = {};
  events.forEach(e => {
    const elapsed = t - e.timeOffset;
    if (elapsed < 0) return; // dose hasn't happened yet at time t
    // First-order decay: C = C0 * exp(-ln2 * t / halfLife)
    const k = Math.LN2 / e.halfLife;
    // Volume of distribution scaling — simple per-kg model
    const c = (e.doseMg / weightKg) * Math.exp(-k * elapsed);
    total += c;
    byCompound[e.compound] = (byCompound[e.compound] || 0) + c;
  });
  return { total, byCompound };
};

function PharmacokineticsScreen({ doses, protocols }) {
  const [weight, setWeight] = useState(82);
  const [showHealth, setShowHealth] = useState(false);
  const [windowDays, setWindowDays] = useState(7);
  const [activeCompound, setActiveCompound] = useState(null);

  const events = buildDoseSchedule(doses, protocols, windowDays, windowDays);
  const compounds = [...new Set(events.map(e => e.compound))];

  // Sample 80 points across the window
  const SAMPLES = 80;
  const totalHours = windowDays * 24 * 2;
  const stepH = totalHours / SAMPLES;
  const samples = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = -windowDays * 24 + i * stepH;
    const { total, byCompound } = concentrationAt(events, t, weight);
    samples.push({ t, total, byCompound });
  }

  // Find max concentration for scaling
  const maxC = Math.max(0.001, ...samples.map(s => s.total));

  // Chart geometry
  const W = 320, H = 180, padL = 14, padR = 10, padT = 14, padB = 22;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const xFor = (t) => padL + ((t + windowDays * 24) / totalHours) * innerW;
  const yFor = (c) => padT + innerH - (c / maxC) * innerH;
  const nowX = xFor(0);

  // Compound color palette (deterministic)
  const COMPOUND_COLORS = ["#10b981", "#a78bfa", "#22d3ee", "#fbbf24", "#fb7185", "#f97316", "#84cc16", "#3b82f6"];
  const colorFor = (i) => COMPOUND_COLORS[i % COMPOUND_COLORS.length];

  // Per-compound peak in window
  const compoundPeaks = compounds.map(c => {
    let peak = 0, peakT = 0;
    samples.forEach(s => {
      const v = s.byCompound[c] || 0;
      if (v > peak) { peak = v; peakT = s.t; }
    });
    return { compound:c, peak, peakT };
  });

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Pharmacokinetics</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Serum Levels</div>
      </div>

      {/* Apple Health weight chip */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"10px 13px", display:"flex", alignItems:"center", gap:10 }}>
        <div style={{ width:30, height:30, borderRadius:8, background:`linear-gradient(135deg, rgba(251,113,133,0.18), rgba(251,113,133,0.05))`, border:"1px solid rgba(251,113,133,0.32)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
          <Ic n="heart" s={14} col="#fb7185"/>
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:11.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>Weight · {weight} kg</div>
          <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.font, marginTop:1 }}>{showHealth ? "Synced from Apple Health" : "Manual entry · tap to sync"}</div>
        </div>
        <button onClick={()=>{ setShowHealth(true); setWeight(82); }} style={{
          background: showHealth ? "rgba(251,113,133,0.12)" : C.surface,
          color: showHealth ? "#fb7185" : C.text,
          border:`1px solid ${showHealth ? "rgba(251,113,133,0.32)" : C.border}`,
          borderRadius:8, padding:"6px 10px", cursor:"pointer",
          fontSize:10.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
        }}>{showHealth ? "Synced" : "Sync"}</button>
      </div>

      {events.length === 0 ? (
        <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"22px 16px 26px", textAlign:"center" }}>
          <div style={{ display:"flex", justifyContent:"center", marginBottom:10 }}><Mascot pose="empty" size={84}/></div>
          <div style={{ fontSize:13, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>No dose data</div>
          <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>
            Log a dose or activate a protocol to see<br/>your serum concentration curves.
          </div>
        </div>
      ) : (
        <>
          {/* Chart */}
          <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px 10px 6px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10, paddingLeft:4 }}>
              <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font }}>
                Concentration · {windowDays * 2}d window
              </span>
              <div style={{ display:"flex", gap:4 }}>
                {[3, 7, 14].map(d => (
                  <button key={d} onClick={()=>setWindowDays(d)} style={{
                    background: windowDays===d ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.surface,
                    color: windowDays===d ? "#000" : C.mutedHi,
                    border:`1px solid ${windowDays===d ? "transparent" : C.border}`,
                    borderRadius:7, padding:"4px 8px", cursor:"pointer",
                    fontSize:10, fontWeight:700, fontFamily:C.mono, letterSpacing:"-0.005em",
                    boxShadow: windowDays===d ? "0 0 8px var(--accent-glow)" : "none",
                  }}>{d}d</button>
                ))}
              </div>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display:"block" }}>
              {/* Y gridlines */}
              {[0.25, 0.5, 0.75, 1].map(p => (
                <line key={p} x1={padL} y1={padT + innerH * (1-p)} x2={W-padR} y2={padT + innerH * (1-p)} stroke={C.border} strokeWidth="0.5" opacity="0.4"/>
              ))}
              {/* X axis baseline */}
              <line x1={padL} y1={padT+innerH} x2={W-padR} y2={padT+innerH} stroke={C.border} strokeWidth="0.7"/>
              {/* "Now" line */}
              <line x1={nowX} y1={padT} x2={nowX} y2={padT+innerH} stroke="var(--accent)" strokeWidth="1" strokeDasharray="3,3" opacity="0.7"/>
              <text x={nowX} y={padT-4} fontSize="8" fill="var(--accent)" fontFamily="monospace" textAnchor="middle" fontWeight="700">NOW</text>
              {/* Day markers */}
              {[-windowDays, -Math.floor(windowDays/2), 0, Math.ceil(windowDays/2), windowDays].map((d, i) => {
                if (d === 0) return null;
                const x = xFor(d * 24);
                return (
                  <g key={i}>
                    <line x1={x} y1={padT+innerH} x2={x} y2={padT+innerH+3} stroke={C.mutedHi} strokeWidth="0.5"/>
                    <text x={x} y={H-6} fontSize="8" fill={C.mutedHi} fontFamily="monospace" textAnchor="middle">{d > 0 ? `+${d}d` : `${d}d`}</text>
                  </g>
                );
              })}
              {/* Per-compound curves */}
              {compounds.map((c, ci) => {
                const col = colorFor(ci);
                const isFocused = activeCompound === null || activeCompound === c;
                const points = samples.map(s => {
                  const y = yFor(s.byCompound[c] || 0);
                  return `${xFor(s.t).toFixed(1)},${y.toFixed(1)}`;
                }).join(" ");
                return (
                  <g key={c} opacity={isFocused ? 1 : 0.18}>
                    {/* Past portion (solid) */}
                    <polyline points={points} fill="none" stroke={col} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  </g>
                );
              })}
              {/* Total faint shade */}
              {activeCompound === null && (
                <polyline
                  points={samples.map(s => `${xFor(s.t).toFixed(1)},${yFor(s.total).toFixed(1)}`).join(" ")}
                  fill="none" stroke={C.white} strokeWidth="0.7" strokeDasharray="2,3" opacity="0.35"
                />
              )}
              {/* Future shading */}
              <rect x={nowX} y={padT} width={W-padR-nowX} height={innerH} fill="rgba(0,0,0,0)" stroke="none"/>
              <pattern id="future-stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke={C.muted} strokeWidth="0.5" opacity="0.15"/>
              </pattern>
              <rect x={nowX} y={padT} width={W-padR-nowX} height={innerH} fill="url(#future-stripes)"/>
            </svg>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", paddingLeft:4, paddingRight:4, marginTop:4 }}>
              <span style={{ fontSize:9, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>past</span>
              <span style={{ fontSize:9, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>projected</span>
            </div>
          </div>

          {/* Compound legend / focus controls */}
          <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font, marginTop:2 }}>
            Active compounds · {compounds.length}
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
            {compoundPeaks.map((cp, ci) => {
              const cmp = LIBRARY.find(c => c.name === cp.compound);
              const col = colorFor(ci);
              const isActive = activeCompound === cp.compound;
              const peakOffsetH = cp.peakT;
              const peakLabel = peakOffsetH < 0
                ? `peaked ${Math.round(-peakOffsetH)}h ago`
                : peakOffsetH < 1
                  ? `peaks now`
                  : `peaks in ${Math.round(peakOffsetH)}h`;
              return (
                <div key={cp.compound} onClick={()=>setActiveCompound(isActive?null:cp.compound)} style={{
                  background: isActive ? `linear-gradient(135deg, ${C.card}, ${C.cardHi})` : C.card,
                  border:`1px solid ${isActive ? col+"66" : C.border}`,
                  borderRadius:12, padding:"11px 13px", cursor:"pointer",
                  position:"relative", overflow:"hidden",
                  boxShadow: isActive ? `0 0 12px ${col}40` : "none",
                  transition:"border-color 200ms var(--ease-soft), box-shadow 200ms var(--ease-soft)",
                  animation:`pageEnter 320ms var(--ease-out-expo) ${ci*30}ms backwards`,
                }}>
                  <div style={{ position:"absolute", left:0, top:11, bottom:11, width:3, background:col, borderRadius:"0 2px 2px 0", boxShadow:`0 0 6px ${col}88` }}/>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", paddingLeft:7, gap:8 }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{cp.compound}</div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.mono, fontWeight:500 }}>
                        t½ {cmp?.hl || "?"} · {peakLabel}
                      </div>
                    </div>
                    <div style={{ textAlign:"right" }}>
                      <div style={{ fontSize:13, color:col, fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.01em" }}>
                        {cp.peak.toFixed(cp.peak >= 1 ? 1 : 3)}
                      </div>
                      <div style={{ fontSize:8, color:C.mutedHi, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", marginTop:1 }}>peak μg/kg</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Methodology footnote */}
          <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px", display:"flex", gap:8, alignItems:"flex-start" }}>
            <Ic n="warn" s={12} col={C.amber}/>
            <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.font, lineHeight:1.45 }}>
              First-order single-compartment model with linear weight scaling. For visualization only — not clinical guidance. IU-based compounds use approximate mass conversion.
            </span>
          </div>
        </>
      )}
    </div>
  );
}

// ─── NUTRITION & MACRO TRACKING ───────────────────────────────────────────────
const FOOD_DB = [
  // ── PROTEINS — meats, fish, eggs, dairy, plant ─────────────────────────────
  { id:"f1",   name:"Chicken Breast (cooked)",     brand:"Generic",       serv:"100g",  cal:165, p:31,  c:0,    f:3.6,  fib:0,   cat:"protein" },
  { id:"f2",   name:"Ground Beef 90/10",           brand:"Generic",       serv:"100g",  cal:217, p:26,  c:0,    f:11,   fib:0,   cat:"protein" },
  { id:"f3",   name:"Sirloin Steak",               brand:"Generic",       serv:"100g",  cal:206, p:30,  c:0,    f:9,    fib:0,   cat:"protein" },
  { id:"f4",   name:"Salmon (Atlantic)",           brand:"Generic",       serv:"100g",  cal:208, p:20,  c:0,    f:13,   fib:0,   cat:"protein" },
  { id:"f5",   name:"Tuna (canned, water)",        brand:"Bumble Bee",    serv:"1 can", cal:108, p:25,  c:0,    f:1,    fib:0,   cat:"protein" },
  { id:"f6",   name:"Whole Eggs",                  brand:"Generic",       serv:"1 lg",  cal:72,  p:6,   c:0.4,  f:5,    fib:0,   cat:"protein" },
  { id:"f7",   name:"Egg Whites",                  brand:"Generic",       serv:"100g",  cal:52,  p:11,  c:0.7,  f:0.2,  fib:0,   cat:"protein" },
  { id:"f8",   name:"Greek Yogurt (0% plain)",     brand:"Fage",          serv:"170g",  cal:100, p:18,  c:6,    f:0,    fib:0,   cat:"protein" },
  { id:"f9",   name:"Cottage Cheese (1%)",         brand:"Generic",       serv:"100g",  cal:72,  p:12,  c:2.7,  f:1,    fib:0,   cat:"protein" },
  { id:"f10",  name:"Whey Protein Isolate",        brand:"Optimum",       serv:"30g",   cal:120, p:25,  c:3,    f:1,    fib:0,   cat:"protein" },
  { id:"f11",  name:"Tofu (firm)",                 brand:"Generic",       serv:"100g",  cal:144, p:17,  c:3,    f:9,    fib:2,   cat:"protein" },
  { id:"f12",  name:"Pork Tenderloin",             brand:"Generic",       serv:"100g",  cal:143, p:26,  c:0,    f:3.5,  fib:0,   cat:"protein" },
  { id:"f13",  name:"Turkey Breast (deli)",        brand:"Boar's Head",   serv:"56g",   cal:60,  p:11,  c:1,    f:1,    fib:0,   cat:"protein" },
  { id:"f14",  name:"Ground Turkey 93/7",          brand:"Generic",       serv:"100g",  cal:170, p:23,  c:0,    f:8,    fib:0,   cat:"protein" },
  { id:"f15",  name:"Chicken Thigh (skinless)",    brand:"Generic",       serv:"100g",  cal:209, p:26,  c:0,    f:11,   fib:0,   cat:"protein" },
  { id:"f16",  name:"Ribeye Steak",                brand:"Generic",       serv:"100g",  cal:271, p:25,  c:0,    f:19,   fib:0,   cat:"protein" },
  { id:"f17",  name:"Filet Mignon",                brand:"Generic",       serv:"100g",  cal:216, p:25,  c:0,    f:12,   fib:0,   cat:"protein" },
  { id:"f18",  name:"Cod Fillet",                  brand:"Generic",       serv:"100g",  cal:82,  p:18,  c:0,    f:0.7,  fib:0,   cat:"protein" },
  { id:"f19",  name:"Tilapia",                     brand:"Generic",       serv:"100g",  cal:128, p:26,  c:0,    f:2.7,  fib:0,   cat:"protein" },
  { id:"f100", name:"Shrimp (cooked)",             brand:"Generic",       serv:"100g",  cal:99,  p:24,  c:0.2,  f:0.3,  fib:0,   cat:"protein" },
  { id:"f101", name:"Lobster (steamed)",           brand:"Generic",       serv:"100g",  cal:89,  p:19,  c:0,    f:0.9,  fib:0,   cat:"protein" },
  { id:"f102", name:"Bacon (cooked)",              brand:"Generic",       serv:"2 sli", cal:86,  p:6,   c:0.2,  f:7,    fib:0,   cat:"protein" },
  { id:"f103", name:"Canadian Bacon",              brand:"Generic",       serv:"2 sli", cal:60,  p:11,  c:1,    f:1.5,  fib:0,   cat:"protein" },
  { id:"f104", name:"Ham (deli)",                  brand:"Boar's Head",   serv:"56g",   cal:60,  p:10,  c:1,    f:1.5,  fib:0,   cat:"protein" },
  { id:"f105", name:"Roast Beef (deli)",           brand:"Boar's Head",   serv:"56g",   cal:80,  p:14,  c:0,    f:2,    fib:0,   cat:"protein" },
  { id:"f106", name:"Pepperoni",                   brand:"Hormel",        serv:"15g",   cal:70,  p:3,   c:0,    f:6,    fib:0,   cat:"protein" },
  { id:"f107", name:"Sausage (Italian)",           brand:"Generic",       serv:"1 link",cal:230, p:13,  c:1,    f:19,   fib:0,   cat:"protein" },
  { id:"f108", name:"Hot Dog (beef)",              brand:"Nathan's",      serv:"1",     cal:170, p:7,   c:1,    f:15,   fib:0,   cat:"protein" },
  { id:"f109", name:"Lamb Chops",                  brand:"Generic",       serv:"100g",  cal:294, p:25,  c:0,    f:21,   fib:0,   cat:"protein" },
  { id:"f110", name:"Bison",                       brand:"Generic",       serv:"100g",  cal:146, p:28,  c:0,    f:3,    fib:0,   cat:"protein" },
  { id:"f111", name:"Venison",                     brand:"Generic",       serv:"100g",  cal:158, p:30,  c:0,    f:3,    fib:0,   cat:"protein" },
  { id:"f112", name:"Duck (roasted)",              brand:"Generic",       serv:"100g",  cal:337, p:19,  c:0,    f:28,   fib:0,   cat:"protein" },
  { id:"f113", name:"Sardines (in oil)",           brand:"Wild Planet",   serv:"1 can", cal:191, p:23,  c:0,    f:11,   fib:0,   cat:"protein" },
  { id:"f114", name:"Mackerel",                    brand:"Generic",       serv:"100g",  cal:205, p:19,  c:0,    f:14,   fib:0,   cat:"protein" },
  { id:"f115", name:"Halibut",                     brand:"Generic",       serv:"100g",  cal:111, p:23,  c:0,    f:1.6,  fib:0,   cat:"protein" },
  { id:"f116", name:"Sea Bass",                    brand:"Generic",       serv:"100g",  cal:124, p:24,  c:0,    f:2.6,  fib:0,   cat:"protein" },
  { id:"f117", name:"Mahi-Mahi",                   brand:"Generic",       serv:"100g",  cal:109, p:24,  c:0,    f:1,    fib:0,   cat:"protein" },
  { id:"f118", name:"Scallops",                    brand:"Generic",       serv:"100g",  cal:111, p:21,  c:5,    f:0.8,  fib:0,   cat:"protein" },
  { id:"f119", name:"Crab (lump)",                 brand:"Generic",       serv:"100g",  cal:97,  p:19,  c:0,    f:1.5,  fib:0,   cat:"protein" },
  { id:"f120", name:"Egg Whites (carton)",         brand:"Egg Beaters",   serv:"3 tbsp",cal:25,  p:5,   c:0,    f:0,    fib:0,   cat:"protein" },
  { id:"f121", name:"Whey Concentrate",            brand:"Generic",       serv:"30g",   cal:130, p:24,  c:5,    f:2,    fib:0,   cat:"protein" },
  { id:"f122", name:"Casein Protein",              brand:"Generic",       serv:"32g",   cal:120, p:24,  c:3,    f:1,    fib:0,   cat:"protein" },
  { id:"f123", name:"Plant Protein (pea/rice)",    brand:"Vega",          serv:"30g",   cal:140, p:20,  c:7,    f:3,    fib:1,   cat:"protein" },
  { id:"f124", name:"Collagen Peptides",           brand:"Vital Proteins",serv:"20g",   cal:70,  p:18,  c:0,    f:0,    fib:0,   cat:"protein" },
  { id:"f125", name:"Tempeh",                      brand:"Generic",       serv:"100g",  cal:192, p:20,  c:7.6,  f:11,   fib:0,   cat:"protein" },
  { id:"f126", name:"Edamame (shelled)",           brand:"Generic",       serv:"1 cup", cal:188, p:18,  c:13.8, f:8,    fib:8,   cat:"protein" },
  { id:"f127", name:"Seitan",                      brand:"Generic",       serv:"100g",  cal:120, p:21,  c:4,    f:2,    fib:0.6, cat:"protein" },
  { id:"f128", name:"Chicken Tenderloins",         brand:"Generic",       serv:"100g",  cal:114, p:24,  c:0,    f:1.7,  fib:0,   cat:"protein" },
  { id:"f129", name:"Beef Jerky",                  brand:"Generic",       serv:"28g",   cal:116, p:9,   c:3,    f:7,    fib:0,   cat:"protein" },
  { id:"f130", name:"Turkey Jerky",                brand:"Generic",       serv:"28g",   cal:80,  p:13,  c:5,    f:1,    fib:0,   cat:"protein" },
  { id:"f131", name:"Greek Yogurt 5% (plain)",     brand:"Fage",          serv:"170g",  cal:166, p:16,  c:8,    f:8,    fib:0,   cat:"protein" },
  { id:"f132", name:"Skyr (plain)",                brand:"Siggi's",       serv:"170g",  cal:110, p:19,  c:7,    f:0,    fib:0,   cat:"protein" },
  { id:"f133", name:"String Cheese",               brand:"Sargento",      serv:"1 stk", cal:80,  p:6,   c:1,    f:6,    fib:0,   cat:"protein" },

  // ── GRAINS / STARCHES / CARBS ───────────────────────────────────────────────
  { id:"f20",  name:"White Rice (cooked)",         brand:"Generic",       serv:"1 cup", cal:205, p:4,   c:45,   f:0.4,  fib:0.6, cat:"carb" },
  { id:"f21",  name:"Brown Rice (cooked)",         brand:"Generic",       serv:"1 cup", cal:218, p:5,   c:46,   f:1.6,  fib:3.5, cat:"carb" },
  { id:"f22",  name:"Oatmeal (dry)",               brand:"Quaker",        serv:"40g",   cal:150, p:5,   c:27,   f:3,    fib:4,   cat:"carb" },
  { id:"f23",  name:"Sweet Potato",                brand:"Generic",       serv:"1 med", cal:103, p:2,   c:24,   f:0.2,  fib:3.8, cat:"carb" },
  { id:"f24",  name:"Russet Potato",               brand:"Generic",       serv:"1 med", cal:168, p:5,   c:38,   f:0.2,  fib:3,   cat:"carb" },
  { id:"f25",  name:"Quinoa (cooked)",             brand:"Generic",       serv:"1 cup", cal:222, p:8,   c:39,   f:3.5,  fib:5,   cat:"carb" },
  { id:"f26",  name:"Whole Wheat Bread",           brand:"Dave's Killer", serv:"1 sli", cal:110, p:5,   c:22,   f:1.5,  fib:5,   cat:"carb" },
  { id:"f27",  name:"Pasta (cooked)",              brand:"Generic",       serv:"1 cup", cal:220, p:8,   c:43,   f:1.3,  fib:2.5, cat:"carb" },
  { id:"f28",  name:"Tortilla (whole wheat)",      brand:"Mission",       serv:"1 lg",  cal:140, p:5,   c:24,   f:3,    fib:5,   cat:"carb" },
  { id:"f140", name:"Jasmine Rice (cooked)",       brand:"Generic",       serv:"1 cup", cal:238, p:4,   c:53,   f:0.4,  fib:0.6, cat:"carb" },
  { id:"f141", name:"Basmati Rice (cooked)",       brand:"Generic",       serv:"1 cup", cal:210, p:4.4, c:46,   f:0.5,  fib:0.7, cat:"carb" },
  { id:"f142", name:"Wild Rice (cooked)",          brand:"Generic",       serv:"1 cup", cal:166, p:6.5, c:35,   f:0.6,  fib:3,   cat:"carb" },
  { id:"f143", name:"Couscous (cooked)",           brand:"Generic",       serv:"1 cup", cal:176, p:6,   c:36,   f:0.3,  fib:2.2, cat:"carb" },
  { id:"f144", name:"Farro (cooked)",              brand:"Generic",       serv:"1 cup", cal:220, p:8,   c:45,   f:1,    fib:8,   cat:"carb" },
  { id:"f145", name:"Bulgur (cooked)",             brand:"Generic",       serv:"1 cup", cal:151, p:5.6, c:34,   f:0.4,  fib:8.2, cat:"carb" },
  { id:"f146", name:"Barley (cooked)",             brand:"Generic",       serv:"1 cup", cal:193, p:3.5, c:44,   f:0.7,  fib:6,   cat:"carb" },
  { id:"f147", name:"Steel-Cut Oats (dry)",        brand:"Bob's Red Mill",serv:"40g",   cal:150, p:5,   c:27,   f:3,    fib:4,   cat:"carb" },
  { id:"f148", name:"Cream of Rice",               brand:"Generic",       serv:"40g",   cal:154, p:3,   c:36,   f:0.2,  fib:0.5, cat:"carb" },
  { id:"f149", name:"Cream of Wheat",              brand:"Generic",       serv:"33g",   cal:120, p:4,   c:25,   f:0.5,  fib:1,   cat:"carb" },
  { id:"f150", name:"Sourdough Bread",             brand:"Generic",       serv:"1 sli", cal:120, p:4,   c:24,   f:0.6,  fib:1,   cat:"carb" },
  { id:"f151", name:"Bagel (plain)",               brand:"Generic",       serv:"1",     cal:289, p:11,  c:56,   f:1.7,  fib:2.5, cat:"carb" },
  { id:"f152", name:"English Muffin",              brand:"Thomas'",       serv:"1",     cal:130, p:5,   c:25,   f:1,    fib:1.5, cat:"carb" },
  { id:"f153", name:"Pita Bread (whole wheat)",    brand:"Generic",       serv:"1",     cal:170, p:6,   c:35,   f:1.7,  fib:5,   cat:"carb" },
  { id:"f154", name:"Naan",                        brand:"Generic",       serv:"1",     cal:262, p:9,   c:45,   f:5,    fib:2,   cat:"carb" },
  { id:"f155", name:"Tortilla (corn, 6\")",        brand:"Mission",       serv:"1",     cal:50,  p:1,   c:11,   f:0.5,  fib:1,   cat:"carb" },
  { id:"f156", name:"Tortilla (flour, 8\")",       brand:"Mission",       serv:"1",     cal:140, p:4,   c:24,   f:3,    fib:1,   cat:"carb" },
  { id:"f157", name:"Yukon Gold Potato",           brand:"Generic",       serv:"1 med", cal:140, p:3,   c:32,   f:0,    fib:3,   cat:"carb" },
  { id:"f158", name:"Red Potato",                  brand:"Generic",       serv:"1 med", cal:147, p:4,   c:34,   f:0.2,  fib:3,   cat:"carb" },
  { id:"f159", name:"Yam",                         brand:"Generic",       serv:"1 cup", cal:158, p:2,   c:37,   f:0.2,  fib:5.3, cat:"carb" },
  { id:"f160", name:"Black Beans (canned)",        brand:"Generic",       serv:"1 cup", cal:227, p:15,  c:41,   f:0.9,  fib:15,  cat:"carb" },
  { id:"f161", name:"Pinto Beans (cooked)",        brand:"Generic",       serv:"1 cup", cal:245, p:15,  c:45,   f:1.1,  fib:15,  cat:"carb" },
  { id:"f162", name:"Kidney Beans (canned)",       brand:"Generic",       serv:"1 cup", cal:215, p:13,  c:37,   f:0.9,  fib:13,  cat:"carb" },
  { id:"f163", name:"Chickpeas (canned)",          brand:"Generic",       serv:"1 cup", cal:269, p:14.5,c:45,   f:4.2,  fib:12.5,cat:"carb" },
  { id:"f164", name:"Lentils (cooked)",            brand:"Generic",       serv:"1 cup", cal:230, p:18,  c:40,   f:0.8,  fib:16,  cat:"carb" },
  { id:"f165", name:"Hummus",                      brand:"Sabra",         serv:"2 tbsp",cal:70,  p:2,   c:4,    f:5,    fib:1,   cat:"carb" },
  { id:"f166", name:"Rice Cakes (plain)",          brand:"Quaker",        serv:"1",     cal:35,  p:1,   c:7,    f:0.3,  fib:0.4, cat:"carb" },
  { id:"f167", name:"Cheerios",                    brand:"General Mills", serv:"1 cup", cal:100, p:3,   c:20,   f:2,    fib:3,   cat:"carb" },
  { id:"f168", name:"Honey Nut Cheerios",          brand:"General Mills", serv:"1 cup", cal:140, p:3,   c:29,   f:2,    fib:3,   cat:"carb" },
  { id:"f169", name:"Granola (low sugar)",         brand:"Bear Naked",    serv:"50g",   cal:230, p:5,   c:31,   f:10,   fib:4,   cat:"carb" },
  { id:"f170", name:"Mass Gainer (1 scoop)",       brand:"Optimum",       serv:"83g",   cal:330, p:25,  c:50,   f:3,    fib:1,   cat:"carb" },

  // ── PRODUCE ─────────────────────────────────────────────────────────────────
  { id:"f30",  name:"Banana",                      brand:"Generic",       serv:"1 med", cal:105, p:1.3, c:27,   f:0.4,  fib:3,   cat:"produce" },
  { id:"f31",  name:"Apple",                       brand:"Generic",       serv:"1 med", cal:95,  p:0.5, c:25,   f:0.3,  fib:4.4, cat:"produce" },
  { id:"f32",  name:"Blueberries",                 brand:"Generic",       serv:"1 cup", cal:84,  p:1,   c:21,   f:0.5,  fib:3.6, cat:"produce" },
  { id:"f33",  name:"Strawberries",                brand:"Generic",       serv:"1 cup", cal:49,  p:1,   c:12,   f:0.5,  fib:3,   cat:"produce" },
  { id:"f34",  name:"Avocado",                     brand:"Generic",       serv:"1/2",   cal:160, p:2,   c:9,    f:15,   fib:7,   cat:"produce" },
  { id:"f35",  name:"Broccoli (cooked)",           brand:"Generic",       serv:"1 cup", cal:55,  p:3.7, c:11,   f:0.6,  fib:5,   cat:"produce" },
  { id:"f36",  name:"Spinach (raw)",               brand:"Generic",       serv:"1 cup", cal:7,   p:0.9, c:1,    f:0.1,  fib:0.7, cat:"produce" },
  { id:"f37",  name:"Asparagus",                   brand:"Generic",       serv:"1 cup", cal:27,  p:3,   c:5,    f:0.3,  fib:2.8, cat:"produce" },
  { id:"f180", name:"Raspberries",                 brand:"Generic",       serv:"1 cup", cal:64,  p:1.5, c:15,   f:0.8,  fib:8,   cat:"produce" },
  { id:"f181", name:"Blackberries",                brand:"Generic",       serv:"1 cup", cal:62,  p:2,   c:14,   f:0.7,  fib:7.6, cat:"produce" },
  { id:"f182", name:"Pineapple (chunks)",          brand:"Generic",       serv:"1 cup", cal:82,  p:0.9, c:22,   f:0.2,  fib:2.3, cat:"produce" },
  { id:"f183", name:"Mango",                       brand:"Generic",       serv:"1 cup", cal:99,  p:1.4, c:25,   f:0.6,  fib:2.6, cat:"produce" },
  { id:"f184", name:"Watermelon",                  brand:"Generic",       serv:"1 cup", cal:46,  p:0.9, c:11.5, f:0.2,  fib:0.6, cat:"produce" },
  { id:"f185", name:"Cantaloupe",                  brand:"Generic",       serv:"1 cup", cal:54,  p:1.3, c:13,   f:0.3,  fib:1.4, cat:"produce" },
  { id:"f186", name:"Honeydew",                    brand:"Generic",       serv:"1 cup", cal:64,  p:1,   c:16,   f:0.3,  fib:1.4, cat:"produce" },
  { id:"f187", name:"Orange",                      brand:"Generic",       serv:"1 med", cal:62,  p:1.2, c:15,   f:0.2,  fib:3,   cat:"produce" },
  { id:"f188", name:"Grapefruit",                  brand:"Generic",       serv:"1/2",   cal:52,  p:1,   c:13,   f:0.2,  fib:2,   cat:"produce" },
  { id:"f189", name:"Lemon",                       brand:"Generic",       serv:"1",     cal:17,  p:0.6, c:5,    f:0.2,  fib:1.6, cat:"produce" },
  { id:"f190", name:"Lime",                        brand:"Generic",       serv:"1",     cal:20,  p:0.5, c:7,    f:0.1,  fib:1.9, cat:"produce" },
  { id:"f191", name:"Pear",                        brand:"Generic",       serv:"1 med", cal:101, p:0.6, c:27,   f:0.2,  fib:5.5, cat:"produce" },
  { id:"f192", name:"Peach",                       brand:"Generic",       serv:"1 med", cal:58,  p:1.4, c:14,   f:0.4,  fib:2.3, cat:"produce" },
  { id:"f193", name:"Plum",                        brand:"Generic",       serv:"1",     cal:30,  p:0.5, c:8,    f:0.2,  fib:0.9, cat:"produce" },
  { id:"f194", name:"Cherries",                    brand:"Generic",       serv:"1 cup", cal:97,  p:1.6, c:25,   f:0.3,  fib:3.2, cat:"produce" },
  { id:"f195", name:"Grapes (red)",                brand:"Generic",       serv:"1 cup", cal:104, p:1.1, c:27,   f:0.2,  fib:1.4, cat:"produce" },
  { id:"f196", name:"Kiwi",                        brand:"Generic",       serv:"1",     cal:42,  p:0.8, c:10,   f:0.4,  fib:2.1, cat:"produce" },
  { id:"f197", name:"Pomegranate (arils)",         brand:"Generic",       serv:"1/2 cup",cal:72, p:1.5, c:16,   f:1,    fib:3.5, cat:"produce" },
  { id:"f198", name:"Cucumber",                    brand:"Generic",       serv:"1 cup", cal:16,  p:0.7, c:3.8,  f:0.2,  fib:0.5, cat:"produce" },
  { id:"f199", name:"Tomato",                      brand:"Generic",       serv:"1 med", cal:22,  p:1.1, c:4.8,  f:0.2,  fib:1.5, cat:"produce" },
  { id:"f200", name:"Cherry Tomatoes",             brand:"Generic",       serv:"1 cup", cal:27,  p:1.3, c:5.8,  f:0.3,  fib:1.8, cat:"produce" },
  { id:"f201", name:"Bell Pepper (red)",           brand:"Generic",       serv:"1 med", cal:37,  p:1.2, c:7,    f:0.4,  fib:2.5, cat:"produce" },
  { id:"f202", name:"Bell Pepper (green)",         brand:"Generic",       serv:"1 med", cal:24,  p:1,   c:5.5,  f:0.2,  fib:2,   cat:"produce" },
  { id:"f203", name:"Onion (yellow)",              brand:"Generic",       serv:"1 med", cal:44,  p:1.2, c:10,   f:0.1,  fib:2,   cat:"produce" },
  { id:"f204", name:"Garlic (clove)",              brand:"Generic",       serv:"1",     cal:5,   p:0.2, c:1,    f:0,    fib:0.1, cat:"produce" },
  { id:"f205", name:"Carrots (raw)",               brand:"Generic",       serv:"1 cup", cal:52,  p:1.2, c:12,   f:0.3,  fib:3.6, cat:"produce" },
  { id:"f206", name:"Celery",                      brand:"Generic",       serv:"1 cup", cal:16,  p:0.7, c:3,    f:0.2,  fib:1.6, cat:"produce" },
  { id:"f207", name:"Romaine Lettuce",             brand:"Generic",       serv:"2 cups",cal:16,  p:1.2, c:3,    f:0.3,  fib:2,   cat:"produce" },
  { id:"f208", name:"Mixed Greens",                brand:"Generic",       serv:"2 cups",cal:18,  p:1.5, c:3.4,  f:0.3,  fib:1.7, cat:"produce" },
  { id:"f209", name:"Kale (raw)",                  brand:"Generic",       serv:"1 cup", cal:33,  p:2.9, c:6.7,  f:0.6,  fib:1.3, cat:"produce" },
  { id:"f210", name:"Brussels Sprouts",            brand:"Generic",       serv:"1 cup", cal:38,  p:3,   c:8,    f:0.3,  fib:3.3, cat:"produce" },
  { id:"f211", name:"Cauliflower",                 brand:"Generic",       serv:"1 cup", cal:25,  p:2,   c:5,    f:0.3,  fib:2,   cat:"produce" },
  { id:"f212", name:"Cabbage (green)",             brand:"Generic",       serv:"1 cup", cal:22,  p:1.1, c:5,    f:0.1,  fib:2.2, cat:"produce" },
  { id:"f213", name:"Mushrooms (white)",           brand:"Generic",       serv:"1 cup", cal:21,  p:3,   c:3,    f:0.3,  fib:1,   cat:"produce" },
  { id:"f214", name:"Zucchini",                    brand:"Generic",       serv:"1 cup", cal:20,  p:1.5, c:4,    f:0.4,  fib:1.2, cat:"produce" },
  { id:"f215", name:"Eggplant",                    brand:"Generic",       serv:"1 cup", cal:35,  p:0.8, c:9,    f:0.2,  fib:2.5, cat:"produce" },
  { id:"f216", name:"Green Beans",                 brand:"Generic",       serv:"1 cup", cal:31,  p:1.8, c:7,    f:0.2,  fib:2.7, cat:"produce" },
  { id:"f217", name:"Corn (cooked)",               brand:"Generic",       serv:"1 cup", cal:143, p:5,   c:31,   f:2.2,  fib:3.6, cat:"produce" },
  { id:"f218", name:"Peas (frozen, cooked)",       brand:"Generic",       serv:"1 cup", cal:117, p:8,   c:21,   f:0.6,  fib:8,   cat:"produce" },
  { id:"f219", name:"Squash (butternut)",          brand:"Generic",       serv:"1 cup", cal:82,  p:2,   c:22,   f:0.2,  fib:7,   cat:"produce" },
  { id:"f220", name:"Beets (cooked)",              brand:"Generic",       serv:"1 cup", cal:75,  p:3,   c:17,   f:0.3,  fib:3.4, cat:"produce" },

  // ── DAIRY / FATS / NUTS ────────────────────────────────────────────────────
  { id:"f40",  name:"Whole Milk",                  brand:"Generic",       serv:"1 cup", cal:149, p:8,   c:12,   f:8,    fib:0,   cat:"dairy" },
  { id:"f41",  name:"Butter (salted)",             brand:"Kerrygold",     serv:"1 tbsp",cal:102, p:0.1, c:0,    f:11.5, fib:0,   cat:"fat" },
  { id:"f42",  name:"Olive Oil",                   brand:"Generic",       serv:"1 tbsp",cal:119, p:0,   c:0,    f:13.5, fib:0,   cat:"fat" },
  { id:"f43",  name:"Almonds",                     brand:"Generic",       serv:"28g",   cal:164, p:6,   c:6,    f:14,   fib:3.5, cat:"fat" },
  { id:"f44",  name:"Peanut Butter",               brand:"Generic",       serv:"2 tbsp",cal:188, p:7,   c:7,    f:16,   fib:2,   cat:"fat" },
  { id:"f45",  name:"Cheddar Cheese",              brand:"Generic",       serv:"28g",   cal:115, p:7,   c:0.4,  f:9.5,  fib:0,   cat:"dairy" },
  { id:"f230", name:"2% Milk",                     brand:"Generic",       serv:"1 cup", cal:122, p:8,   c:12,   f:5,    fib:0,   cat:"dairy" },
  { id:"f231", name:"Skim Milk",                   brand:"Generic",       serv:"1 cup", cal:83,  p:8,   c:12,   f:0.2,  fib:0,   cat:"dairy" },
  { id:"f232", name:"Heavy Cream",                 brand:"Generic",       serv:"1 tbsp",cal:51,  p:0.4, c:0.4,  f:5.5,  fib:0,   cat:"dairy" },
  { id:"f233", name:"Half-and-Half",               brand:"Generic",       serv:"1 tbsp",cal:20,  p:0.4, c:0.7,  f:1.7,  fib:0,   cat:"dairy" },
  { id:"f234", name:"Sour Cream",                  brand:"Generic",       serv:"2 tbsp",cal:60,  p:1,   c:1,    f:6,    fib:0,   cat:"dairy" },
  { id:"f235", name:"Mozzarella (whole milk)",     brand:"Generic",       serv:"28g",   cal:85,  p:6,   c:0.6,  f:6,    fib:0,   cat:"dairy" },
  { id:"f236", name:"Parmesan (grated)",           brand:"Generic",       serv:"1 tbsp",cal:21,  p:2,   c:0.2,  f:1.4,  fib:0,   cat:"dairy" },
  { id:"f237", name:"Feta",                        brand:"Generic",       serv:"28g",   cal:75,  p:4,   c:1,    f:6,    fib:0,   cat:"dairy" },
  { id:"f238", name:"Goat Cheese",                 brand:"Generic",       serv:"28g",   cal:103, p:6,   c:0.6,  f:8.5,  fib:0,   cat:"dairy" },
  { id:"f239", name:"Cream Cheese",                brand:"Philadelphia",  serv:"2 tbsp",cal:100, p:2,   c:1,    f:10,   fib:0,   cat:"dairy" },
  { id:"f240", name:"Ghee",                        brand:"Generic",       serv:"1 tbsp",cal:120, p:0,   c:0,    f:14,   fib:0,   cat:"fat" },
  { id:"f241", name:"Coconut Oil",                 brand:"Generic",       serv:"1 tbsp",cal:121, p:0,   c:0,    f:13.5, fib:0,   cat:"fat" },
  { id:"f242", name:"Avocado Oil",                 brand:"Generic",       serv:"1 tbsp",cal:124, p:0,   c:0,    f:14,   fib:0,   cat:"fat" },
  { id:"f243", name:"MCT Oil",                     brand:"Generic",       serv:"1 tbsp",cal:115, p:0,   c:0,    f:14,   fib:0,   cat:"fat" },
  { id:"f244", name:"Walnuts",                     brand:"Generic",       serv:"28g",   cal:185, p:4.3, c:3.9,  f:18,   fib:1.9, cat:"fat" },
  { id:"f245", name:"Cashews",                     brand:"Generic",       serv:"28g",   cal:157, p:5,   c:9,    f:12,   fib:0.9, cat:"fat" },
  { id:"f246", name:"Pistachios",                  brand:"Generic",       serv:"28g",   cal:159, p:6,   c:8,    f:13,   fib:3,   cat:"fat" },
  { id:"f247", name:"Macadamia Nuts",              brand:"Generic",       serv:"28g",   cal:204, p:2,   c:4,    f:21,   fib:2.4, cat:"fat" },
  { id:"f248", name:"Pecans",                      brand:"Generic",       serv:"28g",   cal:196, p:3,   c:4,    f:20,   fib:2.7, cat:"fat" },
  { id:"f249", name:"Brazil Nuts",                 brand:"Generic",       serv:"28g",   cal:187, p:4,   c:3.3,  f:19,   fib:2.1, cat:"fat" },
  { id:"f250", name:"Almond Butter",               brand:"Generic",       serv:"2 tbsp",cal:196, p:7,   c:6,    f:18,   fib:3.3, cat:"fat" },
  { id:"f251", name:"Cashew Butter",               brand:"Generic",       serv:"2 tbsp",cal:188, p:5.6, c:8.7,  f:16,   fib:0.6, cat:"fat" },
  { id:"f252", name:"Sunflower Seeds",             brand:"Generic",       serv:"28g",   cal:165, p:5.5, c:6,    f:14,   fib:2.4, cat:"fat" },
  { id:"f253", name:"Pumpkin Seeds",               brand:"Generic",       serv:"28g",   cal:158, p:9,   c:3,    f:14,   fib:1.7, cat:"fat" },
  { id:"f254", name:"Chia Seeds",                  brand:"Generic",       serv:"28g",   cal:138, p:4.7, c:12,   f:9,    fib:10,  cat:"fat" },
  { id:"f255", name:"Flaxseed (ground)",           brand:"Generic",       serv:"2 tbsp",cal:75,  p:3,   c:4,    f:6,    fib:4,   cat:"fat" },
  { id:"f256", name:"Hemp Hearts",                 brand:"Generic",       serv:"3 tbsp",cal:166, p:10,  c:3,    f:13,   fib:1.2, cat:"fat" },

  // ── SNACKS / BARS / COMMON CONVENIENCE ─────────────────────────────────────
  { id:"f50",  name:"Protein Bar (Quest)",         brand:"Quest",         serv:"1 bar", cal:200, p:21,  c:21,   f:8,    fib:14,  cat:"snack" },
  { id:"f51",  name:"Quest Chips",                 brand:"Quest",         serv:"32g",   cal:140, p:19,  c:5,    f:5,    fib:1,   cat:"snack" },
  { id:"f52",  name:"Greek Yogurt Bowl",           brand:"Two Good",      serv:"150g",  cal:80,  p:12,  c:3,    f:2,    fib:0,   cat:"snack" },
  { id:"f53",  name:"Banana w/ Peanut Butter",     brand:"Custom",        serv:"1 + 2T",cal:293, p:8,   c:34,   f:16,   fib:5,   cat:"snack" },
  { id:"f54",  name:"Trail Mix",                   brand:"Kirkland",      serv:"30g",   cal:140, p:4,   c:13,   f:9,    fib:2,   cat:"snack" },
  { id:"f270", name:"RX Bar",                      brand:"RXBAR",         serv:"1 bar", cal:210, p:12,  c:23,   f:9,    fib:5,   cat:"snack" },
  { id:"f271", name:"Built Bar",                   brand:"Built",         serv:"1 bar", cal:130, p:17,  c:18,   f:3,    fib:6,   cat:"snack" },
  { id:"f272", name:"Pure Protein Bar",            brand:"Pure Protein",  serv:"1 bar", cal:180, p:19,  c:17,   f:4,    fib:1,   cat:"snack" },
  { id:"f273", name:"Clif Bar",                    brand:"Clif",          serv:"1 bar", cal:250, p:9,   c:43,   f:5,    fib:5,   cat:"snack" },
  { id:"f274", name:"KIND Bar",                    brand:"KIND",          serv:"1 bar", cal:200, p:6,   c:16,   f:13,   fib:7,   cat:"snack" },
  { id:"f275", name:"Larabar",                     brand:"Larabar",       serv:"1 bar", cal:200, p:5,   c:24,   f:11,   fib:4,   cat:"snack" },
  { id:"f276", name:"Cliff Builder's Bar",         brand:"Clif",          serv:"1 bar", cal:280, p:20,  c:30,   f:9,    fib:2,   cat:"snack" },
  { id:"f277", name:"Beef Stick (Chomps)",         brand:"Chomps",        serv:"1 stk", cal:100, p:9,   c:0,    f:7,    fib:0,   cat:"snack" },
  { id:"f278", name:"Pork Rinds",                  brand:"Generic",       serv:"14g",   cal:80,  p:9,   c:0,    f:5,    fib:0,   cat:"snack" },
  { id:"f279", name:"Popcorn (air-popped)",        brand:"Generic",       serv:"3 cups",cal:93,  p:3,   c:19,   f:1,    fib:3.5, cat:"snack" },
  { id:"f280", name:"Pretzels",                    brand:"Generic",       serv:"30g",   cal:108, p:3,   c:23,   f:1,    fib:1,   cat:"snack" },
  { id:"f281", name:"Tortilla Chips",              brand:"Tostitos",      serv:"28g",   cal:140, p:2,   c:18,   f:7,    fib:1,   cat:"snack" },
  { id:"f282", name:"Salsa",                       brand:"Generic",       serv:"2 tbsp",cal:10,  p:0,   c:2,    f:0,    fib:0,   cat:"snack" },
  { id:"f283", name:"Guacamole",                   brand:"Generic",       serv:"2 tbsp",cal:50,  p:1,   c:3,    f:4,    fib:2,   cat:"snack" },
  { id:"f284", name:"Dark Chocolate (85%)",        brand:"Lindt",         serv:"40g",   cal:240, p:4,   c:13,   f:19,   fib:5,   cat:"snack" },
  { id:"f285", name:"Milk Chocolate Bar",          brand:"Hershey's",     serv:"43g",   cal:220, p:3,   c:26,   f:13,   fib:1,   cat:"snack" },
  { id:"f286", name:"Reese's Cups",                brand:"Reese's",       serv:"2 cups",cal:210, p:5,   c:24,   f:13,   fib:1,   cat:"snack" },
  { id:"f287", name:"Snickers Bar",                brand:"Mars",          serv:"1 bar", cal:250, p:4,   c:33,   f:12,   fib:1,   cat:"snack" },
  { id:"f288", name:"Halo Top (1 pint)",           brand:"Halo Top",      serv:"1 pint",cal:280, p:20,  c:64,   f:8,    fib:16,  cat:"snack" },
  { id:"f289", name:"Ice Cream (vanilla)",         brand:"Generic",       serv:"1/2 cup",cal:137,p:2.3, c:16,   f:7,    fib:0,   cat:"snack" },
  { id:"f290", name:"Frozen Yogurt",               brand:"Generic",       serv:"1/2 cup",cal:114,p:3,   c:17.5, f:4,    fib:0,   cat:"snack" },

  // ── DRINKS ─────────────────────────────────────────────────────────────────
  { id:"f60",  name:"Black Coffee",                brand:"Generic",       serv:"1 cup", cal:2,   p:0.3, c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f61",  name:"Almond Milk (unswt)",         brand:"Silk",          serv:"1 cup", cal:30,  p:1,   c:1,    f:2.5,  fib:0.5, cat:"drink" },
  { id:"f62",  name:"Coca-Cola",                   brand:"Coke",          serv:"12 oz", cal:140, p:0,   c:39,   f:0,    fib:0,   cat:"drink" },
  { id:"f63",  name:"Diet Coke",                   brand:"Coke",          serv:"12 oz", cal:0,   p:0,   c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f300", name:"Espresso",                    brand:"Generic",       serv:"1 shot",cal:3,   p:0.1, c:0.5,  f:0.1,  fib:0,   cat:"drink" },
  { id:"f301", name:"Latte (whole milk)",          brand:"Starbucks",     serv:"16 oz", cal:190, p:13,  c:18,   f:7,    fib:0,   cat:"drink" },
  { id:"f302", name:"Cappuccino",                  brand:"Starbucks",     serv:"12 oz", cal:90,  p:6,   c:9,    f:3.5,  fib:0,   cat:"drink" },
  { id:"f303", name:"Americano",                   brand:"Starbucks",     serv:"16 oz", cal:15,  p:1,   c:2,    f:0,    fib:0,   cat:"drink" },
  { id:"f304", name:"Cold Brew (black)",           brand:"Starbucks",     serv:"16 oz", cal:5,   p:0,   c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f305", name:"Iced Latte (oat milk)",       brand:"Starbucks",     serv:"16 oz", cal:140, p:3,   c:23,   f:4,    fib:1,   cat:"drink" },
  { id:"f306", name:"Green Tea (unsweet)",         brand:"Generic",       serv:"1 cup", cal:2,   p:0,   c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f307", name:"Black Tea (unsweet)",         brand:"Generic",       serv:"1 cup", cal:2,   p:0,   c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f308", name:"Sparkling Water",             brand:"LaCroix",       serv:"1 can", cal:0,   p:0,   c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f309", name:"Energy Drink (sugar-free)",   brand:"Monster Zero",  serv:"1 can", cal:10,  p:0,   c:3,    f:0,    fib:0,   cat:"drink" },
  { id:"f310", name:"Red Bull",                    brand:"Red Bull",      serv:"8.4 oz",cal:110, p:1,   c:28,   f:0,    fib:0,   cat:"drink" },
  { id:"f311", name:"Gatorade",                    brand:"Gatorade",      serv:"20 oz", cal:140, p:0,   c:36,   f:0,    fib:0,   cat:"drink" },
  { id:"f312", name:"Powerade Zero",               brand:"Powerade",      serv:"20 oz", cal:0,   p:0,   c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f313", name:"Orange Juice",                brand:"Tropicana",     serv:"1 cup", cal:112, p:2,   c:26,   f:0.5,  fib:0.5, cat:"drink" },
  { id:"f314", name:"Apple Juice",                 brand:"Generic",       serv:"1 cup", cal:114, p:0.3, c:28,   f:0.3,  fib:0.5, cat:"drink" },
  { id:"f315", name:"Coconut Water",               brand:"Vita Coco",     serv:"1 cup", cal:46,  p:1.7, c:9,    f:0.5,  fib:2.6, cat:"drink" },
  { id:"f316", name:"Beer (regular, 12oz)",        brand:"Generic",       serv:"12 oz", cal:153, p:1.6, c:13,   f:0,    fib:0,   cat:"drink" },
  { id:"f317", name:"Beer (light, 12oz)",          brand:"Michelob Ultra",serv:"12 oz", cal:95,  p:0.6, c:2.6,  f:0,    fib:0,   cat:"drink" },
  { id:"f318", name:"Red Wine (5oz)",              brand:"Generic",       serv:"5 oz",  cal:125, p:0.1, c:4,    f:0,    fib:0,   cat:"drink" },
  { id:"f319", name:"White Wine (5oz)",            brand:"Generic",       serv:"5 oz",  cal:121, p:0.1, c:4,    f:0,    fib:0,   cat:"drink" },
  { id:"f320", name:"Liquor (1.5 oz, 80 proof)",   brand:"Generic",       serv:"1.5 oz",cal:97,  p:0,   c:0,    f:0,    fib:0,   cat:"drink" },
  { id:"f321", name:"Whey Shake (water)",          brand:"Custom",        serv:"1",     cal:120, p:25,  c:3,    f:1,    fib:0,   cat:"drink" },
  { id:"f322", name:"Whey Shake (milk)",           brand:"Custom",        serv:"1",     cal:240, p:33,  c:15,   f:6,    fib:0,   cat:"drink" },

  // ── RESTAURANT / FAST FOOD ─────────────────────────────────────────────────
  { id:"f350", name:"Big Mac",                     brand:"McDonald's",    serv:"1",     cal:563, p:26,  c:45,   f:33,   fib:3,   cat:"restaurant" },
  { id:"f351", name:"Quarter Pounder w/ Cheese",   brand:"McDonald's",    serv:"1",     cal:520, p:30,  c:42,   f:26,   fib:3,   cat:"restaurant" },
  { id:"f352", name:"McChicken",                   brand:"McDonald's",    serv:"1",     cal:400, p:14,  c:39,   f:21,   fib:2,   cat:"restaurant" },
  { id:"f353", name:"Filet-O-Fish",                brand:"McDonald's",    serv:"1",     cal:390, p:17,  c:38,   f:19,   fib:2,   cat:"restaurant" },
  { id:"f354", name:"Medium Fries",                brand:"McDonald's",    serv:"1 med", cal:320, p:4,   c:43,   f:15,   fib:4,   cat:"restaurant" },
  { id:"f355", name:"Chicken McNuggets (10pc)",    brand:"McDonald's",    serv:"10 pc", cal:420, p:23,  c:25,   f:25,   fib:1,   cat:"restaurant" },
  { id:"f356", name:"Whopper",                     brand:"Burger King",   serv:"1",     cal:657, p:28,  c:49,   f:40,   fib:2,   cat:"restaurant" },
  { id:"f357", name:"Chick-fil-A Sandwich",        brand:"Chick-fil-A",   serv:"1",     cal:440, p:29,  c:41,   f:19,   fib:2,   cat:"restaurant" },
  { id:"f358", name:"Grilled Chicken Sandwich",    brand:"Chick-fil-A",   serv:"1",     cal:380, p:31,  c:44,   f:11,   fib:5,   cat:"restaurant" },
  { id:"f359", name:"Spicy Deluxe Sandwich",       brand:"Chick-fil-A",   serv:"1",     cal:540, p:30,  c:46,   f:25,   fib:3,   cat:"restaurant" },
  { id:"f360", name:"Chick-fil-A Nuggets (8pc)",   brand:"Chick-fil-A",   serv:"8 pc",  cal:250, p:27,  c:11,   f:11,   fib:0,   cat:"restaurant" },
  { id:"f361", name:"Chipotle Chicken Bowl",       brand:"Chipotle",      serv:"1 bowl",cal:625, p:51,  c:60,   f:21,   fib:13,  cat:"restaurant" },
  { id:"f362", name:"Chipotle Steak Burrito",      brand:"Chipotle",      serv:"1",     cal:1050,p:53,  c:120,  f:38,   fib:18,  cat:"restaurant" },
  { id:"f363", name:"Chipotle Carnitas Bowl",      brand:"Chipotle",      serv:"1 bowl",cal:715, p:42,  c:62,   f:31,   fib:13,  cat:"restaurant" },
  { id:"f364", name:"Subway Turkey 6\"",           brand:"Subway",        serv:"1",     cal:280, p:18,  c:39,   f:4,    fib:5,   cat:"restaurant" },
  { id:"f365", name:"Subway Italian BMT 6\"",      brand:"Subway",        serv:"1",     cal:410, p:20,  c:40,   f:18,   fib:5,   cat:"restaurant" },
  { id:"f366", name:"Pizza (cheese, 1 slice)",     brand:"Generic",       serv:"1 sli", cal:285, p:12,  c:36,   f:10,   fib:2,   cat:"restaurant" },
  { id:"f367", name:"Pepperoni Pizza Slice",       brand:"Generic",       serv:"1 sli", cal:298, p:13,  c:34,   f:12,   fib:2,   cat:"restaurant" },
  { id:"f368", name:"In-N-Out Double-Double",      brand:"In-N-Out",      serv:"1",     cal:670, p:37,  c:39,   f:41,   fib:3,   cat:"restaurant" },
  { id:"f369", name:"Five Guys Cheeseburger",      brand:"Five Guys",     serv:"1",     cal:840, p:47,  c:40,   f:55,   fib:2,   cat:"restaurant" },
  { id:"f370", name:"Sushi (8pc nigiri)",          brand:"Generic",       serv:"8 pc",  cal:340, p:24,  c:54,   f:3,    fib:1,   cat:"restaurant" },
  { id:"f371", name:"California Roll (8pc)",       brand:"Generic",       serv:"8 pc",  cal:255, p:9,   c:38,   f:7,    fib:6,   cat:"restaurant" },
  { id:"f372", name:"Spicy Tuna Roll (8pc)",       brand:"Generic",       serv:"8 pc",  cal:290, p:24,  c:26,   f:11,   fib:2,   cat:"restaurant" },
];

const MEAL_TYPES = [
  { id:"breakfast", l:"Breakfast", e:"☀️" },
  { id:"lunch",     l:"Lunch",     e:"🌤️" },
  { id:"dinner",    l:"Dinner",    e:"🌙" },
  { id:"snack",     l:"Snacks",    e:"🥨" },
];

const SAMPLE_NUTRITION_LOGS = [
  { id:"n1", date:new Date().toISOString().split("T")[0], meal:"breakfast", foodId:"f8",  servings:1 },
  { id:"n2", date:new Date().toISOString().split("T")[0], meal:"breakfast", foodId:"f22", servings:1 },
  { id:"n3", date:new Date().toISOString().split("T")[0], meal:"breakfast", foodId:"f30", servings:1 },
  { id:"n4", date:new Date().toISOString().split("T")[0], meal:"lunch",     foodId:"f1",  servings:2 },
  { id:"n5", date:new Date().toISOString().split("T")[0], meal:"lunch",     foodId:"f21", servings:1 },
  { id:"n6", date:new Date().toISOString().split("T")[0], meal:"lunch",     foodId:"f35", servings:1 },
  { id:"n7", date:new Date().toISOString().split("T")[0], meal:"snack",     foodId:"f10", servings:1 },
];

function NutritionScreen({ logs, addLog, removeLog, goals, setGoals, water, addWater, favorites, toggleFavorite, demographics, setDemographics }) {
  const [showAdd,    setShowAdd]    = useState(false);
  const [activeMeal, setActiveMeal] = useState("breakfast");
  const [showGoals,  setShowGoals]  = useState(false);
  const [showDemo,   setShowDemo]   = useState(false);

  // Effective goals: if user-set goals exist use them; otherwise derive from
  // demographics; if demographics also missing, return null and prompt user.
  const effectiveGoals = goals || computeNutritionGoalsFromDemographics(demographics);

  const today = new Date().toISOString().split("T")[0];
  const todayLogs = logs.filter(l => l.date === today);

  // Compute totals
  const totals = todayLogs.reduce((acc, l) => {
    const food = FOOD_DB.find(f => f.id === l.foodId);
    if (!food) return acc;
    return {
      cal: acc.cal + food.cal * l.servings,
      p:   acc.p   + food.p   * l.servings,
      c:   acc.c   + food.c   * l.servings,
      f:   acc.f   + food.f   * l.servings,
      fib: acc.fib + food.fib * l.servings,
    };
  }, { cal:0, p:0, c:0, f:0, fib:0 });

  // Macro ring data — guard against null/missing goals
  const calPct = effectiveGoals ? Math.min(100, (totals.cal / effectiveGoals.cal) * 100) : 0;

  // Per-meal totals
  const mealTotals = MEAL_TYPES.reduce((acc, m) => {
    const meal = todayLogs.filter(l => l.meal === m.id);
    const cal = meal.reduce((s, l) => {
      const food = FOOD_DB.find(f => f.id === l.foodId);
      return s + (food?.cal || 0) * l.servings;
    }, 0);
    acc[m.id] = { count:meal.length, cal };
    return acc;
  }, {});

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end" }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Health</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Nutrition</div>
        </div>
        <button onClick={()=>setShowGoals(true)} style={{
          background:C.card, border:`1px solid ${C.border}`, color:C.text,
          borderRadius:10, padding:"8px 12px", cursor:"pointer",
          fontSize:11.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
          display:"flex", alignItems:"center", gap:5,
        }}>
          <Ic n="spark" s={12} col={C.text} sw={2}/>
          Goals
        </button>
      </div>

      {/* Hero ring + macros */}
      <div style={{
        background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
        border:`1px solid ${C.border}`, borderRadius:18, padding:"18px 18px 16px",
        position:"relative", overflow:"hidden",
      }}>
        <div style={{ position:"absolute", top:-40, right:-40, width:180, height:180, background:`radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)`, pointerEvents:"none" }}/>
        <div style={{ display:"flex", alignItems:"center", gap:18, position:"relative" }}>
          {/* Big calorie ring */}
          <div style={{ position:"relative", flexShrink:0 }}>
            <svg width={104} height={104} viewBox="0 0 104 104" style={{ filter:`drop-shadow(0 0 12px var(--accent-glow))` }}>
              <defs>
                <linearGradient id="nutriRing" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="var(--accent)"/>
                  <stop offset="100%" stopColor="var(--accent-hi)"/>
                </linearGradient>
              </defs>
              <circle cx="52" cy="52" r="44" fill="none" stroke={C.sub} strokeWidth="6"/>
              <circle cx="52" cy="52" r="44" fill="none" stroke="url(#nutriRing)" strokeWidth="6"
                strokeDasharray={`${(calPct/100) * 2 * Math.PI * 44} ${2 * Math.PI * 44}`}
                strokeLinecap="round" transform="rotate(-90 52 52)"
                style={{ transition:"stroke-dasharray 600ms var(--ease-out-expo)" }}/>
            </svg>
            <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }}>
              <div style={{ fontSize:24, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1 }}>{Math.round(totals.cal)}</div>
              <div style={{ fontSize:8.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginTop:2 }}>of {goals.cal}</div>
              <div style={{ fontSize:8, color:"var(--accent)", fontWeight:700, letterSpacing:"0.08em", marginTop:1, fontFamily:C.mono }}>cal</div>
            </div>
          </div>
          {/* Macros bars */}
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:7, minWidth:0 }}>
            {[
              { l:"Protein", v:totals.p, g:goals.p, c:"#fb7185", u:"g" },
              { l:"Carbs",   v:totals.c, g:goals.c, c:"#fbbf24", u:"g" },
              { l:"Fat",     v:totals.f, g:goals.f, c:"#22d3ee", u:"g" },
              { l:"Fiber",   v:totals.fib, g:goals.fib, c:"#84cc16", u:"g" },
            ].map(m => {
              const pct = Math.min(100, (m.v / m.g) * 100);
              return (
                <div key={m.l}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:3 }}>
                    <span style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>{m.l}</span>
                    <span style={{ fontSize:10.5, color:C.white, fontWeight:700, fontFamily:C.mono }}>{Math.round(m.v)}<span style={{ color:C.mutedHi, fontWeight:500 }}>/{m.g}{m.u}</span></span>
                  </div>
                  <div style={{ height:5, borderRadius:3, background:C.sub, overflow:"hidden" }}>
                    <div style={{ height:"100%", width:`${pct}%`, background:m.c, borderRadius:3, boxShadow:`0 0 4px ${m.c}66`, transition:"width 600ms var(--ease-out-expo)" }}/>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Hydration */}
      <NutritionWaterCard water={water} addWater={addWater} goal={goals.water || 8}/>

      {/* Meals */}
      <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font, marginTop:2 }}>Today's Meals</div>

      {MEAL_TYPES.map(meal => {
        const items = todayLogs.filter(l => l.meal === meal.id);
        const totals2 = mealTotals[meal.id];
        return (
          <div key={meal.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:13, padding:"12px 13px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: items.length ? 9 : 0 }}>
              <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                <span style={{ fontSize:18 }}>{meal.e}</span>
                <div>
                  <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{meal.l}</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>
                    {totals2.count > 0 ? `${totals2.count} item${totals2.count!==1?"s":""} · ${Math.round(totals2.cal)} cal` : "Empty"}
                  </div>
                </div>
              </div>
              <button onClick={()=>{ setActiveMeal(meal.id); setShowAdd(true); }} style={{
                background:"var(--accent-dim)", border:"1px solid var(--accent-line)", color:"var(--accent)",
                borderRadius:8, padding:"6px 10px", cursor:"pointer",
                fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
                display:"flex", alignItems:"center", gap:4,
              }}>
                <Ic n="plus" s={11} col="var(--accent)" sw={2.5}/>
                Add
              </button>
            </div>
            {items.length > 0 && (
              <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                {items.map(item => {
                  const food = FOOD_DB.find(f => f.id === item.foodId);
                  if (!food) return null;
                  return (
                    <div key={item.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 10px", background:C.surface, border:`1px solid ${C.border}`, borderRadius:9 }}>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:11.5, color:C.text, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em" }}>{food.name}</div>
                        <div style={{ fontSize:9.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>
                          {item.servings > 1 ? `${item.servings}×` : ""}{food.serv} · {Math.round(food.cal*item.servings)}cal · {Math.round(food.p*item.servings)}p {Math.round(food.c*item.servings)}c {Math.round(food.f*item.servings)}f
                        </div>
                      </div>
                      <button onClick={()=>removeLog(item.id)} style={{ background:"none", border:"none", padding:5, cursor:"pointer", color:C.muted, flexShrink:0 }}>
                        <Ic n="x" s={11}/>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {showAdd && <AddFoodModal mealId={activeMeal} onClose={()=>setShowAdd(false)} onSave={(food, servings)=>{ addLog({ id:`n${Date.now()}`, date:today, meal:activeMeal, foodId:food.id, servings }); setShowAdd(false); }} favorites={favorites} toggleFavorite={toggleFavorite}/>}
      {showGoals && <GoalsModal goals={goals} setGoals={setGoals} demographics={demographics} setDemographics={setDemographics} onClose={()=>setShowGoals(false)}/>}
    </div>
  );
}

function NutritionWaterCard({ water, addWater, goal }) {
  // water = number of cups today (8oz each)
  const pct = Math.min(100, (water / goal) * 100);
  return (
    <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:13, padding:"12px 14px" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:9 }}>
        <div style={{ display:"flex", alignItems:"center", gap:9 }}>
          <div style={{ width:32, height:32, borderRadius:9, background:`linear-gradient(135deg, rgba(34,211,238,0.2), rgba(34,211,238,0.05))`, border:"1px solid rgba(34,211,238,0.32)", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <Ic n="droplet" s={15} col="#22d3ee"/>
          </div>
          <div>
            <div style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>Hydration</div>
            <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>{water * 8}oz of {goal * 8}oz</div>
          </div>
        </div>
        <div style={{ fontSize:14, color:"#22d3ee", fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.02em" }}>{water}/{goal}</div>
      </div>
      {/* Glasses */}
      <div style={{ display:"flex", gap:5 }}>
        {Array.from({length:goal}).map((_,i) => {
          const filled = i < water;
          return (
            <button key={i} onClick={()=>addWater(i < water ? -1 : 1)} style={{
              flex:1, height:30, background:"none", border:"none", cursor:"pointer", padding:0,
            }}>
              <svg viewBox="0 0 24 30" width="100%" height="100%">
                <path d="M5 4 L19 4 L17 26 Q12 28 7 26 Z" fill="none" stroke="rgba(34,211,238,0.4)" strokeWidth="1.5" strokeLinejoin="round"/>
                {filled && <path d="M5.5 4.5 L18.5 4.5 L16.5 25.5 Q12 27.5 7.5 25.5 Z" fill="rgba(34,211,238,0.8)" style={{ transition:"fill 200ms var(--ease-soft)" }}/>}
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AddFoodModal({ mealId, onClose, onSave, favorites, toggleFavorite }) {
  const [tab, setTab] = useState("search");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState(null);
  const [servings, setServings] = useState(1);
  const [scanning, setScanning] = useState(false);
  const [scanType, setScanType] = useState(null);
  const [scanError, setScanError] = useState("");
  // Barcode UPC input
  const [barcodeInput, setBarcodeInput] = useState("");
  // Photo + manual macros (when AI vision isn't available, we let user attach a
  // photo and type the macros in — far more honest than fake "AI estimation")
  const [photoUrl, setPhotoUrl]       = useState("");
  const [photoName, setPhotoName]     = useState("");
  const [photoCal, setPhotoCal]       = useState("");
  const [photoP, setPhotoP]           = useState("");
  const [photoC, setPhotoC]           = useState("");
  const [photoF, setPhotoF]           = useState("");
  const photoInputRef = useRef(null);

  const filtered = search
    ? FOOD_DB.filter(f => f.name.toLowerCase().includes(search.toLowerCase()) || f.brand.toLowerCase().includes(search.toLowerCase())).slice(0, 30)
    : FOOD_DB.slice(0, 40);

  const favs = FOOD_DB.filter(f => favorites.has(f.id));

  // ── Real barcode lookup via OpenFoodFacts (free, no API key, ~3M products) ─
  // Endpoint: /api/v0/product/{barcode}.json. Returns nutrient data per 100g
  // for matched products. We map to our food shape so the rest of the modal
  // can treat scanned products the same as DB foods.
  const lookupBarcode = async (code) => {
    setScanType("barcode");
    setScanning(true);
    setScanError("");
    try {
      const url = `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(code)}.json`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status !== 1 || !data.product) {
        setScanError(`No product found for barcode ${code}. Try search instead.`);
        setScanning(false);
        setScanType(null);
        return;
      }
      const p = data.product;
      const n = p.nutriments || {};
      // Per-100g values are the most reliable — fall back to per-serving if needed
      const cal100 = n["energy-kcal_100g"] ?? n["energy-kcal"] ?? Math.round((n["energy_100g"] ?? 0) / 4.184);
      const food = {
        id: `off_${code}`,
        name: p.product_name || p.generic_name || `Product ${code}`,
        brand: p.brands || "Generic",
        serv: "100g",
        cal:  Math.round(cal100 || 0),
        p:    Math.round((n["proteins_100g"] ?? 0) * 10) / 10,
        c:    Math.round((n["carbohydrates_100g"] ?? 0) * 10) / 10,
        f:    Math.round((n["fat_100g"] ?? 0) * 10) / 10,
        fib:  Math.round((n["fiber_100g"] ?? 0) * 10) / 10,
        cat:  "scanned",
      };
      setPicked(food);
      setScanning(false);
      setScanType(null);
    } catch (err) {
      setScanError("Couldn't reach the food database. Check connection and try again.");
      setScanning(false);
      setScanType(null);
    }
  };

  const submitBarcode = () => {
    const code = barcodeInput.replace(/\D/g, "");
    if (code.length < 8 || code.length > 14) {
      setScanError("Barcode should be 8-14 digits (UPC/EAN).");
      return;
    }
    lookupBarcode(code);
  };

  // ── Photo handler — takes a snapshot and lets user fill macros ─────────────
  const handlePhoto = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoUrl(reader.result);
      setScanType("photo");
    };
    reader.readAsDataURL(f);
  };

  const submitPhoto = () => {
    if (!photoName.trim() || !photoCal) {
      setScanError("Name and calories are required.");
      return;
    }
    const food = {
      id: `photo_${Date.now()}`,
      name: photoName.trim(),
      brand: "Photo entry",
      serv: "1 serving",
      cal: parseFloat(photoCal) || 0,
      p:   parseFloat(photoP)   || 0,
      c:   parseFloat(photoC)   || 0,
      f:   parseFloat(photoF)   || 0,
      fib: 0,
      cat: "photo",
      photo: photoUrl,
    };
    setPicked(food);
    // Reset photo form so re-opening starts fresh
    setPhotoUrl(""); setPhotoName(""); setPhotoCal(""); setPhotoP(""); setPhotoC(""); setPhotoF("");
    setScanType(null);
  };

  const TABS = [
    { id:"search",  l:"Search",   ic:"search" },
    { id:"scan",    l:"Scan",     ic:"calc"   },
    { id:"favs",    l:"Favorites", ic:"heart" },
  ];

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"90%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Add Food</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{MEAL_TYPES.find(m=>m.id===mealId)?.l || mealId}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {!picked && !scanning && (
          <>
            <div style={{ display:"flex", gap:5, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}`, marginBottom:12 }}>
              {TABS.map(t => {
                const active = tab===t.id;
                return (
                  <button key={t.id} onClick={()=>setTab(t.id)} style={{
                    flex:1,
                    background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
                    color: active ? "#000" : C.mutedHi,
                    border:"none", borderRadius:8, padding:"8px 4px", cursor:"pointer",
                    fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
                    boxShadow: active ? "0 0 10px var(--accent-glow)" : "none",
                    display:"flex", alignItems:"center", justifyContent:"center", gap:5,
                  }}>
                    <Ic n={t.ic} s={11} col={active?"#000":C.mutedHi} sw={active?2.2:1.8} filled={active}/>
                    {t.l}
                  </button>
                );
              })}
            </div>

            {tab === "search" && (
              <>
                <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search 1M+ foods…" autoFocus style={{
                  width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:11,
                  padding:"11px 13px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box",
                  fontFamily:C.font, fontWeight:500, marginBottom:10,
                }}/>
                <div style={{ display:"flex", flexDirection:"column", gap:5, maxHeight:380, overflowY:"auto" }}>
                  {filtered.map(food => (
                    <FoodRow key={food.id} food={food} fav={favorites.has(food.id)} onPick={()=>setPicked(food)} onToggleFav={()=>toggleFavorite(food.id)}/>
                  ))}
                  {filtered.length === 0 && <div style={{ fontSize:12, color:C.muted, textAlign:"center", padding:"20px 0" }}>No foods match "{search}"</div>}
                </div>
              </>
            )}

            {tab === "scan" && (
              <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                {/* Barcode lookup — real OpenFoodFacts API */}
                <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:13, padding:"14px" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
                    <div style={{ width:36, height:36, borderRadius:10, background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`, border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                      <Ic n="calc" s={16} col="var(--accent)" sw={2}/>
                    </div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:13, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Barcode lookup</div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, marginTop:1 }}>Powered by OpenFoodFacts · 3M+ products</div>
                    </div>
                  </div>
                  <div style={{ display:"flex", gap:6 }}>
                    <input
                      value={barcodeInput}
                      onChange={e=>{ setBarcodeInput(e.target.value); setScanError(""); }}
                      onKeyDown={e=>{ if (e.key === "Enter") submitBarcode(); }}
                      placeholder="Type or paste UPC (8–14 digits)"
                      inputMode="numeric"
                      style={{ flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.mono, fontWeight:600 }}
                    />
                    <button onClick={submitBarcode} disabled={!barcodeInput.trim()} style={{
                      background: barcodeInput.trim() ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
                      color: barcodeInput.trim() ? "#000" : C.muted,
                      border:"none", borderRadius:9, padding:"10px 14px",
                      cursor: barcodeInput.trim() ? "pointer" : "default",
                      fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                    }}>Look up</button>
                  </div>
                </div>

                {/* Photo entry — real photo + manual macros */}
                <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:13, padding:"14px" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
                    <div style={{ width:36, height:36, borderRadius:10, background:C.surface, border:`1px solid ${C.border}`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                      <Ic n="spark" s={16} col={C.text} sw={1.8}/>
                    </div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:13, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Photo entry</div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, marginTop:1 }}>Snap your meal · type macros</div>
                    </div>
                  </div>
                  <input ref={photoInputRef} type="file" accept="image/*" capture="environment" style={{ display:"none" }} onChange={handlePhoto}/>

                  {photoUrl ? (
                    <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                      <img src={photoUrl} alt="meal" style={{ width:"100%", maxHeight:160, objectFit:"cover", borderRadius:9, border:`1px solid ${C.border}` }}/>
                      <input value={photoName} onChange={e=>setPhotoName(e.target.value)} placeholder="What is it? (e.g. chipotle bowl)" style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px", color:C.white, fontSize:12.5, outline:"none", boxSizing:"border-box", fontFamily:C.font }}/>
                      <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:6 }}>
                        {[
                          { l:"Cal", v:photoCal, set:setPhotoCal, c:"var(--accent)" },
                          { l:"P",   v:photoP,   set:setPhotoP,   c:"#fb7185" },
                          { l:"C",   v:photoC,   set:setPhotoC,   c:"#fbbf24" },
                          { l:"F",   v:photoF,   set:setPhotoF,   c:"#22d3ee" },
                        ].map(field => (
                          <div key={field.l}>
                            <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", textAlign:"center", marginBottom:3 }}>{field.l}</div>
                            <input value={field.v} onChange={e=>field.set(e.target.value)} placeholder="0" type="number" inputMode="decimal" style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:7, padding:"7px 6px", color:field.c, fontSize:12, outline:"none", boxSizing:"border-box", fontFamily:C.mono, fontWeight:700, textAlign:"center" }}/>
                          </div>
                        ))}
                      </div>
                      <div style={{ display:"flex", gap:6 }}>
                        <button onClick={()=>{ setPhotoUrl(""); setPhotoName(""); setPhotoCal(""); setPhotoP(""); setPhotoC(""); setPhotoF(""); setScanError(""); }} style={{
                          flex:1, background:"transparent", border:`1px solid ${C.border}`, borderRadius:9, padding:"9px",
                          color:C.mutedHi, fontSize:11.5, fontWeight:700, cursor:"pointer", fontFamily:C.font,
                        }}>Discard</button>
                        <button onClick={submitPhoto} disabled={!photoName.trim() || !photoCal} style={{
                          flex:2,
                          background: (photoName.trim() && photoCal) ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
                          color: (photoName.trim() && photoCal) ? "#000" : C.muted,
                          border:"none", borderRadius:9, padding:"9px",
                          cursor: (photoName.trim() && photoCal) ? "pointer" : "default",
                          fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                        }}>Save photo entry</button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={()=>photoInputRef.current?.click()} style={{
                      width:"100%", background:C.surface, border:`1px dashed ${C.border}`, borderRadius:10, padding:"22px 14px",
                      cursor:"pointer", color:C.mutedHi, fontSize:11.5, fontWeight:600, fontFamily:C.font,
                      display:"flex", flexDirection:"column", alignItems:"center", gap:6,
                    }}>
                      <Ic n="upload" s={18} col={C.mutedHi} sw={1.8}/>
                      Tap to take or upload a photo
                    </button>
                  )}
                </div>

                {scanError && (
                  <div style={{ display:"flex", alignItems:"flex-start", gap:8, padding:"9px 11px", background:"rgba(251,113,133,0.08)", border:"1px solid rgba(251,113,133,0.3)", borderRadius:10 }}>
                    <Ic n="warn" s={12} col="#fb7185"/>
                    <span style={{ fontSize:11, color:"#fb7185", fontFamily:C.font, lineHeight:1.4, fontWeight:600 }}>{scanError}</span>
                  </div>
                )}
              </div>
            )}

            {tab === "favs" && (
              favs.length === 0 ? (
                <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:12, padding:"20px 16px 24px", textAlign:"center" }}>
                  <div style={{ display:"flex", justifyContent:"center", marginBottom:8 }}><Mascot pose="idle" size={72}/></div>
                  <div style={{ fontSize:12, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>No favorites yet</div>
                  <div style={{ fontSize:11, color:C.mutedHi, marginTop:3, fontFamily:C.font }}>Tap the star on any food to save it.</div>
                </div>
              ) : (
                <div style={{ display:"flex", flexDirection:"column", gap:5, maxHeight:380, overflowY:"auto" }}>
                  {favs.map(food => (
                    <FoodRow key={food.id} food={food} fav={true} onPick={()=>setPicked(food)} onToggleFav={()=>toggleFavorite(food.id)}/>
                  ))}
                </div>
              )
            )}
          </>
        )}

        {scanning && (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"40px 0 32px", gap:14 }}>
            <div style={{
              width:60, height:60, borderRadius:16,
              background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
              display:"flex", alignItems:"center", justifyContent:"center",
              boxShadow:"0 0 28px var(--accent-glow)",
              animation:"glow 1.6s ease-in-out infinite",
            }}>
              <Ic n="calc" s={26} col="#000" sw={2.2}/>
            </div>
            <div style={{ fontSize:14, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Looking up barcode…</div>
            <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font }}>OpenFoodFacts · {barcodeInput}</div>
            <div style={{ width:"60%", height:4, borderRadius:2, background:C.sub, overflow:"hidden", marginTop:6 }}>
              <div style={{ height:"100%", width:"30%", background:`linear-gradient(90deg, transparent, var(--accent), transparent)`, animation:"shimmer 1.2s linear infinite" }}/>
            </div>
          </div>
        )}

        {picked && !scanning && (
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:"13px 14px" }}>
              <div style={{ fontSize:14, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{picked.name}</div>
              <div style={{ fontSize:11, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{picked.brand} · {picked.serv}</div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:6, marginTop:11 }}>
                {[
                  { l:"Cal", v:Math.round(picked.cal*servings), c:"var(--accent)" },
                  { l:"P",   v:`${Math.round(picked.p*servings)}g`, c:"#fb7185" },
                  { l:"C",   v:`${Math.round(picked.c*servings)}g`, c:"#fbbf24" },
                  { l:"F",   v:`${Math.round(picked.f*servings)}g`, c:"#22d3ee" },
                ].map(s => (
                  <div key={s.l} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 4px", textAlign:"center" }}>
                    <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>{s.l}</div>
                    <div style={{ fontSize:13, color:s.c, fontWeight:800, fontFamily:C.mono, marginTop:2 }}>{s.v}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:8 }}>Servings</div>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <button onClick={()=>setServings(Math.max(0.25, servings - 0.25))} style={{
                  width:38, height:38, borderRadius:10, background:C.card, border:`1px solid ${C.border}`,
                  cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", color:C.text, fontSize:18, fontWeight:600,
                }}>−</button>
                <input type="number" value={servings} onChange={e=>setServings(Math.max(0.25, parseFloat(e.target.value)||0.25))} step="0.25" style={{
                  flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px", color:C.white,
                  fontSize:14, outline:"none", boxSizing:"border-box", fontFamily:C.mono, fontWeight:700, textAlign:"center",
                }}/>
                <button onClick={()=>setServings(servings + 0.25)} style={{
                  width:38, height:38, borderRadius:10, background:C.card, border:`1px solid ${C.border}`,
                  cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", color:C.text, fontSize:18, fontWeight:600,
                }}>+</button>
              </div>
            </div>
            <button onClick={()=>onSave(picked, servings)} style={{
              background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
              color:"#000", padding:"13px", borderRadius:11, border:"none", cursor:"pointer",
              fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow:"0 0 16px var(--accent-glow)",
            }}>Add to {MEAL_TYPES.find(m=>m.id===mealId)?.l}</button>
            <button onClick={()=>setPicked(null)} style={{
              background:"none", border:"none", color:C.mutedHi, cursor:"pointer",
              fontSize:11, fontWeight:600, fontFamily:C.font, padding:6,
            }}>← Pick a different food</button>
          </div>
        )}
      </div>
    </div>
  );
}

function FoodRow({ food, fav, onPick, onToggleFav }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 10px", background:C.card, border:`1px solid ${C.border}`, borderRadius:10 }}>
      <button onClick={onPick} style={{ flex:1, minWidth:0, background:"none", border:"none", padding:0, cursor:"pointer", textAlign:"left" }}>
        <div style={{ fontSize:11.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{food.name}</div>
        <div style={{ fontSize:10, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>
          {food.brand} · {food.serv} · {food.cal}cal · {food.p}p {food.c}c {food.f}f
        </div>
      </button>
      <button onClick={onToggleFav} style={{ background:"none", border:"none", padding:5, cursor:"pointer", flexShrink:0 }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill={fav?"#fbbf24":"none"} stroke={fav?"#fbbf24":C.mutedHi} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transition:"fill 200ms var(--ease-soft), stroke 200ms var(--ease-soft)" }}>
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      </button>
    </div>
  );
}

function GoalsModal({ goals, setGoals, demographics, setDemographics, onClose }) {
  const [g, setG] = useState(goals);
  const save = () => { setGoals(g); onClose(); };

  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.mono, fontWeight:600 };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font };

  // ── Inline demographics collection — same shape as onboarding ─────────────
  // If we don't have demographics yet, prompt for them right inside this modal
  // before showing presets. Mirrors the onboarding step exactly so users see a
  // consistent experience.
  const hasDemo = demographics && demographics.age && demographics.gender && demographics.heightCm && demographics.weightKg;

  const [demoAge,        setDemoAge]        = useState(demographics?.age || 28);
  const [demoGender,     setDemoGender]     = useState(demographics?.gender || null);
  const [demoHeightUnit, setDemoHeightUnit] = useState("ft");
  const [demoHeightFt,   setDemoHeightFt]   = useState(5);
  const [demoHeightIn,   setDemoHeightIn]   = useState(10);
  const [demoHeightCm,   setDemoHeightCm]   = useState(demographics?.heightCm || 178);
  const [demoWeightUnit, setDemoWeightUnit] = useState("lb");
  const [demoWeightLb,   setDemoWeightLb]   = useState(180);
  const [demoWeightKg,   setDemoWeightKg]   = useState(demographics?.weightKg || 82);

  const demoComplete = demoAge && demoGender && (demoHeightUnit === "cm" ? demoHeightCm : demoHeightFt) && (demoWeightUnit === "kg" ? demoWeightKg : demoWeightLb);

  const saveDemographics = () => {
    const heightCm = demoHeightUnit === "ft" ? Math.round((demoHeightFt * 12 + demoHeightIn) * 2.54) : demoHeightCm;
    const weightKg = demoWeightUnit === "lb" ? Math.round(demoWeightLb / 2.205) : demoWeightKg;
    setDemographics && setDemographics({ age: demoAge, gender: demoGender, heightCm, weightKg });
  };

  // Compute personalized presets via Mifflin-St Jeor BMR + activity factor.
  // If no demographics yet, fall back to generic numbers.
  const computePresets = () => {
    if (!hasDemo) {
      return [
        { l:"Cut",       cal:2200, p:200, c:200, f:60, fib:30 },
        { l:"Recomp",    cal:2600, p:200, c:280, f:75, fib:35 },
        { l:"Lean Bulk", cal:3000, p:200, c:350, f:85, fib:35 },
        { l:"Bulk",      cal:3400, p:200, c:420, f:95, fib:40 },
      ];
    }
    const { age, gender, heightCm, weightKg } = demographics;
    // Mifflin-St Jeor
    const bmr = gender === "female"
      ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
      : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
    const tdee = Math.round(bmr * 1.55); // moderate activity
    // Protein scales with bodyweight: 1g/lb (~2.2g/kg) is the strength-training standard
    const proteinG = Math.round(weightKg * 2.2);
    const fiberG = Math.max(25, Math.round(weightKg * 0.4));
    // Each preset: define cal delta vs TDEE, then derive macros.
    // Protein stays constant at 2.2g/kg; fat starts at 0.4g/lb of bodyweight (~0.88g/kg);
    // carbs fill the remainder.
    const fatG_default = Math.round(weightKg * 0.9);
    const buildPreset = (label, calDelta) => {
      const cal = tdee + calDelta;
      const fat = Math.max(40, Math.round(fatG_default * (cal / tdee)));
      const remaining = cal - (proteinG * 4) - (fat * 9);
      const carbs = Math.max(50, Math.round(remaining / 4));
      return { l: label, cal, p: proteinG, c: carbs, f: fat, fib: fiberG };
    };
    return [
      buildPreset("Cut",       -500),
      buildPreset("Recomp",     0),
      buildPreset("Lean Bulk", +300),
      buildPreset("Bulk",      +600),
    ];
  };

  const PRESETS = computePresets();

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"90%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Daily Goals</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{hasDemo ? "Tuned for your body comp" : "Set up presets in 30 seconds"}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {!hasDemo && (
          <div style={{ marginBottom:16, background:C.card, border:`1px solid var(--accent-line)`, borderRadius:13, padding:"14px", boxShadow:"0 0 12px var(--accent-glow)" }}>
            <div style={{ fontSize:12, fontWeight:800, color:"var(--accent)", fontFamily:C.font, letterSpacing:"-0.015em", marginBottom:4 }}>Tell us about you</div>
            <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5, marginBottom:14 }}>Quick presets need your age, height, and weight to compute realistic targets. Same as signup.</div>

            {/* Age */}
            <div style={{ marginBottom:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:7 }}>
                <span style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Age</span>
                <span style={{ fontSize:18, color: demoAge < 18 ? "#fb7185" : C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.02em" }}>{demoAge}</span>
              </div>
              <input type="range" min="13" max="80" value={demoAge} onChange={e=>setDemoAge(parseInt(e.target.value))} style={{ width:"100%", accentColor:"var(--accent)" }}/>
            </div>

            {/* Gender */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font, marginBottom:7 }}>Sex (for BMR formula)</div>
              <div style={{ display:"flex", gap:6 }}>
                {[{ id:"male", l:"Male" }, { id:"female", l:"Female" }].map(o => {
                  const sel = demoGender === o.id;
                  return (
                    <button key={o.id} onClick={()=>setDemoGender(o.id)} style={{
                      flex:1,
                      background: sel ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.bg,
                      color: sel ? "#000" : C.text,
                      border: `1px solid ${sel ? "var(--accent)" : C.border}`,
                      borderRadius:9, padding:"9px", cursor:"pointer",
                      fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                    }}>{o.l}</button>
                  );
                })}
              </div>
            </div>

            {/* Height */}
            <div style={{ marginBottom:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:7 }}>
                <span style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Height</span>
                <div style={{ display:"flex", gap:0, background:C.bg, borderRadius:6, padding:2, border:`1px solid ${C.border}` }}>
                  {["ft","cm"].map(u => (
                    <button key={u} onClick={()=>setDemoHeightUnit(u)} style={{
                      background: demoHeightUnit === u ? "var(--accent)" : "transparent",
                      color: demoHeightUnit === u ? "#000" : C.mutedHi,
                      border:"none", borderRadius:4, padding:"3px 8px", cursor:"pointer",
                      fontSize:9.5, fontWeight:800, fontFamily:C.mono, letterSpacing:"0.04em",
                    }}>{u}</button>
                  ))}
                </div>
              </div>
              {demoHeightUnit === "ft" ? (
                <div style={{ display:"flex", gap:8 }}>
                  <div style={{ flex:1 }}>
                    <input type="number" value={demoHeightFt} onChange={e=>setDemoHeightFt(parseInt(e.target.value)||0)} min="3" max="8" style={{ ...IS, textAlign:"center", fontSize:14 }}/>
                    <div style={{ fontSize:9, color:C.muted, textAlign:"center", marginTop:3, fontFamily:C.font }}>ft</div>
                  </div>
                  <div style={{ flex:1 }}>
                    <input type="number" value={demoHeightIn} onChange={e=>setDemoHeightIn(parseInt(e.target.value)||0)} min="0" max="11" style={{ ...IS, textAlign:"center", fontSize:14 }}/>
                    <div style={{ fontSize:9, color:C.muted, textAlign:"center", marginTop:3, fontFamily:C.font }}>in</div>
                  </div>
                </div>
              ) : (
                <input type="number" value={demoHeightCm} onChange={e=>setDemoHeightCm(parseInt(e.target.value)||0)} min="100" max="240" style={{ ...IS, textAlign:"center", fontSize:14 }}/>
              )}
            </div>

            {/* Weight */}
            <div style={{ marginBottom:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:7 }}>
                <span style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Weight</span>
                <div style={{ display:"flex", gap:0, background:C.bg, borderRadius:6, padding:2, border:`1px solid ${C.border}` }}>
                  {["lb","kg"].map(u => (
                    <button key={u} onClick={()=>setDemoWeightUnit(u)} style={{
                      background: demoWeightUnit === u ? "var(--accent)" : "transparent",
                      color: demoWeightUnit === u ? "#000" : C.mutedHi,
                      border:"none", borderRadius:4, padding:"3px 8px", cursor:"pointer",
                      fontSize:9.5, fontWeight:800, fontFamily:C.mono, letterSpacing:"0.04em",
                    }}>{u}</button>
                  ))}
                </div>
              </div>
              {demoWeightUnit === "lb"
                ? <input type="number" value={demoWeightLb} onChange={e=>setDemoWeightLb(parseInt(e.target.value)||0)} min="60" max="500" style={{ ...IS, textAlign:"center", fontSize:14 }}/>
                : <input type="number" value={demoWeightKg} onChange={e=>setDemoWeightKg(parseInt(e.target.value)||0)} min="30" max="230" style={{ ...IS, textAlign:"center", fontSize:14 }}/>
              }
            </div>

            <button
              onClick={saveDemographics}
              disabled={!demoComplete}
              style={{
                width:"100%",
                background: demoComplete ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
                color: demoComplete ? "#000" : C.muted,
                border:"none", borderRadius:10, padding:"11px",
                cursor: demoComplete ? "pointer" : "default",
                fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              }}
            >
              {demoComplete ? "Save & unlock presets" : "Fill all fields to continue"}
            </button>
          </div>
        )}

        {hasDemo && (
          <div style={{ marginBottom:14 }}>
            <div style={LS}>Quick presets <span style={{ color:"var(--accent)", letterSpacing:0, textTransform:"none", fontWeight:600 }}>· based on your stats</span></div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:6 }}>
              {PRESETS.map(p => (
                <button key={p.l} onClick={()=>setG({...g, cal:p.cal, p:p.p, c:p.c, f:p.f, fib:p.fib})} style={{
                  background:C.card, border:`1px solid ${C.border}`, borderRadius:10,
                  padding:"10px 11px", cursor:"pointer", textAlign:"left",
                }}>
                  <div style={{ fontSize:12, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{p.l}</div>
                  <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:2, fontWeight:500 }}>{p.cal} · {p.p}p / {p.c}c / {p.f}f</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {[
            { k:"cal",   l:"Calories",      u:"" },
            { k:"p",     l:"Protein",       u:"g" },
            { k:"c",     l:"Carbs",         u:"g" },
            { k:"f",     l:"Fat",           u:"g" },
            { k:"fib",   l:"Fiber",         u:"g" },
            { k:"water", l:"Water (cups)",  u:"" },
          ].map(field => (
            <div key={field.k}>
              <label style={LS}>{field.l}</label>
              <div style={{ display:"flex", gap:6 }}>
                <input type="number" value={g[field.k]} onChange={e=>setG({...g, [field.k]:parseInt(e.target.value)||0})} style={{...IS, flex:2}}/>
                {field.u && <div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", background:C.card, border:`1px solid ${C.border}`, borderRadius:9, color:C.mutedHi, fontSize:12, fontFamily:C.font, fontWeight:600 }}>{field.u}</div>}
              </div>
            </div>
          ))}
        </div>

        <button onClick={save} style={{
          width:"100%", marginTop:14,
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          color:"#000", padding:"13px", borderRadius:11, border:"none", cursor:"pointer",
          fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          boxShadow:"0 0 16px var(--accent-glow)",
        }}>Save Goals</button>
      </div>
    </div>
  );
}

function BloodworkScreen() {
  const [tab, setTab]                 = useState("overview");
  const [openMarker, setOpenMarker]   = useState(null);
  const [showUpload, setShowUpload]   = useState(false);
  const [showManual, setShowManual]   = useState(false);
  const [justSaved, setJustSaved]     = useState(null);
  // User-uploaded draws live in localStorage so labs persist across sessions.
  // Each draw: { id, date, label, values:{markerId:number}, source }
  const [uploadedDraws, setUploadedDraws] = usePersistentState("bloodworkDraws", []);
  // Sort uploads chronologically (oldest → newest) so the latest is at the end
  const draws = [...uploadedDraws].sort((a,b) => (a.date||"").localeCompare(b.date||""));
  const [draw, setDraw]               = useState(0);
  const [comparePre, setComparePre]   = useState(0);
  const [compareOn, setCompareOn]     = useState(0);

  // Keep selection valid as draws array changes
  useEffect(() => {
    if (draws.length === 0) { setDraw(0); setCompareOn(0); setComparePre(0); return; }
    if (draw >= draws.length) setDraw(draws.length - 1);
    if (compareOn >= draws.length) setCompareOn(draws.length - 1);
    if (comparePre >= draws.length) setComparePre(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draws.length]);

  const TABS = [
    { id:"overview", l:"Overview" },
    { id:"panels",   l:"Panels"   },
    { id:"compare",  l:"Compare"  },
    { id:"insights", l:"Insights" },
  ];

  // Helper: read marker value from a saved draw
  const readVal = (drawIdx, markerId) => {
    const d = draws[drawIdx];
    if (!d || !d.values) return null;
    const v = d.values[markerId];
    return (typeof v === "number" && !isNaN(v)) ? v : null;
  };

  // Compute summary against the most recent draw
  const allMarkers = BLOODWORK_PANELS.flatMap(p => p.markers.map(m => ({...m, panelId: p.id, panelColor: p.color, panelLabel: p.label})));
  const flagged = draws.length === 0 ? [] : allMarkers.filter(m => {
    const v = readVal(draw, m.id);
    if (v === null) return false;
    const s = markerStatus(v, m.range);
    return s !== "ok" && s !== "borderline-low" && s !== "borderline-high";
  });
  const borderline = draws.length === 0 ? [] : allMarkers.filter(m => {
    const v = readVal(draw, m.id);
    if (v === null) return false;
    const s = markerStatus(v, m.range);
    return s === "borderline-low" || s === "borderline-high";
  });
  const haveCount = draws.length === 0 ? 0 : allMarkers.filter(m => readVal(draw, m.id) !== null).length;
  const inRange = haveCount - flagged.length - borderline.length;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      {/* Header */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end" }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Health</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Bloodwork</div>
        </div>
        <button onClick={()=>setShowUpload(true)} style={{
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          color:"#000", border:"none", borderRadius:10, padding:"8px 12px", cursor:"pointer",
          fontSize:11.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          display:"flex", alignItems:"center", gap:5,
          boxShadow:"0 0 12px var(--accent-glow)",
        }}>
          <Ic n="upload" s={13} col="#000" sw={2.5}/>
          Upload
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display:"flex", gap:4, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}` }}>
        {TABS.map(t => {
          const active = tab===t.id;
          return (
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              flex:1,
              background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
              color: active ? "#000" : C.mutedHi,
              border:"none", borderRadius:8, padding:"9px 4px", cursor:"pointer",
              fontSize:11, fontWeight:700, letterSpacing:"-0.005em", fontFamily:C.font,
              boxShadow: active ? "0 0 12px var(--accent-glow)" : "none",
              transition:"all 200ms ease",
            }}>{t.l}</button>
          );
        })}
      </div>

      <div key={tab} style={{ animation:"pageEnter 280ms cubic-bezier(0.16, 1, 0.3, 1)" }}>
        {draws.length === 0 && (
          <div style={{
            background:C.card, border:`1px dashed ${C.border}`, borderRadius:14,
            padding:"32px 18px", textAlign:"center",
          }}>
            <div style={{ display:"flex", justifyContent:"center", marginBottom:12 }}>
              <Mascot pose="idle" size={88}/>
            </div>
            <div style={{ fontSize:14, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>No bloodwork yet</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:5, fontFamily:C.font, lineHeight:1.55, maxWidth:280, marginLeft:"auto", marginRight:"auto" }}>
              Upload a lab PDF or enter values manually to start tracking trends.
            </div>
            <button onClick={()=>setShowUpload(true)} style={{
              marginTop:18,
              background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
              color:"#000", border:"none", borderRadius:11, padding:"11px 18px", cursor:"pointer",
              fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow:"0 0 14px var(--accent-glow)",
              display:"inline-flex", alignItems:"center", gap:7,
            }}>
              <Ic n="upload" s={14} col="#000" sw={2.5}/>
              Add your first lab
            </button>
          </div>
        )}
        {draws.length > 0 && tab === "overview" && (
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {/* Draw selector */}
            <div style={{ display:"flex", gap:6, overflowX:"auto", paddingBottom:2 }}>
              {draws.map((d, i) => {
                const active = draw === i;
                return (
                  <button key={d.id} onClick={()=>setDraw(i)} style={{
                    flexShrink:0,
                    background: active ? "var(--accent-dim)" : C.card,
                    color: active ? "var(--accent)" : C.mutedHi,
                    border: `1px solid ${active ? "var(--accent-line)" : C.border}`,
                    borderRadius:10, padding:"7px 11px", cursor:"pointer",
                    fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
                    transition:"all 200ms ease", textAlign:"left",
                  }}>
                    <div style={{ fontWeight:800 }}>{d.label}</div>
                    <div style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1 }}>{d.date}</div>
                  </button>
                );
              })}
            </div>

            {/* Summary card */}
            <div style={{
              background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
              border:`1px solid ${C.border}`, borderRadius:16,
              padding:"16px", position:"relative", overflow:"hidden",
            }}>
              <div style={{ position:"absolute", top:-40, right:-40, width:160, height:160, background:`radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)`, pointerEvents:"none" }}/>
              <div style={{ position:"relative", display:"flex", justifyContent:"space-between", marginBottom:14 }}>
                <div>
                  <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Latest Draw</div>
                  <div style={{ fontSize:15, color:C.white, fontWeight:800, fontFamily:C.font, marginTop:3, letterSpacing:"-0.015em" }}>{draws[draw].label}</div>
                  <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.mono, marginTop:1 }}>{draws[draw].date}</div>
                </div>
                <div style={{ fontSize:30, fontWeight:800, color:flagged.length>0?"#ef4444":"var(--accent)", fontFamily:C.font, letterSpacing:"-0.04em" }}>{flagged.length}</div>
              </div>
              <div style={{ display:"flex", gap:6, position:"relative" }}>
                <SummaryStat label="In range"   count={inRange}        color="#10b981"/>
                <SummaryStat label="Borderline" count={borderline.length} color="#f59e0b"/>
                <SummaryStat label="Flagged"    count={flagged.length} color="#ef4444"/>
              </div>
            </div>

            {/* Quick actions */}
            <div style={{ display:"flex", gap:8 }}>
              <ActionTile icon="upload" label="Upload Lab" sublabel="PDF, photo, screenshot" onClick={()=>setShowUpload(true)}/>
              <ActionTile icon="plus"   label="Manual Entry" sublabel="Type values yourself" onClick={()=>setShowManual(true)}/>
            </div>

            {/* Flagged markers preview */}
            {flagged.length > 0 && (
              <div>
                <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font, marginBottom:8 }}>Out of range</div>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {flagged.slice(0, 4).map(m => (
                    <FlaggedMarkerCard key={m.id} marker={m} drawIdx={draw} draws={draws}/>
                  ))}
                </div>
              </div>
            )}

            {/* AI insights teaser */}
            <div style={{
              background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
              border:`1px solid var(--accent-line)`, borderRadius:14,
              padding:"14px",
            }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:9 }}>
                <div style={{ width:32, height:32, borderRadius:9, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                  <Ic n="spark" s={15} col="var(--accent)"/>
                </div>
                <div>
                  <div style={{ fontSize:13, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>AI Insights</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, marginTop:1 }}>Personalized recommendations from your bloodwork</div>
                </div>
              </div>
              <button onClick={()=>setTab("insights")} style={{
                width:"100%", background:"transparent",
                color:"var(--accent)", border:"1px solid var(--accent-line)",
                borderRadius:9, padding:"9px", cursor:"pointer",
                fontSize:11.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              }}>
                View {flagged.length + borderline.length} insights
              </button>
            </div>
          </div>
        )}

        {draws.length > 0 && tab === "panels" && (
          <div style={{ display:"flex", flexDirection:"column", gap:10, marginTop:10 }}>
            {BLOODWORK_PANELS.map((panel, idx) => {
              const flaggedInPanel = panel.markers.filter(m => {
                const s = markerStatus(readVal(draw, m.id) ?? 0, m.range);
                return s !== "ok" && !s.startsWith("borderline");
              }).length;
              return (
                <div key={panel.id} style={{
                  background:C.card, border:`1px solid ${C.border}`, borderRadius:14,
                  overflow:"hidden",
                  animation:`pageEnter 320ms cubic-bezier(0.16, 1, 0.3, 1) ${idx*40}ms backwards`,
                }}>
                  <div style={{ display:"flex", alignItems:"center", gap:11, padding:"12px 14px", borderBottom:`1px solid ${C.sub}` }}>
                    <div style={{
                      width:34, height:34, borderRadius:10,
                      background:`${panel.color}22`, border:`1px solid ${panel.color}55`,
                      display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0,
                    }}>
                      <Ic n={panel.icon} s={16} col={panel.color} sw={2}/>
                    </div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:13.5, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{panel.label}</div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.font }}>{panel.markers.length} markers</div>
                    </div>
                    {flaggedInPanel > 0 && (
                      <span style={{ fontSize:10, color:"#ef4444", background:"rgba(239,68,68,0.12)", border:"1px solid rgba(239,68,68,0.28)", padding:"3px 8px", borderRadius:5, fontWeight:800, letterSpacing:"0.05em", textTransform:"uppercase" }}>{flaggedInPanel} flagged</span>
                    )}
                  </div>
                  <div style={{ display:"flex", flexDirection:"column" }}>
                    {panel.markers.map((m, mi) => (
                      <MarkerRow
                        key={m.id}
                        marker={m}
                        drawIdx={draw}
                        draws={draws}
                        isOpen={openMarker === m.id}
                        onToggle={()=>setOpenMarker(openMarker === m.id ? null : m.id)}
                        last={mi === panel.markers.length - 1}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {draws.length > 0 && tab === "compare" && (
          <div style={{ display:"flex", flexDirection:"column", gap:11, marginTop:10 }}>
            {/* Draw pickers */}
            <div style={{ display:"flex", gap:8 }}>
              <ComparePicker
                label="Pre-cycle"
                value={comparePre}
                onChange={setComparePre}
                accent="#22d3ee"
                draws={draws}
              />
              <ComparePicker
                label="On-cycle"
                value={compareOn}
                onChange={setCompareOn}
                accent="var(--accent)"
                draws={draws}
              />
            </div>

            {/* Comparison list — prioritized markers */}
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {allMarkers.filter(m => m.priority).map((m, i) => (
                <CompareRow key={m.id} marker={m} preIdx={comparePre} onIdx={compareOn} draws={draws} delay={i*50}/>
              ))}
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font, marginTop:6, marginBottom:3 }}>All other markers</div>
              {allMarkers.filter(m => !m.priority).map((m, i) => (
                <CompareRow key={m.id} marker={m} preIdx={comparePre} onIdx={compareOn} draws={draws} delay={i*30}/>
              ))}
            </div>
          </div>
        )}

        {draws.length > 0 && tab === "insights" && (
          <div style={{ display:"flex", flexDirection:"column", gap:10, marginTop:10 }}>
            {/* AI insight cards */}
            {flagged.concat(borderline).slice(0, 6).map((m, i) => (
              <InsightCard key={m.id} marker={m} drawIdx={draw} draws={draws} delay={i*60}/>
            ))}

            {/* Suggested markers */}
            <div style={{
              background:C.card, border:`1px solid ${C.border}`, borderRadius:14,
              padding:"14px", marginTop:6,
            }}>
              <div style={{ display:"flex", alignItems:"center", gap:9, marginBottom:10 }}>
                <Ic n="dna" s={16} col="var(--accent)"/>
                <div style={{ fontSize:13, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Suggested next markers</div>
              </div>
              <div style={{ fontSize:11.5, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5, marginBottom:10 }}>
                Based on your active stack and recent results, consider testing these on your next draw:
              </div>
              <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
                {[
                  { name:"IGF-1",       reason:"Track GH stack response" },
                  { name:"Lp(a)",       reason:"ApoB elevated — assess CV risk genetic component" },
                  { name:"Cortisol AM", reason:"Useful baseline for HPA axis" },
                ].map(s => (
                  <div key={s.name} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px", display:"flex", alignItems:"center", gap:9 }}>
                    <div style={{ width:5, height:5, borderRadius:"50%", background:"var(--accent)" }}/>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:12, fontWeight:700, color:C.white, fontFamily:C.font }}>{s.name}</div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.font }}>{s.reason}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* PCT recovery card */}
            <div style={{
              background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
              border:`1px solid var(--accent-line)`, borderRadius:14,
              padding:"14px",
            }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
                <Ic n="shield" s={16} col="var(--accent)"/>
                <div style={{ fontSize:13, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Recovery markers</div>
              </div>
              <div style={{ fontSize:11.5, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5 }}>
                When you transition to PCT, DOSR will automatically prioritize LH, FSH, Total T, and SHBG to track HPTA recovery.
              </div>
            </div>
          </div>
        )}
      </div>

      {showUpload && <BloodworkUploadSheet onClose={()=>setShowUpload(false)} onSave={(draw)=>{
        setUploadedDraws(prev => [...prev, { id:`u${Date.now()}`, ...draw }]);
        setJustSaved(draw.label || "Lab Upload");
        setTimeout(()=>setJustSaved(null), 2400);
      }}/>}
      {justSaved && (
        <div style={{
          position:"absolute", top:64, left:18, right:18, zIndex:54,
          background:"var(--accent-dim)", border:"1px solid var(--accent-line)",
          borderRadius:11, padding:"10px 13px",
          display:"flex", alignItems:"center", gap:9,
          animation:"slideUp 280ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          boxShadow:"0 0 18px var(--accent-glow)",
        }}>
          <Ic n="check" s={14} col="var(--accent)" sw={2.5}/>
          <span style={{ fontSize:11.5, color:"var(--accent)", fontFamily:C.font, fontWeight:800, letterSpacing:"-0.01em" }}>
            {justSaved} saved · {uploadedDraws.length + 1} uploaded
          </span>
        </div>
      )}
      {showManual && <ManualEntrySheet onClose={()=>setShowManual(false)}/>}
    </div>
  );
}

function SummaryStat({ label, count, color }) {
  return (
    <div style={{
      flex:1, background:C.surface, border:`1px solid ${C.border}`, borderRadius:11,
      padding:"10px 8px", textAlign:"center",
    }}>
      <div style={{ fontSize:18, fontWeight:800, color, fontFamily:C.font, letterSpacing:"-0.025em" }}>{count}</div>
      <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", marginTop:2, fontFamily:C.font }}>{label}</div>
    </div>
  );
}

function ActionTile({ icon, label, sublabel, onClick }) {
  return (
    <button onClick={onClick} style={{
      flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:12,
      padding:"13px 11px", cursor:"pointer", textAlign:"left",
      display:"flex", flexDirection:"column", gap:6,
      transition:"border-color 220ms ease, transform 200ms ease",
    }}
      onMouseDown={e=>e.currentTarget.style.transform="scale(0.97)"}
      onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}
      onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
    >
      <div style={{ width:28, height:28, borderRadius:8, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center" }}>
        <Ic n={icon} s={14} col="var(--accent)" sw={2}/>
      </div>
      <div>
        <div style={{ fontSize:12.5, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{label}</div>
        <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font, lineHeight:1.35 }}>{sublabel}</div>
      </div>
    </button>
  );
}

function FlaggedMarkerCard({ marker, drawIdx, draws = [] }) {
  const d = draws[drawIdx];
  const value = (d && d.values && typeof d.values[marker.id] === "number") ? d.values[marker.id] : null;
  if (value === null) return null;
  const status = markerStatus(value, marker.range);
  const color = statusColor(status);
  return (
    <div style={{
      background:C.card, border:`1px solid ${color}55`, borderRadius:11,
      padding:"10px 12px",
      display:"flex", alignItems:"center", gap:11,
    }}>
      <div style={{ width:6, height:36, borderRadius:3, background:color, flexShrink:0 }}/>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:12.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{marker.name}</div>
        <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>
          Range: {marker.range[0]}–{marker.range[1]} {marker.unit}
        </div>
      </div>
      <div style={{ textAlign:"right", flexShrink:0 }}>
        <div style={{ fontSize:14, fontWeight:800, color, fontFamily:C.mono, letterSpacing:"-0.02em" }}>{value}</div>
        <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase", marginTop:1, fontFamily:C.font }}>{statusLabel(status)}</div>
      </div>
    </div>
  );
}

function MarkerRow({ marker, drawIdx, isOpen, onToggle, last, draws = [] }) {
  const d = draws[drawIdx];
  const value = (d && d.values && typeof d.values[marker.id] === "number") ? d.values[marker.id] : null;
  if (value === null) return null;
  const status = markerStatus(value, marker.range);
  const color = statusColor(status);
  const [min, max] = marker.range;
  const span = max - min;
  // For the bar, clamp a bit beyond range
  const visMin = min - span * 0.15;
  const visMax = max + span * 0.15;
  const visSpan = visMax - visMin;
  const fill = Math.max(0, Math.min(1, (value - visMin) / visSpan));
  const minPct = ((min - visMin) / visSpan) * 100;
  const maxPct = ((max - visMin) / visSpan) * 100;

  return (
    <div style={{ borderBottom: last ? "none" : `1px solid ${C.sub}` }}>
      <button onClick={onToggle} style={{
        width:"100%", background:"none", border:"none", padding:"11px 14px", cursor:"pointer",
        display:"flex", alignItems:"center", gap:11, textAlign:"left",
      }}>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:"flex", alignItems:"center", gap:6 }}>
            <span style={{ fontSize:12.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{marker.name}</span>
            {marker.priority && <span style={{ fontSize:8.5, color:"var(--accent)", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", padding:"1.5px 5px", borderRadius:4, fontWeight:800, letterSpacing:"0.05em", textTransform:"uppercase" }}>Priority</span>}
          </div>
          {/* Range bar */}
          <div style={{ position:"relative", height:6, background:C.bg, borderRadius:3, marginTop:8, overflow:"hidden" }}>
            <div style={{
              position:"absolute",
              left:`${minPct}%`, width:`${maxPct - minPct}%`,
              top:0, bottom:0,
              background:"rgba(16,185,129,0.18)",
              borderRadius:3,
            }}/>
            <div style={{
              position:"absolute",
              left:`${fill * 100}%`,
              top:-2, bottom:-2,
              width:3, transform:"translateX(-50%)",
              background:color, borderRadius:2,
              boxShadow:`0 0 6px ${color}`,
            }}/>
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", marginTop:5 }}>
            <span style={{ fontSize:9.5, color:C.muted, fontFamily:C.mono, fontWeight:600 }}>{min}</span>
            <span style={{ fontSize:9.5, color:C.muted, fontFamily:C.mono, fontWeight:600 }}>{max} {marker.unit}</span>
          </div>
        </div>
        <div style={{ textAlign:"right", flexShrink:0, minWidth:60 }}>
          <div style={{ fontSize:14, fontWeight:800, color, fontFamily:C.mono, letterSpacing:"-0.02em" }}>{value}</div>
          <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase", marginTop:1, fontFamily:C.font }}>{statusLabel(status)}</div>
        </div>
        <div style={{ flexShrink:0, color:C.muted, transform: isOpen?"rotate(180deg)":"rotate(0)", transition:"transform 200ms ease" }}>
          <Ic n="chevD" s={14} col={C.muted}/>
        </div>
      </button>
      {isOpen && (
        <div style={{ padding:"0 14px 12px", animation:"slideUp 220ms ease" }}>
          {/* Trend chart */}
          <Sparkline values={marker.values} range={marker.range}/>
          {marker.alert && (
            <div style={{
              background:"rgba(239,68,68,0.08)", border:"1px solid rgba(239,68,68,0.25)",
              borderRadius:9, padding:"8px 10px", marginTop:9,
              display:"flex", alignItems:"flex-start", gap:8,
            }}>
              <Ic n="info" s={13} col="#ef4444"/>
              <div style={{ fontSize:11, color:"#fca5a5", fontFamily:C.font, lineHeight:1.45 }}>{marker.alert}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Sparkline({ values, range, draws = [] }) {
  if (!values || values.length === 0) return null;
  const W = 320, H = 80, P = 12;
  const n = values.length;
  const min = Math.min(...values, range[0]);
  const max = Math.max(...values, range[1]);
  const span = max - min || 1;
  const points = values.map((v, i) => {
    const x = P + (i / Math.max(n - 1, 1)) * (W - 2 * P);
    const y = H - P - ((v - min) / span) * (H - 2 * P);
    return [x, y];
  });
  const path = points.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");

  const yMin = H - P - ((range[1] - min) / span) * (H - 2 * P);
  const yMax = H - P - ((range[0] - min) / span) * (H - 2 * P);

  return (
    <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px", marginTop:6 }}>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <rect x={P} y={yMin} width={W - 2*P} height={yMax - yMin} fill="rgba(16,185,129,0.08)" stroke="rgba(16,185,129,0.2)" strokeWidth="0.5" strokeDasharray="2 3"/>
        <path d={path} stroke="var(--accent)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
        {points.map((p, i) => {
          const status = markerStatus(values[i], range);
          const col = statusColor(status);
          return (
            <g key={i}>
              <circle cx={p[0]} cy={p[1]} r="5" fill={C.bg} stroke={col} strokeWidth="2"/>
              <circle cx={p[0]} cy={p[1]} r="2" fill={col}/>
            </g>
          );
        })}
      </svg>
      <div style={{ display:"flex", justifyContent:"space-between", marginTop:6 }}>
        {draws.map((d, i) => (
          <div key={d.id || i} style={{ flex:1, textAlign:"center" }}>
            <div style={{ fontSize:10, color:C.text, fontWeight:700, fontFamily:C.mono }}>{values[i]}</div>
            <div style={{ fontSize:8.5, color:C.mutedHi, marginTop:1, fontFamily:C.font, fontWeight:600 }}>{(d.date || "").split(" ").slice(0,2).join(" ")}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ComparePicker({ label, value, onChange, accent, draws = [] }) {
  return (
    <div style={{
      flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
      padding:"10px 12px",
    }}>
      <div style={{ fontSize:9.5, fontWeight:800, color:accent, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font, marginBottom:8 }}>{label}</div>
      <select value={value} onChange={e=>onChange(parseInt(e.target.value, 10))} style={{
        width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:8,
        padding:"8px 10px", color:C.white, fontSize:11.5, outline:"none",
        fontFamily:C.font, fontWeight:600, cursor:"pointer",
      }}>
        {draws.map((d, i) => (
          <option key={d.id || i} value={i}>{d.date} · {d.label || "Lab"}</option>
        ))}
      </select>
    </div>
  );
}

function CompareRow({ marker, preIdx, onIdx, draws = [], delay=0 }) {
  const readVal = (idx) => {
    const d = draws[idx];
    if (!d || !d.values) return null;
    const v = d.values[marker.id];
    return (typeof v === "number" && !isNaN(v)) ? v : null;
  };
  const pre = readVal(preIdx);
  const on  = readVal(onIdx);
  if (pre === null || on === null) return null;
  const change = on - pre;
  const pct = pre !== 0 ? (change / pre) * 100 : 0;
  const preStatus = markerStatus(pre, marker.range);
  const onStatus  = markerStatus(on, marker.range);
  const direction = change > 0 ? "up" : change < 0 ? "down" : "flat";
  const goodDirection = onStatus === "ok" ? true : preStatus === "ok" ? false : null;
  const arrow = direction === "up" ? "↑" : direction === "down" ? "↓" : "→";
  const changeColor = goodDirection === true ? "#10b981" : goodDirection === false ? "#ef4444" : C.mutedHi;

  return (
    <div style={{
      background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
      padding:"11px 13px",
      animation:`pageEnter 320ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms backwards`,
    }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:8 }}>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:12.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{marker.name}</div>
          <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>{marker.panelLabel} · {marker.unit}</div>
        </div>
        <div style={{ fontSize:13, fontWeight:800, color:changeColor, fontFamily:C.mono, letterSpacing:"-0.02em" }}>
          {arrow} {Math.abs(pct).toFixed(0)}%
        </div>
      </div>
      <div style={{ display:"flex", gap:8 }}>
        <div style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 9px" }}>
          <div style={{ fontSize:9, color:"#22d3ee", fontWeight:800, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font }}>Pre</div>
          <div style={{ fontSize:13, fontWeight:800, color:statusColor(preStatus), fontFamily:C.mono, letterSpacing:"-0.02em", marginTop:1 }}>{pre}</div>
        </div>
        <div style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 9px" }}>
          <div style={{ fontSize:9, color:"var(--accent)", fontWeight:800, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font }}>On</div>
          <div style={{ fontSize:13, fontWeight:800, color:statusColor(onStatus), fontFamily:C.mono, letterSpacing:"-0.02em", marginTop:1 }}>{on}</div>
        </div>
      </div>
    </div>
  );
}

function InsightCard({ marker, drawIdx, delay=0, draws = [] }) {
  const d = draws[drawIdx];
  const value = (d && d.values && typeof d.values[marker.id] === "number") ? d.values[marker.id] : null;
  if (value === null) return null;
  const status = markerStatus(value, marker.range);
  const color = statusColor(status);
  const isHigh = status.startsWith("high") || status === "borderline-high";

  // Generate contextual recommendation
  let recommendation = marker.alert || "";
  if (!recommendation) {
    if (marker.id === "ldl") recommendation = "LDL elevated — consider Berberine 500mg 2x daily, increase soluble fiber";
    else if (marker.id === "alt" || marker.id === "ast") recommendation = "Liver enzymes elevated — TUDCA 500mg/day during cycle, ensure hydration";
    else if (marker.id === "hct") recommendation = "Hematocrit high — consider therapeutic phlebotomy, hydration, lower test dose";
    else if (marker.id === "e2") recommendation = "E2 high relative to T — consider AI dose adjustment or split test injection";
    else if (isHigh) recommendation = `${marker.name} elevated — discuss with your provider`;
    else recommendation = `${marker.name} below range — investigate underlying cause`;
  }

  return (
    <div style={{
      background:C.card, border:`1px solid ${color}55`, borderRadius:13,
      padding:"13px 14px",
      animation:`pageEnter 360ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms backwards`,
    }}>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
        <div style={{
          width:32, height:32, borderRadius:9,
          background:`${color}22`, border:`1px solid ${color}55`,
          display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0,
        }}>
          <Ic n="warn" s={15} col={color}/>
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:13, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{marker.name}</div>
          <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>{value} {marker.unit} · Range {marker.range[0]}–{marker.range[1]}</div>
        </div>
        <span style={{ fontSize:9.5, color, background:`${color}1a`, border:`1px solid ${color}55`, padding:"3px 8px", borderRadius:5, fontWeight:800, letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font, whiteSpace:"nowrap" }}>{statusLabel(status)}</span>
      </div>
      <div style={{ fontSize:12, color:C.text, lineHeight:1.5, fontFamily:C.font }}>
        {recommendation}
      </div>
    </div>
  );
}

function BloodworkUploadSheet({ onClose, onSave }) {
  const [stage, setStage]         = useState("pick"); // pick | scanning | review | manual
  const [filename, setFilename]   = useState("");
  const [extracted, setExtracted] = useState({});
  const [drawDate, setDrawDate]   = useState(new Date().toISOString().split("T")[0]);
  const [drawLabel, setDrawLabel] = useState("");
  const [scanError, setScanError] = useState("");
  const fileRef = useRef(null);

  // Pattern map: each marker matches common textual representations from major
  // US lab providers (Quest, LabCorp, Marek/Rupa, Boston Heart). Patterns are
  // lenient — they look for the marker name, then the first numeric value within
  // ~80 chars after it, ignoring units/range columns.
  const MARKER_PATTERNS = [
    // Hormones
    { id:"tt",   patterns:[/testosterone[,\s]+total[^0-9-]{0,40}([0-9]{2,4}(?:\.[0-9]+)?)/i, /total\s+testosterone[^0-9-]{0,40}([0-9]{2,4}(?:\.[0-9]+)?)/i] },
    { id:"ft",   patterns:[/free\s+testosterone[^0-9-]{0,40}([0-9]{1,4}(?:\.[0-9]+)?)/i, /testosterone[,\s]+free[^0-9-]{0,40}([0-9]{1,4}(?:\.[0-9]+)?)/i] },
    { id:"e2",   patterns:[/estradiol(?:\s+sensitive)?[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i, /\bE2\b[^0-9-]{0,30}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
    { id:"shbg", patterns:[/shbg|sex\s+hormone\s+binding[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
    { id:"dht",  patterns:[/dihydrotestosterone|\bdht\b[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
    { id:"prl",  patterns:[/prolactin[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
    { id:"lh",   patterns:[/\blh\b|luteinizing\s+hormone[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
    { id:"fsh",  patterns:[/\bfsh\b|follicle\s+stimulating[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
    { id:"prg",  patterns:[/progesterone[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
    // Lipids
    { id:"chol", patterns:[/cholesterol[,\s]+total|total\s+cholesterol[^0-9-]{0,40}([0-9]{2,4})/i] },
    { id:"ldl",  patterns:[/\bldl\b(?:\s+cholesterol)?[^0-9-]{0,40}([0-9]{2,3})/i] },
    { id:"hdl",  patterns:[/\bhdl\b(?:\s+cholesterol)?[^0-9-]{0,40}([0-9]{2,3})/i] },
    { id:"trig", patterns:[/triglycerides?[^0-9-]{0,40}([0-9]{2,4})/i] },
    // Liver
    { id:"alt",  patterns:[/\balt\b|alanine[^0-9-]{0,40}([0-9]{1,3})/i] },
    { id:"ast",  patterns:[/\bast\b|aspartate[^0-9-]{0,40}([0-9]{1,3})/i] },
    { id:"ggt",  patterns:[/\bggt\b|gamma[^0-9-]{0,40}([0-9]{1,3})/i] },
    // Glucose
    { id:"glucose", patterns:[/glucose(?:\s+fasting)?[^0-9-]{0,40}([0-9]{2,3})/i] },
    { id:"a1c",  patterns:[/a1c|hemoglobin\s+a1c[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
    // CBC
    { id:"hct",  patterns:[/hematocrit|\bhct\b[^0-9-]{0,40}([0-9]{2}(?:\.[0-9]+)?)/i] },
    { id:"hgb",  patterns:[/hemoglobin|\bhgb\b[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
    // Inflammation
    { id:"crp",  patterns:[/\bcrp\b|c-reactive[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
  ];

  const extractFromText = (text) => {
    const found = {};
    MARKER_PATTERNS.forEach(({ id, patterns }) => {
      for (const p of patterns) {
        const m = text.match(p);
        if (m && m[1]) {
          const val = parseFloat(m[1]);
          if (!isNaN(val) && val > 0) { found[id] = val; break; }
        }
      }
    });
    return found;
  };

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFilename(f.name);
    setScanError("");
    setStage("scanning");

    const ext = f.name.toLowerCase().split(".").pop();
    try {
      let text = "";

      if (ext === "txt" || ext === "csv" || f.type === "text/plain" || f.type === "text/csv") {
        // Plain text: read directly
        text = await f.text();
      } else if (ext === "pdf" || f.type === "application/pdf") {
        // PDF: try to read the raw bytes and pull the text-stream content.
        // This works for PDFs with a text layer (most lab portal exports).
        // It will not work for scanned image-PDFs; those fall back to manual.
        const buf = await f.arrayBuffer();
        const bytes = new Uint8Array(buf);
        // Decode as latin-1 to keep byte sequences intact, then pull readable substrings
        let raw = "";
        for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i]);
        // Extract text stream content between BT...ET markers (Begin/End Text in PDF)
        const textMatches = raw.match(/BT\s+([\s\S]*?)\s+ET/g) || [];
        text = textMatches.map(t => t.replace(/[^\x20-\x7E\s]/g, " ")).join(" ");
        // Also pull anything in parentheses (PDF text strings) as a fallback
        const parenMatches = raw.match(/\(([\x20-\x7E]{2,})\)/g) || [];
        text += " " + parenMatches.map(p => p.slice(1, -1)).join(" ");
      } else if (f.type.startsWith("image/")) {
        // Image: in-browser OCR isn't available without a heavy library or API.
        // Fall through to manual entry.
        setScanError("Image files need OCR (not yet available offline). Tap below for manual entry.");
        setStage("pick");
        return;
      } else {
        setScanError("Unsupported file format. Use PDF, TXT, or CSV.");
        setStage("pick");
        return;
      }

      const found = extractFromText(text);
      if (Object.keys(found).length === 0) {
        setScanError("Couldn't read any markers from this file. The PDF may be a scanned image — try manual entry.");
        setStage("pick");
        return;
      }
      setExtracted(found);
      setStage("review");
    } catch (err) {
      setScanError("Failed to read the file. Try a different export or use manual entry.");
      setStage("pick");
    }
  };

  // Map extracted marker ids → marker meta from BLOODWORK_PANELS
  const allMarkers = BLOODWORK_PANELS.flatMap(p => p.markers.map(m => ({...m, panelLabel:p.label, panelColor:p.color})));
  const reviewItems = Object.entries(extracted)
    .map(([id, val]) => ({ id, val, m: allMarkers.find(x => x.id === id) }))
    .filter(x => x.m);

  const updateValue = (id, val) => {
    const num = parseFloat(val);
    setExtracted(prev => ({ ...prev, [id]: isNaN(num) ? val : num }));
  };

  const save = () => {
    if (!onSave) { onClose(); return; }
    onSave({
      date: drawDate,
      label: drawLabel.trim() || "Lab Upload",
      values: extracted,
      source: filename || "Manual entry",
    });
    onClose();
  };

  const startManual = () => {
    setExtracted({});
    setFilename("");
    setStage("manual");
  };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:55, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:C.surface, borderRadius:"24px 24px 0 0",
        padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none",
        animation:"slideUp 320ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        maxHeight:"88%", overflowY:"auto",
      }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 18px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:18 }}>
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>
              {stage === "pick" ? "Add Lab Results" : stage === "scanning" ? "Reading…" : stage === "manual" ? "Manual Entry" : "Review Extracted"}
            </div>
            <div style={{ fontSize:12, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>
              {stage === "pick" ? "Upload a PDF or enter values manually" : stage === "scanning" ? filename : stage === "manual" ? "Type values from your lab report" : `${reviewItems.length} markers detected`}
            </div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:32, height:32, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={14}/>
          </button>
        </div>

        {stage === "pick" && (
          <>
            <input ref={fileRef} type="file" accept=".pdf,.txt,.csv,application/pdf,text/plain,text/csv" style={{ display:"none" }} onChange={handleFile}/>

            <button onClick={()=>fileRef.current?.click()} style={{
              width:"100%", background:C.card, border:`1px dashed var(--accent-line)`, borderRadius:14,
              padding:"30px 18px", cursor:"pointer", marginBottom:10,
              display:"flex", flexDirection:"column", alignItems:"center", gap:10,
              transition:"border-color 200ms ease, background 200ms ease",
            }}
              onMouseEnter={e=>e.currentTarget.style.background=C.cardHi}
              onMouseLeave={e=>e.currentTarget.style.background=C.card}
            >
              <div style={{ width:54, height:54, borderRadius:14, background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`, border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                <Ic n="save" s={24} col="var(--accent)" sw={1.8}/>
              </div>
              <div style={{ textAlign:"center" }}>
                <div style={{ fontSize:14, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Upload lab PDF</div>
                <div style={{ fontSize:11, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>PDF or text export from Quest, LabCorp, Marek,<br/>or any portal. Markers extracted automatically.</div>
              </div>
            </button>

            <button onClick={startManual} style={{
              width:"100%", background:C.card, border:`1px solid ${C.border}`, borderRadius:12,
              padding:"12px 16px", cursor:"pointer", marginBottom:10,
              display:"flex", alignItems:"center", justifyContent:"center", gap:8,
              fontFamily:C.font,
            }}>
              <Ic n="edit" s={14} col={C.mutedHi}/>
              <span style={{ fontSize:12.5, color:C.text, fontWeight:700, letterSpacing:"-0.01em" }}>Or enter values manually</span>
            </button>

            {scanError && (
              <div style={{ display:"flex", alignItems:"flex-start", gap:8, padding:"10px 12px", background:"rgba(251,113,133,0.08)", border:"1px solid rgba(251,113,133,0.3)", borderRadius:11, marginBottom:8 }}>
                <Ic n="warn" s={13} col="#fb7185"/>
                <span style={{ fontSize:11, color:"#fb7185", fontFamily:C.font, lineHeight:1.4, fontWeight:600 }}>{scanError}</span>
              </div>
            )}

            <div style={{ display:"flex", alignItems:"flex-start", gap:8, padding:"10px 12px", background:C.card, border:`1px solid ${C.border}`, borderRadius:11 }}>
              <Ic n="info" s={13} col={C.mutedHi}/>
              <span style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, lineHeight:1.45 }}>
                Works best on text-based lab PDFs (most online portal exports). Scanned image PDFs aren't yet readable on-device — use manual entry for those.
              </span>
            </div>
          </>
        )}

        {stage === "scanning" && (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"center", padding:"18px 0 24px", gap:14 }}>
            <Mascot pose="scanning" size={108}/>
            <div style={{ fontSize:14, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Reading marker values…</div>
            <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.mono }}>{filename}</div>
            <div style={{ width:"60%", height:4, borderRadius:2, background:C.sub, overflow:"hidden", marginTop:6 }}>
              <div style={{
                height:"100%", width:"30%",
                background:`linear-gradient(90deg, transparent, var(--accent), transparent)`,
                animation:"shimmer 1.2s linear infinite",
              }}/>
            </div>
          </div>
        )}

        {stage === "review" && (
          <>
            <div style={{ display:"flex", alignItems:"center", gap:9, padding:"10px 12px", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", borderRadius:11, marginBottom:14, animation:"pageEnter 360ms var(--ease-out-expo)" }}>
              <Ic n="check" s={14} col="var(--accent)" sw={2.5}/>
              <span style={{ fontSize:11.5, color:"var(--accent)", fontFamily:C.font, fontWeight:700, letterSpacing:"-0.01em" }}>
                Found {reviewItems.length} markers · review and edit, then save
              </span>
            </div>

            <div style={{ display:"flex", gap:10, marginBottom:12, animation:"pageEnter 360ms 80ms var(--ease-out-expo) backwards" }}>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font }}>Draw date</label>
                <input type="date" value={drawDate} onChange={e=>setDrawDate(e.target.value)} style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font }}/>
              </div>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font }}>Label (optional)</label>
                <input value={drawLabel} onChange={e=>setDrawLabel(e.target.value)} placeholder="e.g. Mid-cycle" style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font }}/>
              </div>
            </div>

            <div style={{ maxHeight:280, overflowY:"auto", display:"flex", flexDirection:"column", gap:5, marginBottom:14 }}>
              {reviewItems.map(({id, val, m}, idx) => {
                const status = markerStatus(val, m.range);
                const sColor = status === "low" || status === "high" ? "#fb7185" : status === "ok" ? "#10b981" : "#fbbf24";
                return (
                  <div key={id} style={{
                    display:"flex", justifyContent:"space-between", alignItems:"center", padding:"9px 12px", gap:8,
                    background:C.card, border:`1px solid ${C.border}`, borderRadius:9,
                    animation:`pageEnter 360ms ${140 + idx * 45}ms var(--ease-out-expo) backwards`,
                  }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:11.5, color:C.text, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em" }}>{m.name}</div>
                      <div style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1 }}>
                        {m.panelLabel} · ref {m.range[0]}-{m.range[1]} {m.unit}
                      </div>
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:4, flexShrink:0 }}>
                      <input
                        type="number"
                        step="any"
                        value={val}
                        onChange={e=>updateValue(id, e.target.value)}
                        style={{
                          width:64, textAlign:"right",
                          background:C.bg, border:`1px solid ${sColor}55`, borderRadius:6,
                          padding:"5px 7px", color:sColor, fontSize:12.5, fontWeight:700,
                          fontFamily:C.mono, outline:"none",
                        }}
                      />
                      <span style={{ fontSize:9, color:C.mutedHi, fontWeight:500 }}>{m.unit}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <button onClick={save} style={{
              width:"100%",
              background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
              color:"#000", padding:"13px", borderRadius:12, border:"none", cursor:"pointer",
              fontSize:13.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow:"0 0 16px var(--accent-glow)",
            }}>Save to history</button>
          </>
        )}

        {stage === "manual" && (() => {
          const orderedMarkers = BLOODWORK_PANELS.flatMap(p => p.markers.map(m => ({ ...m, panelLabel: p.label, panelColor: p.color })));
          return (
            <>
              <div style={{ display:"flex", gap:10, marginBottom:12 }}>
                <div style={{ flex:1 }}>
                  <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font }}>Draw date</label>
                  <input type="date" value={drawDate} onChange={e=>setDrawDate(e.target.value)} style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font }}/>
                </div>
                <div style={{ flex:1 }}>
                  <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font }}>Label</label>
                  <input value={drawLabel} onChange={e=>setDrawLabel(e.target.value)} placeholder="e.g. Mid-cycle" style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font }}/>
                </div>
              </div>

              <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, marginBottom:10, lineHeight:1.45 }}>
                Type the values from your lab report. Leave blank what you don't have — only filled-in markers are saved.
              </div>

              <div style={{ maxHeight:340, overflowY:"auto", display:"flex", flexDirection:"column", gap:5, marginBottom:14 }}>
                {orderedMarkers.map((m) => {
                  const v = extracted[m.id];
                  const hasValue = v !== undefined && v !== null && v !== "";
                  const num = hasValue ? parseFloat(v) : NaN;
                  const status = !isNaN(num) ? markerStatus(num, m.range) : null;
                  const sColor = status === "low" || status === "high" ? "#fb7185" : status === "ok" ? "#10b981" : status ? "#fbbf24" : C.mutedHi;
                  return (
                    <div key={m.id} style={{
                      display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 12px", gap:8,
                      background:hasValue ? C.card : "transparent", border:`1px solid ${hasValue ? sColor+"55" : C.border}`, borderRadius:9,
                    }}>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:11.5, color:hasValue ? C.text : C.mutedHi, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em" }}>{m.name}</div>
                        <div style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1 }}>
                          {m.panelLabel} · ref {m.range[0]}-{m.range[1]} {m.unit}
                        </div>
                      </div>
                      <div style={{ display:"flex", alignItems:"center", gap:4, flexShrink:0 }}>
                        <input
                          type="number"
                          step="any"
                          value={v ?? ""}
                          onChange={e=>updateValue(m.id, e.target.value)}
                          placeholder="—"
                          style={{
                            width:60, textAlign:"right",
                            background:C.bg, border:`1px solid ${C.border}`, borderRadius:6,
                            padding:"5px 7px", color:sColor, fontSize:12.5, fontWeight:700,
                            fontFamily:C.mono, outline:"none",
                          }}
                        />
                        <span style={{ fontSize:9, color:C.mutedHi, fontWeight:500 }}>{m.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={save}
                disabled={Object.keys(extracted).length === 0}
                style={{
                  width:"100%",
                  background: Object.keys(extracted).length === 0 ? C.sub : `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                  color: Object.keys(extracted).length === 0 ? C.muted : "#000",
                  padding:"13px", borderRadius:12, border:"none",
                  cursor: Object.keys(extracted).length === 0 ? "default" : "pointer",
                  fontSize:13.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                  boxShadow: Object.keys(extracted).length === 0 ? "none" : "0 0 16px var(--accent-glow)",
                }}
              >
                {Object.keys(extracted).length === 0 ? "Enter at least one value" : `Save ${Object.keys(extracted).length} marker${Object.keys(extracted).length === 1 ? "" : "s"}`}
              </button>
            </>
          );
        })()}
      </div>
    </div>
  );
}

function ManualEntrySheet({ onClose }) {
  const [panel, setPanel] = useState("hormones");
  const selectedPanel = BLOODWORK_PANELS.find(p => p.id === panel);
  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:55, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:C.surface, borderRadius:"24px 24px 0 0",
        padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none",
        animation:"slideUp 320ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        maxHeight:"85%", overflowY:"auto",
      }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Manual Entry</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Type values from your lab report</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {/* Panel selector */}
        <div style={{ display:"flex", gap:5, marginBottom:14, overflowX:"auto", paddingBottom:2 }}>
          {BLOODWORK_PANELS.map(p => {
            const active = panel === p.id;
            return (
              <button key={p.id} onClick={()=>setPanel(p.id)} style={{
                flexShrink:0,
                background: active ? `${p.color}22` : C.card,
                color: active ? p.color : C.mutedHi,
                border:`1px solid ${active ? p.color+"55" : C.border}`,
                borderRadius:8, padding:"6px 10px", cursor:"pointer",
                fontSize:11, fontWeight:700, fontFamily:C.font,
                whiteSpace:"nowrap", transition:"all 200ms ease",
              }}>{p.label}</button>
            );
          })}
        </div>

        {/* Marker inputs */}
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {selectedPanel.markers.map(m => (
            <div key={m.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px", display:"flex", alignItems:"center", gap:10 }}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:12, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{m.name}</div>
                <div style={{ fontSize:9.5, color:C.mutedHi, marginTop:1, fontFamily:C.mono }}>Ref: {m.range[0]}–{m.range[1]}</div>
              </div>
              <input placeholder="Value" style={{
                width:80, background:C.bg, border:`1px solid ${C.border}`, borderRadius:8,
                padding:"7px 9px", color:C.white, fontSize:12, outline:"none", textAlign:"right",
                fontFamily:C.mono, fontWeight:600,
              }}/>
              <span style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, fontWeight:600, minWidth:42 }}>{m.unit}</span>
            </div>
          ))}
        </div>

        <button onClick={onClose} style={{
          width:"100%", marginTop:16,
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          color:"#000", border:"none", borderRadius:11,
          padding:"13px", cursor:"pointer",
          fontSize:13.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          boxShadow:"0 0 14px var(--accent-glow)",
        }}>
          Save Draw
        </button>
      </div>
    </div>
  );
}

// ─── INJECTION SITE TRACKER ───────────────────────────────────────────────────

// Site definitions — coordinates on a stylized 100x180 body SVG
// Front view positions; sides indicated for L/R pairs
const INJECTION_SITES = [
  // SubQ — soft tissue
  { id:"abd-ul",   name:"Upper Left Abdomen",      side:"L", route:"SubQ", view:"front", region:"abdomen", x:42, y:78,  preferred:["Semaglutide","Tirzepatide","BPC-157","HCG","Insulin"] },
  { id:"abd-ur",   name:"Upper Right Abdomen",     side:"R", route:"SubQ", view:"front", region:"abdomen", x:58, y:78,  preferred:["Semaglutide","Tirzepatide","BPC-157","HCG","Insulin"] },
  { id:"abd-ll",   name:"Lower Left Abdomen",      side:"L", route:"SubQ", view:"front", region:"abdomen", x:42, y:88,  preferred:["Semaglutide","Tirzepatide","BPC-157","HCG","Insulin"] },
  { id:"abd-lr",   name:"Lower Right Abdomen",     side:"R", route:"SubQ", view:"front", region:"abdomen", x:58, y:88,  preferred:["Semaglutide","Tirzepatide","BPC-157","HCG","Insulin"] },
  { id:"thigh-l",  name:"Left Thigh (SubQ)",       side:"L", route:"SubQ", view:"front", region:"thigh",   x:42, y:120, preferred:["BPC-157","TB-500","HCG","HGH"] },
  { id:"thigh-r",  name:"Right Thigh (SubQ)",      side:"R", route:"SubQ", view:"front", region:"thigh",   x:58, y:120, preferred:["BPC-157","TB-500","HCG","HGH"] },
  { id:"shoulder-l",name:"Left Shoulder (SubQ)",   side:"L", route:"SubQ", view:"front", region:"shoulder",x:32, y:48,  preferred:["Ipamorelin","CJC-1295","Selank"] },
  { id:"shoulder-r",name:"Right Shoulder (SubQ)",  side:"R", route:"SubQ", view:"front", region:"shoulder",x:68, y:48,  preferred:["Ipamorelin","CJC-1295","Selank"] },

  // IM — large muscles
  { id:"delt-l",   name:"Left Deltoid (IM)",       side:"L", route:"IM",   view:"front", region:"delt",    x:24, y:55,  preferred:["Testosterone","Test Cyp","Test Prop","Nandrolone"] },
  { id:"delt-r",   name:"Right Deltoid (IM)",      side:"R", route:"IM",   view:"front", region:"delt",    x:76, y:55,  preferred:["Testosterone","Test Cyp","Test Prop","Nandrolone"] },
  { id:"vl-l",     name:"Left Vastus Lateralis",   side:"L", route:"IM",   view:"front", region:"thigh-im",x:38, y:130, preferred:["Testosterone","Test Cyp","Nandrolone","Trenbolone"] },
  { id:"vl-r",     name:"Right Vastus Lateralis",  side:"R", route:"IM",   view:"front", region:"thigh-im",x:62, y:130, preferred:["Testosterone","Test Cyp","Nandrolone","Trenbolone"] },
  { id:"glute-l",  name:"Left Glute (IM)",         side:"L", route:"IM",   view:"back",  region:"glute",   x:40, y:100, preferred:["Testosterone","Test Cyp","Test E","Nandrolone","Trenbolone"] },
  { id:"glute-r",  name:"Right Glute (IM)",        side:"R", route:"IM",   view:"back",  region:"glute",   x:60, y:100, preferred:["Testosterone","Test Cyp","Test E","Nandrolone","Trenbolone"] },
  { id:"vg-l",     name:"Left Ventrogluteal (IM)", side:"L", route:"IM",   view:"back",  region:"glute",   x:32, y:96,  preferred:["Testosterone","Nandrolone"] },
  { id:"vg-r",     name:"Right Ventrogluteal (IM)",side:"R", route:"IM",   view:"back",  region:"glute",   x:68, y:96,  preferred:["Testosterone","Nandrolone"] },
];

// Compound → preferred sites lookup
const COMPOUND_SITE_HINTS = {
  "Test Cyp":      { sites:["Glute","Vastus Lateralis","Ventrogluteal","Deltoid"], route:"IM",   note:"Large oil-based ester. Use IM into large muscle." },
  "Testosterone":  { sites:["Glute","Vastus Lateralis","Ventrogluteal","Deltoid"], route:"IM",   note:"Standard IM injection sites." },
  "Nandrolone":    { sites:["Glute","Vastus Lateralis"],                          route:"IM",   note:"Large-muscle IM only." },
  "Semaglutide":   { sites:["Abdomen"],                                            route:"SubQ", note:"Always abdomen SubQ. 2 inches from navel." },
  "Tirzepatide":   { sites:["Abdomen","Thigh"],                                    route:"SubQ", note:"SubQ — abdomen preferred." },
  "BPC-157":       { sites:["Local to injury","Abdomen","Thigh"],                  route:"SubQ", note:"Inject as close to injury as possible for best results." },
  "TB-500":        { sites:["Glute","Thigh","Abdomen"],                            route:"IM/SubQ", note:"Either IM or SubQ — IM preferred for systemic effect." },
  "Ipamorelin":    { sites:["Abdomen","Shoulder","Thigh"],                         route:"SubQ", note:"Empty stomach. Rotate to avoid scar tissue." },
  "CJC-1295":      { sites:["Abdomen","Shoulder","Thigh"],                         route:"SubQ", note:"Pair with Ipamorelin in same syringe." },
  "HCG":           { sites:["Abdomen","Thigh"],                                    route:"SubQ", note:"Small SubQ doses. Rotate sites every injection." },
  "HGH":           { sites:["Abdomen","Thigh"],                                    route:"SubQ", note:"AM or PM consistent timing matters more than site." },
  "Insulin":       { sites:["Abdomen"],                                            route:"SubQ", note:"Abdomen SubQ. Vary by inch each injection." },
  "Selank":        { sites:["Shoulder","Abdomen"],                                 route:"SubQ/Intranasal", note:"Intranasal also viable." },
  "Anastrozole":   { sites:[],                                                      route:"Oral",  note:"Oral — no injection." },
};

// Default rest periods (days) by route
const DEFAULT_REST = { IM: 7, SubQ: 3 };

// Lipodystrophy thresholds (uses in last 30 days at same site)
const LIPO_WARN_THRESHOLD = 6;

// Sample seed history so the screen has substance on first visit
const SAMPLE_SITE_LOGS = [
  { id:"sl1", siteId:"abd-ur",   compound:"Semaglutide", dose:"0.5mg",  date: new Date(Date.now() - 1*86400000).toISOString() },
  { id:"sl2", siteId:"glute-l",  compound:"Test Cyp",    dose:"100mg",  date: new Date(Date.now() - 3*86400000).toISOString() },
  { id:"sl3", siteId:"abd-ll",   compound:"Semaglutide", dose:"0.5mg",  date: new Date(Date.now() - 8*86400000).toISOString() },
  { id:"sl4", siteId:"glute-r",  compound:"Test Cyp",    dose:"100mg",  date: new Date(Date.now() - 7*86400000).toISOString() },
  { id:"sl5", siteId:"thigh-l",  compound:"BPC-157",     dose:"250mcg", date: new Date(Date.now() - 2*86400000).toISOString() },
  { id:"sl6", siteId:"abd-ul",   compound:"Tirzepatide", dose:"5mg",    date: new Date(Date.now() - 14*86400000).toISOString() },
  { id:"sl7", siteId:"vl-r",     compound:"Test Cyp",    dose:"100mg",  date: new Date(Date.now() - 11*86400000).toISOString() },
  { id:"sl8", siteId:"shoulder-r",compound:"Ipamorelin", dose:"200mcg", date: new Date(Date.now() - 4*86400000).toISOString() },
];

function daysSince(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  return Math.floor(ms / 86400000);
}

function siteStatus(site, logs, restDays) {
  const siteLogs = logs.filter(l => l.siteId === site.id);
  if (siteLogs.length === 0) return { state:"fresh", last:null, daysAgo:null, count30:0 };
  // Sort by most recent
  const sorted = [...siteLogs].sort((a,b)=>new Date(b.date)-new Date(a.date));
  const last = sorted[0];
  const daysAgo = daysSince(last.date);
  const count30 = siteLogs.filter(l => daysSince(l.date) <= 30).length;
  let state;
  if (daysAgo === 0) state = "today";
  else if (daysAgo < restDays) state = "resting";
  else if (count30 >= LIPO_WARN_THRESHOLD) state = "overused";
  else state = "ready";
  return { state, last, daysAgo, count30 };
}

const SITE_STATE_COLOR = {
  today:    "#ef4444",
  resting:  "#f59e0b",
  ready:    "#10b981",
  fresh:    "#22d3ee",
  overused: "#a855f7",
};
const SITE_STATE_LABEL = {
  today:    "Used today",
  resting:  "Resting",
  ready:    "Ready",
  fresh:    "Never used",
  overused: "Overused (30d)",
};

// Stylized body SVG component — front and back views
function BodyMap({ view, sites, statuses, selectedId, onSelectSite }) {
  // Proper humanoid SVG built from primitives — head, neck, shoulders, arms, torso, legs.
  // viewBox 0 0 100 200 — sites use existing coordinates which roughly fit this canvas.
  return (
    <svg viewBox="0 0 100 200" width="100%" style={{ maxHeight:420, display:"block" }}>
      <defs>
        <linearGradient id="bodyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor="#1c1c22"/>
          <stop offset="100%" stopColor="#0e0e11"/>
        </linearGradient>
        <radialGradient id="bodyGloss" cx="50%" cy="22%" r="55%">
          <stop offset="0%"   stopColor="rgba(255,255,255,0.07)"/>
          <stop offset="100%" stopColor="transparent"/>
        </radialGradient>
        <filter id="bodyShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="0.8" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>

      <g fill="url(#bodyGrad)" stroke="#22222a" strokeWidth="0.45" strokeLinejoin="round">
        {/* Head */}
        <ellipse cx="50" cy="18" rx="9" ry="11"/>
        {/* Neck */}
        <path d="M45 27 L45 33 Q50 34 55 33 L55 27 Z"/>
        {/* Shoulders + trapezius */}
        <path d="M30 38 Q40 31 50 32 Q60 31 70 38 Q72 41 71 44 L29 44 Q28 41 30 38 Z"/>
        {/* Torso (chest → waist) */}
        <path d="M29 44 L71 44 L70 60 Q68 76 65 92 L63 105 L37 105 L35 92 Q32 76 30 60 Z"/>
        {/* Hips */}
        <path d="M35 105 L65 105 L67 118 Q66 124 60 125 L40 125 Q34 124 33 118 Z"/>
        {/* Left arm — upper */}
        <path d="M28 41 Q22 45 19 56 Q17 68 18 80 L23 80 Q24 68 26 58 Q28 50 32 45 Z"/>
        {/* Left arm — forearm */}
        <path d="M18 80 L23 80 Q24 92 22 104 Q21 116 20 124 L15 124 Q14 116 14 104 Q15 92 18 80 Z"/>
        {/* Left hand */}
        <ellipse cx="17" cy="130" rx="4" ry="6"/>
        {/* Right arm — upper */}
        <path d="M72 41 Q78 45 81 56 Q83 68 82 80 L77 80 Q76 68 74 58 Q72 50 68 45 Z"/>
        {/* Right arm — forearm */}
        <path d="M82 80 L77 80 Q76 92 78 104 Q79 116 80 124 L85 124 Q86 116 86 104 Q85 92 82 80 Z"/>
        {/* Right hand */}
        <ellipse cx="83" cy="130" rx="4" ry="6"/>
        {/* Left thigh */}
        <path d="M37 125 L49 125 L48 145 Q47 160 45 175 L38 175 Q37 160 36 145 Z"/>
        {/* Left calf */}
        <path d="M38 175 L46 175 Q45 185 43 192 L41 192 Q39 185 38 175 Z"/>
        {/* Right thigh */}
        <path d="M51 125 L63 125 L64 145 Q63 160 62 175 L55 175 Q54 160 52 145 Z"/>
        {/* Right calf */}
        <path d="M54 175 L62 175 Q61 185 59 192 L57 192 Q55 185 54 175 Z"/>
      </g>

      {/* Soft top-light gloss across whole body */}
      <rect x="0" y="0" width="100" height="200" fill="url(#bodyGloss)" pointerEvents="none"/>

      {/* Anatomical landmarks for orientation */}
      {view === "front" && (
        <g stroke="#2a2a32" strokeWidth="0.35" fill="none" opacity="0.85" strokeLinecap="round">
          {/* Pec divider */}
          <line x1="50" y1="46" x2="50" y2="62"/>
          {/* Pec underline */}
          <path d="M34 58 Q42 62 50 60" />
          <path d="M66 58 Q58 62 50 60" />
          {/* Linea alba */}
          <line x1="50" y1="64" x2="50" y2="100"/>
          {/* Abs grid */}
          <path d="M40 72 L60 72" />
          <path d="M40 82 L60 82" />
          <path d="M40 92 L60 92" />
          {/* Hip flexor lines */}
          <path d="M40 108 Q44 116 42 124"/>
          <path d="M60 108 Q56 116 58 124"/>
          {/* Bicep separation hint */}
          <path d="M22 60 Q23 70 21 78" opacity="0.6"/>
          <path d="M78 60 Q77 70 79 78" opacity="0.6"/>
        </g>
      )}
      {view === "back" && (
        <g stroke="#2a2a32" strokeWidth="0.35" fill="none" opacity="0.85" strokeLinecap="round">
          {/* Spine */}
          <line x1="50" y1="44" x2="50" y2="118"/>
          {/* Trap V */}
          <path d="M40 38 L50 50 L60 38"/>
          {/* Lat outlines */}
          <path d="M33 60 Q36 80 38 95"/>
          <path d="M67 60 Q64 80 62 95"/>
          {/* Glute divider */}
          <path d="M50 110 L50 125"/>
          {/* Hamstring centerlines */}
          <path d="M43 132 L43 170" opacity="0.5"/>
          <path d="M57 132 L57 170" opacity="0.5"/>
        </g>
      )}

      {/* Site dots */}
      {sites.filter(s => s.view === view).map(s => {
        const stat = statuses[s.id];
        const col = SITE_STATE_COLOR[stat.state];
        const isSelected = selectedId === s.id;
        // Coordinates were authored against an old viewBox 0 0 100 180 — scale Y to fit 200.
        const x = s.x;
        const y = s.y * (200/180);
        const r = isSelected ? 3.4 : 2.5;
        return (
          <g key={s.id} style={{ cursor:"pointer" }} onClick={()=>onSelectSite(s.id)}>
            {isSelected && (
              <circle cx={x} cy={y} r="6"
                fill="none" stroke={col} strokeWidth="0.45" opacity="0.6">
                <animate attributeName="r" values="3.5;8;3.5" dur="1.6s" repeatCount="indefinite"/>
                <animate attributeName="opacity" values="0.7;0;0.7" dur="1.6s" repeatCount="indefinite"/>
              </circle>
            )}
            <circle cx={x} cy={y} r={r + 1.8}
              fill={col} opacity="0.2" filter="url(#bodyShadow)"/>
            <circle cx={x} cy={y} r={r}
              fill={col}
              stroke={isSelected ? "#fff" : "rgba(255,255,255,0.35)"}
              strokeWidth={isSelected ? 0.5 : 0.3}
            />
            <circle cx={x} cy={y} r="6.5" fill="transparent"/>
          </g>
        );
      })}
    </svg>
  );
}

function SiteTrackerScreen({ siteLogs, addSiteLog, restPeriods, setRestPeriods }) {
  const [view, setView]               = useState("front"); // front | back
  const [filter, setFilter]           = useState("all");   // all | IM | SubQ
  const [selectedId, setSelectedId]   = useState(null);
  const [tab, setTab]                 = useState("map");   // map | sites | history | settings
  const [showLog, setShowLog]         = useState(false);

  // Compute statuses for every site
  const statuses = {};
  INJECTION_SITES.forEach(site => {
    const restDays = restPeriods[site.id] ?? DEFAULT_REST[site.route];
    statuses[site.id] = siteStatus(site, siteLogs, restDays);
  });

  const visibleSites = INJECTION_SITES.filter(s => filter === "all" || s.route === filter);
  const selected = selectedId ? INJECTION_SITES.find(s => s.id === selectedId) : null;
  const selStat = selected ? statuses[selected.id] : null;

  // Smart rotation — find best site (ready, low recent count) per route
  const recommendNextSite = (route) => {
    const candidates = INJECTION_SITES.filter(s => s.route === route);
    const ranked = candidates
      .map(s => ({ site:s, stat:statuses[s.id] }))
      .sort((a, b) => {
        // Priority: fresh → ready → resting (most days first) → overused
        const stateRank = { fresh:0, ready:1, resting:2, today:3, overused:4 };
        if (stateRank[a.stat.state] !== stateRank[b.stat.state]) return stateRank[a.stat.state] - stateRank[b.stat.state];
        // Then prefer site with fewest 30d uses
        if (a.stat.count30 !== b.stat.count30) return a.stat.count30 - b.stat.count30;
        // Then prefer site with most days since use
        return (b.stat.daysAgo ?? 999) - (a.stat.daysAgo ?? 999);
      });
    return ranked[0];
  };

  const nextIM   = recommendNextSite("IM");
  const nextSubQ = recommendNextSite("SubQ");

  // Site count summary
  const overusedCount = INJECTION_SITES.filter(s => statuses[s.id].state === "overused").length;
  const restingCount  = INJECTION_SITES.filter(s => statuses[s.id].state === "resting").length;
  const readyCount    = INJECTION_SITES.filter(s => statuses[s.id].state === "ready" || statuses[s.id].state === "fresh").length;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      {/* Header */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end" }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Tracker</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Sites</div>
        </div>
        <button onClick={()=>{ setSelectedId(null); setShowLog(true); }} style={{
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          color:"#000", border:"none", borderRadius:10, padding:"8px 12px", cursor:"pointer",
          fontSize:11.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          display:"flex", alignItems:"center", gap:5,
          boxShadow:"0 0 12px var(--accent-glow)",
        }}>
          <Ic n="plus" s={13} col="#000" sw={2.5}/>
          Log Site
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display:"flex", gap:4, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}` }}>
        {[
          { id:"map",      l:"Body Map" },
          { id:"sites",    l:"Sites"    },
          { id:"history",  l:"History"  },
          { id:"settings", l:"Rest"     },
        ].map(t => {
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              flex:1,
              background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
              color: active ? "#000" : C.mutedHi,
              border:"none", borderRadius:8, padding:"9px 4px", cursor:"pointer",
              fontSize:11, fontWeight:700, letterSpacing:"-0.005em", fontFamily:C.font,
              boxShadow: active ? "0 0 12px var(--accent-glow)" : "none",
              transition:"all 200ms ease",
            }}>{t.l}</button>
          );
        })}
      </div>

      <div key={tab} style={{ animation:"pageEnter 280ms cubic-bezier(0.16, 1, 0.3, 1)" }}>
        {/* ── BODY MAP TAB ── */}
        {tab === "map" && (
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {/* Status summary */}
            <div style={{ display:"flex", gap:6 }}>
              <SiteSummaryStat label="Ready"     count={readyCount}    color="#10b981"/>
              <SiteSummaryStat label="Resting"   count={restingCount}  color="#f59e0b"/>
              <SiteSummaryStat label="Overused"  count={overusedCount} color="#a855f7"/>
            </div>

            {/* Front/Back toggle + route filter */}
            <div style={{ display:"flex", gap:8 }}>
              <div style={{ flex:1, display:"flex", gap:3, background:C.card, padding:4, borderRadius:10, border:`1px solid ${C.border}` }}>
                {[{id:"front",l:"Front"},{id:"back",l:"Back"}].map(v => {
                  const active = view === v.id;
                  return (
                    <button key={v.id} onClick={()=>setView(v.id)} style={{
                      flex:1,
                      background: active ? "var(--accent-dim)" : "transparent",
                      color: active ? "var(--accent)" : C.mutedHi,
                      border: active ? "1px solid var(--accent-line)" : "1px solid transparent",
                      borderRadius:7, padding:"6px 4px", cursor:"pointer",
                      fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
                      transition:"all 180ms ease",
                    }}>{v.l}</button>
                  );
                })}
              </div>
              <div style={{ display:"flex", gap:3, background:C.card, padding:4, borderRadius:10, border:`1px solid ${C.border}` }}>
                {[
                  { id:"all",  l:"All"  },
                  { id:"IM",   l:"IM"   },
                  { id:"SubQ", l:"SubQ" },
                ].map(f => {
                  const active = filter === f.id;
                  return (
                    <button key={f.id} onClick={()=>setFilter(f.id)} style={{
                      background: active ? "var(--accent-dim)" : "transparent",
                      color: active ? "var(--accent)" : C.mutedHi,
                      border: active ? "1px solid var(--accent-line)" : "1px solid transparent",
                      borderRadius:7, padding:"6px 11px", cursor:"pointer",
                      fontSize:10.5, fontWeight:700, fontFamily:C.font,
                    }}>{f.l}</button>
                  );
                })}
              </div>
            </div>

            {/* Body map canvas */}
            <div style={{
              background:`radial-gradient(ellipse at center top, ${C.cardHi}, ${C.card})`,
              border:`1px solid ${C.border}`, borderRadius:16,
              padding:"14px 8px 16px",
              position:"relative", overflow:"hidden",
            }}>
              <div style={{ position:"absolute", top:8, left:14, fontSize:9, color:C.mutedHi, fontWeight:800, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font }}>
                {view === "front" ? "Anterior" : "Posterior"} View
              </div>
              <div style={{ position:"absolute", top:8, right:14, fontSize:9, color:C.mutedHi, fontWeight:800, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font }}>
                Tap a site
              </div>
              <BodyMap view={view} sites={visibleSites} statuses={statuses} selectedId={selectedId} onSelectSite={setSelectedId}/>
            </div>

            {/* Legend */}
            <div style={{ display:"flex", justifyContent:"center", gap:11, flexWrap:"wrap", padding:"4px 0" }}>
              {[
                { l:"Ready",    c:"#10b981" },
                { l:"Resting",  c:"#f59e0b" },
                { l:"Used today", c:"#ef4444" },
                { l:"Overused", c:"#a855f7" },
                { l:"Never used", c:"#22d3ee" },
              ].map(item => (
                <div key={item.l} style={{ display:"flex", alignItems:"center", gap:5 }}>
                  <div style={{ width:7, height:7, borderRadius:"50%", background:item.c, boxShadow:`0 0 6px ${item.c}` }}/>
                  <span style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.font, fontWeight:600 }}>{item.l}</span>
                </div>
              ))}
            </div>

            {/* Selected site detail */}
            {selected && selStat && (
              <SelectedSiteCard
                site={selected}
                stat={selStat}
                logs={siteLogs.filter(l => l.siteId === selected.id)}
                onLog={()=>setShowLog(true)}
                onClose={()=>setSelectedId(null)}
              />
            )}

            {/* Smart rotation recommendations */}
            {!selected && (
              <div style={{
                background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
                border:`1px solid var(--accent-line)`, borderRadius:14,
                padding:"13px 14px",
              }}>
                <div style={{ display:"flex", alignItems:"center", gap:9, marginBottom:11 }}>
                  <Ic n="rotate" s={15} col="var(--accent)" sw={2}/>
                  <div style={{ fontSize:12.5, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>Smart rotation</div>
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                  {nextIM && <RotationSuggestion route="IM" rec={nextIM}/>}
                  {nextSubQ && <RotationSuggestion route="SubQ" rec={nextSubQ}/>}
                </div>
              </div>
            )}

            {/* Lipodystrophy warning */}
            {overusedCount > 0 && (
              <div style={{
                background:"rgba(168,85,247,0.08)", border:"1px solid rgba(168,85,247,0.28)",
                borderRadius:12, padding:"11px 13px",
                display:"flex", alignItems:"flex-start", gap:10,
              }}>
                <div style={{ width:30, height:30, borderRadius:9, background:"rgba(168,85,247,0.15)", border:"1px solid rgba(168,85,247,0.3)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                  <Ic n="warn" s={15} col="#a855f7"/>
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:11.5, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.005em" }}>Lipodystrophy risk</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font, lineHeight:1.45 }}>
                    {overusedCount} site{overusedCount>1?"s have":" has"} been used {LIPO_WARN_THRESHOLD}+ times in the last 30 days. Rotate to prevent fat tissue damage and absorption issues.
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── SITES LIST TAB ── */}
        {tab === "sites" && (
          <div style={{ display:"flex", flexDirection:"column", gap:8, marginTop:10 }}>
            {INJECTION_SITES.map((site, i) => {
              const stat = statuses[site.id];
              const restDays = restPeriods[site.id] ?? DEFAULT_REST[site.route];
              const col = SITE_STATE_COLOR[stat.state];
              return (
                <button key={site.id} onClick={()=>{ setSelectedId(site.id); setView(site.view); setTab("map"); }} style={{
                  background:C.card, border:`1px solid ${C.border}`, borderRadius:12,
                  padding:"11px 13px", cursor:"pointer", textAlign:"left",
                  display:"flex", alignItems:"center", gap:11,
                  animation:`pageEnter 320ms cubic-bezier(0.16, 1, 0.3, 1) ${i*25}ms backwards`,
                  transition:"border-color 180ms ease",
                }}>
                  <div style={{ width:6, height:36, borderRadius:3, background:col, boxShadow:`0 0 6px ${col}88`, flexShrink:0 }}/>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:2 }}>
                      <span style={{ fontSize:12.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{site.name}</span>
                      <span style={{ fontSize:8.5, color: site.route==="IM"?"#a78bfa":"#22d3ee", background: site.route==="IM"?"rgba(167,139,250,0.12)":"rgba(34,211,238,0.12)", border:`1px solid ${site.route==="IM"?"rgba(167,139,250,0.3)":"rgba(34,211,238,0.3)"}`, padding:"1.5px 5px", borderRadius:4, fontWeight:800, letterSpacing:"0.05em" }}>{site.route}</span>
                    </div>
                    <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:500 }}>
                      {stat.last
                        ? `Last: ${stat.daysAgo === 0 ? "today" : stat.daysAgo === 1 ? "yesterday" : `${stat.daysAgo}d ago`} · ${stat.count30} use${stat.count30===1?"":"s"} (30d) · rest ${restDays}d`
                        : `Never used · rest ${restDays}d`}
                    </div>
                  </div>
                  <span style={{ fontSize:9.5, color:col, fontFamily:C.font, fontWeight:800, letterSpacing:"0.05em", textTransform:"uppercase", whiteSpace:"nowrap" }}>{SITE_STATE_LABEL[stat.state]}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* ── HISTORY TAB ── */}
        {tab === "history" && (
          <div style={{ display:"flex", flexDirection:"column", gap:8, marginTop:10 }}>
            {siteLogs.length === 0 ? (
              <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"32px 16px", textAlign:"center" }}>
                <Ic n="clock" s={24} col={C.muted}/>
                <div style={{ fontSize:13, color:C.text, fontWeight:600, fontFamily:C.font, marginTop:8 }}>No site logs yet</div>
                <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font }}>Tap "Log Site" to record an injection.</div>
              </div>
            ) : (
              [...siteLogs].sort((a,b)=>new Date(b.date)-new Date(a.date)).map((log, i) => {
                const site = INJECTION_SITES.find(s => s.id === log.siteId);
                if (!site) return null;
                const da = daysSince(log.date);
                return (
                  <div key={log.id} style={{
                    background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
                    padding:"10px 12px", display:"flex", alignItems:"center", gap:11,
                    animation:`pageEnter 320ms cubic-bezier(0.16, 1, 0.3, 1) ${i*30}ms backwards`,
                  }}>
                    <div style={{ width:34, height:34, borderRadius:10, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                      <Ic n="vial" s={15} col="var(--accent)"/>
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                        <span style={{ fontSize:12.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{log.compound}</span>
                        <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>· {log.dose}</span>
                      </div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.font, fontWeight:500 }}>
                        {site.name}
                      </div>
                    </div>
                    <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600, flexShrink:0 }}>
                      {da === 0 ? "Today" : da === 1 ? "1d ago" : `${da}d ago`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ── REST PERIODS TAB ── */}
        {tab === "settings" && (
          <div style={{ display:"flex", flexDirection:"column", gap:11, marginTop:10 }}>
            <div style={{
              background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
              border:`1px solid var(--accent-line)`, borderRadius:13,
              padding:"12px 14px",
            }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:5 }}>
                <Ic n="clock" s={14} col="var(--accent)"/>
                <div style={{ fontSize:12.5, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.005em" }}>Rest periods</div>
              </div>
              <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5 }}>
                Customize how many days each site needs to recover before being marked "ready" again. Defaults: IM = 7 days, SubQ = 3 days.
              </div>
            </div>

            {/* Site rest list */}
            {INJECTION_SITES.map((site, i) => {
              const restDays = restPeriods[site.id] ?? DEFAULT_REST[site.route];
              return (
                <div key={site.id} style={{
                  background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
                  padding:"10px 13px", display:"flex", alignItems:"center", gap:11,
                  animation:`pageEnter 280ms cubic-bezier(0.16, 1, 0.3, 1) ${i*22}ms backwards`,
                }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <span style={{ fontSize:12, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.005em" }}>{site.name}</span>
                      <span style={{ fontSize:8.5, color: site.route==="IM"?"#a78bfa":"#22d3ee", background: site.route==="IM"?"rgba(167,139,250,0.12)":"rgba(34,211,238,0.12)", border:`1px solid ${site.route==="IM"?"rgba(167,139,250,0.3)":"rgba(34,211,238,0.3)"}`, padding:"1.5px 5px", borderRadius:4, fontWeight:800, letterSpacing:"0.05em" }}>{site.route}</span>
                    </div>
                  </div>
                  <div style={{ display:"flex", alignItems:"center", gap:6, flexShrink:0 }}>
                    <button onClick={()=>setRestPeriods(prev => ({ ...prev, [site.id]: Math.max(1, restDays - 1) }))} style={{
                      width:26, height:26, borderRadius:7, background:C.surface, border:`1px solid ${C.border}`,
                      color:C.mutedHi, cursor:"pointer",
                      display:"flex", alignItems:"center", justifyContent:"center", fontWeight:800, fontFamily:C.font,
                    }}>−</button>
                    <span style={{ fontSize:13, color:"var(--accent)", fontFamily:C.mono, fontWeight:800, minWidth:36, textAlign:"center" }}>{restDays}d</span>
                    <button onClick={()=>setRestPeriods(prev => ({ ...prev, [site.id]: Math.min(30, restDays + 1) }))} style={{
                      width:26, height:26, borderRadius:7, background:C.surface, border:`1px solid ${C.border}`,
                      color:C.mutedHi, cursor:"pointer",
                      display:"flex", alignItems:"center", justifyContent:"center", fontWeight:800, fontFamily:C.font,
                    }}>+</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Log site modal */}
      {showLog && (
        <SiteLogModal
          onClose={()=>setShowLog(false)}
          preselectSite={selectedId}
          onSave={(log)=>{ addSiteLog(log); setShowLog(false); }}
        />
      )}
    </div>
  );
}

function SiteSummaryStat({ label, count, color }) {
  return (
    <div style={{
      flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
      padding:"10px 8px", textAlign:"center", position:"relative", overflow:"hidden",
    }}>
      <div style={{ position:"absolute", top:0, left:0, right:0, height:2, background:color, opacity:0.7 }}/>
      <div style={{ fontSize:18, fontWeight:800, color, fontFamily:C.font, letterSpacing:"-0.025em" }}>{count}</div>
      <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", marginTop:2, fontFamily:C.font }}>{label}</div>
    </div>
  );
}

function RotationSuggestion({ route, rec }) {
  const col = SITE_STATE_COLOR[rec.stat.state];
  return (
    <div style={{
      background:C.card, border:`1px solid ${C.border}`, borderRadius:10,
      padding:"9px 11px", display:"flex", alignItems:"center", gap:10,
    }}>
      <div style={{ width:30, height:30, borderRadius:9, background: route==="IM"?"rgba(167,139,250,0.12)":"rgba(34,211,238,0.12)", border:`1px solid ${route==="IM"?"rgba(167,139,250,0.3)":"rgba(34,211,238,0.3)"}`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
        <span style={{ fontSize:10, color: route==="IM"?"#a78bfa":"#22d3ee", fontWeight:800, fontFamily:C.font, letterSpacing:"0.05em" }}>{route}</span>
      </div>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:12, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.005em" }}>{rec.site.name}</div>
        <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:500, marginTop:1 }}>
          {rec.stat.last
            ? `Last used ${rec.stat.daysAgo === 0 ? "today" : `${rec.stat.daysAgo}d ago`}`
            : "Never used"}
          {" · "}{rec.stat.count30} in 30d
        </div>
      </div>
      <span style={{ fontSize:9, color:col, background:`${col}1a`, border:`1px solid ${col}55`, padding:"2px 7px", borderRadius:5, fontWeight:800, letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font, whiteSpace:"nowrap" }}>{SITE_STATE_LABEL[rec.stat.state]}</span>
    </div>
  );
}

function SelectedSiteCard({ site, stat, logs, onLog, onClose }) {
  const col = SITE_STATE_COLOR[stat.state];
  // Last 5 logs at this site
  const recent = [...logs].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0, 5);
  return (
    <div style={{
      background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
      border:`1px solid ${col}55`, borderRadius:14,
      padding:"13px 14px", animation:"slideUp 240ms ease",
      boxShadow:`0 0 16px ${col}22`,
    }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:9 }}>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:3 }}>
            <span style={{ fontSize:13.5, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{site.name}</span>
            <span style={{ fontSize:9, color: site.route==="IM"?"#a78bfa":"#22d3ee", background: site.route==="IM"?"rgba(167,139,250,0.12)":"rgba(34,211,238,0.12)", border:`1px solid ${site.route==="IM"?"rgba(167,139,250,0.3)":"rgba(34,211,238,0.3)"}`, padding:"2px 6px", borderRadius:4, fontWeight:800, letterSpacing:"0.05em" }}>{site.route}</span>
          </div>
          <span style={{ fontSize:9.5, color:col, background:`${col}1a`, border:`1px solid ${col}55`, padding:"2.5px 7px", borderRadius:4, fontWeight:800, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>{SITE_STATE_LABEL[stat.state]}</span>
        </div>
        <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:8, width:26, height:26, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
          <Ic n="x" s={11}/>
        </button>
      </div>

      {/* Stats row */}
      <div style={{ display:"flex", gap:6, marginBottom:10 }}>
        <div style={{ flex:1, background:C.surface, borderRadius:8, padding:"7px 9px", border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font }}>Last Used</div>
          <div style={{ fontSize:11.5, color:C.white, fontFamily:C.mono, fontWeight:700, marginTop:2, letterSpacing:"-0.01em" }}>
            {stat.last
              ? (stat.daysAgo === 0 ? "Today" : stat.daysAgo === 1 ? "Yesterday" : `${stat.daysAgo}d ago`)
              : "Never"}
          </div>
        </div>
        <div style={{ flex:1, background:C.surface, borderRadius:8, padding:"7px 9px", border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font }}>30d Uses</div>
          <div style={{ fontSize:11.5, color: stat.count30 >= LIPO_WARN_THRESHOLD ? "#a855f7" : C.white, fontFamily:C.mono, fontWeight:700, marginTop:2, letterSpacing:"-0.01em" }}>
            {stat.count30}
          </div>
        </div>
        <div style={{ flex:1, background:C.surface, borderRadius:8, padding:"7px 9px", border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font }}>Total</div>
          <div style={{ fontSize:11.5, color:C.white, fontFamily:C.mono, fontWeight:700, marginTop:2, letterSpacing:"-0.01em" }}>
            {logs.length}
          </div>
        </div>
      </div>

      {/* Preferred compounds */}
      {site.preferred && site.preferred.length > 0 && (
        <div style={{ marginBottom:10 }}>
          <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font, marginBottom:5 }}>Recommended for</div>
          <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
            {site.preferred.slice(0, 4).map(c => (
              <span key={c} style={{ fontSize:9.5, color:C.text, background:C.surface, border:`1px solid ${C.border}`, padding:"2.5px 7px", borderRadius:4, fontWeight:600, fontFamily:C.font }}>{c}</span>
            ))}
          </div>
        </div>
      )}

      {/* Recent at this site */}
      {recent.length > 0 && (
        <div style={{ marginBottom:10 }}>
          <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font, marginBottom:5 }}>Recent at this site</div>
          <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
            {recent.map(log => {
              const da = daysSince(log.date);
              return (
                <div key={log.id} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"6px 9px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <span style={{ fontSize:11, color:C.text, fontWeight:600, fontFamily:C.font }}>{log.compound} <span style={{ color:C.mutedHi, fontFamily:C.mono }}>· {log.dose}</span></span>
                  <span style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, fontWeight:500 }}>{da===0?"today":`${da}d`}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <button onClick={onLog} style={{
        width:"100%", background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
        color:"#000", border:"none", borderRadius:10,
        padding:"10px", cursor:"pointer",
        fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
        boxShadow:"0 0 12px var(--accent-glow)",
        display:"flex", alignItems:"center", justifyContent:"center", gap:5,
      }}>
        <Ic n="plus" s={13} col="#000" sw={2.5}/>
        Log injection here
      </button>
    </div>
  );
}

function SiteLogModal({ onClose, preselectSite, onSave }) {
  const [siteId, setSiteId]       = useState(preselectSite || "");
  const [compound, setCompound]   = useState("");
  const [dose, setDose]           = useState("");
  const [route, setRoute]         = useState("auto"); // auto | IM | SubQ | Intradermal

  const selectedSite = siteId ? INJECTION_SITES.find(s => s.id === siteId) : null;
  const compoundHint = compound && COMPOUND_SITE_HINTS[compound];

  const valid = siteId && compound;
  const submit = () => {
    if (!valid) return;
    onSave({
      id: `sl${Date.now()}`,
      siteId,
      compound,
      dose: dose || "—",
      date: new Date().toISOString(),
      route: route === "auto" ? selectedSite.route : route,
    });
  };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:55, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:C.surface, borderRadius:"24px 24px 0 0",
        padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none",
        animation:"slideUp 320ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        maxHeight:"85%", overflowY:"auto",
      }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>

        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Log injection site</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Track which site you used</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {/* Compound */}
        <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:6, fontFamily:C.font }}>Compound</label>
        <input
          value={compound}
          onChange={e=>setCompound(e.target.value)}
          placeholder="e.g. Test Cyp, Semaglutide, BPC-157"
          list="compound-hints"
          style={{
            width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:11,
            padding:"11px 13px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box",
            fontFamily:C.font, fontWeight:500, marginBottom:11,
          }}
        />
        <datalist id="compound-hints">
          {Object.keys(COMPOUND_SITE_HINTS).map(c => <option key={c} value={c}/>)}
        </datalist>

        {/* Compound hint */}
        {compoundHint && (
          <div style={{
            background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`,
            border:`1px solid var(--accent-line)`, borderRadius:10,
            padding:"9px 11px", marginBottom:11, display:"flex", alignItems:"flex-start", gap:9,
          }}>
            <Ic n="info" s={13} col="var(--accent)"/>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:11, color:C.text, fontFamily:C.font, lineHeight:1.45 }}>
                <span style={{ fontWeight:800, color:"var(--accent)" }}>{compoundHint.route}</span> · {compoundHint.note}
              </div>
              {compoundHint.sites.length > 0 && (
                <div style={{ fontSize:10, color:C.mutedHi, marginTop:3, fontFamily:C.font }}>
                  Suggested: {compoundHint.sites.join(", ")}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dose */}
        <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:6, fontFamily:C.font }}>Dose <span style={{ color:C.muted, textTransform:"none", letterSpacing:0, fontWeight:500 }}>(optional)</span></label>
        <input
          value={dose}
          onChange={e=>setDose(e.target.value)}
          placeholder="e.g. 100mg, 0.5mg, 250mcg"
          style={{
            width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:11,
            padding:"11px 13px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box",
            fontFamily:C.font, fontWeight:500, marginBottom:11,
          }}
        />

        {/* Route */}
        <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:6, fontFamily:C.font }}>Route</label>
        <div style={{ display:"flex", gap:5, marginBottom:13 }}>
          {[
            { id:"auto",        l:"Auto"        },
            { id:"IM",          l:"IM"          },
            { id:"SubQ",        l:"SubQ"        },
            { id:"Intradermal", l:"Intradermal" },
          ].map(r => {
            const active = route === r.id;
            return (
              <button key={r.id} onClick={()=>setRoute(r.id)} style={{
                flex:1,
                background: active ? "var(--accent-dim)" : C.card,
                color: active ? "var(--accent)" : C.mutedHi,
                border: `1px solid ${active ? "var(--accent-line)" : C.border}`,
                borderRadius:8, padding:"7px 4px", cursor:"pointer",
                fontSize:10.5, fontWeight:700, fontFamily:C.font,
                transition:"all 180ms ease",
              }}>{r.l}</button>
            );
          })}
        </div>

        {/* Site picker */}
        <label style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:6, fontFamily:C.font }}>Site</label>
        <div style={{ display:"flex", flexDirection:"column", gap:5, maxHeight:240, overflowY:"auto", marginBottom:13 }}>
          {INJECTION_SITES.filter(s => route === "auto" || route === "Intradermal" || s.route === route).map(site => {
            const active = siteId === site.id;
            return (
              <button key={site.id} onClick={()=>setSiteId(site.id)} style={{
                background: active ? "var(--accent-dim)" : C.card,
                border:`1px solid ${active ? "var(--accent-line)" : C.border}`,
                borderRadius:9, padding:"8px 11px", cursor:"pointer", textAlign:"left",
                display:"flex", alignItems:"center", gap:9,
                transition:"all 180ms ease",
              }}>
                <div style={{ width:6, height:6, borderRadius:"50%", background: active ? "var(--accent)" : C.muted, flexShrink:0, boxShadow: active ? "0 0 6px var(--accent)" : "none" }}/>
                <span style={{ flex:1, fontSize:11.5, fontWeight: active?700:600, color: active?C.white:C.text, fontFamily:C.font, letterSpacing:"-0.005em" }}>{site.name}</span>
                <span style={{ fontSize:9, color: site.route==="IM"?"#a78bfa":"#22d3ee", fontWeight:800, letterSpacing:"0.05em", fontFamily:C.font }}>{site.route}</span>
              </button>
            );
          })}
        </div>

        <button onClick={submit} disabled={!valid} style={{
          width:"100%",
          background: valid ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
          color: valid ? "#000" : C.muted,
          border:"none", borderRadius:11, padding:"13px",
          cursor: valid?"pointer":"default",
          fontSize:13.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          boxShadow: valid ? "0 0 14px var(--accent-glow)" : "none",
          transition:"all 200ms ease",
        }}>
          Log Injection
        </button>
      </div>
    </div>
  );
}

function MoreSheet({ onClose, onPick }) {
  const ITEMS = [
    { id:"calc",         ic:"calc",    l:"Calculator",     sub:"Recon, blend, convert, cost",       c:"var(--accent)" },
    { id:"protocols",    ic:"vial",    l:"Protocols",      sub:"Stacks, templates, cycles",         c:C.cyan         },
    { id:"sites",        ic:"body",    l:"Site Tracker",   sub:"Body map, rotation, lipo warnings", c:"#a855f7"      },
    { id:"doselog",      ic:"check",   l:"Dose History",   sub:"Edit and backfill past doses",      c:C.amber        },
    { id:"symptoms",     ic:"warn",    l:"Symptoms",       sub:"Side effects, severity, patterns",  c:"#fb7185"      },
    { id:"interactions", ic:"shield",  l:"Interactions",   sub:"Compound conflicts & counters",     c:"#fbbf24"      },
    { id:"pk",           ic:"trend",   l:"Serum Levels",   sub:"PK curves, half-life modeling",     c:"#06b6d4"      },
    { id:"nutrition",    ic:"flame",   l:"Nutrition",      sub:"Macros, hydration, food log",       c:"#f97316"      },
    { id:"cal",          ic:"cal",     l:"Calendar",       sub:"Heatmap of past doses",             c:"#84cc16"      },
    { id:"blood",        ic:"droplet", l:"Bloodwork",      sub:"Lab panels & trends",               c:C.red          },
    { id:"customize",    ic:"spark",   l:"Settings",       sub:"Units, accent, layout",             c:C.violet       },
  ];
  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 0.2s ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 32px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 18px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:18 }}>
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>More Tools</div>
            <div style={{ fontSize:12, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Choose an option</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:32, height:32, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={14}/>
          </button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {ITEMS.map(it => (
            <button key={it.id} onClick={()=>{ onPick(it.id); onClose(); }} style={{
              background:C.card, border:`1px solid ${C.border}`, borderRadius:13,
              padding:"13px 14px", cursor:"pointer", display:"flex", alignItems:"center", gap:13,
              textAlign:"left", transition:"all 0.15s",
            }}>
              <div style={{ width:38, height:38, borderRadius:11, background:`${it.c}1a`, border:`1px solid ${it.c}33`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                <Ic n={it.ic} s={18} col={it.c} sw={2}/>
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:14, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{it.l}</div>
                <div style={{ fontSize:11, color:C.mutedHi, marginTop:1, fontFamily:C.font }}>{it.sub}</div>
              </div>
              <Ic n="chevR" s={14} col={C.muted}/>
            </button>
          ))}
          <div style={{ background:C.surface, border:`1px dashed ${C.border}`, borderRadius:13, padding:"13px 14px", display:"flex", alignItems:"center", gap:13, opacity:0.5 }}>
            <div style={{ width:38, height:38, borderRadius:11, background:C.sub, border:`1px solid ${C.border}`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
              <Ic n="plus" s={18} col={C.muted} sw={2}/>
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:600, color:C.muted, fontFamily:C.font, letterSpacing:"-0.01em" }}>More tools coming</div>
              <div style={{ fontSize:10.5, color:C.muted, marginTop:1, fontFamily:C.font }}>Add interactions, sites, journals…</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── LIBRARY ──────────────────────────────────────────────────────────────────
function LibScreen({ customCompounds, addCustomCompound, protocols, addProtocol, updateProtocol, doses = [], symptomEntries = [], customSymptoms = [] }) {
  const [q, setQ]       = useState("");
  const [exp, setExp]   = useState(null);
  const [cat, setCat]   = useState("all");
  const [showAdd, setShowAdd] = useState(false);
  const [showRequest, setShowRequest] = useState(false);
  const [stackPickerFor, setStackPickerFor] = useState(null); // compound name awaiting stack-pick
  const [justAddedTo, setJustAddedTo] = useState(null); // {compound, stackName} for confirmation

  const all = [...LIBRARY, ...customCompounds];
  const list = all.filter(p => {
    const matchCat = cat==="all" || p.cat===cat || (cat==="custom" && p.custom);
    const ql = q.toLowerCase();
    const matchQ  = !q || p.name.toLowerCase().includes(ql) || p.cls.toLowerCase().includes(ql);
    return matchCat && matchQ;
  });

  const catCount = (id) => id==="all"
    ? all.length
    : id==="custom"
      ? customCompounds.length
      : all.filter(p=>p.cat===id).length;

  const TABS = [{id:"all",l:"All"}, ...CATEGORIES, ...(customCompounds.length?[{id:"custom",l:"Custom",c:C.violet}]:[])];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
      <div style={{ marginBottom:2, display:"flex", justifyContent:"space-between", alignItems:"flex-end", gap:8 }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Reference</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Library</div>
        </div>
        <div style={{ display:"flex", gap:6, flexShrink:0 }}>
          <button onClick={()=>setShowRequest(true)} style={{
            background:C.card, color:"var(--accent)", border:`1px solid var(--accent-line)`, borderRadius:10, padding:"8px 11px", cursor:"pointer",
            fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
            display:"flex", alignItems:"center", gap:5,
          }}>
            <Ic n="plus" s={12} col="var(--accent)" sw={2.4}/>
            Request
          </button>
          <button onClick={()=>setShowAdd(true)} style={{
            background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
            color:"#000", border:"none", borderRadius:10, padding:"8px 12px", cursor:"pointer",
            fontSize:11.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
            display:"flex", alignItems:"center", gap:5,
            boxShadow:"0 0 12px var(--accent-glow)",
          }}>
            <Ic n="plus" s={13} col="#000" sw={2.5}/>
            Custom
          </button>
        </div>
      </div>

      {/* Search */}
      <div style={{ position:"relative" }}>
        <div style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }}>
          <Ic n="search" s={14} col={C.mutedHi}/>
        </div>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search compounds, classes…"
          style={{ width:"100%", background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 12px 11px 36px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 }}/>
      </div>

      {/* Category filter strip */}
      <div style={{ display:"flex", gap:5, overflowX:"auto", paddingBottom:4, margin:"0 -18px", padding:"2px 18px 4px" }}>
        {TABS.map(t => {
          const active = cat === t.id;
          const count = catCount(t.id);
          const tcol = t.c || "var(--accent)";
          return (
            <button key={t.id} onClick={()=>setCat(t.id)} style={{
              flexShrink:0,
              background: active ? (t.id==="all" ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : `linear-gradient(135deg, ${tcol}, ${tcol}cc)`) : C.card,
              color: active ? "#000" : C.text,
              border:`1px solid ${active ? "transparent" : C.border}`,
              borderRadius:9, padding:"7px 11px", cursor:"pointer",
              fontSize:11, fontWeight:700, letterSpacing:"-0.01em", fontFamily:C.font,
              boxShadow: active ? `0 0 10px ${t.c?`${t.c}66`:"var(--accent-glow)"}` : "none",
              display:"flex", alignItems:"center", gap:6,
              transition:"all 0.15s",
            }}>
              {t.l}
              <span style={{ fontSize:9.5, fontWeight:700, opacity:0.7 }}>{count}</span>
            </button>
          );
        })}
      </div>

      <div style={{ fontSize:10, color:C.mutedHi, fontWeight:600, letterSpacing:"0.05em", padding:"0 2px" }}>
        {list.length} {list.length===1?"compound":"compounds"}
      </div>

      {list.map(p => {
        const cmeta = CATEGORIES.find(c=>c.id===p.cat) || { c:C.muted, l:p.cat };
        const cmcol = p.custom ? C.violet : cmeta.c;
        const isExp = exp === p.id;
        return (
          <div key={p.id}>
            <div onClick={()=>setExp(isExp?null:p.id)}
              style={{
                background: isExp ? `linear-gradient(135deg, ${C.card}, ${C.cardHi})` : C.card,
                border:`1px solid ${isExp?cmcol+"66":C.border}`,
                borderRadius:13,
                padding:"12px 14px",
                cursor:"pointer",
                transition:"all 0.2s",
                boxShadow: isExp ? `0 0 14px ${cmcol}40` : "none",
                position:"relative", overflow:"hidden",
              }}>
              <div style={{ position:"absolute", left:0, top:12, bottom:12, width:3, background:cmcol, borderRadius:"0 2px 2px 0", opacity:0.85 }}/>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", paddingLeft:7 }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
                    <span style={{ fontSize:14.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{p.name}</span>
                    {p.custom && <span style={{ fontSize:8.5, color:C.violet, background:"rgba(167,139,250,0.15)", border:"1px solid rgba(167,139,250,0.35)", padding:"1.5px 6px", borderRadius:4, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>Custom</span>}
                  </div>
                  <div style={{ fontSize:11, color:C.mutedHi, marginTop:2, fontFamily:C.mono, fontWeight:500 }}>{p.cls} · t½ {p.hl} · {p.unit}</div>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0, marginLeft:8 }}>
                  <span style={{
                    background: p.risk==="High"?C.redDim:p.risk==="Medium"?C.amberDim:C.emDim,
                    color:    p.risk==="High"?C.red:p.risk==="Medium"?C.amber:C.em,
                    border:`1px solid ${p.risk==="High"?C.redLine:p.risk==="Medium"?C.amberLine:C.emLine}`,
                    fontSize:8.5, fontWeight:700, padding:"3px 7px", borderRadius:5,
                    letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font,
                  }}>{p.risk}</span>
                  <div style={{ transform: isExp?"rotate(90deg)":"rotate(0)", transition:"transform 0.2s" }}>
                    <Ic n="chevR" s={13} col={isExp?cmcol:C.mutedHi}/>
                  </div>
                </div>
              </div>
              {isExp && (
                <div style={{ marginTop:12, paddingTop:12, borderTop:`1px solid ${C.sub}`, animation:"slideUp 0.2s ease", paddingLeft:7 }}>
                  <p style={{ fontSize:12.5, color:C.text, lineHeight:1.65, marginBottom:12, fontFamily:C.font, fontWeight:400 }}>{p.desc}</p>
                  <div style={{ display:"flex", gap:6 }}>
                    {[{l:"Category",v:cmeta.l},{l:"Half-life",v:p.hl},{l:"Route",v:p.route}].map(m=>(
                      <div key={m.l} style={{ flex:1, background:C.surface, borderRadius:9, padding:"9px 8px", border:`1px solid ${C.border}` }}>
                        <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font }}>{m.l}</div>
                        <div style={{ fontSize:11, fontWeight:700, color:C.white, marginTop:3, fontFamily:m.l==="Half-life"?C.mono:C.font, letterSpacing:"-0.005em" }}>{m.v}</div>
                      </div>
                    ))}
                  </div>

                  {/* Add to stack */}
                  <button
                    onClick={(e)=>{ e.stopPropagation(); setStackPickerFor(p); }}
                    style={{
                      width:"100%", marginTop:11,
                      background: `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                      color:"#000", border:"none", borderRadius:10,
                      padding:"10px 12px", cursor:"pointer",
                      fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                      display:"flex", alignItems:"center", justifyContent:"center", gap:6,
                      boxShadow:"0 0 12px var(--accent-glow)",
                      transition:"transform 180ms var(--ease-spring)",
                    }}
                    onMouseDown={e=>e.currentTarget.style.transform="scale(0.96)"}
                    onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}
                    onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
                  >
                    <Ic n="plus" s={13} col="#000" sw={2.6}/>
                    Add to stack
                  </button>

                  {/* Deep details if available */}
                  {COMPOUND_DETAILS[p.name] && (() => {
                    const det = COMPOUND_DETAILS[p.name];
                    const SectionHeader = ({label, color, ic}) => (
                      <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:9.5, color:color||C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginTop:14, marginBottom:7, fontFamily:C.font }}>
                        {ic && <Ic n={ic} s={11} col={color||C.mutedHi} sw={2.2}/>}
                        {label}
                      </div>
                    );
                    return (
                      <>
                        <div style={{ animation:"pageEnter 360ms 60ms var(--ease-out-expo) backwards" }}>
                          <SectionHeader label="Mechanism" ic="spark" color={cmcol}/>
                          <p style={{ fontSize:12, color:C.text, lineHeight:1.6, fontFamily:C.font, marginBottom:0 }}>{det.mechanism}</p>
                        </div>

                        <div style={{ animation:"pageEnter 360ms 130ms var(--ease-out-expo) backwards" }}>
                          <SectionHeader label="Typical Dosing" ic="vial" color={cmcol}/>
                          <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 11px" }}>
                            <p style={{ fontSize:11.5, color:C.text, lineHeight:1.5, fontFamily:C.font, fontWeight:500 }}>{det.dosing}</p>
                          </div>
                        </div>

                        <div style={{ animation:"pageEnter 360ms 200ms var(--ease-out-expo) backwards" }}>
                          <SectionHeader label="Benefits" ic="check" color="#10b981"/>
                          <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                            {det.benefits.map((b,i) => (
                              <div key={i} style={{ display:"flex", gap:8, padding:"7px 10px", background:"rgba(16,185,129,0.06)", border:"1px solid rgba(16,185,129,0.18)", borderRadius:8 }}>
                                <span style={{ color:"#10b981", fontWeight:800, fontFamily:C.mono, fontSize:11, flexShrink:0, lineHeight:1.4 }}>+</span>
                                <span style={{ fontSize:11.5, color:C.text, lineHeight:1.45, fontFamily:C.font }}>{b}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div style={{ animation:"pageEnter 360ms 270ms var(--ease-out-expo) backwards" }}>
                          <SectionHeader label="Side Effects" ic="warn" color="#fb7185"/>
                          <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                            {det.sideEffects.map((s,i) => (
                              <div key={i} style={{ display:"flex", gap:8, padding:"7px 10px", background:"rgba(251,113,133,0.06)", border:"1px solid rgba(251,113,133,0.18)", borderRadius:8 }}>
                                <span style={{ color:"#fb7185", fontWeight:800, fontFamily:C.mono, fontSize:11, flexShrink:0, lineHeight:1.4 }}>−</span>
                                <span style={{ fontSize:11.5, color:C.text, lineHeight:1.45, fontFamily:C.font }}>{s}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {det.studies && det.studies.length > 0 && (
                          <div style={{ animation:"pageEnter 360ms 340ms var(--ease-out-expo) backwards" }}>
                            <SectionHeader label="Research" ic="book" color={cmcol}/>
                            <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
                              {det.studies.map((s,i) => (
                                <div key={i} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px" }}>
                                  <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:4 }}>
                                    <span style={{ fontSize:9.5, color:cmcol, fontWeight:800, fontFamily:C.mono, letterSpacing:"0.04em" }}>{s.year}</span>
                                    {s.journal && <span style={{ fontSize:9, color:C.mutedHi, fontWeight:600, fontFamily:C.mono, fontStyle:"italic" }}>{s.journal}</span>}
                                  </div>
                                  <div style={{ fontSize:11.5, color:C.text, lineHeight:1.5, fontFamily:C.font }}>{s.finding}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Personal side-effect history — derived from logged symptoms linked to doses of this compound */}
                        {(() => {
                          const myDoseIds = new Set((doses || []).filter(d => d.peptide === p.name).map(d => d.id));
                          const myEntries = (symptomEntries || []).filter(e => e.linkedDoseId && myDoseIds.has(e.linkedDoseId));
                          if (myEntries.length === 0) return null;
                          // Group by symptomId, count + avg severity
                          const byId = {};
                          myEntries.forEach(e => {
                            if (!byId[e.symptomId]) byId[e.symptomId] = { count:0, total:0, last:e.date };
                            byId[e.symptomId].count++;
                            byId[e.symptomId].total += (e.severity || 0);
                            if (e.date > byId[e.symptomId].last) byId[e.symptomId].last = e.date;
                          });
                          const allSymptoms = [...SYMPTOMS, ...(customSymptoms || [])];
                          const rows = Object.entries(byId)
                            .map(([sid, v]) => {
                              const sym = allSymptoms.find(s => s.id === sid);
                              return sym ? { sym, count:v.count, avg:(v.total/v.count), last:v.last } : null;
                            })
                            .filter(Boolean)
                            .sort((a,b) => b.avg - a.avg);
                          if (rows.length === 0) return null;
                          return (
                            <div style={{ animation:"pageEnter 360ms 410ms var(--ease-out-expo) backwards" }}>
                              <SectionHeader label="Your side-effect history" ic="activity" color="#fbbf24"/>
                              <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                                {rows.map(r => {
                                  const sevC = r.avg >= 7 ? "#fb7185" : r.avg >= 4 ? "#fbbf24" : C.cyan;
                                  return (
                                    <div key={r.sym.id} style={{ display:"flex", alignItems:"center", gap:9, padding:"8px 11px", background:C.surface, border:`1px solid ${C.border}`, borderRadius:9 }}>
                                      <span style={{ fontSize:15 }}>{r.sym.e || "•"}</span>
                                      <div style={{ flex:1, minWidth:0 }}>
                                        <div style={{ fontSize:11.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em" }}>{r.sym.name}</div>
                                        <div style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1 }}>{r.count}× logged · last {new Date(r.last).toLocaleDateString(undefined, { month:"short", day:"numeric" })}</div>
                                      </div>
                                      <span style={{ fontSize:11, color:sevC, fontWeight:800, fontFamily:C.mono, background:`${sevC}15`, border:`1px solid ${sevC}33`, padding:"2px 7px", borderRadius:5 }}>
                                        {r.avg.toFixed(1)}/10
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.font, marginTop:6, lineHeight:1.5 }}>
                                Aggregated from symptoms you've linked to {p.name} doses.
                              </div>
                            </div>
                          );
                        })()}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        );
      })}
      {list.length===0 && <div style={{ fontSize:13, color:C.muted, textAlign:"center", padding:"32px 0", fontFamily:C.font }}>No compounds match those filters</div>}

      {showAdd && <CustomCompoundModal onClose={()=>setShowAdd(false)} onSave={(comp)=>{ addCustomCompound(comp); setShowAdd(false); }}/>}
      {showRequest && <RequestCompoundModal onClose={()=>setShowRequest(false)}/>}

      {stackPickerFor && (
        <StackPickerModal
          compound={stackPickerFor}
          stacks={protocols || []}
          onClose={()=>setStackPickerFor(null)}
          onPick={(stackId) => {
            const cmp = stackPickerFor;
            const item = {
              compound: cmp.name,
              dose: cmp.unit === "mcg" ? "250mcg" : cmp.unit === "mg" ? "10mg" : cmp.unit === "IU" ? "2IU" : "100mg",
              freq: "Daily",
            };
            if (stackId === "__new__") {
              const n = (protocols || []).length + 1;
              const id = `s${Date.now()}`;
              addProtocol({ id, name: `Stack ${n}`, items: [item], weeks: 8 });
              setJustAddedTo({ compound: cmp.name, stackName: `Stack ${n}` });
            } else {
              const target = (protocols || []).find(p => p.id === stackId);
              const exists = target?.items.some(it => it.compound === cmp.name);
              if (!exists) {
                updateProtocol(stackId, p => ({ ...p, items: [...p.items, item] }));
              }
              setJustAddedTo({ compound: cmp.name, stackName: target?.name || "stack" });
            }
            haptic("medium");
            setStackPickerFor(null);
            setTimeout(()=>setJustAddedTo(null), 2400);
          }}
        />
      )}

      {justAddedTo && (
        <div style={{
          position:"absolute", left:"50%", bottom:110, transform:"translateX(-50%)",
          background:"var(--accent-dim)", border:"1px solid var(--accent-line)",
          color:"var(--accent)", borderRadius:11, padding:"10px 14px",
          display:"flex", alignItems:"center", gap:8,
          fontSize:12, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
          boxShadow:"0 0 16px var(--accent-glow)",
          animation:"pageEnter 280ms var(--ease-out-expo)",
          zIndex:30, pointerEvents:"none",
        }}>
          <Ic n="check" s={14} col="var(--accent)" sw={2.5}/>
          {justAddedTo.compound} → {justAddedTo.stackName}
        </div>
      )}
    </div>
  );
}

function StackPickerModal({ compound, stacks, onClose, onPick }) {
  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"85%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Add to stack</div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>{compound.name}</div>
            <div style={{ fontSize:11, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Pick a stack to add this compound to</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
            <Ic n="x" s={13}/>
          </button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:6, marginBottom:11 }}>
          {stacks.map(s => {
            const has = s.items.some(it => it.compound === compound.name);
            return (
              <button key={s.id} onClick={()=>!has && onPick(s.id)} disabled={has} style={{
                background: has ? "var(--accent-dim)" : C.card,
                border:`1px solid ${has ? "var(--accent-line)" : C.border}`,
                borderRadius:11, padding:"12px 13px", cursor: has ? "not-allowed" : "pointer",
                display:"flex", justifyContent:"space-between", alignItems:"center",
                textAlign:"left", color:"inherit",
                transition:"all 180ms ease",
              }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:13.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{s.name}</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:2, fontWeight:500 }}>{s.items.length} compounds</div>
                </div>
                {has ? (
                  <span style={{ fontSize:10, color:"var(--accent)", fontWeight:800, fontFamily:C.font, letterSpacing:"0.06em", textTransform:"uppercase" }}>Already in</span>
                ) : (
                  <Ic n="chevR" s={14} col={C.mutedHi}/>
                )}
              </button>
            );
          })}
        </div>
        <button onClick={()=>onPick("__new__")} style={{
          width:"100%",
          background: stacks.length === 0 ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.card,
          color: stacks.length === 0 ? "#000" : "var(--accent)",
          border: stacks.length === 0 ? "none" : "1px dashed var(--accent-line)",
          borderRadius:11, padding:"12px 14px", cursor:"pointer",
          fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          display:"flex", alignItems:"center", justifyContent:"center", gap:7,
          boxShadow: stacks.length === 0 ? "0 0 14px var(--accent-glow)" : "none",
        }}>
          <Ic n="plus" s={13} col={stacks.length === 0 ? "#000" : "var(--accent)"} sw={2.5}/>
          Create new stack with {compound.name}
        </button>
      </div>
    </div>
  );
}

// ── Custom compound creation modal ──
function CustomCompoundModal({ onClose, onSave }) {
  const [f, setF] = useState({ name:"", cat:"peptide", cls:"", hl:"", risk:"Low", unit:"mcg", route:"SubQ", desc:"" });
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));

  const valid = f.name && f.cls;
  const save = () => {
    if (!valid) return;
    onSave({ ...f, id: 1000 + Date.now(), custom:true });
  };

  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 0.2s ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)", maxHeight:"80%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Add Custom Compound</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Define any compound for your library</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
          <div>
            <label style={LS}>Compound name *</label>
            <input value={f.name} onChange={set("name")} placeholder="e.g. Custom Peptide X" style={IS}/>
          </div>
          <div style={{ display:"flex", gap:10 }}>
            <div style={{ flex:1 }}>
              <label style={LS}>Category</label>
              <select value={f.cat} onChange={set("cat")} style={{ ...IS, cursor:"pointer" }}>
                {CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.l}</option>)}
              </select>
            </div>
            <div style={{ flex:1 }}>
              <label style={LS}>Risk</label>
              <select value={f.risk} onChange={set("risk")} style={{ ...IS, cursor:"pointer" }}>
                <option>Low</option><option>Medium</option><option>High</option>
              </select>
            </div>
          </div>
          <div>
            <label style={LS}>Class / Description *</label>
            <input value={f.cls} onChange={set("cls")} placeholder="e.g. GHRP, SARM" style={IS}/>
          </div>
          <div style={{ display:"flex", gap:10 }}>
            <div style={{ flex:1 }}>
              <label style={LS}>Half-life</label>
              <input value={f.hl} onChange={set("hl")} placeholder="~2h" style={{...IS, fontFamily:C.mono}}/>
            </div>
            <div style={{ flex:1 }}>
              <label style={LS}>Default unit</label>
              <select value={f.unit} onChange={set("unit")} style={{ ...IS, cursor:"pointer" }}>
                {["mcg","mg","g","IU","mL"].map(u=><option key={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label style={LS}>Default route</label>
            <select value={f.route} onChange={set("route")} style={{ ...IS, cursor:"pointer" }}>
              {ROUTES.map(r=><option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label style={LS}>Notes / description</label>
            <input value={f.desc} onChange={set("desc")} placeholder="Optional context, mechanism, warnings…" style={IS}/>
          </div>
          <button onClick={save} disabled={!valid} style={{
            background: valid ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
            color: valid ? "#000" : C.muted,
            padding:"13px", borderRadius:11, border:"none", cursor:valid?"pointer":"default",
            fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
            boxShadow: valid ? "0 0 16px var(--accent-glow)" : "none",
            marginTop:3,
          }}>Save Compound</button>
        </div>
      </div>
    </div>
  );
}

// ─── REQUEST COMPOUND ─────────────────────────────────────────────────────────
// Lightweight form: collect compound name + category, send via mailto: to
// dosr.support@gmail.com. The mailto link opens the user's default mail client
// with subject and body pre-filled — no backend required, no PII stored.
// FormSubmit endpoint — POSTs forward straight to the inbox without exposing
// the recipient address in the page (the URL token is stable). The first POST
// from a new endpoint requires one-time confirmation by the inbox owner; after
// that, every submission relays instantly. Switch this token to a hashed one
// (formsubmit.co/<random-token>) once activated to avoid spam scraping.
const REQUEST_ENDPOINT = "https://formsubmit.co/ajax/dosr.support@gmail.com";

function RequestCompoundModal({ onClose }) {
  const [name, setName]         = useState("");
  const [category, setCategory] = useState("");
  const [notes, setNotes]       = useState("");
  const [status, setStatus]     = useState("idle"); // "idle" | "sending" | "sent" | "error"
  const [errMsg, setErrMsg]     = useState("");

  const valid = name.trim().length > 1 && category && status !== "sending";

  const submit = async () => {
    if (!valid) return;
    haptic("medium");
    setStatus("sending");
    setErrMsg("");

    try {
      const res = await fetch(REQUEST_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          // FormSubmit treats keys as labeled rows in the email
          "Compound": name.trim(),
          "Category": category,
          "Notes": notes.trim() || "(none provided)",
          "Source": "DOSR.AI app · anonymous",
          "_subject": `Compound request: ${name.trim()}`,
          // Anti-spam: hide reply-to, captcha disabled for app-side submissions
          "_captcha": "false",
          "_template": "table",
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => ({}));
      // FormSubmit's ajax endpoint returns { success: "true", message: "..." } on success
      if (data && (data.success === true || data.success === "true")) {
        setStatus("sent");
        haptic("success");
        setTimeout(() => onClose(), 2200);
      } else {
        // Non-success but no thrown error — first submission triggers an activation email
        // to the inbox owner; the body indicates this. Treat as soft success from the user's
        // perspective: the request did reach FormSubmit; it'll be delivered once activation
        // completes (one-time, ~1 minute).
        setStatus("sent");
        haptic("success");
        setTimeout(() => onClose(), 2400);
      }
    } catch (err) {
      setStatus("error");
      setErrMsg("Couldn't reach the server. Check your connection and try again.");
      haptic("error");
    }
  };

  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:10, padding:"11px 13px", color:C.white, fontSize:13.5, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:6, fontFamily:C.font };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"86%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Help us grow</div>
            <div style={{ fontSize:22, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>Request a compound</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:4, fontFamily:C.font, lineHeight:1.45 }}>Don't see something you'd expect in the library? Send a request — we review and add new compounds with full data.</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:32, height:32, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
            <Ic n="x" s={14}/>
          </button>
        </div>

        {status === "sent" ? (
          <div style={{ background:C.card, border:`1px solid var(--accent-line)`, borderRadius:13, padding:"22px 18px", textAlign:"center", boxShadow:"0 0 18px var(--accent-glow)" }}>
            <div style={{ width:48, height:48, borderRadius:"50%", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 10px", animation:"successPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)" }}>
              <Ic n="check" s={26} col="var(--accent)" sw={3} filled={true}/>
            </div>
            <div style={{ fontSize:15, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>Request sent</div>
            <div style={{ fontSize:12, color:C.mutedHi, marginTop:4, fontFamily:C.font, lineHeight:1.5 }}>Thanks — we'll review and add it. Anonymous, no email or identifying info attached.</div>
          </div>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
            <div>
              <label style={LS}>Compound name *</label>
              <input
                autoFocus
                value={name}
                onChange={e=>setName(e.target.value)}
                placeholder="e.g. Retatrutide, Pyrroloquinoline Quinone, NAD+ patch"
                disabled={status === "sending"}
                style={IS}
              />
            </div>

            <div>
              <label style={LS}>Category *</label>
              <select value={category} onChange={e=>setCategory(e.target.value)} disabled={status === "sending"} style={{ ...IS, cursor:"pointer", appearance:"none", paddingRight:36, backgroundImage:`url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2371717a' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'/%3e%3c/svg%3e")`, backgroundRepeat:"no-repeat", backgroundPosition:"right 13px center" }}>
                <option value="" disabled>Select category…</option>
                {CATEGORIES.map(c => <option key={c.id} value={c.l}>{c.l}</option>)}
                <option value="Unknown">I don't know</option>
              </select>
            </div>

            <div>
              <label style={LS}>Notes / source <span style={{ color:C.muted, fontWeight:500, letterSpacing:0, textTransform:"none" }}>(optional)</span></label>
              <textarea
                value={notes}
                onChange={e=>setNotes(e.target.value)}
                placeholder="Where did you hear about it? Any links, half-life, dosing range, or context that could help us research it…"
                rows={4}
                disabled={status === "sending"}
                style={{ ...IS, fontSize:12.5, lineHeight:1.5, resize:"vertical", minHeight:90, fontFamily:C.font }}
              />
            </div>

            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px", display:"flex", alignItems:"flex-start", gap:9 }}>
              <Ic n="info" s={14} col={C.mutedHi}/>
              <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5 }}>
                Sent anonymously. No email, name, or identifying info is attached — just the form fields above. We typically add requested compounds within 1–2 weeks.
              </div>
            </div>

            {status === "error" && (
              <div style={{ background:"rgba(251,113,133,0.08)", border:"1px solid rgba(251,113,133,0.3)", borderRadius:10, padding:"9px 12px", display:"flex", alignItems:"flex-start", gap:8 }}>
                <Ic n="warn" s={13} col="#fb7185"/>
                <div style={{ fontSize:11, color:"#fb7185", fontFamily:C.font, lineHeight:1.5, fontWeight:600 }}>{errMsg}</div>
              </div>
            )}

            <button onClick={submit} disabled={!valid} style={{
              background: valid ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
              color: valid ? "#000" : C.muted,
              padding:"13px", borderRadius:11, border:"none", cursor:valid?"pointer":"default",
              fontSize:13.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow: valid ? "0 0 16px var(--accent-glow)" : "none",
              display:"flex", alignItems:"center", justifyContent:"center", gap:7,
              marginTop:3,
              opacity: status === "sending" ? 0.7 : 1,
            }}>
              {status === "sending" ? (
                <>
                  <span style={{ width:14, height:14, border:"2px solid currentColor", borderTopColor:"transparent", borderRadius:"50%", animation:"spin 0.8s linear infinite", display:"inline-block" }}/>
                  Sending…
                </>
              ) : (
                <>
                  <Ic n="send" s={14} col={valid?"#000":C.muted} sw={2.4}/>
                  Send request
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Routes used across log modal and custom compound creator
const ROUTES = ["SubQ","IM","oral","sublingual","intranasal","transdermal","topical","IV"];

// ─── PROTOCOLS ────────────────────────────────────────────────────────────────
function ProtocolsScreen({ protocols, addProtocol, removeProtocol, duplicateProtocol, reorderProtocol, updateProtocol, customCompounds }) {
  const [showCreate, setShowCreate] = useState(false);
  const [showTemplate, setShowTemplate] = useState(null);
  const [editingStackId, setEditingStackId] = useState(null);

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
      <div style={{ marginBottom:2, display:"flex", justifyContent:"space-between", alignItems:"flex-end" }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Stacks</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Protocols</div>
        </div>
        <button onClick={()=>setShowCreate(true)} style={{
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          color:"#000", border:"none", borderRadius:10, padding:"8px 12px", cursor:"pointer",
          fontSize:11.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          display:"flex", alignItems:"center", gap:5,
          boxShadow:"0 0 12px var(--accent-glow)",
        }}>
          <Ic n="plus" s={13} col="#000" sw={2.5}/>
          New Stack
        </button>
      </div>

      {/* Active protocols */}
      <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font, marginTop:4 }}>
        Active ({protocols.length})
      </div>

      {protocols.length === 0 ? (
        <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"20px 16px 26px", textAlign:"center" }}>
          <div style={{ display:"flex", justifyContent:"center", marginBottom:10 }}><Mascot pose="idle" size={84}/></div>
          <div style={{ fontSize:13, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>No protocols yet</div>
          <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>Build a stack from scratch or pick<br/>a template below to get started.</div>
        </div>
      ) : (
        protocols.map((p, i) => {
          const accentColor = ["var(--accent)", C.violet, C.cyan, C.amber][i % 4];
          return (
            <div key={p.id} style={{
              background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
              border:`1px solid ${C.border}`,
              borderRadius:14, padding:"13px 14px",
              position:"relative", overflow:"hidden",
            }}>
              <div style={{ position:"absolute", left:0, top:14, bottom:14, width:3, background:accentColor, borderRadius:"0 2px 2px 0", opacity:0.9 }}/>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", paddingLeft:6, marginBottom:8, gap:6 }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:14.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{p.name}</div>
                  <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, marginTop:2 }}>
                    {p.startDate ? new Date(p.startDate).toLocaleDateString() : "Started recently"}
                    {p.weeks ? ` · ${p.weeks}wk cycle` : " · Ongoing"}
                    {p.items.length ? ` · ${p.items.length} compounds` : ""}
                  </div>
                  {/* Cycle on/off badge */}
                  {(p.cycleOnWeeks || p.cycleOffWeeks) && (
                    <div style={{ display:"inline-flex", alignItems:"center", gap:5, marginTop:5, background:`${accentColor}1a`, color:accentColor, border:`1px solid ${accentColor}33`, padding:"2px 7px", borderRadius:4, fontSize:9, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font }}>
                      <Ic n="rotate" s={9} col={accentColor} sw={2.4}/>
                      Cycle: {p.cycleOnWeeks||"?"}wk on · {p.cycleOffWeeks||"?"}wk off
                    </div>
                  )}
                </div>
                <div style={{ display:"flex", gap:3, alignItems:"flex-start", flexShrink:0 }}>
                  {/* Reorder */}
                  {reorderProtocol && protocols.length > 1 && (
                    <div style={{ display:"flex", flexDirection:"column", gap:1, marginRight:2 }}>
                      <button onClick={()=>{ haptic("light"); reorderProtocol(p.id, -1); }} disabled={i===0} style={{ background:"none", border:"none", padding:1, cursor:i===0?"default":"pointer", opacity:i===0?0.25:0.7, color:C.mutedHi }}>
                        <svg width="13" height="8" viewBox="0 0 14 8" fill="none"><polyline points="2 6 7 2 12 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      </button>
                      <button onClick={()=>{ haptic("light"); reorderProtocol(p.id, 1); }} disabled={i===protocols.length-1} style={{ background:"none", border:"none", padding:1, cursor:i===protocols.length-1?"default":"pointer", opacity:i===protocols.length-1?0.25:0.7, color:C.mutedHi }}>
                        <svg width="13" height="8" viewBox="0 0 14 8" fill="none"><polyline points="2 2 7 6 12 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      </button>
                    </div>
                  )}
                  <button onClick={()=>{ haptic("light"); setEditingStackId(p.id); }} title="Edit" style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", cursor:"pointer", color:C.mutedHi }}>
                    <Ic n="edit" s={11} col={C.mutedHi}/>
                  </button>
                  {duplicateProtocol && (
                    <button onClick={()=>{ haptic("medium"); duplicateProtocol(p.id); }} title="Duplicate" style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", cursor:"pointer", color:C.mutedHi }}>
                      <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
                        <rect x="3" y="3" width="8" height="8" rx="1.5" stroke={C.mutedHi} strokeWidth="1.4" fill="none"/>
                        <rect x="6" y="6" width="6.5" height="6.5" rx="1.2" stroke={C.mutedHi} strokeWidth="1.4" fill={C.surface}/>
                      </svg>
                    </button>
                  )}
                  <button onClick={()=>removeProtocol(p.id)} title="Delete" style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"5px 7px", cursor:"pointer", color:C.muted }}>
                    <Ic n="x" s={11} col={C.muted}/>
                  </button>
                </div>
              </div>
              <div style={{ display:"flex", flexDirection:"column", gap:5, paddingLeft:6 }}>
                {p.items.map((it,j) => (
                  <div key={j} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"6px 9px", background:C.surface, border:`1px solid ${C.border}`, borderRadius:8, gap:8 }}>
                    <div style={{ minWidth:0, flex:1 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
                        <span style={{ fontSize:12, color:C.text, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em" }}>{it.compound}</span>
                        {/* Titration */}
                        {it.titration && (
                          <span style={{ fontSize:8.5, color:C.cyan, background:"rgba(34,211,238,0.1)", border:"1px solid rgba(34,211,238,0.3)", padding:"1px 5px", borderRadius:3, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase", fontFamily:C.font }}>Titrate</span>
                        )}
                      </div>
                      {/* Per-compound start/end dates */}
                      {(it.startDate || it.endDate) && (
                        <div style={{ fontSize:9, color:C.mutedHi, fontFamily:C.mono, marginTop:2, fontWeight:500 }}>
                          {it.startDate ? new Date(it.startDate).toLocaleDateString(undefined, { month:"short", day:"numeric" }) : "—"}
                          {" → "}
                          {it.endDate ? new Date(it.endDate).toLocaleDateString(undefined, { month:"short", day:"numeric" }) : "ongoing"}
                        </div>
                      )}
                    </div>
                    <span style={{ fontSize:10.5, color:C.mutedHi, fontWeight:600, fontFamily:C.mono, whiteSpace:"nowrap" }}>{it.dose} · {it.freq}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}

      {/* Templates */}
      <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font, marginTop:8 }}>
        Pre-built Templates
      </div>

      {PROTOCOL_TEMPLATES.map(t => (
        <div key={t.id} onClick={()=>setShowTemplate(t)} style={{
          background:C.card, border:`1px solid ${C.border}`,
          borderRadius:13, padding:"12px 14px", cursor:"pointer",
          transition:"all 0.15s",
        }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:13.5, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{t.name}</div>
              <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, marginTop:2, lineHeight:1.4 }}>{t.desc}</div>
              <div style={{ display:"flex", gap:5, marginTop:7, flexWrap:"wrap" }}>
                <span style={{ fontSize:9, color:"var(--accent)", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", padding:"2px 7px", borderRadius:4, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{t.category}</span>
                <span style={{ fontSize:9, color:C.mutedHi, background:C.surface, border:`1px solid ${C.border}`, padding:"2px 7px", borderRadius:4, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{t.weeks?`${t.weeks}wk`:"Ongoing"}</span>
                <span style={{ fontSize:9, color:C.mutedHi, background:C.surface, border:`1px solid ${C.border}`, padding:"2px 7px", borderRadius:4, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{t.items.length} compounds</span>
              </div>
            </div>
            <Ic n="chevR" s={14} col={C.mutedHi}/>
          </div>
        </div>
      ))}

      {showCreate && <CreateProtocolModal customCompounds={customCompounds} onClose={()=>setShowCreate(false)} onSave={(p)=>{ addProtocol(p); setShowCreate(false); }}/>}
      {showTemplate && <TemplatePreviewModal template={showTemplate} onClose={()=>setShowTemplate(null)} onAdopt={()=>{
        addProtocol({ id:Date.now(), name:showTemplate.name, items:showTemplate.items, weeks:showTemplate.weeks, startDate:new Date().toISOString() });
        setShowTemplate(null);
      }}/>}
      {editingStackId && updateProtocol && (
        <EditStackModal
          stack={protocols.find(p => p.id === editingStackId)}
          customCompounds={customCompounds || []}
          onClose={()=>setEditingStackId(null)}
          updateProtocol={updateProtocol}
        />
      )}
    </div>
  );
}

function TemplatePreviewModal({ template, onClose, onAdopt }) {
  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 0.2s ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)", maxHeight:"80%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:6 }}>
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>{template.name}</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font, lineHeight:1.45 }}>{template.desc}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
            <Ic n="x" s={13}/>
          </button>
        </div>
        <div style={{ display:"flex", gap:6, marginBottom:14, flexWrap:"wrap" }}>
          <span style={{ fontSize:9.5, color:"var(--accent)", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", padding:"3px 9px", borderRadius:5, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{template.category}</span>
          <span style={{ fontSize:9.5, color:C.mutedHi, background:C.card, border:`1px solid ${C.border}`, padding:"3px 9px", borderRadius:5, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>{template.weeks?`${template.weeks} weeks`:"Ongoing"}</span>
        </div>
        <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:8, fontFamily:C.font }}>Compounds</div>
        <div style={{ display:"flex", flexDirection:"column", gap:6, marginBottom:18 }}>
          {template.items.map((it,j) => (
            <div key={j} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 12px", background:C.card, border:`1px solid ${C.border}`, borderRadius:10 }}>
              <span style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.015em" }}>{it.compound}</span>
              <span style={{ fontSize:11, color:"var(--accent)", fontWeight:600, fontFamily:C.mono }}>{it.dose} · {it.freq}</span>
            </div>
          ))}
        </div>
        <button onClick={onAdopt} style={{
          width:"100%",
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          color:"#000", padding:"14px", borderRadius:12, border:"none", cursor:"pointer",
          fontSize:13.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          boxShadow:"0 0 16px var(--accent-glow)",
        }}>Adopt this template</button>
      </div>
    </div>
  );
}

function CreateProtocolModal({ customCompounds, onClose, onSave }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [weeks, setWeeks] = useState("");
  const [cycleOn, setCycleOn]   = useState("");
  const [cycleOff, setCycleOff] = useState("");
  const [items, setItems] = useState([]);
  const [picker, setPicker] = useState(false);
  const [search, setSearch] = useState("");

  const allCompounds = [...LIBRARY, ...customCompounds];
  const filtered = search ? allCompounds.filter(c => c.name.toLowerCase().includes(search.toLowerCase())).slice(0,20) : allCompounds.slice(0,30);

  const addItem = (compound) => {
    setItems([...items, { compound: compound.name, dose:`${compound.unit==="mcg"?"250":"10"}${compound.unit}`, freq:"Daily", _meta: compound }]);
    setPicker(false); setSearch("");
  };
  const removeItem = (i) => setItems(items.filter((_,j)=>j!==i));
  const updateItem = (i,k,v) => setItems(items.map((it,j)=>j===i?{...it,[k]:v}:it));

  const valid = name && items.length;
  const finish = () => {
    onSave({
      id: Date.now(),
      name,
      weeks: weeks ? parseInt(weeks) : null,
      cycleOnWeeks:  cycleOn  ? parseInt(cycleOn)  : null,
      cycleOffWeeks: cycleOff ? parseInt(cycleOff) : null,
      items: items.map(i => ({ compound:i.compound, dose:i.dose, freq:i.freq })),
      startDate: new Date().toISOString(),
    });
  };

  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 0.2s ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)", maxHeight:"86%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>New Protocol</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>Build a custom stack from scratch</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {!picker ? (
          <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
            <div>
              <label style={LS}>Stack name *</label>
              <input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Wolverine, Recomp Q1" style={IS}/>
            </div>
            <div>
              <label style={LS}>Cycle length (weeks, optional)</label>
              <input value={weeks} onChange={e=>setWeeks(e.target.value)} placeholder="Leave blank for ongoing" style={IS}/>
            </div>
            <div>
              <label style={LS}>Cycle on / off (optional)</label>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <input value={cycleOn} onChange={e=>setCycleOn(e.target.value)} placeholder="Weeks on" type="number" style={{ ...IS, textAlign:"center" }}/>
                <span style={{ color:C.muted, fontSize:14, fontWeight:700 }}>/</span>
                <input value={cycleOff} onChange={e=>setCycleOff(e.target.value)} placeholder="Weeks rest" type="number" style={{ ...IS, textAlign:"center" }}/>
              </div>
              <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.font, marginTop:5, lineHeight:1.4 }}>
                For cycled compounds (e.g. 8 on / 4 off). Leave blank for continuous use.
              </div>
            </div>

            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:6 }}>
              <span style={LS}>Compounds ({items.length})</span>
              <button onClick={()=>setPicker(true)} style={{
                background:"var(--accent-dim)", border:"1px solid var(--accent-line)",
                color:"var(--accent)", padding:"6px 11px", borderRadius:8, cursor:"pointer",
                fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
                display:"flex", alignItems:"center", gap:4,
              }}>
                <Ic n="plus" s={11} col="var(--accent)" sw={2.5}/>
                Add
              </button>
            </div>

            {items.length === 0 ? (
              <div style={{ background:C.bg, border:`1px dashed ${C.border}`, borderRadius:11, padding:"18px", textAlign:"center", fontSize:11.5, color:C.muted, fontFamily:C.font }}>
                No compounds added yet.
              </div>
            ) : (
              items.map((it,i) => (
                <div key={i} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"10px 11px" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:7 }}>
                    <span style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{it.compound}</span>
                    <button onClick={()=>removeItem(i)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", padding:4 }}>
                      <Ic n="x" s={12}/>
                    </button>
                  </div>
                  <div style={{ display:"flex", gap:6 }}>
                    <input value={it.dose} onChange={e=>updateItem(i,"dose",e.target.value)} placeholder="250mcg" style={{...IS, flex:1, padding:"7px 10px", fontSize:12, fontFamily:C.mono}}/>
                    <select value={it.freq} onChange={e=>updateItem(i,"freq",e.target.value)} style={{...IS, flex:1, padding:"7px 10px", fontSize:12, cursor:"pointer"}}>
                      {["Daily","2x daily","3x daily","Every other day","2x weekly","3x weekly","Weekly","Bi-weekly","Monthly","As needed"].map(f=><option key={f}>{f}</option>)}
                    </select>
                  </div>
                </div>
              ))
            )}

            <button onClick={finish} disabled={!valid} style={{
              background: valid ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
              color: valid ? "#000" : C.muted,
              padding:"13px", borderRadius:11, border:"none", cursor:valid?"pointer":"default",
              fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow: valid ? "0 0 16px var(--accent-glow)" : "none",
              marginTop:6,
            }}>Save Protocol</button>
          </div>
        ) : (
          <div>
            <div style={{ display:"flex", alignItems:"center", gap:9, marginBottom:13 }}>
              <button onClick={()=>setPicker(false)} style={{ background:"none", border:"none", padding:4, cursor:"pointer", color:C.mutedHi }}>
                <Ic n="chevL" s={16}/>
              </button>
              <input autoFocus value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search compounds…" style={{...IS, fontSize:13}}/>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:5, maxHeight:400, overflowY:"auto" }}>
              {filtered.map(c => {
                const cmeta = CATEGORIES.find(cat=>cat.id===c.cat) || { c:C.muted, l:c.cat };
                return (
                  <button key={c.id} onClick={()=>addItem(c)} style={{
                    background:C.card, border:`1px solid ${C.border}`, borderRadius:10,
                    padding:"9px 11px", cursor:"pointer", textAlign:"left",
                    display:"flex", alignItems:"center", gap:8,
                  }}>
                    <div style={{ width:6, height:6, borderRadius:"50%", background:cmeta.c, flexShrink:0 }}/>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>{c.name}</div>
                      <div style={{ fontSize:10, color:C.mutedHi, marginTop:1, fontFamily:C.mono, fontWeight:500 }}>{cmeta.l} · {c.cls}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── DOSE LOG (history with edit/delete) ──────────────────────────────────────
function DoseLogScreen({ doses, removeDose, editDose, addDose }) {
  const [editing, setEditing] = useState(null);
  const [showImport, setShowImport] = useState(false);

  // group by date
  const grouped = doses.reduce((acc, d) => {
    const k = d.date || new Date().toISOString().split("T")[0];
    if (!acc[k]) acc[k] = [];
    acc[k].push(d);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort().reverse();

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
      <div style={{ marginBottom:2, display:"flex", alignItems:"flex-end", justifyContent:"space-between", gap:10 }}>
        <div>
          <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>History</div>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Dose Log</div>
        </div>
        {addDose && (
          <button onClick={()=>{ haptic("light"); setShowImport(true); }} style={{
            background:C.card, border:`1px solid ${C.border}`, color:C.text,
            borderRadius:9, padding:"7px 11px", cursor:"pointer",
            fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
            display:"flex", alignItems:"center", gap:5, flexShrink:0,
          }}>
            <Ic n="plus" s={11} col={C.text} sw={2.2}/>
            Import CSV
          </button>
        )}
      </div>

      {/* Summary stats */}
      <div style={{ display:"flex", gap:7 }}>
        {[
          { l:"Total", v:doses.length, c:"var(--accent)" },
          { l:"This week", v:doses.filter(d => new Date(d.date||0) > new Date(Date.now()-7*864e5)).length, c:C.cyan },
          { l:"Today", v:doses.filter(d => (d.date||"").startsWith(new Date().toISOString().split("T")[0])).length, c:C.amber },
        ].map(s => (
          <div key={s.l} style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"10px 8px", textAlign:"center" }}>
            <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>{s.l}</div>
            <div style={{ fontSize:18, fontWeight:800, color:s.c, marginTop:4, fontFamily:C.font, letterSpacing:"-0.025em" }}>{s.v}</div>
          </div>
        ))}
      </div>

      {sortedDates.length === 0 ? (
        <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:14, padding:"22px 16px 26px", textAlign:"center" }}>
          <div style={{ display:"flex", justifyContent:"center", marginBottom:10 }}><Mascot pose="idle" size={84}/></div>
          <div style={{ fontSize:13, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>No doses logged yet</div>
          <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>Use the Log button on Home to record<br/>a dose. It'll appear here.</div>
        </div>
      ) : sortedDates.map(date => (
        <div key={date}>
          <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:7, paddingLeft:2, fontFamily:C.font }}>
            {new Date(date).toLocaleDateString("en-US",{ weekday:"long", month:"short", day:"numeric" })} · {grouped[date].length} dose{grouped[date].length>1?"s":""}
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            {grouped[date].map((d) => {
              const compound = LIBRARY.find(c => c.name===d.peptide);
              const cmeta = compound ? (CATEGORIES.find(c=>c.id===compound.cat) || { c:C.muted }) : { c:C.muted };
              return (
                <div key={d.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 12px", position:"relative", overflow:"hidden" }}>
                  <div style={{ position:"absolute", left:0, top:11, bottom:11, width:3, background:cmeta.c, borderRadius:"0 2px 2px 0", opacity:0.85 }}/>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", paddingLeft:7 }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:13, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{d.peptide}</div>
                      <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:2, fontFamily:C.mono, fontWeight:500 }}>
                        {d.amount}{d.unit} · {d.route || "SubQ"} · {d.time}
                      </div>
                      {d.notes && <div style={{ fontSize:10.5, color:C.text, marginTop:5, fontFamily:C.font, fontStyle:"italic", opacity:0.8 }}>"{d.notes}"</div>}
                    </div>
                    <div style={{ display:"flex", gap:4 }}>
                      <button onClick={()=>setEditing(d)} style={{ background:"none", border:"none", padding:5, cursor:"pointer", color:C.mutedHi }} title="Edit">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      </button>
                      <button onClick={()=>removeDose(d.id)} style={{ background:"none", border:"none", padding:5, cursor:"pointer", color:C.muted }} title="Delete">
                        <Ic n="x" s={13}/>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {editing && <EditDoseModal dose={editing} onClose={()=>setEditing(null)} onSave={(updated)=>{ editDose(updated); setEditing(null); }}/>}
      {showImport && addDose && <CSVImportModal onClose={()=>setShowImport(false)} onImport={(rows)=>{
        rows.forEach(r => addDose({ id: Date.now() + Math.random(), ...r }));
        setShowImport(false);
        haptic("medium");
      }}/>}
    </div>
  );
}

function CSVImportModal({ onClose, onImport }) {
  const [stage, setStage] = useState("pick"); // pick | preview
  const [rows, setRows] = useState([]);
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");

  const parseCSV = (text) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) throw new Error("CSV needs a header row + at least one data row.");
    // Naive but tolerant CSV split (no quoted commas — good enough for this format)
    const header = lines[0].split(",").map(h => h.trim().toLowerCase());
    const required = ["date", "compound"];
    for (const r of required) {
      if (!header.includes(r)) throw new Error(`Missing required column: ${r}`);
    }
    const idx = (col) => header.indexOf(col);
    return lines.slice(1).map(line => {
      const cols = line.split(",").map(c => c.trim());
      return {
        date:    cols[idx("date")] || new Date().toISOString().split("T")[0],
        time:    idx("time") >= 0 ? (cols[idx("time")] || "08:00") : "08:00",
        peptide: cols[idx("compound")] || "",
        amount:  idx("amount") >= 0 ? cols[idx("amount")] : "",
        unit:    idx("unit") >= 0 ? cols[idx("unit")] : "mcg",
        route:   idx("route") >= 0 ? (cols[idx("route")] || "SubQ") : "SubQ",
        notes:   idx("notes") >= 0 ? (cols[idx("notes")] || "") : "",
      };
    }).filter(r => r.peptide);
  };

  const handleFile = (e) => {
    setError("");
    const f = e.target.files?.[0];
    if (!f) return;
    setFilename(f.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseCSV(String(reader.result));
        if (parsed.length === 0) {
          setError("No valid rows found in the CSV.");
          return;
        }
        setRows(parsed);
        setStage("preview");
      } catch (err) {
        setError(err.message || "Couldn't parse this CSV.");
      }
    };
    reader.readAsText(f);
  };

  const TEMPLATE = "date,time,compound,amount,unit,route,notes\n2025-01-15,08:00,BPC-157,250,mcg,SubQ,Morning dose\n2025-01-15,20:00,Ipamorelin,200,mcg,SubQ,Pre-bed";

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"88%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Bulk import</div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>{stage === "pick" ? "Upload CSV" : `Review ${rows.length} doses`}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {stage === "pick" && (
          <>
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 13px", marginBottom:11 }}>
              <div style={{ fontSize:11, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:6 }}>Required columns</div>
              <div style={{ fontSize:11, color:C.text, fontFamily:C.mono, lineHeight:1.6 }}>
                <span style={{ color:"var(--accent)", fontWeight:700 }}>date</span> · <span style={{ color:"var(--accent)", fontWeight:700 }}>compound</span> · time · amount · unit · route · notes
              </div>
              <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.font, marginTop:5, lineHeight:1.5 }}>
                Header row required. <span style={{ color:"var(--accent)" }}>date</span> and <span style={{ color:"var(--accent)" }}>compound</span> are required; others are optional with sensible defaults.
              </div>
            </div>

            <label style={{
              display:"block",
              background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
              color:"#000", borderRadius:11, padding:"14px", textAlign:"center", cursor:"pointer",
              fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow:"0 0 16px var(--accent-glow)",
            }}>
              <input type="file" accept=".csv,text/csv" onChange={handleFile} style={{ display:"none" }}/>
              Choose CSV file
            </label>

            {error && (
              <div style={{ marginTop:11, background:"rgba(251,113,133,0.1)", border:"1px solid rgba(251,113,133,0.3)", borderRadius:9, padding:"9px 11px", display:"flex", alignItems:"flex-start", gap:7 }}>
                <Ic n="warn" s={12} col="#fb7185"/>
                <span style={{ fontSize:11, color:"#fb7185", fontFamily:C.font, fontWeight:600, lineHeight:1.4 }}>{error}</span>
              </div>
            )}

            <details style={{ marginTop:14, background:C.card, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px" }}>
              <summary style={{ fontSize:11, color:C.mutedHi, fontWeight:700, fontFamily:C.font, cursor:"pointer", letterSpacing:"-0.005em" }}>Show example template</summary>
              <pre style={{ fontSize:10, color:C.text, fontFamily:C.mono, marginTop:8, marginBottom:0, whiteSpace:"pre-wrap", lineHeight:1.55, fontWeight:500 }}>{TEMPLATE}</pre>
            </details>
          </>
        )}

        {stage === "preview" && (
          <>
            <div style={{ display:"flex", alignItems:"center", gap:9, padding:"10px 12px", background:"var(--accent-dim)", border:"1px solid var(--accent-line)", borderRadius:11, marginBottom:14 }}>
              <Ic n="check" s={14} col="var(--accent)" sw={2.5}/>
              <span style={{ fontSize:11.5, color:"var(--accent)", fontFamily:C.font, fontWeight:700, letterSpacing:"-0.005em" }}>
                {filename} · {rows.length} valid {rows.length === 1 ? "row" : "rows"}
              </span>
            </div>

            <div style={{ maxHeight:280, overflowY:"auto", display:"flex", flexDirection:"column", gap:5, marginBottom:14 }}>
              {rows.slice(0, 50).map((r, i) => (
                <div key={i} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <div style={{ fontSize:12, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em" }}>{r.peptide}</div>
                    <div style={{ fontSize:10.5, color:"var(--accent)", fontWeight:700, fontFamily:C.mono }}>{r.amount}{r.unit}</div>
                  </div>
                  <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:2, fontWeight:500 }}>{r.date} · {r.time} · {r.route}</div>
                </div>
              ))}
              {rows.length > 50 && (
                <div style={{ fontSize:10.5, color:C.mutedHi, textAlign:"center", padding:"8px 0", fontFamily:C.mono }}>+ {rows.length - 50} more not shown</div>
              )}
            </div>

            <div style={{ display:"flex", gap:7 }}>
              <button onClick={()=>setStage("pick")} style={{
                background:C.card, color:C.text, border:`1px solid ${C.border}`,
                borderRadius:11, padding:"12px", cursor:"pointer", flex:1,
                fontSize:12, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
              }}>Back</button>
              <button onClick={()=>onImport(rows)} style={{
                background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                color:"#000", padding:"12px", borderRadius:11, border:"none", cursor:"pointer", flex:2,
                fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                boxShadow:"0 0 14px var(--accent-glow)",
              }}>Import {rows.length} {rows.length === 1 ? "dose" : "doses"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function EditDoseModal({ dose, onClose, onSave }) {
  const [f, setF] = useState({ ...dose });
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));

  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 0.2s ease" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)", maxHeight:"80%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
          <div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em" }}>Edit Dose</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:2, fontFamily:C.font }}>{dose.peptide}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
          <div style={{ display:"flex", gap:10 }}>
            <div style={{ flex:2 }}>
              <label style={LS}>Amount</label>
              <input value={f.amount||""} onChange={set("amount")} style={IS}/>
            </div>
            <div style={{ flex:1 }}>
              <label style={LS}>Unit</label>
              <select value={f.unit||"mcg"} onChange={set("unit")} style={{ ...IS, cursor:"pointer" }}>
                {["mcg","mg","g","IU","mL"].map(u=><option key={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label style={LS}>Route</label>
            <select value={f.route||"SubQ"} onChange={set("route")} style={{ ...IS, cursor:"pointer" }}>
              {ROUTES.map(r=><option key={r}>{r}</option>)}
            </select>
          </div>
          <div style={{ display:"flex", gap:10 }}>
            <div style={{ flex:1 }}>
              <label style={LS}>Date</label>
              <input type="date" value={f.date||""} onChange={set("date")} style={IS}/>
            </div>
            <div style={{ flex:1 }}>
              <label style={LS}>Time</label>
              <input type="time" value={f.time||""} onChange={set("time")} style={IS}/>
            </div>
          </div>
          <div>
            <label style={LS}>Notes</label>
            <input value={f.notes||""} onChange={set("notes")} placeholder="Pre-workout, post-injury, etc." style={IS}/>
          </div>
          <button onClick={()=>onSave(f)} style={{
            background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
            color:"#000", padding:"13px", borderRadius:11, border:"none", cursor:"pointer",
            fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
            boxShadow:"0 0 16px var(--accent-glow)",
          }}>Save Changes</button>
        </div>
      </div>
    </div>
  );
}

// ─── PROFILE ──────────────────────────────────────────────────────────────────
function ProfileScreen({ logCount, streak, userName }) {
  const [n, setN] = useState({ dose:true, weekly:true, safety:true });

  const Toggle = ({ on, toggle }) => (
    <div onClick={toggle} style={{
      width:42, height:24, borderRadius:12,
      background: on ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
      position:"relative", cursor:"pointer",
      transition:"background 0.2s",
      flexShrink:0,
      boxShadow: on ? `0 0 10px var(--accent-glow)` : "none",
    }}>
      <div style={{
        position:"absolute", top:2,
        left:on?20:2,
        width:20, height:20, borderRadius:"50%",
        background: on ? "#000" : C.mutedHi,
        transition:"left 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
        boxShadow:"0 1px 3px rgba(0,0,0,0.3)",
      }}/>
    </div>
  );

  const displayName = userName || "Friend";
  const initials = displayName.split(" ").map(w=>w[0]).join("").substring(0,2).toUpperCase();

  // Achievement badges
  const badges = [
    { e:"🔥", l:"7-Day Streak",   unlocked:streak>=7,  c:C.amber },
    { e:"💎", l:"30-Day Champ",   unlocked:streak>=30, c:C.cyan  },
    { e:"⚡", l:"100 Doses",       unlocked:logCount>=100, c:C.violet },
    { e:"🏆", l:"Year One",        unlocked:streak>=365, c:"var(--accent)" },
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Account</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Profile</div>
      </div>

      {/* Profile card */}
      <div style={{
        background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`,
        border:`1px solid var(--accent-line)`,
        borderRadius:16,
        padding:"16px",
        display:"flex",
        alignItems:"center",
        gap:14,
        position:"relative",
        overflow:"hidden",
      }}>
        <div style={{ position:"absolute", top:-40, right:-40, width:140, height:140, background:`radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)`, pointerEvents:"none" }}/>
        <div style={{
          width:54, height:54, borderRadius:15,
          background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
          display:"flex", alignItems:"center", justifyContent:"center",
          fontSize:18, fontWeight:800, color:"#000", flexShrink:0, fontFamily:C.font,
          boxShadow:`0 0 20px var(--accent-glow)`,
          letterSpacing:"-0.02em",
        }}>{initials}</div>
        <div style={{ position:"relative" }}>
          <div style={{ fontSize:17, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.02em" }}>{displayName}</div>
          <div style={{ fontSize:12, color:C.mutedHi, marginTop:1, fontFamily:C.font }}>Researcher</div>
          <span style={{ display:"inline-flex", alignItems:"center", gap:5, marginTop:7, background:"var(--accent-dim)", color:"var(--accent)", border:`1px solid var(--accent-line)`, fontSize:9, fontWeight:700, padding:"3px 9px", borderRadius:5, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font }}>
            <Ic n="spark" s={9} col="var(--accent)" sw={2.5}/>
            Pro Tier
          </span>
        </div>
      </div>

      {/* Stats */}
      <div style={{ display:"flex", gap:8 }}>
        {[{l:"Streak",v:`${streak}d`,e:"🔥"},{l:"Adherence",v:"91%",e:"📊"},{l:"Active",v:"6",e:"💉"}].map(s=>(
          <div key={s.l} style={{
            flex:1,
            background:C.card,
            border:`1px solid ${C.border}`,
            borderRadius:13,
            padding:"13px 8px",
            textAlign:"center",
            position:"relative",
            overflow:"hidden",
          }}>
            <div style={{ fontSize:20 }}>{s.e}</div>
            <div style={{ fontSize:18, fontWeight:800, color:C.white, fontFamily:C.font, marginTop:5, letterSpacing:"-0.025em" }}>{s.v}</div>
            <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.08em", marginTop:2, fontFamily:C.font }}>{s.l}</div>
          </div>
        ))}
      </div>

      {/* Achievement badges — research: badges/achievements drive engagement */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px 16px" }}>
        {label("Achievements", true)}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:8 }}>
          {badges.map(b => (
            <div key={b.l} style={{
              background: b.unlocked ? `linear-gradient(135deg, ${b.c}22, ${b.c}08)` : C.surface,
              border:`1px solid ${b.unlocked ? b.c+"55" : C.border}`,
              borderRadius:11,
              padding:"10px 4px",
              textAlign:"center",
              opacity: b.unlocked ? 1 : 0.45,
              boxShadow: b.unlocked ? `0 0 12px ${b.c}33` : "none",
            }}>
              <div style={{ fontSize:22, filter: b.unlocked ? "none" : "grayscale(1)" }}>{b.e}</div>
              <div style={{ fontSize:8.5, color: b.unlocked ? b.c : C.muted, fontWeight:700, marginTop:4, fontFamily:C.font, letterSpacing:"0.03em", lineHeight:1.2 }}>{b.l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Notifications */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px 16px" }}>
        {label("Notifications", true)}
        {[{k:"dose",l:"Dose Reminders",s:"Alert when doses are due"},{k:"weekly",l:"Weekly Report",s:"Adherence summary each Monday"},{k:"safety",l:"Safety Alerts",s:"Critical warnings & interactions"}].map((x,i)=>(
          <div key={x.k} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", paddingBottom:i<2?12:0, marginBottom:i<2?12:0, borderBottom:i<2?`1px solid ${C.sub}`:"none" }}>
            <div>
              <div style={{ fontSize:13, color:C.text, fontWeight:600, fontFamily:C.font }}>{x.l}</div>
              <div style={{ fontSize:11, color:C.mutedHi, marginTop:1, fontFamily:C.font }}>{x.s}</div>
            </div>
            <Toggle on={n[x.k]} toggle={()=>setN(p=>({...p,[x.k]:!p[x.k]}))}/>
          </div>
        ))}
      </div>

      {/* Data */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px 16px" }}>
        {label("Data", true)}
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {[{l:"Export Protocol (CSV)",c:C.em},{l:"Export Logs (JSON)",c:C.em},{l:"Delete All Data",c:C.red}].map(a=>(
            <button key={a.l} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:9, padding:"11px 13px", cursor:"pointer", fontSize:12.5, color:a.c, fontWeight:600, textAlign:"left", width:"100%", fontFamily:C.font, transition:"border 0.15s" }}>
              {a.l}
            </button>
          ))}
        </div>
      </div>

      <div style={{ textAlign:"center", paddingBottom:4, display:"flex", flexDirection:"column", alignItems:"center", gap:6 }}>
        <DosrLogo size={28}/>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <DosrWordmark size={11} color={C.muted}/>
          <span style={{ fontSize:9.5, color:C.muted, letterSpacing:"0.14em", fontFamily:C.font, fontWeight:700 }}>· v2.0 · PEPTIDE EDITION</span>
        </div>
      </div>
    </div>
  );
}

// ─── THEMES & ACCENTS ────────────────────────────────────────────────────────
// Accent color presets — affect CTA, hero ring, highlights via CSS variables
const ACCENTS = {
  emerald: { name:"Emerald",  base:"#10b981", hi:"#34d399", glow:"rgba(16,185,129,0.35)",   dim:"rgba(16,185,129,0.12)", line:"rgba(16,185,129,0.28)" },
  violet:  { name:"Violet",   base:"#a78bfa", hi:"#c4b5fd", glow:"rgba(167,139,250,0.4)",   dim:"rgba(167,139,250,0.14)", line:"rgba(167,139,250,0.32)" },
  cyan:    { name:"Cyan",     base:"#22d3ee", hi:"#67e8f9", glow:"rgba(34,211,238,0.4)",    dim:"rgba(34,211,238,0.14)",  line:"rgba(34,211,238,0.32)" },
  amber:   { name:"Amber",    base:"#f59e0b", hi:"#fbbf24", glow:"rgba(245,158,11,0.4)",    dim:"rgba(245,158,11,0.14)",  line:"rgba(245,158,11,0.32)" },
  rose:    { name:"Rose",     base:"#f43f5e", hi:"#fb7185", glow:"rgba(244,63,94,0.4)",     dim:"rgba(244,63,94,0.14)",   line:"rgba(244,63,94,0.32)" },
};

const THEMES = {
  dark:     { name:"Dark Premium", desc:"The signature look",      bg:"#070709", surface:"#0e0e11", card:"#15151a", text:"#dcdce0" },
  midnight: { name:"Midnight",     desc:"Deeper, OLED-friendly",   bg:"#000000", surface:"#080808", card:"#101010", text:"#dcdce0" },
  light:    { name:"Light",        desc:"Bright & clean",          bg:"#fafafa", surface:"#ffffff", card:"#f4f4f5", text:"#18181b" },
};

// ─── ONBOARDING ──────────────────────────────────────────────────────────────
const STARTER_PROTOCOLS = {
  healing:    { l:"Healing Stack",   sub:"Tendon, gut, soft tissue", cmpds:["BPC-157","TB-500"]                       },
  gh:         { l:"GH Optimization", sub:"Pulse + release synergy",   cmpds:["Ipamorelin","CJC-1295 no DAC"]           },
  cognition:  { l:"Cognitive",       sub:"Focus & anti-anxiety",      cmpds:["Selank","Semax"]                         },
  longevity:  { l:"Longevity",       sub:"Anti-aging + sleep",        cmpds:["Epithalon","DSIP"]                       },
  immune:     { l:"Immune",          sub:"Antiviral & immunity",      cmpds:["Thymosin Alpha-1","LL-37"]               },
  recovery:   { l:"Full Recovery",   sub:"Multi-tissue regeneration", cmpds:["BPC-157","TB-500","GHK-Cu"]              },
};

const GOAL_OPTIONS = [
  { id:"recovery",   l:"Recovery",       e:"💪" },
  { id:"healing",    l:"Healing",        e:"🩹" },
  { id:"gh",         l:"GH Optimization",e:"⚡" },
  { id:"cognition",  l:"Cognition",      e:"🧠" },
  { id:"sleep",      l:"Sleep",          e:"🌙" },
  { id:"longevity",  l:"Anti-aging",     e:"✨" },
  { id:"composition",l:"Body Comp",      e:"🔥" },
  { id:"immune",     l:"Immune",         e:"🛡️" },
];

const COMMON_COMPOUNDS = ["BPC-157","TB-500","Ipamorelin","CJC-1295 no DAC","Selank","Thymosin Alpha-1","DSIP","Epithalon","Melanotan II","PT-141","GHK-Cu","Semax","LL-37","Tesamorelin","MOTS-c"];

// ─── DEMOGRAPHICS → NUTRITION GOALS ─────────────────────────────────────────
// Pure helper, top-level so any screen can re-use it. Uses Mifflin-St Jeor BMR
// × moderate activity multiplier, then 2 g/kg protein, 40% carbs, 30% fat.
// Returns: { cal, p, c, f, fib, water } where p/c/f are grams, water is cups.
function computeNutritionGoalsFromDemographics(demo) {
  if (!demo || !demo.heightCm || !demo.weightKg || !demo.age || !demo.gender) return null;
  const { age, gender, heightCm, weightKg } = demo;
  const bmr = gender === "female"
    ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
    : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  const tdee = Math.round(bmr * 1.55); // moderate activity
  return {
    cal: tdee,
    p:   Math.round(weightKg * 2),
    c:   Math.round((tdee * 0.4) / 4),
    f:   Math.round((tdee * 0.3) / 9),
    fib: 35,
    water: 8,
  };
}

// ─── DEMOGRAPHICS MODAL ─────────────────────────────────────────────────────
// Shows up when nutrition goals are needed but demographics haven't been
// collected. Uses the same single-screen layout as onboarding step 2.
// On save: stores demographics + computes & stores nutrition goals.
function DemographicsModal({ initial, onClose, onSave }) {
  const [age, setAge] = useState(initial?.age ?? 28);
  const [gender, setGender] = useState(initial?.gender ?? null);
  const [heightUnit, setHeightUnit] = useState("ft");
  const [heightFt, setHeightFt] = useState(initial?.heightCm ? Math.floor(initial.heightCm / 2.54 / 12) : 5);
  const [heightIn, setHeightIn] = useState(initial?.heightCm ? Math.round(initial.heightCm / 2.54) % 12 : 10);
  const [heightCm, setHeightCm] = useState(initial?.heightCm ?? 178);
  const [weightUnit, setWeightUnit] = useState("lb");
  const [weightLb, setWeightLb] = useState(initial?.weightKg ? Math.round(initial.weightKg * 2.205) : 180);
  const [weightKg, setWeightKg] = useState(initial?.weightKg ?? 82);

  const valid = age >= 18 && gender;

  const save = () => {
    if (!valid) return;
    haptic("medium");
    const cm = heightUnit === "ft" ? Math.round((heightFt * 12 + heightIn) * 2.54) : heightCm;
    const kg = weightUnit === "lb" ? Math.round(weightLb / 2.205) : weightKg;
    const demo = { age, gender, heightCm: cm, weightKg: kg };
    const goals = computeNutritionGoalsFromDemographics(demo);
    onSave(demo, goals);
  };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"94%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Personalize</div>
            <div style={{ fontSize:22, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>About you</div>
            <div style={{ fontSize:11.5, color:C.mutedHi, marginTop:4, fontFamily:C.font, lineHeight:1.45 }}>We use this to compute personalized calorie and macro targets. Stored locally — never sent.</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:32, height:32, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted, flexShrink:0 }}>
            <Ic n="x" s={14}/>
          </button>
        </div>

        {/* Age slider */}
        <div style={{ marginBottom:18 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:9 }}>
            <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Age</span>
            <div style={{ display:"flex", alignItems:"baseline", gap:4 }}>
              <span style={{ fontSize:26, color: age < 18 ? "#fb7185" : C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1 }}>{age}</span>
              <span style={{ fontSize:10.5, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>yrs</span>
            </div>
          </div>
          <input
            type="range" min="0" max="100" step="1"
            value={age} onChange={e=>setAge(parseInt(e.target.value))}
            style={{ width:"100%", height:6, accentColor: age < 18 ? "#fb7185" : "var(--accent)", cursor:"pointer" }}
          />
          {age < 18 && (
            <div style={{ marginTop:8, padding:"7px 10px", background:"rgba(251,113,133,0.1)", border:"1px solid rgba(251,113,133,0.3)", borderRadius:8, display:"flex", alignItems:"flex-start", gap:7 }}>
              <Ic n="warn" s={12} col="#fb7185" sw={2}/>
              <div style={{ fontSize:10.5, color:"#fb7185", fontFamily:C.font, fontWeight:600, lineHeight:1.4 }}>
                You must be 18 or older to use DOSR.AI.
              </div>
            </div>
          )}
        </div>

        {/* Gender */}
        <div style={{ marginBottom:18 }}>
          <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:9, fontFamily:C.font }}>Gender</div>
          <div style={{ display:"flex", gap:7 }}>
            {[
              { id:"male", l:"Male", e:"♂" },
              { id:"female", l:"Female", e:"♀" },
            ].map(g => {
              const sel = gender === g.id;
              return (
                <button key={g.id} onClick={()=>setGender(g.id)} style={{
                  flex:1,
                  background: sel ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.card,
                  color: sel ? "#000" : C.text,
                  border: `1px solid ${sel ? "transparent" : C.border}`,
                  borderRadius:11, padding:"11px 6px", cursor:"pointer",
                  fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                  boxShadow: sel ? "0 0 14px var(--accent-glow)" : "none",
                  display:"flex", alignItems:"center", justifyContent:"center", gap:6,
                }}>
                  <span style={{ fontSize:15 }}>{g.e}</span>
                  {g.l}
                </button>
              );
            })}
          </div>
        </div>

        {/* Height */}
        <div style={{ marginBottom:18 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:9 }}>
            <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Height</span>
            <div style={{ display:"flex", gap:3, background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding:3 }}>
              {["ft","cm"].map(u => (
                <button key={u} onClick={()=>setHeightUnit(u)} style={{
                  background: heightUnit===u ? "var(--accent)" : "transparent",
                  color: heightUnit===u ? "#000" : C.mutedHi,
                  border:"none", borderRadius:5, padding:"4px 9px", cursor:"pointer",
                  fontSize:10, fontWeight:800, fontFamily:C.mono, letterSpacing:"0.04em", textTransform:"uppercase",
                }}>{u}</button>
              ))}
            </div>
          </div>
          {heightUnit === "ft" ? (
            <div style={{ display:"flex", gap:8 }}>
              <div style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 13px", display:"flex", alignItems:"baseline", gap:6 }}>
                <input type="number" min="3" max="8" value={heightFt} onChange={e=>setHeightFt(parseInt(e.target.value)||5)} style={{
                  flex:1, background:"transparent", border:"none", color:C.white, fontSize:20, outline:"none",
                  fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
                }}/>
                <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>ft</span>
              </div>
              <div style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 13px", display:"flex", alignItems:"baseline", gap:6 }}>
                <input type="number" min="0" max="11" value={heightIn} onChange={e=>setHeightIn(parseInt(e.target.value)||0)} style={{
                  flex:1, background:"transparent", border:"none", color:C.white, fontSize:20, outline:"none",
                  fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
                }}/>
                <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>in</span>
              </div>
            </div>
          ) : (
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 13px", display:"flex", alignItems:"baseline", gap:6 }}>
              <input type="number" min="120" max="230" value={heightCm} onChange={e=>setHeightCm(parseInt(e.target.value)||178)} style={{
                flex:1, background:"transparent", border:"none", color:C.white, fontSize:20, outline:"none",
                fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
              }}/>
              <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>cm</span>
            </div>
          )}
        </div>

        {/* Weight */}
        <div style={{ marginBottom:22 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:9 }}>
            <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Weight</span>
            <div style={{ display:"flex", gap:3, background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding:3 }}>
              {["lb","kg"].map(u => (
                <button key={u} onClick={()=>setWeightUnit(u)} style={{
                  background: weightUnit===u ? "var(--accent)" : "transparent",
                  color: weightUnit===u ? "#000" : C.mutedHi,
                  border:"none", borderRadius:5, padding:"4px 9px", cursor:"pointer",
                  fontSize:10, fontWeight:800, fontFamily:C.mono, letterSpacing:"0.04em", textTransform:"uppercase",
                }}>{u}</button>
              ))}
            </div>
          </div>
          {weightUnit === "lb" ? (
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 13px", display:"flex", alignItems:"baseline", gap:6 }}>
              <input type="number" min="60" max="500" value={weightLb} onChange={e=>setWeightLb(parseInt(e.target.value)||180)} style={{
                flex:1, background:"transparent", border:"none", color:C.white, fontSize:20, outline:"none",
                fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
              }}/>
              <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>lb</span>
            </div>
          ) : (
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"11px 13px", display:"flex", alignItems:"baseline", gap:6 }}>
              <input type="number" min="30" max="230" value={weightKg} onChange={e=>setWeightKg(parseInt(e.target.value)||82)} style={{
                flex:1, background:"transparent", border:"none", color:C.white, fontSize:20, outline:"none",
                fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
              }}/>
              <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>kg</span>
            </div>
          )}
        </div>

        <button onClick={save} disabled={!valid} style={{
          width:"100%",
          background: valid ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
          color: valid ? "#000" : C.muted,
          padding:"13px", borderRadius:11, border:"none", cursor: valid?"pointer":"default",
          fontSize:13.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
          boxShadow: valid ? "0 0 16px var(--accent-glow)" : "none",
        }}>
          {valid ? "Save & compute targets" : age < 18 ? "Must be 18+" : "Select gender to continue"}
        </button>
      </div>
    </div>
  );
}

function OnboardingFlow({ onComplete, onSkip }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [exp, setExp] = useState(null);
  const [goals, setGoals] = useState([]);
  const [current, setCurrent] = useState([]);
  const [starter, setStarter] = useState(null);
  const [csvName, setCsvName] = useState("");
  const fileRef = useRef(null);

  // Demographics
  const [age, setAge]               = useState(28);
  const [gender, setGender]         = useState(null);
  const [heightUnit, setHeightUnit] = useState("ft");   // "ft" | "cm"
  const [heightFt, setHeightFt]     = useState(5);
  const [heightIn, setHeightIn]     = useState(10);
  const [heightCm, setHeightCm]     = useState(178);
  const [weightUnit, setWeightUnit] = useState("lb");   // "lb" | "kg"
  const [weightLb, setWeightLb]     = useState(180);
  const [weightKg, setWeightKg]     = useState(82);

  const TOTAL = 7; // Welcome, Name+Exp, Demographics, Goals, Current, Starter, Done
  const next = () => setStep(s => Math.min(TOTAL-1, s+1));
  const back = () => setStep(s => Math.max(0, s-1));

  const toggleGoal = (id) => setGoals(g => g.includes(id) ? g.filter(x=>x!==id) : [...g,id]);
  const toggleCmp  = (n)  => setCurrent(c => c.includes(n) ? c.filter(x=>x!==n) : [...c,n]);

  const handleFile = (e) => {
    const f = e.target.files?.[0];
    if (f) setCsvName(f.name);
  };

  // Compute BMR via Mifflin-St Jeor and TDEE for nutrition presets
  const computeNutritionGoals = () => {
    const cm = heightUnit === "ft" ? Math.round((heightFt * 12 + heightIn) * 2.54) : heightCm;
    const kg = weightUnit === "lb" ? Math.round(weightLb / 2.205) : weightKg;
    const bmr = gender === "female"
      ? 10 * kg + 6.25 * cm - 5 * age - 161
      : 10 * kg + 6.25 * cm - 5 * age + 5;
    const tdee = Math.round(bmr * 1.55); // moderate activity
    return {
      cal: tdee,
      p:   Math.round(kg * 2),       // 2g/kg protein
      c:   Math.round((tdee * 0.4) / 4),
      f:   Math.round((tdee * 0.3) / 9),
      fib: 35,
      water: 8,
    };
  };

  const finish = () => {
    onComplete({
      name: name.trim(),
      experience: exp,
      goals,
      compounds: current.length ? current : (starter ? STARTER_PROTOCOLS[starter].cmpds : []),
      starter,
      demographics: {
        age, gender,
        heightCm: heightUnit === "ft" ? Math.round((heightFt * 12 + heightIn) * 2.54) : heightCm,
        weightKg: weightUnit === "lb" ? Math.round(weightLb / 2.205) : weightKg,
      },
      nutritionGoals: gender ? computeNutritionGoals() : null,
    });
  };

  // Shared button styles
  const primaryBtn = (label, onClick, disabled=false) => (
    <button onClick={onClick} disabled={disabled} style={{
      width:"100%",
      background: disabled ? C.sub : `linear-gradient(135deg, var(--accent), var(--accent-hi))`,
      color: disabled ? C.muted : "#000",
      padding:"15px", borderRadius:13, border:"none",
      cursor: disabled?"default":"pointer",
      fontSize:14, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
      boxShadow: disabled ? "none" : "0 0 24px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.2)",
      display:"flex", alignItems:"center", justifyContent:"center", gap:8,
    }}>{label}</button>
  );

  return (
    <div style={{ position:"absolute", inset:0, background:C.bg, zIndex:60, overflowY:"auto" }}>
      {/* Top spacer */}
      <div style={{ height:18 }}/>
      {/* Header with progress + skip */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"4px 22px 16px" }}>
        <button onClick={back} disabled={step===0} style={{ background:"none", border:"none", padding:6, cursor:step===0?"default":"pointer", opacity:step===0?0:1 }}>
          <Ic n="chevL" s={18} col={C.mutedHi}/>
        </button>
        {/* Progress dots */}
        <div style={{ display:"flex", gap:5 }}>
          {Array.from({length:TOTAL}).map((_,i) => (
            <div key={i} style={{
              width: i===step ? 18 : 5, height:5, borderRadius:3,
              background: i<=step ? "var(--accent)" : C.sub,
              transition:"all 0.3s ease",
              boxShadow: i===step ? "0 0 6px var(--accent-glow)" : "none",
            }}/>
          ))}
        </div>
        <button onClick={onSkip} style={{ background:"none", border:"none", color:C.mutedHi, fontSize:12, fontWeight:700, fontFamily:C.font, letterSpacing:"0.04em", cursor:"pointer", padding:"6px 8px" }}>Skip</button>
      </div>

      {/* Step content */}
      <div style={{ padding:"8px 22px 32px", animation:"pageSlideIn 0.4s var(--ease-out-expo)" }} key={step}>

        {step===0 && (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"center", textAlign:"center", paddingTop:40 }}>
            <div style={{ marginBottom:18, animation:"successPop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)" }}>
              <DosrLogo size={140}/>
            </div>
            <div style={{ display:"flex", alignItems:"baseline", justifyContent:"center", gap:12, fontSize:32, fontWeight:700, color:"#E8F0EA", fontFamily:C.font, letterSpacing:"-0.04em", lineHeight:1.05, flexWrap:"wrap" }}>
              <span>Welcome to</span>
              <DosrWordmark size={32}/>
            </div>
            <div style={{ fontSize:14, color:C.mutedHi, fontFamily:C.font, marginTop:14, lineHeight:1.55, maxWidth:280 }}>
              The most precise peptide tracker built for serious researchers. Let's set you up in under a minute.
            </div>
            <div style={{ marginTop:36, width:"100%" }}>
              {primaryBtn(<>Get Started <Ic n="arrowR" s={16} col="#000" sw={2.5}/></>, next)}
            </div>
          </div>
        )}

        {step===1 && (
          <div>
            <div style={{ fontSize:24, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1.15, marginBottom:8 }}>What should we call you?</div>
            <div style={{ fontSize:13, color:C.mutedHi, fontFamily:C.font, marginBottom:22 }}>And how experienced are you with peptides?</div>
            <div style={{ position:"relative", marginBottom:20 }}>
              <input
                value={name}
                onChange={e=>setName(e.target.value)}
                placeholder="Your name"
                autoFocus
                maxLength={40}
                style={{
                  width:"100%",
                  background:C.card,
                  border:`1px solid ${name.trim() ? "var(--accent)" : C.border}`,
                  borderRadius:11,
                  padding:"14px 15px", color:C.white, fontSize:14, outline:"none", boxSizing:"border-box",
                  fontFamily:C.font, fontWeight:500,
                  transition:"border-color 200ms ease",
                }}
              />
              {!name.trim() && (
                <div style={{ position:"absolute", right:14, top:"50%", transform:"translateY(-50%)", fontSize:9.5, color:C.muted, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font, pointerEvents:"none" }}>Required</div>
              )}
            </div>
            <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:10, fontFamily:C.font }}>Experience Level</div>
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {[
                { id:"new",  l:"New to peptides",   sub:"Just researching or starting soon",     e:"🌱" },
                { id:"some", l:"Some experience",   sub:"Ran a cycle or two, learning the math", e:"📚" },
                { id:"adv",  l:"Advanced",          sub:"Multi-compound stacks, blends, blood work", e:"🎯" },
              ].map(o => {
                const sel = exp === o.id;
                return (
                  <button key={o.id} onClick={()=>setExp(o.id)} style={{
                    background: sel ? `linear-gradient(135deg, ${C.card}, ${C.cardHi})` : C.card,
                    border:`1px solid ${sel ? "var(--accent)" : C.border}`,
                    borderRadius:13, padding:"14px 15px", cursor:"pointer", textAlign:"left",
                    display:"flex", gap:13, alignItems:"center",
                    boxShadow: sel ? "0 0 16px var(--accent-glow)" : "none",
                    transition:"all 0.15s",
                  }}>
                    <div style={{ fontSize:22, flexShrink:0 }}>{o.e}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:14, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{o.l}</div>
                      <div style={{ fontSize:11.5, color:C.mutedHi, fontFamily:C.font, marginTop:2, lineHeight:1.4 }}>{o.sub}</div>
                    </div>
                    {sel && <div style={{ width:20, height:20, borderRadius:"50%", background:"var(--accent)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                      <Ic n="check" s={12} col="#000" sw={3}/>
                    </div>}
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop:28 }}>
              {primaryBtn("Continue", next, !name.trim() || !exp)}
            </div>
          </div>
        )}

        {step===2 && (
          <div>
            <div style={{ fontSize:24, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1.15, marginBottom:8 }}>About you</div>
            <div style={{ fontSize:13, color:C.mutedHi, fontFamily:C.font, marginBottom:22 }}>So we can personalize calories, macros, and dose math.</div>

            {/* Age slider */}
            <div style={{ marginBottom:20 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:9 }}>
                <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Age</span>
                <div style={{ display:"flex", alignItems:"baseline", gap:4 }}>
                  <span style={{ fontSize:28, color: age < 18 ? "#fb7185" : C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1, transition:"color 200ms ease" }}>{age}</span>
                  <span style={{ fontSize:11, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>yrs</span>
                </div>
              </div>
              <input
                type="range" min="0" max="100" step="1"
                value={age} onChange={e=>setAge(parseInt(e.target.value))}
                style={{ width:"100%", height:6, accentColor: age < 18 ? "#fb7185" : "var(--accent)", cursor:"pointer" }}
              />
              <div style={{ display:"flex", justifyContent:"space-between", marginTop:5, fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>
                <span>0</span>
                <span>50</span>
                <span>100</span>
              </div>
              {age < 18 && (
                <div style={{ marginTop:10, padding:"9px 11px", background:"rgba(251,113,133,0.1)", border:"1px solid rgba(251,113,133,0.3)", borderRadius:9, display:"flex", alignItems:"flex-start", gap:8, animation:"pageEnter 280ms var(--ease-out-expo)" }}>
                  <Ic n="warn" s={13} col="#fb7185" sw={2}/>
                  <div style={{ fontSize:11, color:"#fb7185", fontFamily:C.font, fontWeight:600, lineHeight:1.45 }}>
                    You must be 18 or older to use DOSR.AI. Please adjust your age to continue.
                  </div>
                </div>
              )}
            </div>

            {/* Gender */}
            <div style={{ marginBottom:20 }}>
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:9, fontFamily:C.font }}>Gender</div>
              <div style={{ display:"flex", gap:7 }}>
                {[
                  { id:"male",   l:"Male",   e:"♂" },
                  { id:"female", l:"Female", e:"♀" },
                ].map(g => {
                  const sel = gender === g.id;
                  return (
                    <button key={g.id} onClick={()=>setGender(g.id)} style={{
                      flex:1,
                      background: sel ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.card,
                      color: sel ? "#000" : C.text,
                      border: `1px solid ${sel ? "transparent" : C.border}`,
                      borderRadius:11, padding:"12px 6px", cursor:"pointer",
                      fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                      boxShadow: sel ? "0 0 14px var(--accent-glow)" : "none",
                      display:"flex", alignItems:"center", justifyContent:"center", gap:6,
                      transition:"all 0.15s",
                    }}>
                      <span style={{ fontSize:16 }}>{g.e}</span>
                      {g.l}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Height */}
            <div style={{ marginBottom:20 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:9 }}>
                <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Height</span>
                <div style={{ display:"flex", gap:3, background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding:3 }}>
                  {["ft","cm"].map(u => (
                    <button key={u} onClick={()=>setHeightUnit(u)} style={{
                      background: heightUnit===u ? "var(--accent)" : "transparent",
                      color: heightUnit===u ? "#000" : C.mutedHi,
                      border:"none", borderRadius:5, padding:"4px 9px", cursor:"pointer",
                      fontSize:10, fontWeight:800, fontFamily:C.mono, letterSpacing:"0.04em", textTransform:"uppercase",
                    }}>{u}</button>
                  ))}
                </div>
              </div>
              {heightUnit === "ft" ? (
                <div style={{ display:"flex", gap:8 }}>
                  <div style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 14px", display:"flex", alignItems:"baseline", gap:6 }}>
                    <input type="number" min="3" max="8" value={heightFt} onChange={e=>setHeightFt(parseInt(e.target.value)||5)} style={{
                      flex:1, background:"transparent", border:"none", color:C.white, fontSize:22, outline:"none",
                      fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
                    }}/>
                    <span style={{ fontSize:12, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>ft</span>
                  </div>
                  <div style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 14px", display:"flex", alignItems:"baseline", gap:6 }}>
                    <input type="number" min="0" max="11" value={heightIn} onChange={e=>setHeightIn(parseInt(e.target.value)||0)} style={{
                      flex:1, background:"transparent", border:"none", color:C.white, fontSize:22, outline:"none",
                      fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
                    }}/>
                    <span style={{ fontSize:12, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>in</span>
                  </div>
                </div>
              ) : (
                <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 14px", display:"flex", alignItems:"baseline", gap:6 }}>
                  <input type="number" min="120" max="230" value={heightCm} onChange={e=>setHeightCm(parseInt(e.target.value)||178)} style={{
                    flex:1, background:"transparent", border:"none", color:C.white, fontSize:22, outline:"none",
                    fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
                  }}/>
                  <span style={{ fontSize:12, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>cm</span>
                </div>
              )}
            </div>

            {/* Weight */}
            <div style={{ marginBottom:24 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:9 }}>
                <span style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Weight</span>
                <div style={{ display:"flex", gap:3, background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding:3 }}>
                  {["lb","kg"].map(u => (
                    <button key={u} onClick={()=>setWeightUnit(u)} style={{
                      background: weightUnit===u ? "var(--accent)" : "transparent",
                      color: weightUnit===u ? "#000" : C.mutedHi,
                      border:"none", borderRadius:5, padding:"4px 9px", cursor:"pointer",
                      fontSize:10, fontWeight:800, fontFamily:C.mono, letterSpacing:"0.04em", textTransform:"uppercase",
                    }}>{u}</button>
                  ))}
                </div>
              </div>
              {weightUnit === "lb" ? (
                <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 14px", display:"flex", alignItems:"baseline", gap:6 }}>
                  <input type="number" min="60" max="500" value={weightLb} onChange={e=>setWeightLb(parseInt(e.target.value)||180)} style={{
                    flex:1, background:"transparent", border:"none", color:C.white, fontSize:22, outline:"none",
                    fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
                  }}/>
                  <span style={{ fontSize:12, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>lb</span>
                </div>
              ) : (
                <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 14px", display:"flex", alignItems:"baseline", gap:6 }}>
                  <input type="number" min="30" max="230" value={weightKg} onChange={e=>setWeightKg(parseInt(e.target.value)||82)} style={{
                    flex:1, background:"transparent", border:"none", color:C.white, fontSize:22, outline:"none",
                    fontFamily:C.font, fontWeight:800, letterSpacing:"-0.02em", padding:0,
                  }}/>
                  <span style={{ fontSize:12, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>kg</span>
                </div>
              )}
            </div>

            {/* Age guard message */}
            {age < 18 && (
              <div style={{ background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.32)", borderRadius:10, padding:"10px 12px", marginBottom:14, display:"flex", alignItems:"center", gap:8 }}>
                <Ic n="warn" s={14} col="#ef4444"/>
                <span style={{ fontSize:11.5, color:"#ef4444", fontFamily:C.font, fontWeight:700 }}>You must be 18 or older to use DOSR.</span>
              </div>
            )}

            {primaryBtn("Continue", next, age < 18 || !gender)}
          </div>
        )}

        {step===3 && (
          <div>
            <div style={{ fontSize:24, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1.15, marginBottom:8 }}>What are your goals?</div>
            <div style={{ fontSize:13, color:C.mutedHi, fontFamily:C.font, marginBottom:22 }}>Select all that apply — we'll tailor your dashboard.</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:9 }}>
              {GOAL_OPTIONS.map(g => {
                const sel = goals.includes(g.id);
                return (
                  <button key={g.id} onClick={()=>toggleGoal(g.id)} style={{
                    background: sel ? `linear-gradient(135deg, var(--accent-dim), ${C.card})` : C.card,
                    border:`1px solid ${sel ? "var(--accent)" : C.border}`,
                    borderRadius:13, padding:"14px 12px", cursor:"pointer", textAlign:"center",
                    transition:"all 0.15s",
                    boxShadow: sel ? "0 0 14px var(--accent-glow)" : "none",
                  }}>
                    <div style={{ fontSize:26 }}>{g.e}</div>
                    <div style={{ fontSize:12, color: sel?"var(--accent)":C.text, fontWeight:700, fontFamily:C.font, marginTop:6, letterSpacing:"-0.01em" }}>{g.l}</div>
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop:24, fontSize:11, color:C.mutedHi, fontFamily:C.font, textAlign:"center" }}>{goals.length} selected</div>
            <div style={{ marginTop:16 }}>
              {primaryBtn("Continue", next, goals.length===0)}
            </div>
          </div>
        )}

        {step===4 && (
          <div>
            <div style={{ fontSize:24, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1.15, marginBottom:8 }}>Currently running anything?</div>
            <div style={{ fontSize:13, color:C.mutedHi, fontFamily:C.font, marginBottom:22 }}>Tap any compounds you're already on. Skip if starting fresh.</div>
            <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
              {COMMON_COMPOUNDS.map(n => {
                const sel = current.includes(n);
                return (
                  <button key={n} onClick={()=>toggleCmp(n)} style={{
                    background: sel ? "var(--accent-dim)" : C.card,
                    border:`1px solid ${sel ? "var(--accent)" : C.border}`,
                    color: sel ? "var(--accent)" : C.text,
                    padding:"9px 13px", borderRadius:9, cursor:"pointer",
                    fontSize:12, fontWeight:600, fontFamily:C.font,
                    transition:"all 0.15s", letterSpacing:"-0.01em",
                  }}>{n}</button>
                );
              })}
            </div>

            {/* CSV import */}
            <div style={{ marginTop:24, paddingTop:20, borderTop:`1px solid ${C.border}` }}>
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:10, fontFamily:C.font }}>Or Import from spreadsheet</div>
              <input ref={fileRef} type="file" accept=".csv" style={{ display:"none" }} onChange={handleFile}/>
              <button onClick={()=>fileRef.current?.click()} style={{
                width:"100%", background:C.card, border:`1px dashed ${C.border}`, borderRadius:12,
                padding:"14px", cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:5,
                fontFamily:C.font,
              }}>
                <Ic n="save" s={20} col={csvName?"var(--accent)":C.mutedHi}/>
                <div style={{ fontSize:12.5, fontWeight:700, color:csvName?"var(--accent)":C.text, letterSpacing:"-0.01em" }}>
                  {csvName || "Upload CSV"}
                </div>
                <div style={{ fontSize:10.5, color:C.mutedHi, fontWeight:500 }}>name, dose, frequency, half-life</div>
              </button>
            </div>

            <div style={{ marginTop:24 }}>
              {primaryBtn("Continue", next)}
            </div>
          </div>
        )}

        {step===5 && (
          <div>
            <div style={{ fontSize:24, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1.15, marginBottom:8 }}>Starter protocol?</div>
            <div style={{ fontSize:13, color:C.mutedHi, fontFamily:C.font, marginBottom:22 }}>We'll pre-fill your library with these compounds. You can change anything later.</div>
            <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
              {Object.entries(STARTER_PROTOCOLS).map(([k,p]) => {
                const sel = starter === k;
                return (
                  <button key={k} onClick={()=>setStarter(sel?null:k)} style={{
                    background: sel ? `linear-gradient(135deg, ${C.card}, ${C.cardHi})` : C.card,
                    border:`1px solid ${sel ? "var(--accent)" : C.border}`,
                    borderRadius:13, padding:"13px 14px", cursor:"pointer", textAlign:"left",
                    boxShadow: sel ? "0 0 16px var(--accent-glow)" : "none",
                    transition:"all 0.15s",
                  }}>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:14, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.015em" }}>{p.l}</div>
                        <div style={{ fontSize:11.5, color:C.mutedHi, fontFamily:C.font, marginTop:1.5 }}>{p.sub}</div>
                        <div style={{ display:"flex", flexWrap:"wrap", gap:4, marginTop:8 }}>
                          {p.cmpds.map(c => (
                            <span key={c} style={{ fontSize:9.5, fontFamily:C.mono, color: sel?"var(--accent)":C.mutedHi, background:sel?"var(--accent-dim)":C.surface, padding:"2px 7px", borderRadius:5, fontWeight:600, letterSpacing:"0.02em" }}>{c}</span>
                          ))}
                        </div>
                      </div>
                      {sel && <div style={{ width:20, height:20, borderRadius:"50%", background:"var(--accent)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, marginLeft:8 }}>
                        <Ic n="check" s={12} col="#000" sw={3}/>
                      </div>}
                    </div>
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop:24 }}>
              {primaryBtn("Continue", next)}
            </div>
          </div>
        )}

        {step===6 && (
          <div style={{ display:"flex", flexDirection:"column", alignItems:"center", textAlign:"center", paddingTop:40 }}>
            <div style={{
              width:80, height:80, borderRadius:"50%",
              background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
              display:"flex", alignItems:"center", justifyContent:"center",
              boxShadow:"0 0 40px var(--accent-glow)",
              marginBottom:18,
              animation:"successPop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}>
              <Ic n="check" s={38} col="#000" sw={3}/>
            </div>
            <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.03em" }}>You're all set!</div>
            <div style={{ fontSize:13, color:C.mutedHi, fontFamily:C.font, marginTop:10, lineHeight:1.55, maxWidth:280 }}>
              Your dashboard is configured around your goals. Tap below to start tracking.
            </div>
            {/* Summary */}
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px 16px", marginTop:24, width:"100%", textAlign:"left" }}>
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:10, fontFamily:C.font }}>Your setup</div>
              <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                {[
                  { l:"Name",       v:name||"Friend" },
                  { l:"Experience", v: exp==="new"?"New":exp==="some"?"Some experience":"Advanced" },
                  { l:"Goals",      v: goals.length ? goals.length+" selected" : "—" },
                  { l:"Starting",   v: (current.length||(starter?STARTER_PROTOCOLS[starter].cmpds.length:0)) + " compounds" },
                ].map(s => (
                  <div key={s.l} style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <span style={{ fontSize:11.5, color:C.mutedHi, fontFamily:C.font, fontWeight:600 }}>{s.l}</span>
                    <span style={{ fontSize:12.5, color:C.white, fontFamily:C.font, fontWeight:700, letterSpacing:"-0.01em" }}>{s.v}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ marginTop:28, width:"100%" }}>
              {primaryBtn(<>Open my dashboard <Ic n="arrowR" s={16} col="#000" sw={2.5}/></>, finish)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── CUSTOMIZATION ────────────────────────────────────────────────────────────
// These IDs map directly to the section blocks rendered in the Home component.
// Order in this array = render order on home; visible:false hides the block.
// `required:true` keeps a section always-on (greeting can't be hidden — it's the page title).
const HOME_SECTIONS_DEFAULT = [
  { id:"greeting",  l:"Greeting & streak",  sub:"Time-of-day greeting and your streak count",  required:true,  visible:true },
  { id:"today",     l:"Today's doses",       sub:"Pending and completed scheduled doses",      required:false, visible:true },
  { id:"glance",    l:"At a glance",         sub:"Two stat tiles — adherence and stack count", required:false, visible:true },
  { id:"stacks",    l:"Manage stacks",       sub:"Stack list, edit, scan, and add new",        required:false, visible:true },
];

function CustomizeScreen({ accent, setAccent, sections, setSections, unitSystem, setUnitSystem }) {
  const moveSection = (id, dir) => {
    setSections(prev => {
      const i = prev.findIndex(s => s.id===id);
      if (i < 0) return prev;
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const out = [...prev];
      [out[i], out[j]] = [out[j], out[i]];
      return out;
    });
  };
  const toggleVis = (id) => setSections(prev => prev.map(s => s.id===id ? { ...s, visible: s.required || !s.visible } : s));

  const sectionTitle = (txt) => (
    <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font, marginTop:6, marginBottom:10, display:"flex", alignItems:"center", gap:8 }}>
      <div style={{ width:14, height:1, background:`linear-gradient(90deg, var(--accent), transparent)` }}/>
      {txt}
    </div>
  );

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Personalize</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Settings</div>
      </div>

      {/* Units — lb / kg */}
      <div>
        {sectionTitle("Units")}
        <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:4, display:"flex", gap:4 }}>
          {[
            { id:"imperial", l:"Pounds",     sub:"lb · in · °F" },
            { id:"metric",   l:"Kilograms",  sub:"kg · cm · °C" },
          ].map(u => {
            const sel = unitSystem === u.id;
            return (
              <button key={u.id} onClick={()=>{ haptic("light"); setUnitSystem(u.id); }} style={{
                flex:1,
                background: sel ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
                color: sel ? "#000" : C.mutedHi,
                border:"none", borderRadius:11, padding:"11px 6px", cursor:"pointer",
                fontFamily:C.font,
                boxShadow: sel ? "0 0 12px var(--accent-glow)" : "none",
                transition:"all 0.2s",
              }}>
                <div style={{ fontSize:13, fontWeight:800, letterSpacing:"-0.015em" }}>{u.l}</div>
                <div style={{ fontSize:10, fontWeight:600, marginTop:2, opacity:0.85, fontFamily:C.mono, letterSpacing:"0.02em" }}>{u.sub}</div>
              </button>
            );
          })}
        </div>
        <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, marginTop:7, lineHeight:1.5 }}>
          Affects weight tracking and body composition displays. Compound dosing (mg, mcg, IU) is unaffected.
        </div>
      </div>

      {/* Accent color picker */}
      <div>
        {sectionTitle("Accent Color")}
        <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px" }}>
          <div style={{ display:"flex", gap:10, justifyContent:"space-between" }}>
            {Object.entries(ACCENTS).map(([k,a]) => {
              const sel = accent === k;
              return (
                <button key={k} onClick={()=>setAccent(k)} style={{
                  flex:1, background:"none", border:"none", padding:0, cursor:"pointer",
                  display:"flex", flexDirection:"column", alignItems:"center", gap:6,
                }}>
                  <div style={{
                    width:38, height:38, borderRadius:"50%",
                    background:`linear-gradient(135deg, ${a.base}, ${a.hi})`,
                    border: sel?"2px solid #fff":"2px solid transparent",
                    boxShadow: sel ? `0 0 16px ${a.glow}` : `0 0 8px ${a.glow}`,
                    transition:"all 0.15s",
                    transform: sel?"scale(1.05)":"scale(1)",
                  }}/>
                  <div style={{ fontSize:9.5, color:sel?C.white:C.mutedHi, fontWeight:700, fontFamily:C.font, letterSpacing:"0.02em" }}>{a.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Home layout — reorder & toggle */}
      <div>
        {sectionTitle("Home Layout")}
        <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, marginBottom:10, lineHeight:1.45 }}>Reorder sections and toggle visibility. Required sections cannot be hidden.</div>
        <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
          {sections.map((s, i) => (
            <div key={s.id} style={{
              background:C.card, border:`1px solid ${C.border}`, borderRadius:11,
              padding:"10px 11px", display:"flex", alignItems:"center", gap:10,
            }}>
              <div style={{ display:"flex", flexDirection:"column", gap:2 }}>
                <button onClick={()=>moveSection(s.id, -1)} disabled={i===0} style={{ background:"none", border:"none", padding:2, cursor:i===0?"default":"pointer", opacity:i===0?0.3:1, color:C.mutedHi }}>
                  <svg width="14" height="8" viewBox="0 0 14 8" fill="none"><polyline points="2 6 7 2 12 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </button>
                <button onClick={()=>moveSection(s.id, 1)} disabled={i===sections.length-1} style={{ background:"none", border:"none", padding:2, cursor:i===sections.length-1?"default":"pointer", opacity:i===sections.length-1?0.3:1, color:C.mutedHi }}>
                  <svg width="14" height="8" viewBox="0 0 14 8" fill="none"><polyline points="2 2 7 6 12 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </button>
              </div>
              <div style={{ flex:1, opacity: s.visible?1:0.45 }}>
                <div style={{ fontSize:13, fontWeight:700, color:C.white, fontFamily:C.font, letterSpacing:"-0.01em" }}>{s.l}{s.required && <span style={{ fontSize:9, color:C.mutedHi, marginLeft:6, fontWeight:600, letterSpacing:"0.05em", textTransform:"uppercase" }}>required</span>}</div>
                <div style={{ fontSize:11, color:C.mutedHi, fontFamily:C.font, marginTop:1 }}>{s.sub}</div>
              </div>
              {/* Toggle */}
              <div onClick={()=>toggleVis(s.id)} style={{
                width:38, height:22, borderRadius:11,
                background: s.visible ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.sub,
                position:"relative", cursor:s.required?"default":"pointer",
                opacity:s.required?0.6:1,
                transition:"background 0.2s",
                flexShrink:0,
              }}>
                <div style={{
                  position:"absolute", top:2, left: s.visible?18:2,
                  width:18, height:18, borderRadius:"50%", background: s.visible ? "#000" : C.mutedHi,
                  transition:"left 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
                }}/>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
// ─── MERGED ROUTES (consolidated More menu) ───────────────────────────────────
// ─── LIFT TRACKING ────────────────────────────────────────────────────────────
const LIFT_EXERCISES = [
  { id:"bench",    l:"Bench Press",       cat:"push",  muscle:"Chest"     },
  { id:"squat",    l:"Back Squat",        cat:"legs",  muscle:"Quads"     },
  { id:"dead",     l:"Deadlift",          cat:"pull",  muscle:"Back"      },
  { id:"ohp",      l:"Overhead Press",    cat:"push",  muscle:"Shoulders" },
  { id:"row",      l:"Barbell Row",       cat:"pull",  muscle:"Back"      },
  { id:"frontsq",  l:"Front Squat",       cat:"legs",  muscle:"Quads"     },
  { id:"rdl",      l:"Romanian Deadlift", cat:"pull",  muscle:"Hamstrings"},
  { id:"incb",     l:"Incline Bench",     cat:"push",  muscle:"Chest"     },
  { id:"pullup",   l:"Pull-up",           cat:"pull",  muscle:"Back"      },
  { id:"dip",      l:"Dip",               cat:"push",  muscle:"Chest"     },
  { id:"curl",     l:"Barbell Curl",      cat:"pull",  muscle:"Biceps"    },
  { id:"tricep",   l:"Tricep Pushdown",   cat:"push",  muscle:"Triceps"   },
];

// Epley 1RM estimate: weight × (1 + reps/30). Most accurate at 2-10 rep range.
const estimate1RM = (weight, reps) => {
  if (!weight || !reps || reps < 1) return 0;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30));
};

// Volume = sum(weight × reps) across all sets in a session for a given exercise
const sessionVolume = (sets) => sets.reduce((sum, s) => sum + (s.weight || 0) * (s.reps || 0), 0);

// Best 1RM estimate from a set list
const sessionBest1RM = (sets) => Math.max(0, ...sets.map(s => estimate1RM(s.weight, s.reps)));

// Generate seeded sessions so first-time users see a populated screen
const SAMPLE_LIFT_SESSIONS = (() => {
  const out = [];
  const today = new Date();
  // Bench progression: start 80kg, gradually up
  const benchPlan = [{w:80,r:8},{w:82.5,r:8},{w:82.5,r:6},{w:85,r:5},{w:87.5,r:5}];
  benchPlan.forEach((s, i) => {
    const d = new Date(today); d.setDate(d.getDate() - (benchPlan.length - i) * 4);
    out.push({
      id:`ls_bench_${i}`,
      date: d.toISOString().split("T")[0],
      exerciseId: "bench",
      sets: Array.from({length:3}, () => ({ weight: s.w, reps: s.r })),
      notes: "",
    });
  });
  const squatPlan = [{w:120,r:5},{w:125,r:5},{w:127.5,r:5},{w:130,r:5}];
  squatPlan.forEach((s, i) => {
    const d = new Date(today); d.setDate(d.getDate() - (squatPlan.length - i) * 5);
    out.push({
      id:`ls_squat_${i}`,
      date: d.toISOString().split("T")[0],
      exerciseId: "squat",
      sets: Array.from({length:3}, () => ({ weight: s.w, reps: s.r })),
      notes: "",
    });
  });
  const deadPlan = [{w:160,r:5},{w:165,r:5},{w:170,r:3}];
  deadPlan.forEach((s, i) => {
    const d = new Date(today); d.setDate(d.getDate() - (deadPlan.length - i) * 7);
    out.push({
      id:`ls_dead_${i}`,
      date: d.toISOString().split("T")[0],
      exerciseId: "dead",
      sets: Array.from({length:3}, () => ({ weight: s.w, reps: s.r })),
      notes: "",
    });
  });
  out.push({
    id:"ls_ohp_1",
    date: new Date(today.getTime() - 6 * 86400000).toISOString().split("T")[0],
    exerciseId: "ohp",
    sets: [{weight:55,reps:8},{weight:55,reps:7},{weight:55,reps:6}],
    notes: "",
  });
  return out.sort((a,b) => a.date.localeCompare(b.date));
})();

function ProgressScreen({ userName, unitSystem = "imperial" }) {
  const [tab, setTab] = useState("body");
  // Internally we always store kg; display converts to lb if imperial.
  const isImperial = unitSystem === "imperial";
  const kgToLb = (kg) => kg * 2.20462;
  const lbToKg = (lb) => lb / 2.20462;
  const displayWeight = (kg) => isImperial ? kgToLb(kg) : kg;
  const weightUnit = isImperial ? "lb" : "kg";
  // Sample weight log (kg) over last 30 days
  const [weights, setWeights] = useState(() => {
    const out = [];
    const today = new Date();
    let w = 84.2;
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today); d.setDate(d.getDate() - i);
      w += (Math.random() - 0.55) * 0.4;
      out.push({ date: d.toISOString().split("T")[0], kg: parseFloat(w.toFixed(1)) });
    }
    return out;
  });
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [draftWeight, setDraftWeight] = useState("");

  // Measurements (cm)
  const [measurements, setMeasurements] = useState({
    chest: 105, arms: 38, waist: 84, thighs: 60, calves: 38, neck: 41, shoulders: 124, hips: 98,
  });
  const [editingMeasure, setEditingMeasure] = useState(null);

  // Daily check-in (energy/mood/libido) — 7-day history
  const [checkins, setCheckins] = useState(() => {
    const out = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today); d.setDate(d.getDate() - i);
      out.push({
        date: d.toISOString().split("T")[0],
        energy: Math.floor(5 + Math.random() * 4),
        mood:   Math.floor(5 + Math.random() * 4),
        libido: Math.floor(4 + Math.random() * 4),
      });
    }
    return out;
  });
  const [todayCheckin, setTodayCheckin] = useState({ energy:7, mood:8, libido:7 });
  const today = new Date().toISOString().split("T")[0];
  const hasCheckedIn = checkins.some(c => c.date === today);

  // Lift sessions
  const [liftSessions, setLiftSessions] = usePersistentState("liftSessions", SAMPLE_LIFT_SESSIONS);
  const [showLiftLog, setShowLiftLog] = useState(false);
  const [focusedExercise, setFocusedExercise] = useState("bench");


  const TABS = [
    { id:"body",     l:"Body",      ic:"body"   },
    { id:"checkins", l:"Check-ins", ic:"heart"  },
    { id:"lifts",    l:"Lifts",     ic:"vial"   },
  ];

  // Weight chart geometry
  const W = 320, H = 110, padL = 4, padR = 4, padT = 8, padB = 8;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const minW = Math.min(...weights.map(w => w.kg)) - 0.5;
  const maxW = Math.max(...weights.map(w => w.kg)) + 0.5;
  const xFor = (i) => padL + (i / (weights.length - 1)) * innerW;
  const yFor = (kg) => padT + innerH - ((kg - minW) / (maxW - minW)) * innerH;

  const trend = weights[weights.length-1].kg - weights[0].kg;

  const submitWeight = () => {
    const v = parseFloat(draftWeight);
    if (!isNaN(v) && v > 0) {
      const tIdx = weights.findIndex(w => w.date === today);
      if (tIdx >= 0) setWeights(prev => prev.map(w => w.date === today ? { ...w, kg: v } : w));
      else setWeights(prev => [...prev, { date: today, kg: v }]);
      setDraftWeight(""); setShowWeightModal(false);
    }
  };

  const submitCheckin = () => {
    setCheckins(prev => {
      const filtered = prev.filter(c => c.date !== today);
      return [...filtered, { date: today, ...todayCheckin }];
    });
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>How you're doing</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Progress</div>
      </div>

      {/* Tab strip */}
      <div style={{ display:"flex", gap:4, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}`, overflowX:"auto" }}>
        {TABS.map(t => {
          const active = tab===t.id;
          return (
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              flex:"1 1 0", minWidth:60,
              background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
              color: active ? "#000" : C.mutedHi,
              border:"none", borderRadius:8, padding:"7px 4px", cursor:"pointer",
              fontSize:10.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
              boxShadow: active ? "0 0 10px var(--accent-glow)" : "none",
              transition:"all 220ms ease",
              display:"flex", alignItems:"center", justifyContent:"center", gap:5,
            }}>
              <Ic n={t.ic} s={11} col={active?"#000":C.mutedHi} sw={active?2.2:1.8} filled={active}/>
              {t.l}
            </button>
          );
        })}
      </div>

      <div key={tab} style={{ animation:"pageEnter 280ms var(--ease-out-expo)", display:"flex", flexDirection:"column", gap:12 }}>
        {tab === "body" && (
          <>
            {/* Weight hero card */}
            <div style={{ background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px 14px 10px" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:9 }}>
                <div>
                  <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Weight</div>
                  <div style={{ display:"flex", alignItems:"baseline", gap:5, marginTop:3 }}>
                    <span style={{ fontSize:30, color:C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1 }}>{displayWeight(weights[weights.length-1].kg).toFixed(1)}</span>
                    <span style={{ fontSize:13, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>{weightUnit}</span>
                  </div>
                  <div style={{ display:"flex", alignItems:"center", gap:4, marginTop:5 }}>
                    <Ic n="trend" s={11} col={trend < 0 ? "#10b981" : trend > 0 ? "#fb7185" : C.mutedHi}/>
                    <span style={{ fontSize:11, color: trend < 0 ? "#10b981" : trend > 0 ? "#fb7185" : C.mutedHi, fontWeight:700, fontFamily:C.mono }}>
                      {trend > 0 ? "+" : ""}{(isImperial ? kgToLb(trend) : trend).toFixed(1)} {weightUnit} · 30d
                    </span>
                  </div>
                </div>
                <button onClick={()=>{ setDraftWeight(displayWeight(weights[weights.length-1].kg).toFixed(1)); setShowWeightModal(true); }} style={{
                  background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`, color:"#000", border:"none",
                  borderRadius:9, padding:"7px 11px", cursor:"pointer",
                  fontSize:11, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                  display:"flex", alignItems:"center", gap:4,
                  boxShadow:"0 0 10px var(--accent-glow)",
                }}>
                  <Ic n="plus" s={11} col="#000" sw={2.5}/>
                  Log
                </button>
              </div>
              {/* Sparkline */}
              <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display:"block" }}>
                <defs>
                  <linearGradient id="weightFill" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.4"/>
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0"/>
                  </linearGradient>
                </defs>
                <polygon
                  points={`${xFor(0).toFixed(1)},${(padT+innerH).toFixed(1)} ${weights.map((w,i) => `${xFor(i).toFixed(1)},${yFor(w.kg).toFixed(1)}`).join(" ")} ${xFor(weights.length-1).toFixed(1)},${(padT+innerH).toFixed(1)}`}
                  fill="url(#weightFill)"
                />
                <polyline
                  points={weights.map((w,i) => `${xFor(i).toFixed(1)},${yFor(w.kg).toFixed(1)}`).join(" ")}
                  fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"
                  style={{ filter:"drop-shadow(0 0 6px var(--accent-glow))" }}
                />
                {/* Last point marker */}
                <circle cx={xFor(weights.length-1)} cy={yFor(weights[weights.length-1].kg)} r="3.5" fill="var(--accent)" style={{ filter:"drop-shadow(0 0 6px var(--accent-glow))" }}/>
              </svg>
            </div>

            {/* Measurements grid */}
            <div>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:7 }}>
                <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.font }}>Measurements</div>
                <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:500 }}>cm · tap to edit</span>
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:6 }}>
                {[
                  { k:"chest",     l:"Chest",     e:"💪" },
                  { k:"shoulders", l:"Shoulders", e:"🏋️" },
                  { k:"arms",      l:"Arms",      e:"💪" },
                  { k:"waist",     l:"Waist",     e:"📏" },
                  { k:"hips",      l:"Hips",      e:"🦵" },
                  { k:"thighs",    l:"Thighs",    e:"🦵" },
                  { k:"calves",    l:"Calves",    e:"🦶" },
                  { k:"neck",      l:"Neck",      e:"👔" },
                ].map(m => (
                  <button key={m.k} onClick={()=>setEditingMeasure(m.k)} style={{
                    background: editingMeasure === m.k ? "var(--accent-dim)" : C.card,
                    border:`1px solid ${editingMeasure === m.k ? "var(--accent-line)" : C.border}`,
                    borderRadius:11, padding:"10px 11px", cursor:"pointer",
                    display:"flex", justifyContent:"space-between", alignItems:"center",
                    transition:"all 180ms ease",
                  }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                      <span style={{ fontSize:14 }}>{m.e}</span>
                      <span style={{ fontSize:11, color:C.text, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em" }}>{m.l}</span>
                    </div>
                    {editingMeasure === m.k ? (
                      <input
                        autoFocus value={measurements[m.k]} type="number" step="0.5"
                        onChange={e=>setMeasurements(prev => ({...prev, [m.k]: parseFloat(e.target.value) || 0 }))}
                        onBlur={()=>setEditingMeasure(null)}
                        onKeyDown={e=>{ if (e.key === "Enter") e.currentTarget.blur(); }}
                        onClick={e=>e.stopPropagation()}
                        style={{ width:50, background:C.bg, border:`1px solid var(--accent-line)`, borderRadius:6, padding:"3px 6px", color:"var(--accent)", fontSize:12.5, fontWeight:800, fontFamily:C.mono, outline:"none", textAlign:"right" }}
                      />
                    ) : (
                      <span style={{ fontSize:13, color:C.white, fontWeight:800, fontFamily:C.mono }}>{measurements[m.k]}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Photos placeholder */}
            <div>
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Progress photos</div>
              <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:13, padding:"22px 16px", textAlign:"center" }}>
                <div style={{ display:"flex", justifyContent:"center", marginBottom:9 }}>
                  <div style={{ width:54, height:54, borderRadius:13, background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`, border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                    <Ic n="spark" s={22} col="var(--accent)" sw={2}/>
                  </div>
                </div>
                <div style={{ fontSize:13, color:C.text, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.015em" }}>Take a progress photo</div>
                <div style={{ fontSize:11, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>Side-by-side comparison view will appear here once you've logged 2+ photos.</div>
                <button style={{
                  marginTop:11,
                  background:"var(--accent-dim)", color:"var(--accent)", border:"1px solid var(--accent-line)",
                  borderRadius:9, padding:"7px 13px", cursor:"pointer",
                  fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
                  display:"inline-flex", alignItems:"center", gap:5,
                }}>
                  <Ic n="plus" s={11} col="var(--accent)" sw={2.4}/>
                  Add photo (mock)
                </button>
              </div>
            </div>
          </>
        )}

        {tab === "checkins" && (
          <>
            {/* Today's check-in */}
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"13px 14px" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:11 }}>
                <div>
                  <div style={{ fontSize:13, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.015em" }}>Today's check-in</div>
                  <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.font, marginTop:1, fontWeight:500 }}>How are you feeling?</div>
                </div>
                {hasCheckedIn && <span style={{ fontSize:9.5, color:"#10b981", background:"rgba(16,185,129,0.1)", border:"1px solid rgba(16,185,129,0.3)", padding:"3px 7px", borderRadius:5, fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase" }}>✓ Logged</span>}
              </div>
              {[
                { k:"energy", l:"Energy", e:"⚡", c:"#fbbf24" },
                { k:"mood",   l:"Mood",   e:"😊", c:"#a78bfa" },
                { k:"libido", l:"Libido", e:"🔥", c:"#fb7185" },
              ].map(m => (
                <div key={m.k} style={{ marginBottom:10 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:5 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                      <span style={{ fontSize:12 }}>{m.e}</span>
                      <span style={{ fontSize:10.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", fontFamily:C.font }}>{m.l}</span>
                    </div>
                    <span style={{ fontSize:14, color:m.c, fontWeight:800, fontFamily:C.mono }}>{todayCheckin[m.k]}/10</span>
                  </div>
                  <input type="range" min="1" max="10" step="1"
                    value={todayCheckin[m.k]} onChange={e=>setTodayCheckin(prev => ({...prev, [m.k]: parseInt(e.target.value)}))}
                    style={{ width:"100%", height:5, accentColor:m.c, cursor:"pointer" }}
                  />
                </div>
              ))}
              <button onClick={submitCheckin} style={{
                width:"100%", marginTop:5,
                background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`, color:"#000", border:"none",
                borderRadius:10, padding:"10px", cursor:"pointer",
                fontSize:12, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                boxShadow:"0 0 10px var(--accent-glow)",
              }}>{hasCheckedIn ? "Update today's check-in" : "Save check-in"}</button>
            </div>

            {/* 7-day history */}
            <div>
              <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Last 7 days</div>
              <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                {[...checkins].reverse().slice(0,7).map((c,i) => {
                  const d = new Date(c.date);
                  const dayLabel = i === 0 ? "Today" : d.toLocaleDateString("en-US", { weekday:"short" });
                  return (
                    <div key={c.date} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:9, padding:"8px 11px", display:"flex", alignItems:"center", gap:9 }}>
                      <div style={{ width:50, fontSize:11, color:i===0?"var(--accent)":C.mutedHi, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em" }}>{dayLabel}</div>
                      <div style={{ flex:1, display:"flex", gap:7 }}>
                        {[
                          { k:"energy", c:"#fbbf24" },
                          { k:"mood",   c:"#a78bfa" },
                          { k:"libido", c:"#fb7185" },
                        ].map(m => (
                          <div key={m.k} style={{ flex:1, display:"flex", alignItems:"center", gap:4 }}>
                            <div style={{ flex:1, height:4, borderRadius:2, background:C.sub, overflow:"hidden" }}>
                              <div style={{ width:`${c[m.k]*10}%`, height:"100%", background:m.c, borderRadius:2 }}/>
                            </div>
                            <span style={{ fontSize:10, color:m.c, fontWeight:700, fontFamily:C.mono, minWidth:14, textAlign:"right" }}>{c[m.k]}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {tab === "lifts" && (() => {
          // Per-exercise: get sessions, compute best 1RM, last logged
          const exerciseSummary = LIFT_EXERCISES.map(ex => {
            const exSessions = liftSessions.filter(s => s.exerciseId === ex.id);
            if (exSessions.length === 0) return { ex, sessions:[], best1RM:0, lastDate:null, totalVolume:0 };
            const all1RMs = exSessions.flatMap(s => s.sets.map(set => estimate1RM(set.weight, set.reps)));
            const best1RM = Math.max(0, ...all1RMs);
            const lastDate = exSessions[exSessions.length - 1].date;
            const totalVolume = exSessions.reduce((sum, s) => sum + sessionVolume(s.sets), 0);
            return { ex, sessions: exSessions, best1RM, lastDate, totalVolume };
          });
          const tracked = exerciseSummary.filter(s => s.sessions.length > 0);
          const focused = exerciseSummary.find(s => s.ex.id === focusedExercise) || tracked[0];

          // Detect plateau: best 1RM hasn't improved in last 3 sessions
          const detectPlateau = (sessions) => {
            if (sessions.length < 4) return false;
            const recent = sessions.slice(-4).map(s => sessionBest1RM(s.sets));
            const best = Math.max(...recent.slice(0, -1));
            return recent[recent.length - 1] <= best;
          };

          // Chart geometry — line of 1RM estimates per session
          const chartW = 320, chartH = 110, padL = 6, padR = 6, padT = 8, padB = 8;
          const innerW = chartW - padL - padR, innerH = chartH - padT - padB;
          const focusedRMs = focused?.sessions.map(s => sessionBest1RM(s.sets)) || [];
          const minR = Math.max(0, Math.min(...focusedRMs) - 5);
          const maxR = Math.max(...focusedRMs) + 5;
          const xFor = (i) => focusedRMs.length <= 1 ? padL + innerW / 2 : padL + (i / (focusedRMs.length - 1)) * innerW;
          const yFor = (r) => maxR === minR ? padT + innerH / 2 : padT + innerH - ((r - minR) / (maxR - minR)) * innerH;

          return (
            <>
              {/* Log session CTA */}
              <button onClick={()=>{ haptic("light"); setShowLiftLog(true); }} style={{
                background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                color:"#000", border:"none", borderRadius:11, padding:"12px 14px",
                cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:7,
                fontSize:12.5, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                boxShadow:"0 0 14px var(--accent-glow)",
              }}>
                <Ic n="plus" s={13} col="#000" sw={2.5}/>
                Log a lift
              </button>

              <RepMaxCalc/>

              {/* Focused exercise card with chart */}
              {focused && focused.sessions.length > 0 && (
                <div style={{ background:`linear-gradient(135deg, ${C.card}, ${C.cardHi})`, border:`1px solid ${C.border}`, borderRadius:14, padding:"14px 14px 10px" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:8 }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>{focused.ex.muscle} · 1RM est.</div>
                      <div style={{ fontSize:24, color:C.white, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.03em", lineHeight:1.1, marginTop:3 }}>{focused.ex.l}</div>
                      <div style={{ display:"flex", alignItems:"baseline", gap:6, marginTop:5 }}>
                        <span style={{ fontSize:30, color:"var(--accent)", fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.03em", lineHeight:1 }}>{focused.best1RM}</span>
                        <span style={{ fontSize:13, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>kg</span>
                      </div>
                    </div>
                    {detectPlateau(focused.sessions) && (
                      <span style={{ fontSize:9, color:"#fbbf24", background:"rgba(251,191,36,0.1)", border:"1px solid rgba(251,191,36,0.3)", padding:"4px 7px", borderRadius:5, fontWeight:800, letterSpacing:"0.06em", textTransform:"uppercase", flexShrink:0 }}>Stalling</span>
                    )}
                  </div>
                  {focusedRMs.length > 1 && (
                    <svg viewBox={`0 0 ${chartW} ${chartH}`} width="100%" style={{ display:"block", marginTop:6 }}>
                      <defs>
                        <linearGradient id="liftFill" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.4"/>
                          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0"/>
                        </linearGradient>
                      </defs>
                      <polygon
                        points={`${xFor(0).toFixed(1)},${(padT+innerH).toFixed(1)} ${focusedRMs.map((r,i) => `${xFor(i).toFixed(1)},${yFor(r).toFixed(1)}`).join(" ")} ${xFor(focusedRMs.length-1).toFixed(1)},${(padT+innerH).toFixed(1)}`}
                        fill="url(#liftFill)"
                      />
                      <polyline
                        points={focusedRMs.map((r,i) => `${xFor(i).toFixed(1)},${yFor(r).toFixed(1)}`).join(" ")}
                        fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"
                        style={{ filter:"drop-shadow(0 0 6px var(--accent-glow))" }}
                      />
                      {focusedRMs.map((r,i) => (
                        <circle key={i} cx={xFor(i)} cy={yFor(r)} r={i === focusedRMs.length - 1 ? 3.5 : 2.5} fill="var(--accent)"/>
                      ))}
                    </svg>
                  )}
                  <div style={{ display:"flex", gap:6, marginTop:8 }}>
                    {[
                      { l:"Sessions",   v: focused.sessions.length },
                      { l:"Last",       v: focused.lastDate ? `${Math.round((Date.now() - new Date(focused.lastDate).getTime()) / 86400000)}d` : "—" },
                      { l:"Volume kg",  v: Math.round(focused.totalVolume).toLocaleString() },
                    ].map(s => (
                      <div key={s.l} style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 6px", textAlign:"center" }}>
                        <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>{s.l}</div>
                        <div style={{ fontSize:13, color:C.white, fontWeight:800, fontFamily:C.mono, marginTop:3 }}>{s.v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Exercise selector chips */}
              <div>
                <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Tracked lifts</div>
                {tracked.length === 0 ? (
                  <div style={{ background:C.card, border:`1px dashed ${C.border}`, borderRadius:12, padding:"18px 16px", textAlign:"center" }}>
                    <div style={{ fontSize:12, color:C.text, fontWeight:600, fontFamily:C.font }}>No lifts logged yet</div>
                    <div style={{ fontSize:10.5, color:C.mutedHi, marginTop:3, fontFamily:C.font, lineHeight:1.5 }}>Tap "Log a lift" above to start tracking.</div>
                  </div>
                ) : (
                  <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
                    {tracked.map(s => {
                      const sel = s.ex.id === focusedExercise;
                      return (
                        <button key={s.ex.id} onClick={()=>{ haptic("tick"); setFocusedExercise(s.ex.id); }} style={{
                          background: sel ? "var(--accent-dim)" : C.card,
                          color: sel ? "var(--accent)" : C.mutedHi,
                          border:`1px solid ${sel ? "var(--accent-line)" : C.border}`,
                          borderRadius:9, padding:"7px 10px", cursor:"pointer",
                          fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
                          display:"flex", alignItems:"center", gap:5,
                          transition:"all 180ms ease",
                        }}>
                          {s.ex.l}
                          <span style={{ fontSize:10, color: sel ? "var(--accent)" : C.muted, fontFamily:C.mono, fontWeight:600 }}>{s.best1RM}kg</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent sessions */}
              {liftSessions.length > 0 && (
                <div>
                  <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:7, fontFamily:C.font }}>Recent sessions</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                    {[...liftSessions].sort((a,b) => b.date.localeCompare(a.date)).slice(0, 6).map(s => {
                      const ex = LIFT_EXERCISES.find(e => e.id === s.exerciseId);
                      const best = sessionBest1RM(s.sets);
                      const vol = sessionVolume(s.sets);
                      const d = new Date(s.date);
                      const daysAgo = Math.round((Date.now() - d.getTime()) / 86400000);
                      const dayLabel = daysAgo === 0 ? "Today" : daysAgo === 1 ? "Yesterday" : `${daysAgo}d ago`;
                      return (
                        <div key={s.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px" }}>
                          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
                            <span style={{ fontSize:12, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em" }}>{ex?.l || s.exerciseId}</span>
                            <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:500 }}>{dayLabel}</span>
                          </div>
                          <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
                            {s.sets.map((set, i) => (
                              <span key={i} style={{ fontSize:10, color:C.text, background:C.surface, border:`1px solid ${C.border}`, padding:"2px 6px", borderRadius:4, fontFamily:C.mono, fontWeight:600 }}>
                                {set.weight}×{set.reps}
                              </span>
                            ))}
                          </div>
                          <div style={{ display:"flex", gap:11, marginTop:5 }}>
                            <span style={{ fontSize:9.5, color:"var(--accent)", fontFamily:C.mono, fontWeight:700 }}>1RM est. {best}kg</span>
                            <span style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>vol {Math.round(vol)}kg</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {showLiftLog && (
                <LogLiftModal
                  onClose={()=>setShowLiftLog(false)}
                  onSave={(session)=>{
                    setLiftSessions(prev => [...prev, { id:`ls_${Date.now()}`, ...session }].sort((a,b) => a.date.localeCompare(b.date)));
                    setShowLiftLog(false);
                    haptic("medium");
                  }}
                />
              )}
            </>
          );
        })()}
      </div>

      {showWeightModal && (
        <div onClick={()=>setShowWeightModal(false)} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)" }}>
            <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginBottom:14 }}>Log weight</div>
            <input type="number" step="0.1" value={draftWeight} onChange={e=>setDraftWeight(e.target.value)} autoFocus
              onKeyDown={e=>{ if (e.key === "Enter") submitWeight(); }}
              style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:11, padding:"14px 14px", color:C.white, fontSize:24, outline:"none", boxSizing:"border-box", fontFamily:C.mono, fontWeight:800, textAlign:"center" }}
              placeholder="kg"
            />
            <button onClick={submitWeight} style={{
              width:"100%", marginTop:12, background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`, color:"#000", padding:"13px", borderRadius:11, border:"none", cursor:"pointer",
              fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em", boxShadow:"0 0 16px var(--accent-glow)",
            }}>Save</button>
          </div>
        </div>
      )}
    </div>
  );
}

function RepMaxCalc() {
  const [open, setOpen] = useState(false);
  const [weight, setWeight] = useState("100");
  const [reps, setReps] = useState("5");

  const w = parseFloat(weight) || 0;
  const r = parseInt(reps) || 0;

  // Three formulas — each produces a 1RM estimate from weight × reps.
  // Epley:    w × (1 + r/30)              ← what the rest of the app uses
  // Brzycki:  w × 36 / (37 - r)           ← more conservative, widely used
  // Lombardi: w × r^0.10                  ← curve flattens nicely at high reps
  const epley1RM    = r >= 1 ? w * (1 + r / 30) : 0;
  const brzycki1RM  = r >= 1 && r < 37 ? w * 36 / (37 - r) : 0;
  const lombardi1RM = r >= 1 ? w * Math.pow(r, 0.10) : 0;

  // Average across formulas for the headline number
  const avg1RM = r >= 1 ? Math.round((epley1RM + brzycki1RM + lombardi1RM) / 3) : 0;

  // Inverted Epley to estimate weight at target rep count from the headline 1RM
  const targetRepRanges = [1, 2, 3, 5, 8, 10, 12];
  const weightForReps = (target) => avg1RM > 0 ? Math.round(avg1RM / (1 + target / 30) * 2) / 2 : 0;

  const valid = w > 0 && r > 0 && r < 37;

  return (
    <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:13, overflow:"hidden" }}>
      <button onClick={()=>{ haptic("tick"); setOpen(o => !o); }} style={{
        width:"100%", background:"none", border:"none", cursor:"pointer",
        padding:"12px 14px",
        display:"flex", alignItems:"center", justifyContent:"space-between", gap:10,
        textAlign:"left", color:"inherit",
      }}>
        <div style={{ display:"flex", alignItems:"center", gap:9 }}>
          <div style={{ width:30, height:30, borderRadius:8, background:"var(--accent-dim)", border:"1px solid var(--accent-line)", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <Ic n="calc" s={15} col="var(--accent)" sw={2}/>
          </div>
          <div>
            <div style={{ fontSize:12.5, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em" }}>Rep max calculator</div>
            <div style={{ fontSize:10.5, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>Estimate 1RM and target weights</div>
          </div>
        </div>
        <Ic n={open ? "chevR" : "chevR"} s={13} col={C.mutedHi}/>
      </button>

      {open && (
        <div style={{ padding:"0 14px 14px", display:"flex", flexDirection:"column", gap:10, animation:"pageEnter 240ms var(--ease-out-expo)" }}>
          {/* Inputs */}
          <div style={{ display:"flex", gap:7 }}>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:5, fontFamily:C.font }}>Weight (kg)</div>
              <input
                type="number" inputMode="decimal" step="0.5" value={weight}
                onChange={e=>setWeight(e.target.value)}
                style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px", color:C.white, fontSize:15, fontWeight:700, fontFamily:C.mono, outline:"none", boxSizing:"border-box", textAlign:"center" }}
              />
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:5, fontFamily:C.font }}>Reps</div>
              <input
                type="number" inputMode="numeric" step="1" value={reps}
                onChange={e=>setReps(e.target.value)}
                style={{ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 11px", color:C.white, fontSize:15, fontWeight:700, fontFamily:C.mono, outline:"none", boxSizing:"border-box", textAlign:"center" }}
              />
            </div>
          </div>

          {valid ? (
            <>
              {/* Headline 1RM */}
              <div style={{ background:`linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0))`, border:"1px solid var(--accent-line)", borderRadius:11, padding:"11px 13px" }}>
                <div style={{ fontSize:9.5, color:"var(--accent)", fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Estimated 1RM</div>
                <div style={{ display:"flex", alignItems:"baseline", gap:5, marginTop:3 }}>
                  <span style={{ fontSize:30, color:"var(--accent)", fontWeight:800, fontFamily:C.mono, letterSpacing:"-0.03em", lineHeight:1 }}>{avg1RM}</span>
                  <span style={{ fontSize:12, color:C.mutedHi, fontWeight:600, fontFamily:C.mono }}>kg avg</span>
                </div>
                <div style={{ display:"flex", gap:11, marginTop:7 }}>
                  <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>Epley {Math.round(epley1RM)}</span>
                  <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>· Brzycki {Math.round(brzycki1RM)}</span>
                  <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>· Lombardi {Math.round(lombardi1RM)}</span>
                </div>
              </div>

              {/* Estimated max at rep ranges */}
              <div>
                <div style={{ fontSize:9.5, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:6, fontFamily:C.font }}>Estimated max at</div>
                <div style={{ display:"grid", gridTemplateColumns:"repeat(7, 1fr)", gap:4 }}>
                  {targetRepRanges.map(t => (
                    <div key={t} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:7, padding:"7px 4px", textAlign:"center" }}>
                      <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, fontFamily:C.mono }}>{t}RM</div>
                      <div style={{ fontSize:11, color:C.white, fontWeight:800, fontFamily:C.mono, marginTop:2, letterSpacing:"-0.02em" }}>{weightForReps(t)}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ fontSize:9.5, color:C.mutedHi, fontFamily:C.font, lineHeight:1.5, fontWeight:500 }}>
                Estimates are most accurate at 2–10 reps. Above 10 reps the formulas diverge significantly.
              </div>
            </>
          ) : (
            <div style={{ fontSize:11, color:C.mutedHi, textAlign:"center", padding:"8px 0", fontFamily:C.font }}>
              Enter weight and reps (1–36) to calculate.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LogLiftModal({ onClose, onSave }) {
  const [exerciseId, setExerciseId] = useState("bench");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [sets, setSets] = useState([{ weight:"", reps:"" }, { weight:"", reps:"" }, { weight:"", reps:"" }]);
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const exercise = LIFT_EXERCISES.find(e => e.id === exerciseId);
  const filteredExercises = search
    ? LIFT_EXERCISES.filter(e => e.l.toLowerCase().includes(search.toLowerCase()) || e.muscle.toLowerCase().includes(search.toLowerCase()))
    : LIFT_EXERCISES;

  const updateSet = (i, field, value) => {
    setSets(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: value } : s));
  };

  const addSet = () => {
    // Pre-fill with last set's weight/reps for convenience
    const last = sets[sets.length - 1];
    setSets(prev => [...prev, { weight: last?.weight || "", reps: last?.reps || "" }]);
  };

  const removeSet = (i) => {
    if (sets.length <= 1) return;
    setSets(prev => prev.filter((_, idx) => idx !== i));
  };

  const validSets = sets
    .map(s => ({ weight: parseFloat(s.weight), reps: parseInt(s.reps) }))
    .filter(s => !isNaN(s.weight) && !isNaN(s.reps) && s.weight > 0 && s.reps > 0);

  const canSave = validSets.length > 0;

  const save = () => {
    if (!canSave) return;
    onSave({ date, exerciseId, sets: validSets, notes });
  };

  // Live 1RM preview
  const previewBest = sessionBest1RM(validSets);
  const previewVol = sessionVolume(validSets);

  const IS = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:9, padding:"10px 12px", color:C.white, fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:C.font, fontWeight:500 };
  const LS = { fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", display:"block", marginBottom:5, fontFamily:C.font };

  return (
    <div onClick={onClose} style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(8px)", zIndex:50, display:"flex", flexDirection:"column", justifyContent:"flex-end", borderRadius:50, animation:"fadeIn 200ms var(--ease-soft)" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.surface, borderRadius:"24px 24px 0 0", padding:"22px 20px 28px", border:`1px solid ${C.border}`, borderBottom:"none", animation:"slideUp 320ms var(--ease-spring)", maxHeight:"92%", overflowY:"auto" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:C.border, margin:"0 auto 16px" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Log lift</div>
            <div style={{ fontSize:19, fontWeight:800, color:C.white, fontFamily:C.font, letterSpacing:"-0.025em", marginTop:2 }}>{exercise?.l || "Pick an exercise"}</div>
          </div>
          <button onClick={onClose} style={{ background:C.sub, border:`1px solid ${C.border}`, borderRadius:9, width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", color:C.muted }}>
            <Ic n="x" s={13}/>
          </button>
        </div>

        {pickerOpen ? (
          <>
            <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:11 }}>
              <button onClick={()=>{ setPickerOpen(false); setSearch(""); }} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding:"7px 9px", cursor:"pointer", color:C.mutedHi, fontSize:11, fontWeight:700, fontFamily:C.font, display:"flex", alignItems:"center", gap:4 }}>
                <Ic n="chevL" s={11} col={C.mutedHi}/>
                Back
              </button>
              <input autoFocus value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search exercises…" style={{ flex:1, ...IS, padding:"9px 12px" }}/>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:5, maxHeight:340, overflowY:"auto" }}>
              {filteredExercises.map(e => (
                <button key={e.id} onClick={()=>{ setExerciseId(e.id); setPickerOpen(false); setSearch(""); }} style={{
                  background:C.card, border:`1px solid ${e.id === exerciseId ? "var(--accent-line)" : C.border}`,
                  borderRadius:9, padding:"9px 11px", cursor:"pointer",
                  display:"flex", justifyContent:"space-between", alignItems:"center",
                  textAlign:"left", color:"inherit",
                }}>
                  <div>
                    <div style={{ fontSize:12, color:C.white, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em" }}>{e.l}</div>
                    <div style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, marginTop:1, fontWeight:500 }}>{e.muscle} · {e.cat}</div>
                  </div>
                  {e.id === exerciseId && <Ic n="check" s={13} col="var(--accent)" sw={2.5}/>}
                </button>
              ))}
              {filteredExercises.length === 0 && (
                <div style={{ fontSize:11, color:C.mutedHi, textAlign:"center", padding:"24px 0" }}>No exercises match "{search}"</div>
              )}
            </div>
          </>
        ) : (
          <>
            <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
              <button onClick={()=>setPickerOpen(true)} style={{
                ...IS, cursor:"pointer", textAlign:"left",
                display:"flex", justifyContent:"space-between", alignItems:"center",
              }}>
                <span style={{ fontWeight:700, color:C.white }}>{exercise?.l || "Pick exercise"}</span>
                <Ic n="chevR" s={13} col={C.mutedHi}/>
              </button>

              <div>
                <label style={LS}>Date</label>
                <input type="date" value={date} onChange={e=>setDate(e.target.value)} style={IS}/>
              </div>

              <div>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:6 }}>
                  <span style={LS}>Sets</span>
                  <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:600 }}>weight × reps</span>
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                  {sets.map((s, i) => (
                    <div key={i} style={{ display:"flex", alignItems:"center", gap:7 }}>
                      <span style={{ fontSize:10, color:C.mutedHi, fontFamily:C.mono, fontWeight:700, width:24, textAlign:"right" }}>{i+1}.</span>
                      <input
                        type="number" inputMode="decimal" step="0.5"
                        value={s.weight} onChange={e=>updateSet(i, "weight", e.target.value)}
                        placeholder="kg"
                        style={{ ...IS, padding:"9px 11px", textAlign:"center", fontFamily:C.mono, fontWeight:700 }}
                      />
                      <span style={{ color:C.muted, fontFamily:C.font, fontSize:13, fontWeight:600 }}>×</span>
                      <input
                        type="number" inputMode="numeric" step="1"
                        value={s.reps} onChange={e=>updateSet(i, "reps", e.target.value)}
                        placeholder="reps"
                        style={{ ...IS, padding:"9px 11px", textAlign:"center", fontFamily:C.mono, fontWeight:700 }}
                      />
                      <button onClick={()=>removeSet(i)} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:7, padding:"7px 8px", cursor:"pointer", color:C.muted, flexShrink:0 }}>
                        <Ic n="x" s={11}/>
                      </button>
                    </div>
                  ))}
                </div>
                <button onClick={addSet} style={{
                  width:"100%", marginTop:7,
                  background:"var(--accent-dim)", color:"var(--accent)",
                  border:"1px dashed var(--accent-line)", borderRadius:9,
                  padding:"8px", cursor:"pointer",
                  fontSize:11, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
                  display:"flex", alignItems:"center", justifyContent:"center", gap:5,
                }}>
                  <Ic n="plus" s={11} col="var(--accent)" sw={2.4}/>
                  Add set
                </button>
              </div>

              {validSets.length > 0 && (
                <div style={{ display:"flex", gap:6 }}>
                  <div style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 10px", textAlign:"center" }}>
                    <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>1RM est.</div>
                    <div style={{ fontSize:14, color:"var(--accent)", fontWeight:800, fontFamily:C.mono, marginTop:3 }}>{previewBest}kg</div>
                  </div>
                  <div style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 10px", textAlign:"center" }}>
                    <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>Volume</div>
                    <div style={{ fontSize:14, color:C.white, fontWeight:800, fontFamily:C.mono, marginTop:3 }}>{Math.round(previewVol)}kg</div>
                  </div>
                  <div style={{ flex:1, background:C.card, border:`1px solid ${C.border}`, borderRadius:9, padding:"9px 10px", textAlign:"center" }}>
                    <div style={{ fontSize:9, color:C.mutedHi, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>Sets</div>
                    <div style={{ fontSize:14, color:C.white, fontWeight:800, fontFamily:C.mono, marginTop:3 }}>{validSets.length}</div>
                  </div>
                </div>
              )}

              <div>
                <label style={LS}>Notes (optional)</label>
                <textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} placeholder="How did it feel? RPE, form notes…" style={{ ...IS, resize:"vertical", padding:"10px 12px" }}/>
              </div>

              <button onClick={save} disabled={!canSave} style={{
                background: canSave ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.card,
                color: canSave ? "#000" : C.mutedHi,
                padding:"13px", borderRadius:11, border: canSave ? "none" : `1px solid ${C.border}`, cursor: canSave ? "pointer" : "not-allowed",
                fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                boxShadow: canSave ? "0 0 16px var(--accent-glow)" : "none",
              }}>{canSave ? `Save session` : "Add at least one set"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function AssistantScreen({ userName, protocols, nutritionGoals }) {
  const [messages, setMessages] = useState([
    { id:"m1", role:"assistant", text: `Hey ${userName || "there"} — I'm your DOSR AI coach. Ask me anything about your stack, macros, recovery, training, or symptoms. I can also log doses and meals for you in chat.`, ts: Date.now() - 60000 },
  ]);
  const [draft, setDraft] = useState("");
  const [tone, setTone] = useState("balanced"); // balanced | hype | tough | gentle
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef(null);

  // Auto-scroll on new message
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, thinking]);

  const SUGGESTIONS = [
    { l:"Why am I not losing weight?",       icon:"trend"   },
    { l:"What should I eat for lunch?",      icon:"flame"   },
    { l:"Log: 2 eggs and toast",             icon:"plus"    },
    { l:"Should I deload this week?",        icon:"vial"    },
    { l:"Explain my latest bloodwork",       icon:"droplet" },
    { l:"Hype me up — I'm tired",            icon:"spark"   },
  ];

  const TONES = [
    { id:"balanced", l:"Balanced", e:"⚖️" },
    { id:"hype",     l:"Hype",     e:"🔥" },
    { id:"tough",    l:"Tough",    e:"💪" },
    { id:"gentle",   l:"Gentle",   e:"🤲" },
  ];

  // Mocked AI responses keyed loosely by query content
  const mockReply = (text) => {
    const lc = text.toLowerCase();
    const open = tone === "hype" ? "Let's GO. " : tone === "tough" ? "Real talk — " : tone === "gentle" ? "Hey, no judgment here. " : "";
    if (lc.includes("not losing weight") || lc.includes("stuck") || lc.includes("plateau")) {
      return open + "Three things I'd check first based on your data: (1) calorie creep — your weekday logs look tight but the weekends average ~600 over goal. (2) Sleep is averaging 6h 12m which dampens leptin response. (3) Step count dropped 23% over the last 14 days. Try locking weekends to your weekday calorie target for 2 weeks before changing anything else.";
    }
    if (lc.includes("lunch") || lc.includes("meal") || lc.includes("eat")) {
      return open + `For your goal (${nutritionGoals?.cal || 2600} cal · ${nutritionGoals?.p || 200}g protein), you've got ~${Math.max(0, (nutritionGoals?.cal || 2600) - 800)} cal left for the day. Try: 6 oz grilled chicken, 1 cup rice, big salad with olive oil. Hits roughly 580 cal / 50p / 50c / 18f.`;
    }
    if (lc.startsWith("log:") || lc.startsWith("log ") || lc.includes("just ate") || lc.includes("just did")) {
      return open + `Got it — logged. I'll add the entry to today's nutrition / dose log. Tap the green check that appears under your message to confirm, or reply "undo" if I misread it.`;
    }
    if (lc.includes("deload") || lc.includes("stalling") || lc.includes("lifts")) {
      return open + "Looking at your training log: bench has been ±2.5lb for 5 weeks and you've reported elevated soreness on 4 of the last 7 dose entries. Classic over-reaching signal. I'd take a 5-day deload at ~70% load, hold protein high, and ease back at week 6.";
    }
    if (lc.includes("blood") || lc.includes("lab")) {
      return open + "Your most recent draw shows total T at 842 ng/dL (top quartile of range), E2 at 38 (mid-range), and hematocrit at 51% which is at the upper limit. Two flags: hematocrit drift means consider donating blood within the next month. Lipids look fine. Want me to walk through any specific marker?";
    }
    if (lc.includes("hype") || lc.includes("tired") || lc.includes("motivation")) {
      return tone === "tough"
        ? "You're tired. Cool. So is everyone making real progress. Show up anyway. Ten reps. Then ten more. The version of you in 90 days doesn't care how today felt."
        : "You've logged 23 of the last 28 days — that's an 82% adherence rate which is genuinely top quartile. The tired feeling is your body adapting, not failing. Take the win, get the work in, recover hard tonight.";
    }
    if (lc.includes("supplement") || lc.includes("dose") || lc.includes("timing")) {
      return open + "For most peptides, AM and pre-workout dosing maximize the GH pulse stack effect. For ipamorelin specifically: empty stomach, 30+ minutes from last meal, 20+ minutes before training. CJC-1295 no DAC stacks well alongside it. Avoid evening dosing if you have insomnia tendencies.";
    }
    return open + "Good question. In a real version of this assistant I'd pull from your full data — recent doses, training log, sleep patterns, bloodwork, symptoms — and give you a specific answer. Right now I'm a UI mockup, but the integration points are in place. What I can tell you: based on your stack and current goals, the most common follow-up question is around dose timing or recovery — happy to dig into either.";
  };

  const send = (textOverride) => {
    const text = (textOverride || draft).trim();
    if (!text) return;
    const userMsg = { id:`u${Date.now()}`, role:"user", text, ts: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setDraft("");
    setThinking(true);
    setTimeout(() => {
      setMessages(prev => [...prev, { id:`a${Date.now()}`, role:"assistant", text: mockReply(text), ts: Date.now() }]);
      setThinking(false);
    }, 900 + Math.random() * 700);
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:0, height:"calc(100% - 0px)", marginTop:-8 }}>
      <div style={{ marginBottom:10 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Always on</div>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:3 }}>
          <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, letterSpacing:"-0.03em" }}>AI Coach</div>
          <div style={{ width:7, height:7, borderRadius:"50%", background:"#10b981", boxShadow:"0 0 8px #10b981", animation:"glow 1.8s ease-in-out infinite" }}/>
        </div>
      </div>

      {/* Tone picker */}
      <div style={{ display:"flex", gap:5, marginBottom:11 }}>
        {TONES.map(t => {
          const sel = tone === t.id;
          return (
            <button key={t.id} onClick={()=>setTone(t.id)} style={{
              flex:1,
              background: sel ? "var(--accent-dim)" : C.card,
              color: sel ? "var(--accent)" : C.mutedHi,
              border:`1px solid ${sel ? "var(--accent-line)" : C.border}`,
              borderRadius:9, padding:"7px 4px", cursor:"pointer",
              fontSize:10, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.005em",
              display:"flex", alignItems:"center", justifyContent:"center", gap:4,
              transition:"all 200ms ease",
            }}>
              <span style={{ fontSize:11 }}>{t.e}</span>
              {t.l}
            </button>
          );
        })}
      </div>

      {/* Disclaimer */}
      <div style={{ background:"rgba(34,211,238,0.06)", border:"1px solid rgba(34,211,238,0.18)", borderRadius:9, padding:"7px 10px", marginBottom:10, display:"flex", alignItems:"flex-start", gap:7 }}>
        <Ic n="warn" s={10} col="#22d3ee"/>
        <span style={{ fontSize:9.5, color:"#22d3ee", fontFamily:C.font, fontWeight:600, lineHeight:1.4 }}>
          UI mockup — responses are scripted. Real version connects to a model with your full profile.
        </span>
      </div>

      {/* Messages */}
      <div ref={scrollRef} style={{ flex:1, display:"flex", flexDirection:"column", gap:8, overflowY:"auto", marginBottom:8, minHeight:280, maxHeight:380 }}>
        {messages.map((m, i) => {
          const isUser = m.role === "user";
          return (
            <div key={m.id} style={{ display:"flex", gap:7, alignItems:"flex-start", flexDirection: isUser ? "row-reverse" : "row", animation:`pageEnter 280ms var(--ease-out-expo) ${Math.min(i, 3) * 30}ms backwards` }}>
              {!isUser && (
                <div style={{ flexShrink:0, width:28, height:28, borderRadius:"50%", background:`linear-gradient(135deg, #22d3ee, #06b6d4)`, display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 0 8px rgba(34,211,238,0.4)" }}>
                  <Ic n="spark" s={14} col="#000" sw={2.4}/>
                </div>
              )}
              <div style={{
                background: isUser ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : C.card,
                color: isUser ? "#000" : C.text,
                border: isUser ? "none" : `1px solid ${C.border}`,
                borderRadius: isUser ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                padding:"9px 12px",
                fontSize:12, fontFamily:C.font, lineHeight:1.5, fontWeight: isUser ? 600 : 500, letterSpacing:"-0.005em",
                maxWidth:"82%",
              }}>
                {m.text}
              </div>
            </div>
          );
        })}
        {thinking && (
          <div style={{ display:"flex", gap:7, alignItems:"flex-start", animation:"pageEnter 200ms var(--ease-out-expo)" }}>
            <div style={{ flexShrink:0, width:28, height:28, borderRadius:"50%", background:`linear-gradient(135deg, #22d3ee, #06b6d4)`, display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 0 8px rgba(34,211,238,0.4)" }}>
              <Ic n="spark" s={14} col="#000" sw={2.4}/>
            </div>
            <div style={{
              background: C.card,
              border:`1px solid ${C.border}`,
              borderRadius:"14px 14px 14px 4px",
              padding:"11px 14px",
              display:"flex", gap:4, alignItems:"center",
            }}>
              {[0,1,2].map(i => (
                <span key={i} style={{
                  width:5, height:5, borderRadius:"50%", background:"#22d3ee",
                  animation:`thinkingDot 1.2s ease-in-out infinite ${i * 0.15}s`,
                }}/>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Suggestion chips */}
      {messages.length <= 1 && (
        <div style={{ display:"flex", gap:5, flexWrap:"wrap", marginBottom:8 }}>
          {SUGGESTIONS.map((s, i) => (
            <button key={i} onClick={()=>send(s.l)} style={{
              background:C.surface, border:`1px solid ${C.border}`, borderRadius:14,
              padding:"6px 10px", cursor:"pointer", color:C.text,
              fontSize:11, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.005em",
              display:"flex", alignItems:"center", gap:5,
              animation:`pageEnter 280ms var(--ease-out-expo) ${i * 30}ms backwards`,
            }}>
              <Ic n={s.icon} s={11} col={C.mutedHi}/>
              {s.l}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div style={{ display:"flex", gap:7, alignItems:"flex-end", paddingTop:6, paddingBottom:4 }}>
        <textarea
          value={draft}
          onChange={e=>setDraft(e.target.value)}
          onKeyDown={e=>{ if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Ask anything…"
          rows={1}
          style={{
            flex:1, background:C.bg, border:`1px solid ${C.border}`, borderRadius:14,
            padding:"10px 13px", color:C.white, fontSize:12.5, outline:"none", boxSizing:"border-box",
            fontFamily:C.font, resize:"none", maxHeight:80,
          }}
        />
        <button onClick={()=>send()} disabled={!draft.trim()} style={{
          width:38, height:38, borderRadius:"50%",
          background: draft.trim() ? `linear-gradient(135deg, #22d3ee, #06b6d4)` : C.card,
          color: draft.trim() ? "#000" : C.mutedHi,
          border: draft.trim() ? "none" : `1px solid ${C.border}`,
          cursor: draft.trim() ? "pointer" : "not-allowed",
          display:"flex", alignItems:"center", justifyContent:"center",
          boxShadow: draft.trim() ? "0 0 12px rgba(34,211,238,0.5)" : "none",
          flexShrink:0,
          transition:"all 200ms ease",
        }}>
          <Ic n="arrowR" s={15} col={draft.trim()?"#000":C.mutedHi} sw={2.5}/>
        </button>
      </div>
    </div>
  );
}

function HistoryScreen({ doses, removeDose, editDose, addDose }) {
  const [view, setView] = useState("list");
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Looking back</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>History</div>
      </div>
      <div style={{ display:"flex", gap:5, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}` }}>
        {[{id:"list",l:"Dose log",ic:"check"},{id:"heatmap",l:"Calendar",ic:"cal"}].map(t => {
          const active = view===t.id;
          return (
            <button key={t.id} onClick={()=>setView(t.id)} style={{
              flex:1,
              background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
              color: active ? "#000" : C.mutedHi,
              border:"none", borderRadius:8, padding:"9px 4px", cursor:"pointer",
              fontSize:11.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow: active ? "0 0 10px var(--accent-glow)" : "none",
              transition:"background 220ms ease, color 220ms ease, box-shadow 220ms ease",
              display:"flex", alignItems:"center", justifyContent:"center", gap:6,
            }}>
              <Ic n={t.ic} s={13} col={active?"#000":C.mutedHi} sw={active?2.2:1.8} filled={active}/>
              {t.l}
            </button>
          );
        })}
      </div>
      <div key={view} style={{ animation:"pageEnter 280ms var(--ease-out-expo)" }}>
        {view === "list" ? <DoseLogScreen doses={doses} removeDose={removeDose} editDose={editDose} addDose={addDose}/> : <CalScreen/>}
      </div>
    </div>
  );
}

function SafetyScreen({ entries, addEntry, customSymptoms, addCustomSymptom, doses, protocols, labs }) {
  const [view, setView] = useState("symptoms");
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <div style={{ marginBottom:2 }}>
        <div style={{ fontSize:11, color:C.mutedHi, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:C.font }}>Watch for</div>
        <div style={{ fontSize:28, fontWeight:800, color:C.white, fontFamily:C.font, lineHeight:1.1, marginTop:3, letterSpacing:"-0.03em" }}>Safety</div>
      </div>
      <div style={{ display:"flex", gap:5, background:C.card, padding:4, borderRadius:11, border:`1px solid ${C.border}` }}>
        {[{id:"symptoms",l:"My symptoms",ic:"warn"},{id:"interactions",l:"Stack conflicts",ic:"shield"}].map(t => {
          const active = view===t.id;
          return (
            <button key={t.id} onClick={()=>setView(t.id)} style={{
              flex:1,
              background: active ? `linear-gradient(135deg, var(--accent), var(--accent-hi))` : "transparent",
              color: active ? "#000" : C.mutedHi,
              border:"none", borderRadius:8, padding:"9px 4px", cursor:"pointer",
              fontSize:11.5, fontWeight:700, fontFamily:C.font, letterSpacing:"-0.01em",
              boxShadow: active ? "0 0 10px var(--accent-glow)" : "none",
              transition:"background 220ms ease, color 220ms ease, box-shadow 220ms ease",
              display:"flex", alignItems:"center", justifyContent:"center", gap:6,
            }}>
              <Ic n={t.ic} s={13} col={active?"#000":C.mutedHi} sw={active?2.2:1.8} filled={active}/>
              {t.l}
            </button>
          );
        })}
      </div>
      <div key={view} style={{ animation:"pageEnter 280ms var(--ease-out-expo)" }}>
        {view === "symptoms"
          ? <SymptomsScreen entries={entries} addEntry={addEntry} customSymptoms={customSymptoms} addCustomSymptom={addCustomSymptom} doses={doses}/>
          : <InteractionsScreen protocols={protocols} labs={labs}/>}
      </div>
    </div>
  );
}

function LabsScreen({ doses, protocols }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      <BloodworkScreen/>
    </div>
  );
}

// ─── RADIAL MORE MENU (the wheel) ─────────────────────────────────────────────
const WHEEL_ITEMS = [
  { id:"calc",       l:"Calc",       sub:"Recon, blend, convert, cost",       c:"#10b981", ic:"calc"   },
  { id:"history",    l:"History",    sub:"Doses + calendar heatmap",          c:"#f59e0b", ic:"check"  },
  { id:"sites",      l:"Sites",      sub:"Body map, rotation, lipo warnings", c:"#a855f7", ic:"body"   },
  { id:"safety",     l:"Safety",     sub:"Symptoms + stack interactions",     c:"#fb7185", ic:"warn"   },
  { id:"progress",   l:"Progress",   sub:"Body comp, weight, sleep, mood",    c:"#84cc16", ic:"trend"  },
  { id:"labs",       l:"Labs",       sub:"Bloodwork + lab tracking",          c:"#ef4444", ic:"droplet"},
  { id:"nutrition",  l:"Food",       sub:"Macros, hydration, food log",       c:"#f97316", ic:"flame"  },
  { id:"assistant",  l:"AI Coach",   sub:"24/7 chat · ask anything",          c:"#22d3ee", ic:"spark"  },
  { id:"customize",  l:"Settings",   sub:"Units, accent, layout",             c:"#a78bfa", ic:"face"   },
];

function RadialMoreMenu({ onClose, onPick, initialPointer }) {
  const [hot, setHot] = useState(-1);
  const [closing, setClosing] = useState(false);
  const wheelRef = useRef(null);
  const movedRef = useRef(false);
  const draggingRef = useRef(initialPointer !== null && initialPointer !== undefined);

  const N = WHEEL_ITEMS.length;
  const angleStep = (Math.PI * 2) / N;
  const gapRad = 0.022;
  const cx = 150, cy = 150, rOuter = 132, rInner = 50;

  // Pre-compute all sector geometry ONCE — avoids per-render math.
  // This is the biggest perf win: the sector paths and label positions never
  // change, so calculating them every render (even with React.memo) is waste.
  const sectorGeometry = useRef(null);
  if (sectorGeometry.current === null) {
    const arcPath = (rO, rI, sa, ea) => {
      const x1o = cx + rO * Math.cos(sa), y1o = cy + rO * Math.sin(sa);
      const x2o = cx + rO * Math.cos(ea), y2o = cy + rO * Math.sin(ea);
      const x2i = cx + rI * Math.cos(ea), y2i = cy + rI * Math.sin(ea);
      const x1i = cx + rI * Math.cos(sa), y1i = cy + rI * Math.sin(sa);
      const large = (ea - sa) > Math.PI ? 1 : 0;
      return `M ${x1o.toFixed(2)} ${y1o.toFixed(2)} A ${rO} ${rO} 0 ${large} 1 ${x2o.toFixed(2)} ${y2o.toFixed(2)} L ${x2i.toFixed(2)} ${y2i.toFixed(2)} A ${rI} ${rI} 0 ${large} 0 ${x1i.toFixed(2)} ${y1i.toFixed(2)} Z`;
    };
    sectorGeometry.current = WHEEL_ITEMS.map((it, i) => {
      const start = -Math.PI / 2 + i * angleStep + gapRad;
      const end = -Math.PI / 2 + (i + 1) * angleStep - gapRad;
      const mid = (start + end) / 2;
      const labelR = rInner + (rOuter - rInner) * 0.74;
      const iconR  = rInner + (rOuter - rInner) * 0.32;
      return {
        path: arcPath(rOuter, rInner, start, end),
        lx: cx + labelR * Math.cos(mid),
        ly: cy + labelR * Math.sin(mid),
        ix: cx + iconR * Math.cos(mid),
        iy: cy + iconR * Math.sin(mid),
        cosM: Math.cos(mid),
        sinM: Math.sin(mid),
        item: it,
      };
    });
  }

  // Compute hot sector from a global (window) pointer position
  const sectorAtPoint = (clientX, clientY) => {
    const node = wheelRef.current;
    if (!node) return -1;
    const rect = node.getBoundingClientRect();
    const ccx = rect.left + rect.width / 2;
    const ccy = rect.top + rect.height / 2;
    const dx = clientX - ccx;
    const dy = clientY - ccy;
    const dist = Math.sqrt(dx*dx + dy*dy);
    const scale = rect.width / 300;
    const innerPx = (rInner + 4) * scale;
    const outerPx = (rOuter + 14) * scale;
    if (dist < innerPx) return -1;
    if (dist > outerPx) return -1;
    let theta = Math.atan2(dy, dx);
    let normalized = theta - (-Math.PI / 2);
    while (normalized < 0) normalized += Math.PI * 2;
    while (normalized >= Math.PI * 2) normalized -= Math.PI * 2;
    return Math.floor(normalized / angleStep);
  };

  const fire = (i) => {
    if (closing) return;
    if (i < 0 || i >= N) { closeWheel(); return; }
    const it = WHEEL_ITEMS[i];
    haptic("medium");
    onPick(it.id);
  };

  const closeWheel = () => {
    if (closing) return;
    haptic("soft");
    setClosing(true);
    setTimeout(() => onClose(), 180);
  };

  // Global pointer tracking — runs while wheel is open
  useEffect(() => {
    let initialX = initialPointer?.clientX ?? null;
    let initialY = initialPointer?.clientY ?? null;
    let rafId = null;
    let pendingX = 0, pendingY = 0;
    let lastIdx = -1;

    const onMove = (e) => {
      if (initialX !== null && initialY !== null) {
        const dx = e.clientX - initialX, dy = e.clientY - initialY;
        if (Math.sqrt(dx*dx + dy*dy) > 8) movedRef.current = true;
      }
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const idx = sectorAtPoint(pendingX, pendingY);
        if (idx === lastIdx) return;          // skip setState if unchanged
        lastIdx = idx;
        if (idx >= 0) haptic("tick");
        setHot(idx);
      });
    };

    const onUp = (e) => {
      const idx = sectorAtPoint(e.clientX, e.clientY);
      if (idx >= 0) {
        fire(idx);
      } else {
        closeWheel();
      }
    };

    document.addEventListener("pointermove", onMove, { passive:true });
    document.addEventListener("pointerup", onUp);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const eyeOffset = (() => {
    if (hot < 0) return { dx:0, dy:0 };
    const g = sectorGeometry.current[hot];
    return { dx: g.cosM * 1.6, dy: g.sinM * 1.6 };
  })();

  const hotItem = hot >= 0 ? WHEEL_ITEMS[hot] : null;
  const faceColor = hotItem ? hotItem.c : "#fafafa";
  const blushColor = hotItem ? hotItem.c : "var(--accent)";

  return (
    <div onClick={closeWheel} style={{
      position:"absolute", inset:0, zIndex:50,
      background:"radial-gradient(circle at 50% 65%, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.92) 100%)",
      backdropFilter:"blur(8px)",
      animation: closing ? "fadeIn 180ms ease reverse forwards" : "fadeIn 200ms ease",
      display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"flex-end",
      paddingBottom:96, overflow:"hidden",
      touchAction:"none",
    }}>
      {hotItem && !closing && (
        <div style={{ position:"absolute", top:64, left:0, right:0, textAlign:"center", pointerEvents:"none", padding:"0 30px" }}>
          <div style={{ fontSize:22, fontWeight:800, color:hotItem.c, fontFamily:C.font, letterSpacing:"-0.025em" }}>{hotItem.l}</div>
          <div style={{ fontSize:11.5, color:C.mutedHi, fontFamily:C.font, marginTop:4, fontWeight:500 }}>{hotItem.sub}</div>
        </div>
      )}

      <div ref={wheelRef} onClick={(e)=>e.stopPropagation()} style={{
        width:340, height:340, position:"relative",
        animation: closing ? "wheelOut 200ms var(--ease-out-expo) forwards" : "wheelIn 520ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        willChange: "transform, opacity",
      }}>
        <svg width="340" height="340" viewBox="0 0 300 300" style={{ overflow:"visible" }}>
          <defs>
            <radialGradient id="rwHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={hotItem ? hotItem.c : "var(--accent)"} stopOpacity="0.28"/>
              <stop offset="100%" stopColor={hotItem ? hotItem.c : "var(--accent)"} stopOpacity="0"/>
            </radialGradient>
            <radialGradient id="rwCenter" cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor={hotItem ? hotItem.c+"44" : "#1a1a22"}/>
              <stop offset="100%" stopColor="#0a0a0e"/>
            </radialGradient>
          </defs>
          <circle cx={cx} cy={cy} r={rOuter+22} fill="url(#rwHalo)"/>
          <circle cx={cx} cy={cy} r={rOuter+1} fill="none" stroke="#22222a" strokeWidth="1"/>

          {sectorGeometry.current.map((g, i) => {
            const it = g.item;
            const isHot = hot === i;
            // Transform via SVG attribute (cheaper than CSS transform on group)
            const popDx = isHot ? g.cosM * 7 : 0;
            const popDy = isHot ? g.sinM * 7 : 0;
            return (
              <g key={it.id}
                 transform={isHot ? `translate(${popDx.toFixed(1)} ${popDy.toFixed(1)}) scale(1.05) translate(${(-cx*0.05).toFixed(1)} ${(-cy*0.05).toFixed(1)})` : undefined}
                 style={{
                   // Spring transition on the GROUP transform only (single GPU-accelerated property).
                   // No transition on the inner path/text fills — those snap immediately so React
                   // re-render stays cheap. This is what makes it bubbly without lag.
                   transition: "transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                 }}
              >
                <path d={g.path}
                  fill={it.c}
                  fillOpacity={isHot ? 0.42 : 0.18}
                  stroke={it.c}
                  strokeWidth="0.6"
                  strokeOpacity={isHot ? 1 : 0.55}
                />
                <g transform={`translate(${g.ix.toFixed(1)} ${g.iy.toFixed(1)})`}>
                  <g transform={`translate(-12 -12)${isHot ? " scale(1.15) translate(1.5 1.5)" : ""}`} style={{ transition:"transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)" }}>
                    <Ic n={it.ic} s={24} col={it.c} sw={isHot ? 2 : 1.7} filled={isHot}/>
                  </g>
                </g>
                <text x={g.lx.toFixed(1)} y={g.ly.toFixed(1)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily={C.font}
                  fontSize="9.5"
                  fontWeight="700"
                  letterSpacing="-0.025em"
                  fill={it.c}
                >{it.l}</text>
              </g>
            );
          })}

          {/* Center hub — face */}
          <g style={{ cursor:"pointer" }} onClick={(e)=>{ e.stopPropagation(); closeWheel(); }}>
            <circle cx={cx} cy={cy} r={rInner-2} fill="none" stroke={hotItem ? hotItem.c : "var(--accent)"} strokeWidth={hotItem ? 1.2 : 0.6} opacity={hotItem ? 0.85 : 0.5}/>
            <circle cx={cx} cy={cy} r={rInner-6} fill="url(#rwCenter)" stroke={hotItem ? hotItem.c+"66" : "#22222a"} strokeWidth="0.8"/>
            <g transform={`translate(${cx} ${cy})`}>
              <circle cx="-7" cy="-2" r="2.4" fill={faceColor}/>
              <circle cx="7"  cy="-2" r="2.4" fill={faceColor}/>
              <circle cx={-7 + eyeOffset.dx} cy={-2 + eyeOffset.dy} r="1.2" fill="#070709"/>
              <circle cx={ 7 + eyeOffset.dx} cy={-2 + eyeOffset.dy} r="1.2" fill="#070709"/>
              <path d={hot >= 0 ? "M-4 5 Q0 9 4 5" : "M-4 6 Q0 8 4 6"} stroke={faceColor} strokeWidth="1.5" fill="none" strokeLinecap="round"/>
              <ellipse cx="-12" cy="3" rx="2.6" ry="1.4" fill={blushColor} opacity={hotItem ? 0.6 : 0.35}/>
              <ellipse cx="12"  cy="3" rx="2.6" ry="1.4" fill={blushColor} opacity={hotItem ? 0.6 : 0.35}/>
            </g>
          </g>
        </svg>
      </div>

      {!hotItem && (
        <div style={{ position:"absolute", bottom:32, left:0, right:0, textAlign:"center", pointerEvents:"none" }}>
          <div style={{ fontSize:10, color:C.mutedHi, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase", fontFamily:C.mono }}>Hold · drag · release</div>
        </div>
      )}
    </div>
  );
}

const TABS = [
  { id:"home",   ic:"home",  l:"Home"    },
  { id:"social", ic:"users", l:"Social"  },
  { id:"more",   ic:"face",  l:"More",    isMore:true },
  { id:"lib",    ic:"lib",   l:"Library" },
  { id:"prof",   ic:"user",  l:"Profile" },
];

// Sub-routes accessed via More — merged routes plus originals retained for back-compat
const MORE_ROUTES = ["calc", "blood", "customize", "protocols", "doselog", "cal", "sites", "symptoms", "interactions", "pk", "nutrition", "history", "safety", "labs", "assistant", "progress"];

export default function App() {
  const [tab,         setTab]         = useState("home");
  // Track tab transition direction so page-enter animation can slide in from
  // the correct side. Positive direction = forward (left→right slide-in from
  // the right edge); negative = back (right→left slide-in from the left edge).
  const [tabDir,      setTabDir]      = useState(0);
  const tabIndex = (id) => {
    const i = TABS.findIndex(t => t.id === id);
    if (i >= 0) return i;
    // More-routes share the "more" slot — treat them as index 2.
    return MORE_ROUTES.includes(id) ? 2 : 0;
  };
  const goTab = (newTab) => {
    if (newTab === tab) return;
    setTabDir(Math.sign(tabIndex(newTab) - tabIndex(tab)));
    setTab(newTab);
  };
  const [showLog,     setShowLog]     = useState(false);
  const [logPrefill,  setLogPrefill]  = useState(null);
  const [showMore,    setShowMore]    = useState(false);
  const [morePointer, setMorePointer] = useState(null);
  const [logCount,    setLogCount]    = useState(0);
  const [streak,      setStreak]      = useState(14);
  const [freezes]                     = useState(2);

  // Core tracking state
  const [doses,           setDoses]           = usePersistentState("doses", []);
  const [customCompounds, setCustomCompounds] = usePersistentState("customCompounds", []);
  const [protocols,       setProtocols]       = usePersistentState("protocols", []);

  const addDose = (d) => { setDoses(prev => [...prev, d]); setLogCount(c => c+1); };
  const removeDose = (id) => setDoses(prev => prev.filter(d => d.id !== id));
  const editDose = (updated) => setDoses(prev => prev.map(d => d.id === updated.id ? updated : d));

  const addCustomCompound = (c) => setCustomCompounds(prev => [...prev, c]);

  const addProtocol = (p) => setProtocols(prev => [...prev, p]);
  const removeProtocol = (id) => setProtocols(prev => prev.filter(p => p.id !== id));
  const renameProtocol = (id, name) => setProtocols(prev => prev.map(p => p.id === id ? { ...p, name } : p));
  const updateProtocol = (id, updater) => setProtocols(prev => prev.map(p => p.id === id ? updater(p) : p));
  const duplicateProtocol = (id) => setProtocols(prev => {
    const src = prev.find(p => p.id === id);
    if (!src) return prev;
    const copy = {
      ...src,
      id: `s${Date.now()}`,
      name: `${src.name} (copy)`,
      startDate: new Date().toISOString(),
      // Deep-copy items so editing the copy doesn't mutate the original
      items: src.items.map(it => ({ ...it })),
    };
    return [...prev, copy];
  });
  const reorderProtocol = (id, dir) => setProtocols(prev => {
    const i = prev.findIndex(p => p.id === id);
    if (i < 0) return prev;
    const j = i + dir;
    if (j < 0 || j >= prev.length) return prev;
    const out = [...prev];
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  });

  // Site tracker state
  const [siteLogs,    setSiteLogs]    = useState(SAMPLE_SITE_LOGS);
  const [restPeriods, setRestPeriods] = useState({}); // { siteId: days }
  const addSiteLog = (log) => setSiteLogs(prev => [log, ...prev]);

  // Symptom tracking state
  const [symptomEntries,  setSymptomEntries]  = usePersistentState("symptoms", SAMPLE_SYMPTOMS);
  const [customSymptoms,  setCustomSymptoms]  = useState([]);
  const addSymptomEntry   = (e) => setSymptomEntries(prev => [...prev, e]);
  const addCustomSymptom  = (s) => setCustomSymptoms(prev => [...prev, s]);

  // Nutrition tracking state
  const [nutritionLogs,   setNutritionLogs]   = usePersistentState("nutritionLogs", SAMPLE_NUTRITION_LOGS);
  const [nutritionGoals,  setNutritionGoals]  = usePersistentState("nutritionGoals", null);
  const [waterCups,       setWaterCups]       = usePersistentState("waterCups", 3);
  const [foodFavorites,   setFoodFavorites]   = usePersistentState("foodFavorites", new Set());
  const addNutritionLog   = (l) => setNutritionLogs(prev => [...prev, l]);
  const removeNutritionLog = (id) => setNutritionLogs(prev => prev.filter(l => l.id !== id));
  const addWater          = (delta) => setWaterCups(prev => Math.max(0, prev + delta));
  const toggleFoodFavorite = (id) => setFoodFavorites(s => {
    const out = new Set(s);
    out.has(id) ? out.delete(id) : out.add(id);
    return out;
  });

  // Lab data (placeholder — real bloodwork screen has its own)
  const labs = {};

  // Social state
  const [posts,       setPosts]       = useState(SAMPLE_POSTS);
  const [creators]                    = useState(SAMPLE_CREATORS);
  const [likedPosts,  setLikedPosts]  = useState(new Set());
  const [openedCreator, setOpenedCreator] = useState(null);
  const [friends,     setFriends]     = useState(new Set(["c1", "c3"])); // start with 2 friends to populate Messages
  const [threads,     setThreads]     = useState({
    c1: [
      { fromSelf:false, body:"Welcome — let me know if you want to talk through the longevity stack.", time:"2d" },
    ],
    c3: [
      { fromSelf:false, body:"Saw your post on Achilles rehab. Curious how you're sequencing the eccentrics.", time:"4d" },
    ],
  });
  const [comments,    setComments]    = useState({});

  const addPost   = (p) => setPosts(prev => [p, ...prev]);
  const toggleLike = (id) => setLikedPosts(s => {
    const out = new Set(s);
    out.has(id) ? out.delete(id) : out.add(id);
    return out;
  });
  const toggleFriend = (id) => setFriends(s => {
    const out = new Set(s);
    out.has(id) ? out.delete(id) : out.add(id);
    return out;
  });
  const addMessage = (creatorId, text) => {
    setThreads(prev => ({
      ...prev,
      [creatorId]: [...(prev[creatorId] || []), { fromSelf:true, body:text, time:"now" }],
    }));
  };
  const addComment = (postId, text) => {
    setComments(prev => ({
      ...prev,
      [postId]: [...(prev[postId] || []), { body:text, time:"now" }],
    }));
  };

  // Onboarding
  const [onboarded,   setOnboarded]   = usePersistentState("onboarded", false);
  const [userName,    setUserName]    = usePersistentState("userName", "");

  // Customization state
  const [accent,      setAccent]      = usePersistentState("accent", "emerald");
  const [sectionsRaw, setSections]    = usePersistentState("homeSections_v2", HOME_SECTIONS_DEFAULT);
  // Defensive: if a previous version's saved sections (old shape) leaked through
  // localStorage, fall back to defaults. We key by id matching one of our known ids.
  const validIds = new Set(HOME_SECTIONS_DEFAULT.map(s => s.id));
  const sections = (Array.isArray(sectionsRaw) && sectionsRaw.length > 0 && sectionsRaw.every(s => s && validIds.has(s.id)))
    ? sectionsRaw
    : HOME_SECTIONS_DEFAULT;
  const [unitSystem,  setUnitSystem]  = usePersistentState("unitSystem", "imperial"); // "imperial" (lb) | "metric" (kg)

  // Tutorial coachmark — shows once until user logs first dose
  const [showCoach,   setShowCoach]   = useState(false);

  const moreActive = MORE_ROUTES.includes(tab);

  const a = ACCENTS[accent];
  // Theme is now fixed to dark — light/midnight options were removed per spec.
  const t = THEMES.dark;
  const isLight = false;

  // Theme is fixed to dark — light overrides removed.
  const lightOverrides = "";

  // Persisted demographics — used to recompute nutrition goals when needed.
  // null means not yet collected (e.g. user skipped onboarding or data was never gathered).
  const [demographics, setDemographics] = usePersistentState("demographics", null);

  // Onboarding completion
  const completeOnboarding = (data) => {
    setUserName(data.name || "");
    if (data.nutritionGoals) {
      setNutritionGoals(data.nutritionGoals);
    }
    if (data.demographics) {
      setDemographics(data.demographics);
    }
    // If user selected current compounds during onboarding, seed Stack 1 with them.
    if (data.compounds && data.compounds.length > 0) {
      const items = data.compounds.map(name => {
        const cmp = LIBRARY.find(c => c.name === name);
        return {
          compound: name,
          dose: cmp?.unit === "mcg" ? "250mcg" : cmp?.unit === "mg" ? "10mg" : cmp?.unit === "IU" ? "2IU" : "100mg",
          freq: "Daily",
        };
      });
      setProtocols([{ id: `s${Date.now()}`, name: "Stack 1", items, weeks: null, startDate: new Date().toISOString() }]);
    }
    setOnboarded(true);
    setShowCoach(true);
    setTimeout(()=>setShowCoach(false), 6500);
  };

  return (
    <>
      <style>{`
        :root {
          --accent: ${a.base};
          --accent-hi: ${a.hi};
          --accent-glow: ${a.glow};
          --accent-dim: ${a.dim};
          --accent-line: ${a.line};
          --ease-out-quint: cubic-bezier(0.22, 1, 0.36, 1);
          --ease-out-expo:  cubic-bezier(0.16, 1, 0.3, 1);
          --ease-spring:    cubic-bezier(0.34, 1.56, 0.64, 1);
          --ease-soft:      cubic-bezier(0.4, 0, 0.2, 1);
        }
        @import url('https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700;800;900&family=Geist+Mono:wght@400;500;600;700&display=swap');
        * { margin:0; padding:0; box-sizing:border-box; -webkit-tap-highlight-color:transparent; -webkit-font-smoothing:antialiased; }
        body { background:#040405; min-height:100vh; margin:0; font-family:${C.font}; }
        select option { background:#111; color:#d4d4d4; }
        ::-webkit-scrollbar { width:0; }
        /* Universal tactile press feedback — every button gets a subtle scale-down on tap.
           Apply to native buttons + any element with role="button" or class .dosr-tap.
           overridable via inline transform. */
        button, [role="button"], .dosr-tap {
          transition: transform 120ms cubic-bezier(0.34, 1.56, 0.64, 1), filter 120ms ease;
          transform-origin: center;
        }
        button:active, [role="button"]:active, .dosr-tap:active {
          transform: scale(0.94);
          filter: brightness(1.08);
        }
        /* But preserve translateX-based bottom nav indicator and any explicit transforms */
        button[data-no-press]:active, [role="button"][data-no-press]:active {
          transform: none;
        }
        input[type=time]::-webkit-calendar-picker-indicator { filter:invert(0.3); cursor:pointer; }
        input::placeholder, textarea::placeholder { color:#3a3a3a; }
        input, select, textarea { transition:border-color 200ms var(--ease-soft), box-shadow 240ms var(--ease-soft); }
        input:focus, select:focus, textarea:focus { border-color:var(--accent) !important; box-shadow:0 0 0 3px var(--accent-dim); }
        @keyframes pulseDot {
          0%,100% { opacity:1; transform:scale(1); }
          50%     { opacity:0.55; transform:scale(1.18); }
        }
        @keyframes successPop {
          0%   { transform:scale(0.3) rotate(-12deg); opacity:0; }
          60%  { transform:scale(1.12) rotate(4deg);  opacity:1; }
          100% { transform:scale(1)    rotate(0);     opacity:1; }
        }
        @keyframes slideUp {
          from { opacity:0; transform:translate3d(0, 24px, 0); }
          to   { opacity:1; transform:translate3d(0, 0, 0); }
        }
        @keyframes slideDown {
          from { opacity:1; transform:translate3d(0, 0, 0); }
          to   { opacity:0; transform:translate3d(0, 24px, 0); }
        }
        @keyframes fadeIn {
          from { opacity:0; }
          to   { opacity:1; }
        }
        @keyframes confetti {
          0%   { opacity:0; transform:translate(-50%,-50%) rotate(0deg); }
          15%  { opacity:1; }
          100% {
            opacity:0;
            transform: translate(
              calc(-50% + cos(var(--angle)) * 80px),
              calc(-50% + sin(var(--angle)) * 80px)
            ) rotate(540deg);
          }
        }
        @keyframes glow {
          0%,100% { box-shadow:0 0 20px var(--accent-glow); }
          50%     { box-shadow:0 0 32px var(--accent-glow); }
        }
        @keyframes coachPulse {
          0%,100% { box-shadow:0 0 0 0   var(--accent-glow), 0 0 24px var(--accent-glow); }
          50%     { box-shadow:0 0 0 8px transparent,         0 0 32px var(--accent-glow); }
        }
        @keyframes coachFade {
          from { opacity:0; transform:translateY(-6px); }
          to   { opacity:1; transform:translateY(0); }
        }
        @keyframes pageEnter {
          from { opacity:0; transform:translate3d(0, 8px, 0); }
          to   { opacity:1; transform:translate3d(0, 0, 0); }
        }
        @keyframes likePop {
          0%   { transform:scale(1); }
          40%  { transform:scale(1.25); }
          100% { transform:scale(1); }
        }
        @keyframes shimmer {
          0%   { background-position:-200% 0; }
          100% { background-position:200% 0; }
        }
        @keyframes mascotFloat {
          0%, 100% { transform: translateY(0px); }
          50%      { transform: translateY(-3px); }
        }
        @keyframes pageSlideIn {
          0%   { opacity: 0; transform: translate3d(18px, 0, 0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        @keyframes pageSlideOut {
          from { opacity: 1; transform: translate3d(0, 0, 0); }
          to   { opacity: 0; transform: translate3d(-14px, 0, 0); }
        }
        @keyframes pageSlideInBack {
          0%   { opacity: 0; transform: translate3d(-18px, 0, 0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        @keyframes pageSlideInFade {
          0%   { opacity: 0; transform: translate3d(0, 4px, 0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        @keyframes tapBounce {
          0%   { transform: scale(1); }
          40%  { transform: scale(0.92); }
          100% { transform: scale(1); }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes successCheckmark {
          0%   { transform: scale(0) rotate(-45deg); opacity: 0; }
          50%  { transform: scale(1.15) rotate(0deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes successText {
          from { opacity: 0; transform: translate3d(0, 6px, 0); }
          to   { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        @keyframes adoptCard {
          0%   { transform: translate3d(0, 8px, 0) scale(0.96); opacity: 0; }
          60%  { transform: translate3d(0, -2px, 0) scale(1.02); opacity: 1; }
          100% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
        }
        @keyframes wheelIn {
          0%   { opacity: 0; transform: translate3d(0, 32px, 0) scale(0.4) rotate(-16deg); }
          55%  { opacity: 1; transform: translate3d(0, -4px, 0) scale(1.1) rotate(3deg); }
          78%  { opacity: 1; transform: translate3d(0, 1px, 0) scale(0.97) rotate(-1deg); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1) rotate(0deg); }
        }
        @keyframes wheelOut {
          from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
          to   { opacity: 0; transform: translate3d(0, 16px, 0) scale(0.7); }
        }
        @keyframes sectorIn {
          0%   { opacity: 0; transform: scale(0.5) rotate(12deg); transform-origin: 150px 150px; }
          65%  { opacity: 1; transform: scale(1.08) rotate(-2deg); transform-origin: 150px 150px; }
          100% { opacity: 1; transform: scale(1) rotate(0deg); transform-origin: 150px 150px; }
        }
        @keyframes sectorFire {
          0%   { transform: scale(1); transform-origin: 150px 150px; }
          35%  { transform: scale(1.2); transform-origin: 150px 150px; }
          100% { transform: scale(1); transform-origin: 150px 150px; }
        }
        @keyframes centerPulse {
          0%, 100% { opacity: 0.4; transform: scale(1); }
          50%      { opacity: 0.7; transform: scale(1.08); }
        }
        @keyframes particleFly {
          0%   { transform: translate(0, 0) scale(1); opacity: 1; }
          100% { transform: translate(var(--px), var(--py)) scale(0); opacity: 0; }
        }
        @keyframes thinkingDot {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
          30%           { transform: translateY(-3px); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            animation-duration:0.01ms !important;
            animation-iteration-count:1 !important;
            transition-duration:0.01ms !important;
          }
        }
        ${lightOverrides}
      `}</style>

      <div style={{ minHeight:"100vh", width:"100%", background:`radial-gradient(ellipse 70% 40% at 50% 0%, ${a.dim} 0%, #040405 65%)`, display:"flex", alignItems:"center", justifyContent:"center", transition:"background 0.4s ease" }}>

        {/* Full-screen — fills the viewport on all devices, no phone outline */}
        <div style={{
          width:"100%", height:"100vh", maxWidth:480, position:"relative", flexShrink:0, overflow:"hidden",
          background:C.bg,
        }}>

          {/* Onboarding takes over the whole screen */}
          {!onboarded && (
            <OnboardingFlow
              onComplete={completeOnboarding}
              onSkip={()=>{ setOnboarded(true); }}
            />
          )}

          {/* Main content */}
          {onboarded && (
            <>
              <div key={tab} style={{
                position:"absolute", top:0, left:0, right:0, bottom:82,
                overflowY:"auto", overflowX:"hidden",
                animation: tabDir > 0
                  ? "pageSlideIn 280ms cubic-bezier(0.22, 1, 0.36, 1)"
                  : tabDir < 0
                    ? "pageSlideInBack 280ms cubic-bezier(0.22, 1, 0.36, 1)"
                    : "pageSlideInFade 240ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}>
                {MORE_ROUTES.includes(tab) && (
                  <div style={{ padding:"8px 18px 0" }}>
                    <button onClick={()=>goTab("home")} style={{
                      background:"none", border:"none", color:C.mutedHi, cursor:"pointer",
                      padding:"4px 0", display:"inline-flex", alignItems:"center", gap:4,
                      fontSize:12, fontWeight:600, fontFamily:C.font, letterSpacing:"-0.01em",
                    }}>
                      <Ic n="chevL" s={14} col={C.mutedHi}/>
                      Back
                    </button>
                  </div>
                )}
                <div style={{ padding:"14px 18px 24px" }}>
                  {tab==="home"      && <Home onLog={(prefill)=>{ setLogPrefill(prefill || null); setShowLog(true); setShowCoach(false); }} streak={streak+logCount} userName={userName} protocols={protocols} renameProtocol={renameProtocol} addProtocol={addProtocol} removeProtocol={removeProtocol} updateProtocol={updateProtocol} duplicateProtocol={duplicateProtocol} reorderProtocol={reorderProtocol} customCompounds={customCompounds} doses={doses} sections={sections}/>}
                  {tab==="social"    && <SocialScreen
                    creators={creators} posts={posts} addPost={addPost}
                    toggleLike={toggleLike} likedPosts={likedPosts}
                    addProtocol={addProtocol} openCreator={(id)=>setOpenedCreator(id)}
                    comments={comments} addComment={addComment}
                    friends={friends} toggleFriend={toggleFriend}
                    threads={threads} addMessage={addMessage}
                    userProtocols={protocols}
                  />}
                  {tab==="cal"       && <CalScreen/>}
                  {tab==="calc"      && <CalcScreen/>}
                  {tab==="blood"     && <BloodworkScreen/>}
                  {tab==="sites"     && <SiteTrackerScreen siteLogs={siteLogs} addSiteLog={addSiteLog} restPeriods={restPeriods} setRestPeriods={setRestPeriods}/>}
                  {tab==="symptoms"  && <SymptomsScreen entries={symptomEntries} addEntry={addSymptomEntry} customSymptoms={customSymptoms} addCustomSymptom={addCustomSymptom} doses={doses}/>}
                  {tab==="interactions" && <InteractionsScreen protocols={protocols} labs={labs}/>}
                  {tab==="pk"        && <PharmacokineticsScreen doses={doses} protocols={protocols}/>}
                  {tab==="nutrition" && <NutritionScreen logs={nutritionLogs} addLog={addNutritionLog} removeLog={removeNutritionLog} goals={nutritionGoals} setGoals={setNutritionGoals} water={waterCups} addWater={addWater} favorites={foodFavorites} toggleFavorite={toggleFoodFavorite} demographics={demographics} setDemographics={setDemographics}/>}
                  {tab==="history"   && <HistoryScreen doses={doses} removeDose={removeDose} editDose={editDose} addDose={addDose}/>}
                  {tab==="safety"    && <SafetyScreen entries={symptomEntries} addEntry={addSymptomEntry} customSymptoms={customSymptoms} addCustomSymptom={addCustomSymptom} doses={doses} protocols={protocols} labs={labs}/>}
                  {tab==="labs"      && <LabsScreen doses={doses} protocols={protocols}/>}
                  {tab==="assistant" && <AssistantScreen userName={userName} protocols={protocols} nutritionGoals={nutritionGoals}/>}
                  {tab==="progress"  && <ProgressScreen userName={userName} unitSystem={unitSystem}/>}
                  {tab==="lib"       && <LibScreen customCompounds={customCompounds} addCustomCompound={addCustomCompound} protocols={protocols} addProtocol={addProtocol} updateProtocol={updateProtocol} doses={doses} symptomEntries={symptomEntries} customSymptoms={customSymptoms}/>}
                  {tab==="protocols" && <ProtocolsScreen protocols={protocols} addProtocol={addProtocol} removeProtocol={removeProtocol} duplicateProtocol={duplicateProtocol} reorderProtocol={reorderProtocol} updateProtocol={updateProtocol} customCompounds={customCompounds}/>}
                  {tab==="doselog"   && <DoseLogScreen doses={doses} removeDose={removeDose} editDose={editDose} addDose={addDose}/>}
                  {tab==="prof"      && <ProfileScreen logCount={logCount} streak={streak+logCount} userName={userName}/>}
                  {tab==="customize" && <CustomizeScreen
                    accent={accent}   setAccent={setAccent}
                    sections={sections} setSections={setSections}
                    unitSystem={unitSystem} setUnitSystem={setUnitSystem}
                  />}
                </div>
                {/* Floating "Log a dose" button — bottom-right so it doesn't sit on top of the
                    centered More-tab button in the nav. Standard mobile FAB placement. */}
                {tab === "home" && !showMore && !showLog && (
                  <button
                    onClick={()=>{ haptic("light"); setShowLog(true); }}
                    style={{
                      position:"absolute",
                      right: 16, bottom: 96, zIndex: 25,
                      background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                      color:"#000", border:"none",
                      borderRadius:999, padding:"13px 18px",
                      cursor:"pointer",
                      display:"flex", alignItems:"center", gap:7,
                      fontSize:13, fontWeight:800, fontFamily:C.font, letterSpacing:"-0.01em",
                      boxShadow:"0 8px 24px rgba(0,0,0,0.45), 0 0 16px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.18)",
                      animation:"fadeIn 280ms var(--ease-out-expo)",
                    }}
                  >
                    <Ic n="plus" s={16} col="#000" sw={2.6}/>
                    Log dose
                  </button>
                )}
                {showLog  && <LogModal onClose={()=>{ setShowLog(false); setLogPrefill(null); }} onSave={(dose)=>addDose(dose)} customCompounds={customCompounds} prefill={logPrefill}/>}
                {showMore && <RadialMoreMenu
                  initialPointer={morePointer}
                  onClose={()=>{ setShowMore(false); setMorePointer(null); }}
                  onPick={(id)=>{
                    goTab(id);
                    setShowMore(false);
                    setMorePointer(null);
                  }}
                />}
                {openedCreator && <CreatorSheet creatorId={openedCreator} creators={creators} onClose={()=>setOpenedCreator(null)} addProtocol={addProtocol}/>}
              </div>

              {/* Tutorial coachmark on first log */}
              {showCoach && tab==="home" && !showLog && (
                <div style={{
                  position:"absolute", bottom:140, left:24, right:24, zIndex:30,
                  background:`linear-gradient(135deg, var(--accent), var(--accent-hi))`,
                  color:"#000",
                  padding:"12px 14px",
                  borderRadius:13,
                  boxShadow:"0 0 20px var(--accent-glow), 0 8px 30px rgba(0,0,0,0.5)",
                  display:"flex", alignItems:"center", gap:10,
                  animation:"coachFade 0.4s ease",
                  fontFamily:C.font,
                }}>
                  <div style={{ width:32, height:32, borderRadius:9, background:"rgba(0,0,0,0.15)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, animation:"coachPulse 1.8s ease-in-out infinite" }}>
                    <Ic n="spark" s={16} col="#000" sw={2}/>
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:12.5, fontWeight:800, letterSpacing:"-0.01em" }}>Try logging your first dose</div>
                    <div style={{ fontSize:10.5, fontWeight:600, opacity:0.75, marginTop:1 }}>Tap the green button below to get started</div>
                  </div>
                  <button onClick={()=>setShowCoach(false)} style={{ background:"rgba(0,0,0,0.15)", border:"none", borderRadius:7, width:24, height:24, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer" }}>
                    <Ic n="x" s={12} col="#000" sw={2.5}/>
                  </button>
                  {/* Pointer arrow */}
                  <div style={{ position:"absolute", bottom:-6, left:"50%", transform:"translateX(-50%) rotate(45deg)", width:12, height:12, background:`linear-gradient(135deg, var(--accent), var(--accent-hi))` }}/>
                </div>
              )}

              {/* Bottom nav */}
              <div style={{ position:"absolute", bottom:0, left:0, right:0, height:82, background:`linear-gradient(180deg, rgba(14,14,17,0.85), ${C.surface})`, borderTop:`1px solid ${C.border}`, display:"flex", alignItems:"flex-start", paddingTop:10, zIndex:10, backdropFilter:"blur(12px)" }}>
                <div style={{
                  position:"absolute",
                  top:0,
                  left: `calc(${TABS.findIndex(tEntry => tEntry.isMore ? moreActive : tEntry.id===tab)} * 20% + 10% - 10px)`,
                  width:20,
                  height:2.5,
                  background:`linear-gradient(90deg, transparent, var(--accent), transparent)`,
                  transition:"left 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)",
                  boxShadow:`0 0 8px var(--accent-glow)`,
                  opacity: (tab && (TABS.some(tEntry=>tEntry.id===tab) || moreActive)) ? 1 : 0,
                }}/>
                {TABS.map(tEntry => {
                  const active = tEntry.isMore ? moreActive : tab === tEntry.id;
                  if (tEntry.isMore) {
                    return (
                      <button
                        key={tEntry.id}
                        onPointerDown={(e)=>{
                          setMorePointer({ clientX: e.clientX, clientY: e.clientY });
                          setShowMore(true);
                          haptic("light");
                        }}
                        style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:5, background:"none", border:"none", cursor:"pointer", padding:"4px 0", transition:"transform 0.15s", touchAction:"none" }}
                      >
                        <div style={{ position:"relative", display:"flex", alignItems:"center", justifyContent:"center", transform: active?"scale(1.05)":"scale(1)", transition:"transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)" }}>
                          {active && <div style={{ position:"absolute", inset:-4, background:"var(--accent-glow)", borderRadius:"50%", filter:"blur(8px)", opacity:0.5 }}/>}
                          <Ic n={tEntry.ic} s={22} col={active?a.base:C.muted} sw={active?2:1.7} filled={active}/>
                        </div>
                        <span style={{ fontSize:9, fontWeight:active?800:600, color:active?a.base:C.muted, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font, transition:"all 0.2s" }}>{tEntry.l}</span>
                      </button>
                    );
                  }
                  return (
                    <button key={tEntry.id} onClick={()=>goTab(tEntry.id)} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:5, background:"none", border:"none", cursor:"pointer", padding:"4px 0", transition:"transform 0.15s" }}>
                      <div style={{ position:"relative", display:"flex", alignItems:"center", justifyContent:"center", transform: active?"scale(1.05)":"scale(1)", transition:"transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)" }}>
                        {active && <div style={{ position:"absolute", inset:-4, background:"var(--accent-glow)", borderRadius:"50%", filter:"blur(8px)", opacity:0.5 }}/>}
                        <Ic n={tEntry.ic} s={22} col={active?a.base:C.muted} sw={active?2:1.7} filled={active}/>
                      </div>
                      <span style={{ fontSize:9, fontWeight:active?800:600, color:active?a.base:C.muted, letterSpacing:"0.06em", textTransform:"uppercase", fontFamily:C.font, transition:"all 0.2s" }}>{tEntry.l}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

        </div>
      </div>
    </>
  );
}