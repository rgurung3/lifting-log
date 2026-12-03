(() => {
'use strict';

/* ───────────────────────── constants & helpers ───────────────────────── */
const LB = 2.20462262;
const KEY = 'liftlog.v1';
const DAY_MS = 864e5;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));

/* ───────────────────────── default program (from your table) ─────────────────────────
   wHyp = your logged 3×10 weight, wStr = adjusted 5×5 weight (kg, per-hand where noted).
   Only strength:true lifts go heavy in 5×5 mode; everything else stays 3×10–12 range.   */
const E = o => {
  const e = Object.assign({ sets: 3, kind: 'accessory', load: 'total', perSide: false, strength: false, inc: 2.5, isNew: false, note: '', min: 10, max: 12, secs: false }, o);
  if (e.wStr == null) e.wStr = e.wHyp;
  return e;
};

function defaults() {
  return {
    v: 1, unit: 'kg', mode: 'hyp', day: 'legs', rest: true, autoRest: false, askKey: '', qlist: [],
    days: [
      { id: 'legs', name: 'Legs & Core', exercises: [
        E({ id: 'squat', name: 'Squat', kind: 'compound', perSide: true, strength: true, wHyp: 25, wStr: 35, inc: 2.5 }),
        E({ id: 'hipthrust', name: 'Hip Thrust', kind: 'compound', perSide: true, strength: true, wHyp: 40, wStr: 50, inc: 5 }),
        E({ id: 'bss', name: 'Bulgarian Split Squat', kind: 'compound', load: 'hand', strength: true, wHyp: 7.5, wStr: 10, inc: 2.5, min: 8, max: 10, note: 'reps per leg' }),
        E({ id: 'rdl', name: 'Romanian Deadlift', kind: 'compound', load: 'hand', wHyp: 12.5, inc: 2.5, isNew: true, note: 'hip hinge' }),
        E({ id: 'calf', name: 'Calf Raises', load: 'hand', wHyp: 7.5, min: 10, max: 15 }),
        E({ id: 'legext', name: 'Leg Extensions', wHyp: 37.5 }),
        E({ id: 'hamcurl', name: 'Hamstring Curls', wHyp: 37.5 }),
        E({ id: 'addabd', name: 'Hip Adductor / Abductor', wHyp: 30 }),
        E({ id: 'pallof', name: 'Pallof Press', wHyp: 7.5, note: 'reps per side · weight estimated' }),
        E({ id: 'crunch', name: 'Crunches', load: 'bw', min: 15, max: 20 }),
        E({ id: 'deadbug', name: 'Dead Bugs', load: 'bw', min: 10, max: 12, note: 'reps per side' }),
      ] },
      { id: 'pull', name: 'Pull', exercises: [
        E({ id: 'latpd', name: 'Lat Pulldown', kind: 'compound', strength: true, wHyp: 37.5, wStr: 45, inc: 2.5 }),
        E({ id: 'latrow', name: 'Lat Row (Cable/Machine)', kind: 'compound', strength: true, wHyp: 37.5, wStr: 45, inc: 2.5 }),
        E({ id: 'sarow', name: 'Single-Arm DB Row', kind: 'compound', load: 'hand', wHyp: 15, inc: 2.5, isNew: true }),
        E({ id: 'rear', name: 'Rear Delt Fly', wHyp: 20, min: 12, max: 15, isNew: true, note: 'machine (or 5 kg/hand DB)' }),
        E({ id: 'bbcurl', name: 'Barbell Curl', wHyp: 5, min: 8, max: 10, note: 'plates only — plus the bar' }),
        E({ id: 'hammer', name: 'Hammer Curls', load: 'hand', wHyp: 7.5 }),
      ] },
      { id: 'push', name: 'Push', exercises: [
        E({ id: 'dbbench', name: 'Dumbbell Bench Press', kind: 'compound', load: 'hand', strength: true, wHyp: 20, wStr: 22.5, inc: 2.5 }),
        E({ id: 'incline', name: 'Incline Dumbbell Press', kind: 'compound', load: 'hand', strength: true, wHyp: 15, wStr: 20, inc: 2.5, isNew: true, note: 'upper chest' }),
        E({ id: 'shoulder', name: 'Shoulder Press', kind: 'compound', load: 'hand', strength: true, wHyp: 15, wStr: 17.5, inc: 2.5 }),
        E({ id: 'lateral', name: 'Dumbbell Lateral Raises', load: 'hand', wHyp: 5, min: 12, max: 15, isNew: true, note: 'side delts' }),
        E({ id: 'ohtri', name: 'Overhead DB Tricep Extension', wHyp: 12.5 }),
        E({ id: 'pushdown', name: 'Rope Tricep Pushdown', wHyp: 15 }),
        E({ id: 'facepull', name: 'Face Pulls', wHyp: 20, min: 12, max: 15 }),
      ] },
    ],
    sessions: [], drafts: {}, lastCheckin: null, checkins: [], shelf: {}, programId: 'main', programs: {}, catchDone: [],
    name: '', goalDays: 3, exp: null, sleepAvg: null, protein: null, goal: null, onboarded: false, today: null,
  };
}

let state = load();
const ui = { fromSearch: false, search: null, tab: 'train', factOffset: 0, pop: null, editFeel: false, qIndex: 0, qOffset: 0, story: null, quotes: [], chat: null };

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); if (s && Array.isArray(s.days)) return Object.assign(defaults(), s); }
  } catch (e) { /* fall through */ }
  return defaults();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('Could not save — storage full?'); } }

/* ───────────────────────── model helpers ───────────────────────── */
const allEx = () => state.days.flatMap(d => d.exercises);
const findEx = id => allEx().find(e => e.id === id) || (state.shelf || {})[id];
const curDay = () => state.days.find(d => d.id === state.day) || state.days[0];
const emode = ex => (state.mode === 'str' && ex.strength && ex.load !== 'bw') ? 'str' : 'hyp';
const wkey = ex => emode(ex) === 'str' ? 'wStr' : 'wHyp';
const scheme = (ex, m) => m === 'str' ? { sets: 5, min: 5, max: 5 } : { sets: ex.sets, min: ex.min, max: ex.max };
const rangeLabel = (sc, ex) => `${sc.sets} × ${sc.min === sc.max ? sc.max : sc.min + '–' + sc.max}${ex && ex.secs ? ' sec' : ''}`;

/* units — everything is stored in kg; display/entry follows the toggle */
const toDisp = kg => state.unit === 'kg' ? kg : kg * LB;
const fromDisp = v => state.unit === 'kg' ? v : v / LB;
const quant = () => state.unit === 'kg' ? 0.25 : 0.5;
const rnd = (v, s) => Math.round(v / s) * s;
const numStr = v => String(Math.round(v * 100) / 100);
const fmtW = kg => numStr(rnd(toDisp(kg), quant()));
const stepOf = ex => state.unit === 'kg' ? ex.inc : Math.max(2.5, rnd(ex.inc * LB, 2.5));
const stepW = (ex, kg, dir) => fromDisp(Math.max(0, rnd(toDisp(kg), quant()) + dir * stepOf(ex)));
const scaleW = (kg, f) => fromDisp(Math.max(0, rnd(toDisp(kg) * f, state.unit === 'kg' ? 0.5 : 1)));
const wLabel = kg => `${fmtW(kg)} ${state.unit}`;

const draftFor = id => (state.drafts[id] ||= { started: null, ex: {}, extra: [] });
function dex(ex) {
  const dr = draftFor(state.day);
  return (dr.ex[ex.id] ||= { w: ex[wkey(ex)], reps: [], effort: 'good' });
}
const draftLogged = dayId => Object.values((state.drafts[dayId] || { ex: {} }).ex).filter(d => d.reps.some(r => r != null)).length;
const markOf = (d, sc) => !d || !d.reps.some(r => r != null) ? null : (d.mark || (d.reps.every(r => r != null && r >= sc.max) ? 'hit' : 'short'));
const repsLabel = e => e.simple ? (e.reps.length && e.reps.every(r => r >= e.max) ? `✓ all ${e.sets}×${e.max}` : '✗ fell short') : e.reps.join(' / ');

function hist(id, m) {
  return state.sessions
    .filter(s => s.ex.some(e => e.id === id && (!m || e.m === m)))
    .map(s => Object.assign({ date: s.date }, s.ex.find(e => e.id === id && (!m || e.m === m))))
    .sort((a, b) => b.date.localeCompare(a.date));
}
const total = s => s.reps.reduce((a, b) => a + b, 0);
const isTop = (s, sc) => s.reps.length >= sc.sets && s.reps.every(r => r >= sc.max);
const isInRange = (s, sc) => s.reps.length >= sc.sets && s.reps.every(r => r >= sc.min);
const e1rm = (w, r) => w * (1 + r / 30); // Epley

/* ───────────────────────── progression engine ─────────────────────────
   Double progression + the 2-for-2 rule (NSCA / ACSM guidance: when you can beat the
   target by 1–2 reps for two sessions in a row, raise load 2–10%), plus deload on stalls.   */
function evaluate(ex, m) {
  m = m || emode(ex);
  const sc = scheme(ex, m);
  const h = hist(ex.id, m);
  if (!h.length) return { action: 'new', title: 'No data yet', why: 'Log a session and I’ll tell you when to go heavier.' };
  const l = h[0];
  const eff = l.effort || 'good';
  const streak = [];
  for (const s of h) { if (Math.abs(s.w - l.w) < 0.05) streak.push(s); else break; }
  const top = isTop(l, sc), inRange = isInRange(l, sc);
  const prevTop = streak[1] && isTop(streak[1], { sets: streak[1].sets, min: streak[1].min, max: streak[1].max });

  if (ex.load === 'bw') {
    const ok = l.simple ? (eff === 'easy' || (!!prevTop && eff !== 'hard')) : eff !== 'hard';
    if (top && ok) return { action: 'info', title: 'Ready to progress', why: `You hit ${sc.max}${ex.secs ? ' seconds' : ''} on every set. Add more, slow the tempo, or try a harder version (tap the chips on the card).` };
    if (top) return { action: 'hold', title: 'Repeat once', why: 'Nice — you hit your target. Do it once more and if it still feels solid, try a harder version. Felt easy? Mark it Easy to move up sooner.' };
    return { action: 'hold', title: ex.secs ? 'Build time' : 'Add reps', why: `Aim for ${sc.max}${ex.secs ? ' seconds' : ' reps'} on every set.` };
  }
  const enough = l.simple ? (eff === 'easy' || (!!prevTop && eff !== 'hard')) : (eff !== 'hard' || prevTop);
  if (top && enough) {
    const to = stepW(ex, l.w, +1);
    return { action: 'up', toKg: to, title: `Go up to ${wLabel(to)}`,
      why: eff === 'easy' ? `All ${sc.sets} sets hit ${sc.max} and it felt easy — time to add weight.` : prevTop ? `You’ve hit every rep two sessions in a row (2-for-2 rule).` : `All ${sc.sets} sets hit ${sc.max} reps without a grind.` };
  }
  if (top) return { action: 'hold', title: 'Repeat once', why: eff === 'hard' ? 'You got every rep but it felt hard. Repeat this weight; if you hit it again, go up.' : 'Nice — you hit all your reps. Do the same weight once more and if it’s still solid I’ll suggest going up (2-for-2 rule). Felt easy? Mark it Easy to move up sooner.' };
  if (!inRange) {
    if (streak[1] && !isInRange(streak[1], { sets: streak[1].sets, min: streak[1].min, max: streak[1].max })) {
      const to = scaleW(l.w, 0.9);
      return { action: 'down', toKg: to, title: `Drop to ${wLabel(to)}`, why: 'Missed reps at this weight twice in a row. Take ~10% off and build back up.' };
    }
    return { action: 'hold', title: 'Repeat this weight', why: `Missed some reps (target ${sc.min}+ per set). Try the same weight again.` };
  }
  if (streak.length >= 3 && total(streak[0]) <= total(streak[2])) {
    const to = scaleW(l.w, 0.9);
    return { action: 'down', toKg: to, title: `Stalled — deload to ${wLabel(to)}`, why: 'No rep progress for 3 sessions. Deload ~10%, check sleep and food, and rebuild.' };
  }
  const best = Math.min(...l.reps);
  return { action: 'hold', title: 'Add a rep', why: `Beat last time: aim for ${Math.min(best + 1, sc.max)}+ on every set. At ${sc.max} on all sets, add weight.` };
}

/* ───────────────────────── exercise variations (swap / library) ─────────────────────────
   `rel` = typical logged weight relative to the group's reference lift, used only to ESTIMATE a start weight
   when you swap (e.g. 20 kg dumbbells per hand ≈ 50 kg on a barbell). `start` = fallback start weight in kg.
   Everything is an estimate: start light and adjust.                                                           */
const V = (id, name, eq, o = {}) => Object.assign({ id, name, eq }, o);
const C = { kind: 'compound' };
const GROUPS = [
  { id: 'hpress', name: 'Chest press', variants: [
    V('bbbench', 'Barbell Bench Press', 'Barbell', { ...C, perSide: true, strength: true, rel: 1, start: 30, bar: 20 }),
    V('dbbench', 'Dumbbell Bench Press', 'Dumbbell', { ...C, load: 'hand', strength: true, rel: 0.4, start: 10 }),
    V('machchest', 'Machine Chest Press', 'Machine', { ...C, strength: true, rel: 0.8, start: 30 }),
    V('smithbench', 'Smith Machine Bench Press', 'Smith', { ...C, strength: true, rel: 0.9, start: 30 }),
    V('pushup', 'Push-ups', 'Bodyweight', { ...C, load: 'bw', min: 8, max: 15 }),
  ] },
  { id: 'ipress', name: 'Incline press', variants: [
    V('bbincline', 'Incline Barbell Press', 'Barbell', { ...C, perSide: true, strength: true, rel: 1, start: 30, bar: 20, note: 'upper chest' }),
    V('incline', 'Incline Dumbbell Press', 'Dumbbell', { ...C, load: 'hand', strength: true, rel: 0.38, start: 10, note: 'upper chest' }),
    V('machincline', 'Incline Machine Press', 'Machine', { ...C, strength: true, rel: 0.8, start: 25, note: 'upper chest' }),
  ] },
  { id: 'ohp', name: 'Shoulder press', variants: [
    V('bbohp', 'Barbell Overhead Press', 'Barbell', { ...C, perSide: true, strength: true, rel: 1, start: 25, bar: 20 }),
    V('shoulder', 'Dumbbell Shoulder Press', 'Dumbbell', { ...C, load: 'hand', strength: true, rel: 0.4, start: 7.5 }),
    V('machshoulder', 'Machine Shoulder Press', 'Machine', { ...C, strength: true, rel: 0.8, start: 25 }),
    V('arnold', 'Arnold Press', 'Dumbbell', { ...C, load: 'hand', rel: 0.3, start: 7.5 }),
  ] },
  { id: 'squat', name: 'Squat', variants: [
    V('squat', 'Barbell Back Squat', 'Barbell', { ...C, perSide: true, strength: true, rel: 1, start: 30 }),
    V('frontsq', 'Front Squat', 'Barbell', { ...C, perSide: true, strength: true, rel: 0.8, start: 30, bar: 20 }),
    V('goblet', 'Goblet Squat', 'Dumbbell', { ...C, rel: 0.35, start: 10, note: 'hold one dumbbell at your chest' }),
    V('legpress', 'Leg Press', 'Machine', { ...C, strength: true, rel: 1.6, start: 60, note: 'total load on the sled' }),
    V('hacksq', 'Hack Squat', 'Machine', { ...C, strength: true, rel: 1, start: 40 }),
    V('smithsq', 'Smith Machine Squat', 'Smith', { ...C, strength: true, rel: 0.9, start: 30 }),
  ] },
  { id: 'thrust', name: 'Hip thrust / glutes', variants: [
    V('hipthrust', 'Barbell Hip Thrust', 'Barbell', { ...C, perSide: true, strength: true, rel: 1, start: 40 }),
    V('dbthrust', 'Dumbbell Hip Thrust', 'Dumbbell', { ...C, rel: 0.4, start: 15, note: 'one dumbbell across the hips' }),
    V('machthrust', 'Hip Thrust Machine', 'Machine', { ...C, strength: true, rel: 1, start: 40 }),
    V('cablepull', 'Cable Pull-Through', 'Cable', { rel: 0.35, start: 15, note: 'hip hinge' }),
    V('glutebridge', 'Glute Bridge', 'Bodyweight', { load: 'bw', min: 12, max: 20 }),
  ] },
  { id: 'split', name: 'Split squat / lunge', variants: [
    V('bss', 'Bulgarian Split Squat (dumbbells)', 'Dumbbell', { ...C, load: 'hand', strength: true, rel: 0.35, start: 7.5, min: 8, max: 10, note: 'reps per leg' }),
    V('bbbss', 'Bulgarian Split Squat (barbell)', 'Barbell', { ...C, perSide: true, strength: true, rel: 1, start: 30, bar: 20, min: 8, max: 10, note: 'reps per leg' }),
    V('smithsplit', 'Smith Machine Split Squat', 'Smith', { ...C, rel: 0.9, start: 20, min: 8, max: 10, note: 'reps per leg' }),
    V('revlunge', 'Reverse Lunge', 'Dumbbell', { ...C, load: 'hand', rel: 0.35, start: 7.5, min: 8, max: 12, note: 'reps per leg' }),
    V('walklunge', 'Walking Lunge', 'Dumbbell', { ...C, load: 'hand', rel: 0.35, start: 7.5, min: 10, max: 14, note: 'steps per leg' }),
    V('stepup', 'Step-ups', 'Dumbbell', { ...C, load: 'hand', rel: 0.3, start: 7.5, min: 8, max: 12, note: 'reps per leg' }),
  ] },
  { id: 'hinge', name: 'Hip hinge', variants: [
    V('rdl', 'Dumbbell Romanian Deadlift', 'Dumbbell', { ...C, load: 'hand', rel: 0.4, start: 12.5 }),
    V('bbrdl', 'Barbell Romanian Deadlift', 'Barbell', { ...C, perSide: true, strength: true, rel: 1, start: 30, bar: 20 }),
    V('slrdl', 'Single-Leg RDL', 'Dumbbell', { ...C, rel: 0.25, start: 7.5, note: 'reps per leg · one dumbbell' }),
    V('goodmorning', 'Good Morning', 'Barbell', { ...C, perSide: true, rel: 0.5, start: 25, bar: 20, note: 'start light' }),
    V('backext', 'Back Extension', 'Bodyweight', { load: 'bw', min: 10, max: 15 }),
  ] },
  { id: 'calf', name: 'Calf raise', variants: [
    V('calf', 'Dumbbell Calf Raise', 'Dumbbell', { load: 'hand', rel: 0.3, start: 7.5, min: 10, max: 15 }),
    V('machcalf', 'Standing Calf Raise (machine)', 'Machine', { rel: 1, start: 40, min: 10, max: 15 }),
    V('seatedcalf', 'Seated Calf Raise', 'Machine', { rel: 0.6, start: 25, min: 12, max: 15 }),
    V('lpcalf', 'Leg Press Calf Raise', 'Machine', { rel: 1.5, start: 50, min: 12, max: 15 }),
    V('slcalf', 'Single-Leg Calf Raise', 'Bodyweight', { load: 'bw', min: 10, max: 15, note: 'reps per leg' }),
  ] },
  { id: 'legcurl', name: 'Hamstring curl', variants: [
    V('hamcurl', 'Hamstring Curl (machine)', 'Machine', { rel: 1, start: 30 }),
    V('lyingcurl', 'Lying Leg Curl', 'Machine', { rel: 1, start: 30 }),
    V('seatedcurl', 'Seated Leg Curl', 'Machine', { rel: 1.1, start: 30 }),
    V('nordic', 'Nordic Hamstring Curl', 'Bodyweight', { load: 'bw', min: 3, max: 8, note: 'advanced — use a partner or band' }),
  ] },
  { id: 'adduct', name: 'Hip adductor / abductor', variants: [
    V('addabd', 'Hip Adductor / Abductor (machine)', 'Machine', { start: 30 }),
    V('adductor', 'Hip Adductor Machine', 'Machine', { start: 30 }),
    V('abductor', 'Hip Abductor Machine', 'Machine', { start: 30 }),
    V('cableabd', 'Cable Hip Abduction', 'Cable', { start: 5, note: 'reps per leg' }),
    V('bandwalk', 'Banded Lateral Walk', 'Band', { load: 'bw', min: 10, max: 15, note: 'steps each way' }),
  ] },
  { id: 'pallof', name: 'Anti-rotation core', variants: [
    V('pallof', 'Pallof Press (cable)', 'Cable', { start: 7.5, note: 'reps per side' }),
    V('woodchop', 'Cable Woodchop', 'Cable', { start: 10, note: 'reps per side' }),
    V('bandpallof', 'Pallof Press (band)', 'Band', { load: 'bw', min: 10, max: 15, note: 'reps per side' }),
    V('plank', 'Plank', 'Bodyweight', { load: 'bw', min: 20, max: 45, note: 'seconds held' }),
    V('sideplank', 'Side Plank', 'Bodyweight', { load: 'bw', min: 15, max: 40, note: 'seconds held per side' }),
  ] },
  { id: 'abs', name: 'Abs (flexion)', variants: [
    V('crunch', 'Crunches', 'Bodyweight', { load: 'bw', min: 15, max: 20 }),
    V('cablecrunch', 'Cable Crunch', 'Cable', { start: 20, min: 10, max: 15 }),
    V('hangraise', 'Hanging Knee Raise', 'Bodyweight', { load: 'bw', min: 8, max: 15 }),
    V('revcrunch', 'Reverse Crunch', 'Bodyweight', { load: 'bw', min: 10, max: 15 }),
    V('declinesit', 'Decline Sit-up', 'Bodyweight', { load: 'bw', min: 10, max: 15 }),
  ] },
  { id: 'core', name: 'Core stability', variants: [
    V('deadbug', 'Dead Bugs', 'Bodyweight', { load: 'bw', min: 10, max: 12, note: 'reps per side' }),
    V('birddog', 'Bird Dog', 'Bodyweight', { load: 'bw', min: 10, max: 12, note: 'reps per side' }),
    V('hollow', 'Hollow Hold', 'Bodyweight', { load: 'bw', min: 20, max: 40, note: 'seconds held' }),
    V('rollout', 'Ab Wheel Rollout', 'Bodyweight', { load: 'bw', min: 6, max: 10, note: 'start from your knees' }),
  ] },
  { id: 'vpull', name: 'Vertical pull (lats)', variants: [
    V('latpd', 'Lat Pulldown (wide grip)', 'Cable', { ...C, strength: true, rel: 1, start: 35 }),
    V('neutralpd', 'Neutral-Grip Pulldown', 'Cable', { ...C, strength: true, rel: 1, start: 35 }),
    V('vbarpd', 'Close-Grip (V-bar) Pulldown', 'Cable', { ...C, strength: true, rel: 1, start: 35 }),
    V('sapd', 'Single-Arm Cable Pulldown', 'Cable', { ...C, rel: 0.5, start: 15, note: 'reps per arm' }),
    V('pullup', 'Pull-ups', 'Bodyweight', { ...C, load: 'bw', min: 5, max: 10 }),
  ] },
  { id: 'row', name: 'Rows', variants: [
    V('latrow', 'Seated Cable / Machine Row', 'Cable', { ...C, strength: true, rel: 1, start: 35 }),
    V('chestrow', 'Chest-Supported Machine Row', 'Machine', { ...C, strength: true, rel: 1, start: 30 }),
    V('bbrow', 'Barbell Bent-Over Row', 'Barbell', { ...C, perSide: true, strength: true, rel: 0.8, start: 30, bar: 20 }),
    V('tbar', 'T-Bar Row', 'Barbell', { ...C, strength: true, rel: 0.8, start: 30 }),
    V('sarow', 'Single-Arm Dumbbell Row', 'Dumbbell', { ...C, load: 'hand', rel: 0.4, start: 12.5, note: 'reps per arm' }),
    V('csdbrow', 'Chest-Supported Dumbbell Row', 'Dumbbell', { ...C, load: 'hand', rel: 0.3, start: 10 }),
    V('cablesarow', 'Single-Arm Cable Row', 'Cable', { ...C, rel: 0.45, start: 15, note: 'reps per arm' }),
    V('invrow', 'Inverted Row', 'Bodyweight', { ...C, load: 'bw', min: 8, max: 12 }),
  ] },
  { id: 'reardelt', name: 'Rear delts', variants: [
    V('rear', 'Rear Delt Fly (machine)', 'Machine', { start: 20, min: 12, max: 15 }),
    V('dbrear', 'Dumbbell Rear Delt Fly', 'Dumbbell', { load: 'hand', start: 5, min: 12, max: 15 }),
    V('cablerear', 'Cable Reverse Fly', 'Cable', { start: 7.5, min: 12, max: 15 }),
  ] },
  { id: 'facepull', name: 'Face pull', variants: [
    V('facepull', 'Face Pulls (cable)', 'Cable', { start: 20, min: 12, max: 15 }),
    V('bandfp', 'Band Face Pulls', 'Band', { load: 'bw', min: 12, max: 20 }),
  ] },
  { id: 'biceps', name: 'Biceps', variants: [
    V('bbcurl', 'Barbell Curl', 'Barbell', { start: 5, min: 8, max: 10, note: 'plates only — plus the bar' }),
    V('ezcurl', 'EZ-Bar Curl', 'Barbell', { start: 5, min: 8, max: 12, note: 'plates only — plus the bar' }),
    V('dbcurl', 'Dumbbell Curl', 'Dumbbell', { load: 'hand', start: 7.5 }),
    V('hammer', 'Hammer Curls', 'Dumbbell', { load: 'hand', start: 7.5 }),
    V('crosshammer', 'Cross-Body Hammer Curl', 'Dumbbell', { load: 'hand', start: 7.5 }),
    V('inclinecurl', 'Incline Dumbbell Curl', 'Dumbbell', { load: 'hand', start: 5 }),
    V('preacher', 'Preacher Curl', 'Machine', { start: 5, note: 'EZ bar — plates only' }),
    V('cablecurl', 'Cable Curl', 'Cable', { start: 15 }),
    V('ropehammer', 'Rope Hammer Curl (cable)', 'Cable', { start: 15 }),
  ] },
  { id: 'triceps', name: 'Triceps', variants: [
    V('ohtri', 'Overhead DB Tricep Extension', 'Dumbbell', { start: 12.5 }),
    V('pushdown', 'Rope Tricep Pushdown', 'Cable', { start: 15 }),
    V('barpushdown', 'Straight-Bar Pushdown', 'Cable', { start: 20 }),
    V('sapushdown', 'Single-Arm Cable Pushdown', 'Cable', { start: 7.5, note: 'reps per arm' }),
    V('ohcable', 'Overhead Cable Extension', 'Cable', { start: 15 }),
    V('skull', 'EZ-Bar Skull Crusher', 'Barbell', { start: 5, note: 'plates only — plus the bar' }),
    V('cgbench', 'Close-Grip Bench Press', 'Barbell', { ...C, perSide: true, strength: true, start: 30, bar: 20 }),
    V('dips', 'Dips', 'Bodyweight', { ...C, load: 'bw', min: 6, max: 10 }),
    V('benchdips', 'Bench Dips', 'Bodyweight', { load: 'bw', min: 8, max: 15 }),
  ] },
  { id: 'lateral', name: 'Side delts', variants: [
    V('lateral', 'Dumbbell Lateral Raises', 'Dumbbell', { load: 'hand', start: 5, min: 12, max: 15, note: 'side delts' }),
    V('cablelat', 'Cable Lateral Raise', 'Cable', { start: 5, min: 12, max: 15, note: 'reps per arm' }),
    V('machlat', 'Lateral Raise Machine', 'Machine', { start: 20, min: 12, max: 15 }),
  ] },
];
// ── more gym options (so every muscle has good choices) ──
const gv = id => GROUPS.find(g => g.id === id).variants;
gv('ohp').push(
  V('landmine', 'Landmine Press', 'Barbell', { ...C, start: 20, note: 'reps per arm · one end of the bar in a corner' }),
  V('pikepu', 'Pike Push-ups', 'Bodyweight', { ...C, load: 'bw', min: 6, max: 10, note: 'hips high, head toward the floor' }));
gv('thrust').push(V('kickback', 'Cable Glute Kickback', 'Cable', { start: 10, note: 'reps per leg' }));
GROUPS.push(
  { id: 'chestfly', name: 'Chest fly', variants: [V('cablefly', 'Cable Fly', 'Cable', { start: 7.5 }), V('pecdeck', 'Pec Deck Machine', 'Machine', { start: 30 }), V('dbfly', 'Dumbbell Fly', 'Dumbbell', { load: 'hand', start: 5 })] },
  { id: 'frontdelt', name: 'Front delts', variants: [V('frontraise', 'Dumbbell Front Raise', 'Dumbbell', { load: 'hand', start: 5, min: 12, max: 15 }), V('cablefront', 'Cable Front Raise', 'Cable', { start: 5, min: 12, max: 15 }), V('plateraise', 'Plate Front Raise', 'Dumbbell', { start: 5, min: 10, max: 12, note: 'hold a weight plate' })] },
  { id: 'traps', name: 'Traps', variants: [V('dbshrug', 'Dumbbell Shrugs', 'Dumbbell', { load: 'hand', start: 12.5, min: 12, max: 15 }), V('bbshrug', 'Barbell Shrugs', 'Barbell', { start: 40, min: 10, max: 15 })] },
  { id: 'forearms', name: 'Forearms & grip', variants: [V('wristcurl', 'Wrist Curl', 'Dumbbell', { load: 'hand', start: 5, min: 12, max: 15 }), V('revcurl', 'Reverse Curl', 'Barbell', { start: 5, min: 10, max: 12, note: 'plates only — plus the bar' }), V('farmer', 'Farmer’s Carry', 'Dumbbell', { load: 'hand', start: 15, min: 20, max: 40, note: 'steps — hold heavy dumbbells' })] },
  { id: 'legext', name: 'Quad isolation', variants: [V('legext', 'Leg Extension (machine)', 'Machine', { start: 30 }), V('sissy', 'Sissy Squat', 'Bodyweight', { load: 'bw', min: 6, max: 10, note: 'hold a support' })] },
);

// ── beginner library: bodyweight first, low-impact options on every card ──
const bv = (id, name, eq, o) => V(id, name, eq, Object.assign({ load: 'bw', min: 10, max: 15 }, o));
const secs = o => Object.assign({ min: 20, max: 40, secs: true }, o);
GROUPS.push(
  { id: 'bsquat', name: 'Beginner squats', lvl: 'beginner', variants: [
    bv('chairsq', 'Chair Squat (sit-to-stand)', 'Bodyweight', { note: 'sit down and stand up with control' }),
    bv('sumosq', 'Sumo Squat', 'Bodyweight', { note: 'wide stance, toes turned out, knees over toes' }),
    bv('bwsquat', 'Bodyweight Squat', 'Bodyweight', { note: 'feet shoulder-width, chest up' }),
    V('lightgoblet', 'Goblet Squat (light dumbbell)', 'Dumbbell', { start: 5, min: 10, max: 15, inc: 1.25, note: 'hold one light dumbbell at your chest' }),
    bv('squatjump', 'Squat Jumps', 'Bodyweight', { min: 6, max: 10, note: 'higher impact — build up to it' })] },
  { id: 'blunge', name: 'Beginner lunges', lvl: 'beginner', variants: [
    bv('bwrevlunge', 'Reverse Lunge', 'Bodyweight', { min: 8, max: 12, note: 'step back, lower the back knee · reps per leg' }),
    bv('bwsplit', 'Split Squat (stationary)', 'Bodyweight', { min: 8, max: 12, note: 'reps per leg' }),
    bv('sidelunge', 'Side Lunge', 'Bodyweight', { min: 8, max: 12, note: 'reps per leg' }),
    bv('bwstepup', 'Step-ups (low step)', 'Bodyweight', { min: 8, max: 12, note: 'reps per leg' })] },
  { id: 'bglute', name: 'Beginner glutes', lvl: 'beginner', variants: [
    bv('bgluteb', 'Glute Bridge', 'Bodyweight', { min: 12, max: 20, note: 'squeeze glutes at the top' }),
    bv('slglutebridge', 'Single-Leg Glute Bridge', 'Bodyweight', { min: 8, max: 12, note: 'reps per leg' }),
    bv('bridgemarch', 'Glute Bridge March', 'Bodyweight', { min: 8, max: 12, note: 'hips stay level' }),
    bv('benchthrust', 'Bench Hip Thrust (bodyweight)', 'Bodyweight', { min: 10, max: 15, note: 'upper back on a bench' })] },
  { id: 'bsideleg', name: 'Beginner side-leg work', lvl: 'beginner', variants: [
    bv('sidelegraise', 'Lying Side Leg Raise', 'Bodyweight', { note: 'lift the top leg without rolling back · reps per leg' }),
    bv('clamshell', 'Clamshell', 'Bodyweight', { note: 'knees bent, open like a clam · reps per leg' }),
    bv('standsidelift', 'Standing Side Leg Lift', 'Bodyweight', { note: 'hold a wall for balance · reps per leg' })] },
  { id: 'bcalf', name: 'Beginner calves', lvl: 'beginner', variants: [bv('bwcalf', 'Calf Raises', 'Bodyweight', { min: 12, max: 20, note: 'rise onto your toes, lower slowly' })] },
  { id: 'jacks', name: 'Jacks', lvl: 'beginner', variants: [
    bv('jumpingjack', 'Jumping Jacks', 'Bodyweight', secs({ note: 'too much impact? swap to Step Jacks' })),
    bv('stepjack', 'Step Jacks (low-impact)', 'Bodyweight', secs({ note: 'step out instead of jumping' }))] },
  { id: 'climb', name: 'Mountain climbers', lvl: 'beginner', variants: [
    bv('mtnclimber', 'Mountain Climbers', 'Bodyweight', secs({ note: 'hands under shoulders, drive knees toward chest' })),
    bv('slowclimber', 'Slow Mountain Climbers', 'Bodyweight', secs({ note: 'control over speed' })),
    bv('inclineclimber', 'Incline Mountain Climbers', 'Bodyweight', secs({ note: 'hands on a bench or step — easier on wrists' }))] },
  { id: 'knees', name: 'Running in place', lvl: 'beginner', variants: [
    bv('highknees', 'High Knees', 'Bodyweight', secs({ note: 'run in place, knees to hip height' })),
    bv('march', 'March in Place (low-impact)', 'Bodyweight', secs({ note: 'knees up, no jumping' })),
    bv('buttkicks', 'Butt Kicks', 'Bodyweight', secs({ note: 'heels toward glutes' }))] },
  { id: 'latcard', name: 'Side-to-side cardio', lvl: 'beginner', variants: [
    bv('skaters', 'Skaters', 'Bodyweight', secs({ note: 'hop side to side, land softly' })),
    bv('lateralshuffle', 'Lateral Shuffle', 'Bodyweight', secs({ note: 'low athletic stance' })),
    bv('sidestep', 'Side Steps (low-impact)', 'Bodyweight', secs({ note: 'step out and back' }))] },
  { id: 'bplank', name: 'Planks', lvl: 'beginner', variants: [
    bv('kneeplank', 'Knee Plank', 'Bodyweight', secs({ min: 15, max: 30, note: 'forearms and knees down, straight line' })),
    bv('fullplank', 'Plank (toes)', 'Bodyweight', secs({ min: 15, max: 40, note: 'forearms down, body in a straight line' })),
    bv('plankTaps', 'Plank Shoulder Taps', 'Bodyweight', { min: 8, max: 12, note: 'reps per side · hips steady' })] },
  { id: 'bcore', name: 'Beginner core & back', lvl: 'beginner', variants: [
    bv('bdeadbug', 'Dead Bugs', 'Bodyweight', { min: 8, max: 12, note: 'lower back stays down · reps per side' }),
    bv('bbirddog', 'Bird Dog', 'Bodyweight', { min: 8, max: 12, note: 'opposite arm and leg · reps per side' }),
    bv('superman', 'Superman', 'Bodyweight', { min: 10, max: 15, note: 'lift arms and legs a little, squeeze back and glutes' }),
    bv('heeltaps', 'Heel Taps', 'Bodyweight', { min: 12, max: 20, note: 'reps per side' })] },
  { id: 'pushprog', name: 'Push-up progression', lvl: 'beginner', variants: [
    bv('wallpushup', 'Wall Push-ups', 'Bodyweight', { min: 10, max: 15, note: 'easiest' }),
    bv('inclinepushup', 'Incline Push-ups', 'Bodyweight', { min: 8, max: 15, note: 'hands on a bench or counter' }),
    bv('kneepushup', 'Knee Push-ups', 'Bodyweight', { min: 8, max: 15 }),
    bv('fullpushup', 'Full Push-ups', 'Bodyweight', { min: 5, max: 12 })] },
  { id: 'bpull', name: 'Beginner upper back', lvl: 'beginner', variants: [
    bv('snowangel', 'Reverse Snow Angels', 'Bodyweight', { min: 8, max: 12, note: 'lie face down, sweep arms slowly' }),
    V('bandrow', 'Band Row', 'Band', { load: 'bw', min: 10, max: 15, note: 'resistance band around a sturdy post' })] },
  { id: 'bshoulder', name: 'Beginner shoulders', lvl: 'beginner', variants: [
    V('lightohp', 'Shoulder Press (light dumbbells)', 'Dumbbell', { load: 'hand', start: 2.5, inc: 1.25, min: 10, max: 15, note: 'optional — light dumbbells or water bottles' }),
    V('lightlat', 'Lateral Raise (light)', 'Dumbbell', { load: 'hand', start: 2.5, inc: 1.25, min: 10, max: 15 }),
    V('lightfront', 'Front Raise (light)', 'Dumbbell', { load: 'hand', start: 2.5, inc: 1.25, min: 10, max: 15 })] },
  { id: 'bstretch', name: 'Stretch & mobility', lvl: 'beginner', variants: [
    bv('catcow', 'Cat-Cow', 'Bodyweight', { sets: 2, min: 8, max: 12, note: 'slow, breathe with the movement' }),
    bv('childpose', 'Child’s Pose', 'Bodyweight', secs({ sets: 2, note: 'sit back toward your heels, breathe' })),
    bv('hipflexor', 'Kneeling Hip Flexor Stretch', 'Bodyweight', secs({ sets: 2, note: 'per side' })),
    bv('hamstretch', 'Hamstring Stretch', 'Bodyweight', secs({ sets: 2, note: 'per leg, no bouncing' })),
    bv('figure4', 'Figure-4 Glute Stretch', 'Bodyweight', secs({ sets: 2, note: 'per side' }))] },
);
['plank', 'sideplank', 'hollow'].forEach(id => { const v = GROUPS.flatMap(g => g.variants).find(x => x.id === id); if (v) v.secs = true; });

const FOCUS = { hpress: 'Chest', ipress: 'Upper chest', ohp: 'Shoulders', squat: 'Quads & glutes', thrust: 'Glutes', split: 'Quads & glutes', hinge: 'Hamstrings & glutes', calf: 'Calves', legcurl: 'Hamstrings', adduct: 'Inner & outer thighs', pallof: 'Core (anti-rotation)', abs: 'Abs', core: 'Core', vpull: 'Lats', row: 'Mid back & lats', reardelt: 'Rear delts', facepull: 'Rear delts & upper back', biceps: 'Biceps', triceps: 'Triceps', lateral: 'Side delts', chestfly: 'Chest', frontdelt: 'Front delts', traps: 'Traps', forearms: 'Forearms & grip', legext: 'Quads', bsquat: 'Legs & glutes', blunge: 'Legs & glutes', bglute: 'Glutes', bsideleg: 'Outer hips & glutes', bcalf: 'Calves', jacks: 'Cardio', climb: 'Cardio & core', knees: 'Cardio', latcard: 'Cardio & legs', bplank: 'Core', bcore: 'Core & back', pushprog: 'Chest, shoulders & triceps', bpull: 'Upper back', bshoulder: 'Shoulders', bstretch: 'Flexibility' };

// Muscle finder (type-ahead). Order matters: specific muscles first, composite ones (arms, legs) last.
const MUSCLES = [
  { id: 'shoulders', label: 'Shoulders', alias: ['shoulder', 'delts', 'delt', 'deltoids', 'side delts', 'rear delts', 'front delts'], groups: ['ohp', 'lateral', 'reardelt', 'facepull', 'frontdelt', 'bshoulder'], top: ['shoulder', 'lateral', 'rear', 'facepull'], tip: 'Cover all three heads: a press (front), lateral raises (side) and reverse flys or face pulls (rear). Two or three exercises is plenty.' },
  { id: 'chest', label: 'Chest', alias: ['pecs', 'pec', 'upper chest'], groups: ['hpress', 'ipress', 'chestfly', 'pushprog'], top: ['dbbench', 'incline', 'cablefly', 'pushup'], tip: 'Pair a flat press with an incline press for the upper chest, and optionally finish with a fly.' },
  { id: 'back', label: 'Back', alias: ['lats', 'lat', 'upper back', 'mid back', 'rows'], groups: ['vpull', 'row', 'bpull'], top: ['latpd', 'latrow', 'sarow', 'facepull'], tip: 'Mix a vertical pull (pulldown or pull-up) with a row so you train both the lats and the mid-back.' },
  { id: 'biceps', label: 'Biceps', alias: ['bicep', 'curls'], groups: ['biceps'], top: ['dbcurl', 'hammer', 'ezcurl', 'inclinecurl'], tip: 'A standard curl plus a hammer curl covers the biceps and the forearm muscles beside them.' },
  { id: 'triceps', label: 'Triceps', alias: ['tricep', 'pushdown'], groups: ['triceps'], top: ['pushdown', 'ohtri', 'skull', 'dips'], tip: 'Triceps are about two thirds of your upper arm. Include an overhead movement to train the long head.' },
  { id: 'quads', label: 'Quads', alias: ['quad', 'quadriceps', 'thighs', 'front thighs'], groups: ['squat', 'split', 'legext', 'bsquat', 'blunge'], top: ['squat', 'legpress', 'bss', 'legext'], tip: 'Squat patterns and lunges do most of the work; a leg extension finishes the quads.' },
  { id: 'hamstrings', label: 'Hamstrings', alias: ['hamstring', 'hammies', 'back of legs'], groups: ['hinge', 'legcurl'], top: ['rdl', 'lyingcurl', 'bbrdl', 'hamcurl'], tip: 'Use one hip hinge (Romanian deadlift) and one curl to train the hamstrings at both the hip and the knee.' },
  { id: 'glutes', label: 'Glutes', alias: ['glute', 'butt', 'booty', 'hips'], groups: ['thrust', 'split', 'bglute', 'bsideleg'], top: ['hipthrust', 'bss', 'kickback', 'glutebridge'], tip: 'Hip thrusts or bridges plus a split squat or lunge make a complete glute session.' },
  { id: 'calves', label: 'Calves', alias: ['calf'], groups: ['calf', 'bcalf'], top: ['machcalf', 'calf', 'seatedcalf', 'bwcalf'], tip: 'Calves respond to higher reps (10–20) and a full stretch at the bottom of every rep.' },
  { id: 'core', label: 'Core & abs', alias: ['abs', 'core', 'abdominals', 'obliques', 'six pack', 'stomach', 'abdominal'], groups: ['abs', 'core', 'pallof', 'bplank', 'bcore'], top: ['deadbug', 'plank', 'cablecrunch', 'pallof'], tip: 'Train core for stability (planks, dead bugs) as well as bending (crunches).' },
  { id: 'lowerback', label: 'Lower back', alias: ['low back', 'spine', 'erectors'], groups: ['hinge', 'bcore'], top: ['backext', 'bbrdl', 'birddog', 'superman'], tip: 'Build it with hinges and back extensions. Keep reps slow and controlled, never jerk the weight.' },
  { id: 'traps', label: 'Traps', alias: ['trap', 'upper traps', 'neck'], groups: ['traps'], top: ['dbshrug', 'bbshrug'], tip: 'Shrugs with a pause at the top work well. Rows and face pulls train the traps too.' },
  { id: 'forearms', label: 'Forearms', alias: ['forearm', 'grip', 'wrists'], groups: ['forearms'], top: ['wristcurl', 'revcurl', 'farmer'], tip: 'Heavy rows and carries already train grip. Wrist and reverse curls add direct work.' },
  { id: 'thighs', label: 'Inner & outer thighs', alias: ['inner thigh', 'outer thigh', 'adductors', 'abductors', 'abductor', 'adductor'], groups: ['adduct', 'bsideleg'], top: ['adductor', 'abductor', 'sidelegraise', 'clamshell'], tip: 'Side-lying leg raises and clamshells strengthen the outer hip; adduction work trains the inner thigh.' },
  { id: 'arms', label: 'Arms', alias: ['arm'], groups: ['biceps', 'triceps', 'forearms'], top: ['dbcurl', 'pushdown', 'hammer', 'ohtri'], tip: 'Aim for roughly equal biceps and triceps work.' },
  { id: 'legs', label: 'Legs', alias: ['leg', 'lower body'], groups: ['squat', 'split', 'hinge', 'thrust', 'legcurl', 'calf', 'legext', 'adduct', 'bsquat', 'blunge'], top: ['squat', 'rdl', 'bss', 'legpress'], tip: 'Cover a squat, a hinge and a single-leg exercise, then add curls or calves if you have time.' },
  { id: 'cardio', label: 'Cardio', alias: ['hiit', 'conditioning', 'jumping', 'aerobic', 'warm up', 'warmup'], groups: ['jacks', 'climb', 'knees', 'latcard'], top: ['jumpingjack', 'mtnclimber', 'highknees', 'skaters'], tip: 'Short bursts of 20–40 seconds with 30–45 seconds rest are a good start. Every card has a low-impact swap.' },
  { id: 'stretch', label: 'Stretching', alias: ['stretch', 'mobility', 'flexibility', 'cool down', 'cooldown'], groups: ['bstretch'], top: ['catcow', 'childpose', 'hipflexor', 'hamstretch'], tip: 'Hold each stretch 20–40 seconds, breathe slowly and never bounce.' },
];

const SPEC = {}, GROUP_OF = {};
GROUPS.forEach(g => { g.focus = FOCUS[g.id] || g.name; g.variants.forEach(v => { v.focus = g.focus; v.lvl = g.lvl || 'gym'; SPEC[v.id] = v; GROUP_OF[v.id] = g.id; }); });
const groupById = id => GROUPS.find(g => g.id === id);
const inProgram = id => allEx().some(e => e.id === id) || Object.values(state.drafts).some(dr => (dr.extra || []).includes(id));
const roundW = w => w < 10 ? Math.round(w / 1.25) * 1.25 : Math.round(w / 2.5) * 2.5;

// Estimate a start weight (kg) for `spec`, converting from `src` (the lift being replaced) when we can.
function startFor(spec, src) {
  if (spec.load === 'bw') return { wHyp: 0, wStr: 0 };
  let w = spec.start != null ? spec.start : 10;
  const sSpec = src && SPEC[src.id];
  if (src && src.load !== 'bw' && sSpec && sSpec.rel && spec.rel && src.wHyp > 0) w = src.wHyp * (spec.rel / sSpec.rel);
  w = Math.max(roundW(w), spec.bar || 0);
  let ws = w;
  if (spec.strength) ws = roundW(w * ((src && src.strength && src.wHyp > 0) ? src.wStr / src.wHyp : 1.15));
  return { wHyp: w, wStr: Math.max(ws, w) };
}
function buildFromSpec(spec, src) {
  const sw = startFor(spec, src);
  return E({ id: spec.id, name: spec.name, kind: spec.kind || 'accessory', load: spec.load || 'total', perSide: !!spec.perSide, strength: !!spec.strength,
    wHyp: sw.wHyp, wStr: sw.wStr, inc: spec.inc || 2.5, min: spec.min || 10, max: spec.max || 12, note: spec.note || '', bar: spec.bar || 0, sets: spec.sets || 3, secs: !!spec.secs });
}
const eqOf = ex => (SPEC[ex.id] || {}).eq || '';
const swapOptions = id => { const g = groupById(GROUP_OF[id]); return g ? g.variants.filter(v => v.id !== id && !inProgram(v.id)) : []; };
const startLabel = (spec, w) => spec.load === 'bw' ? 'bodyweight' : `${spec.load === 'hand' ? '≈ ' + wLabel(w) + ' per hand' : '≈ ' + wLabel(w)}`;

function swapSheet(id) {
  const ex = findEx(id), opts = swapOptions(id);
  if (!GROUP_OF[id]) return openSheet(`<h2>No built-in swaps</h2><p class="lead">${esc(ex.name)} is a custom exercise. Use <b>Edit exercise</b> to rename it, or <b>Add exercise → library</b> to pick a ready-made one.</p><div class="stack"><button class="btn" data-action="sheet-close">Close</button></div>`);
  const key = (spec) => (state.mode === 'str' && spec.strength) ? 'wStr' : 'wHyp';
  openSheet(`<h2>Swap variation</h2><p class="lead">Replace <b>${esc(ex.name)}</b> with another version of the same movement. Your old weights and history are kept — swap back any time.</p>
    ${opts.length ? opts.map(v => {
      const shelved = state.shelf[v.id];
      const w = shelved ? shelved[key(v)] : startFor(v, ex)[key(v)];
      return `<button class="li" data-action="do-swap" data-id="${esc(id)}" data-to="${v.id}"><div class="grow"><div class="name" style="font-size:15.5px">${esc(v.name)}${shelved ? '<span class="tag">last used</span>' : ''}</div>
        <div class="sub">${esc(v.eq)} · ${shelved ? 'last: ' : 'start '}${startLabel(v, w)}</div></div><span class="sub">⇄</span></button>`;
    }).join('') : '<p class="hint">Every alternative is already in your program.</p>'}
    <p class="hint" style="margin:10px 4px">Start weights are estimates based on your current lift — begin lighter and adjust with the +/− buttons.</p>
    <div class="stack"><button class="btn" data-action="sheet-close">Cancel</button></div>`);
}
// Quick equipment chips shown on the card: [variant id, short label]
const QUICK = {
  hpress: [['dbbench', 'Dumbbell'], ['bbbench', 'Barbell'], ['machchest', 'Machine'], ['pushup', 'Bodyweight']],
  ipress: [['incline', 'Dumbbell'], ['bbincline', 'Barbell'], ['machincline', 'Machine']],
  ohp: [['shoulder', 'Dumbbell'], ['bbohp', 'Barbell'], ['machshoulder', 'Machine'], ['landmine', 'Landmine'], ['pikepu', 'Pike push-up']],
  squat: [['squat', 'Barbell'], ['goblet', 'Goblet'], ['legpress', 'Leg press'], ['smithsq', 'Smith']],
  thrust: [['hipthrust', 'Barbell'], ['dbthrust', 'Dumbbell'], ['machthrust', 'Machine'], ['glutebridge', 'Bodyweight'], ['kickback', 'Kickback']],
  split: [['bss', 'Dumbbell'], ['bbbss', 'Barbell'], ['smithsplit', 'Smith'], ['revlunge', 'Lunge']],
  hinge: [['rdl', 'Dumbbell'], ['bbrdl', 'Barbell'], ['slrdl', 'Single-leg']],
  calf: [['calf', 'Dumbbell'], ['machcalf', 'Machine'], ['seatedcalf', 'Seated'], ['slcalf', 'Bodyweight']],
  legcurl: [['hamcurl', 'Machine'], ['lyingcurl', 'Lying'], ['seatedcurl', 'Seated'], ['nordic', 'Nordic']],
  adduct: [['addabd', 'Both'], ['adductor', 'Adductor'], ['abductor', 'Abductor'], ['cableabd', 'Cable']],
  pallof: [['pallof', 'Cable'], ['bandpallof', 'Band'], ['woodchop', 'Woodchop'], ['plank', 'Plank']],
  abs: [['crunch', 'Bodyweight'], ['cablecrunch', 'Cable'], ['hangraise', 'Hanging']],
  core: [['deadbug', 'Dead bug'], ['birddog', 'Bird dog'], ['hollow', 'Hollow'], ['rollout', 'Rollout']],
  vpull: [['latpd', 'Wide'], ['neutralpd', 'Neutral'], ['vbarpd', 'Close'], ['pullup', 'Pull-up']],
  row: [['latrow', 'Cable'], ['chestrow', 'Machine'], ['bbrow', 'Barbell'], ['sarow', 'Dumbbell']],
  reardelt: [['rear', 'Machine'], ['dbrear', 'Dumbbell'], ['cablerear', 'Cable']],
  facepull: [['facepull', 'Cable'], ['bandfp', 'Band']],
  biceps: [['bbcurl', 'Barbell'], ['ezcurl', 'EZ bar'], ['dbcurl', 'Dumbbell'], ['cablecurl', 'Cable'], ['hammer', 'Hammer'], ['crosshammer', 'Cross-body'], ['ropehammer', 'Rope']],
  triceps: [['ohtri', 'Overhead DB'], ['ohcable', 'Overhead cable'], ['pushdown', 'Rope'], ['barpushdown', 'Bar'], ['skull', 'Skull crusher'], ['cgbench', 'Close-grip'], ['dips', 'Dips']],
  lateral: [['lateral', 'Dumbbell'], ['cablelat', 'Cable'], ['machlat', 'Machine']],
  chestfly: [['cablefly', 'Cable'], ['pecdeck', 'Pec deck'], ['dbfly', 'Dumbbell']],
  frontdelt: [['frontraise', 'Dumbbell'], ['cablefront', 'Cable'], ['plateraise', 'Plate']],
  traps: [['dbshrug', 'Dumbbell'], ['bbshrug', 'Barbell']],
  forearms: [['wristcurl', 'Wrist curl'], ['revcurl', 'Reverse curl'], ['farmer', 'Carry']],
  legext: [['legext', 'Machine'], ['sissy', 'Sissy squat']],
  bsquat: [['chairsq', 'Chair'], ['sumosq', 'Sumo'], ['bwsquat', 'Squat'], ['lightgoblet', 'Goblet (light)'], ['squatjump', 'Jump squat']],
  blunge: [['bwrevlunge', 'Reverse'], ['bwsplit', 'Split squat'], ['sidelunge', 'Side'], ['bwstepup', 'Step-up']],
  bglute: [['bgluteb', 'Bridge'], ['slglutebridge', 'Single-leg'], ['bridgemarch', 'March'], ['benchthrust', 'Bench thrust']],
  bsideleg: [['sidelegraise', 'Lying'], ['clamshell', 'Clamshell'], ['standsidelift', 'Standing']],
  jacks: [['jumpingjack', 'Jumping'], ['stepjack', 'Step (low-impact)']],
  climb: [['mtnclimber', 'Regular'], ['slowclimber', 'Slow'], ['inclineclimber', 'Hands on bench']],
  knees: [['highknees', 'High knees'], ['march', 'March (low-impact)'], ['buttkicks', 'Butt kicks']],
  latcard: [['skaters', 'Skaters'], ['lateralshuffle', 'Shuffle'], ['sidestep', 'Side steps (low-impact)']],
  bplank: [['kneeplank', 'Knee plank'], ['fullplank', 'Plank'], ['plankTaps', 'Shoulder taps']],
  bcore: [['bdeadbug', 'Dead bug'], ['bbirddog', 'Bird dog'], ['superman', 'Superman'], ['heeltaps', 'Heel taps']],
  pushprog: [['wallpushup', 'Wall'], ['inclinepushup', 'Incline'], ['kneepushup', 'Knees'], ['fullpushup', 'Full']],
  bpull: [['snowangel', 'Snow angels'], ['bandrow', 'Band row']],
  bshoulder: [['lightohp', 'Press'], ['lightlat', 'Lateral'], ['lightfront', 'Front']],
  bstretch: [['catcow', 'Cat-cow'], ['childpose', 'Child’s pose'], ['hipflexor', 'Hip flexor'], ['hamstretch', 'Hamstring'], ['figure4', 'Figure-4']],
};
function variantChips(ex) {
  const gid = GROUP_OF[ex.id]; if (!gid || isGuest(ex)) return '';
  const quick = (QUICK[gid] || []).filter(([id]) => id === ex.id || !inProgram(id));
  const list = quick.some(([id]) => id === ex.id) ? quick : [[ex.id, eqOf(ex) || 'Current'], ...quick];
  const shown = list.filter(([id]) => id !== ex.id).length, total = swapOptions(ex.id).length;
  if (!shown && !total) return '';
  return `<div class="vchips" role="group" aria-label="Equipment for ${esc(ex.name)}">${list.map(([id, l]) => id === ex.id
    ? `<button class="vchip on" aria-pressed="true">✓ ${esc(l)}</button>`
    : `<button class="vchip" data-action="vchip" data-id="${ex.id}" data-to="${id}" aria-pressed="false">${esc(l)}</button>`).join('')}${total > shown ? `<button class="vchip more" data-action="swap" data-id="${ex.id}">More ›</button>` : ''}</div>`;
}

function hasLoggedSets(id) {
  const dr = state.drafts[(state.days.find(d => d.exercises.some(e => e.id === id)) || {}).id];
  return !!(dr && dr.ex[id] && dr.ex[id].reps.some(r => r != null));
}
function chooseVariant(oldId, toId) {                // tapped a chip / a row in the swap list
  if (hasLoggedSets(oldId)) return toast('Clear this exercise’s logged sets first');
  if (state.shelf[toId]) return doSwap(oldId, toId);  // used before: restore its weights
  setupSheet('swap', oldId, toId);
}
function applyWeight(f, w) {                          // user-chosen working weight for the current mode
  if (f.load === 'bw') return;
  if (state.mode === 'str' && f.strength) { f.wStr = w; f.wHyp = roundW(w / 1.15); }
  else { f.wHyp = w; if (f.strength) f.wStr = Math.max(roundW(w * 1.15), w); }
}
function setupSheet(kind, oldId, toId) {
  const spec = SPEC[toId], src = kind === 'swap' ? findEx(oldId) : allEx().find(e => GROUP_OF[e.id] === GROUP_OF[toId] && e.load !== 'bw');
  if (spec.load === 'bw') return kind === 'swap' ? doSwap(oldId, toId, {}) : doAdd(toId, {});
  const key = (state.mode === 'str' && spec.strength) ? 'wStr' : 'wHyp';
  const w = startFor(spec, src)[key], light = Math.max(roundW(w * 0.65), spec.bar || 0);
  ui.setup = { kind, oldId, toId, light };
  openSheet(`<h2>${esc(spec.name)}</h2>
    <p class="lead">${esc(spec.eq)} · what weight should I start at${spec.load === 'hand' ? ' (per hand)' : ''}${spec.bar ? ` — total including the ${fmtW(spec.bar)} ${state.unit} bar` : ''}?</p>
    <p class="hint" style="margin:-6px 2px 4px">${src ? `Estimated from your ${esc(src.name)}: <b>${wLabel(w)}</b>. ` : ''}Estimates can be off — type your own number, or start light and find it.</p>
    <input id="sw" class="big-input" inputmode="decimal" value="${fmtW(w)}" aria-label="Starting weight in ${state.unit}">
    <div class="stack"><button class="btn primary" data-action="setup-go">Start with this weight</button>
    <button class="btn" data-action="setup-light">I don’t remember — start light (${wLabel(light)})</button>
    <button class="btn" data-action="setup-cancel">Cancel</button></div>`);
}
function setupGo(light) {
  const s = ui.setup; if (!s) return;
  let w = light ? s.light : fromDisp(parseNum($('#sw').value) ?? NaN);
  if (!(w >= 0)) return toast('Enter a number');
  if (!light) w = Math.max(0, w);
  const opts = { w, calib: light };
  if (s.kind === 'swap') doSwap(s.oldId, s.toId, opts); else doAdd(s.toId, opts);
}
function doSwap(oldId, toId, opts = {}) {
  const day = state.days.find(d => d.exercises.some(e => e.id === oldId)); if (!day) return;
  const idx = day.exercises.findIndex(e => e.id === oldId), old = day.exercises[idx], spec = SPEC[toId]; if (!spec) return;
  if (hasLoggedSets(oldId)) return toast('Clear this exercise’s logged sets first');
  const dr = state.drafts[day.id];
  let fresh = state.shelf[toId];
  if (!fresh) { fresh = buildFromSpec(spec, old); if (opts.w != null) applyWeight(fresh, opts.w); if (opts.calib) fresh.calib = true; }
  delete state.shelf[toId]; state.shelf[old.id] = old;
  day.exercises[idx] = fresh;
  if (dr) delete dr.ex[oldId];
  if (rest && rest.id === oldId) timerReset();
  save(); closeSheet(); render(); toast(`Switched to ${fresh.name}`);
}
function doAdd(toId, opts = {}) {
  const spec = SPEC[toId]; if (!spec) return;
  const fromSearch = !!ui.fromSearch, today = fromSearch && ui.search && ui.search.scope === 'today';
  if (today ? extrasOf(state.day).includes(toId) : allEx().some(e => e.id === toId)) return;
  const sib = allEx().find(e => GROUP_OF[e.id] === GROUP_OF[toId] && e.load !== 'bw');
  let ex = state.shelf[toId];
  if (!ex) { ex = buildFromSpec(spec, sib); if (opts.w != null) applyWeight(ex, opts.w); if (opts.calib) ex.calib = true; }
  if (today) { state.shelf[toId] = ex; addExtra(toId); }
  else { delete state.shelf[toId]; curDay().exercises.push(ex); }
  save(); render();
  if (fromSearch) { searchSheet(); } else closeSheet();
  toast(today ? `Added ${ex.name} for today` : `Added ${ex.name}`);
}
/* ───────────────────────── today-only extras · muscle finder · catch-up · programs ───────────────────────── */
const extrasOf = dayId => ((state.drafts[dayId] || {}).extra) || [];
const exercisesFor = day => { const extra = extrasOf(day.id).map(findEx).filter(e => e && !day.exercises.includes(e)); return day.exercises.concat(extra); };
const isGuest = ex => !curDay().exercises.includes(ex);
const dayOf = id => state.days.find(d => d.exercises.some(e => e.id === id));
function resetMarks() {   // clear "done" marks but keep notes and today's extra exercises
  for (const k of Object.keys(state.drafts)) { const dr = state.drafts[k]; state.drafts[k] = { started: null, ex: {}, extra: dr.extra || [], note: dr.note || '' }; }
}
function addExtra(id) { const dr = draftFor(state.day); dr.extra = dr.extra || []; if (!dr.extra.includes(id)) dr.extra.push(id); save(); }

const infoOf = id => {
  const s = SPEC[id];
  if (s) return { id, name: s.name, eq: s.eq, focus: s.focus, group: (groupById(GROUP_OF[id]) || {}).name || '', lvl: s.lvl || 'gym' };
  const e = findEx(id); return e ? { id, name: e.name, eq: '', focus: 'Custom', group: '', lvl: 'gym' } : null;
};
const inToday = id => curDay().exercises.some(e => e.id === id) || extrasOf(state.day).includes(id);
function matchMuscles(q) {
  const t = q.trim().toLowerCase(); if (!t) return [];
  return MUSCLES.filter(m => [m.label.toLowerCase(), ...m.alias].some(a => a.startsWith(t) || a.split(/[\s&-]+/).some(w => w.startsWith(t))));
}
function searchRows(q, S) {
  const t = q.trim().toLowerCase(), tokens = t.split(/\s+/).filter(Boolean);
  const ms = matchMuscles(t), seen = new Set(), rows = [];
  const push = (id, why) => {
    if (seen.has(id) || inToday(id)) return;
    const i = infoOf(id); if (!i) return;
    if (S.lvl !== 'all' && i.lvl !== S.lvl) return;
    seen.add(id); rows.push(Object.assign({ why }, i));
  };
  ms.forEach(m => m.top.forEach(id => push(id, 'top')));
  ms.forEach(m => m.groups.forEach(gid => { const g = groupById(gid); if (g) g.variants.slice().sort((a, b) => (b.kind === 'compound') - (a.kind === 'compound')).forEach(v => push(v.id, 'muscle')); }));
  if (tokens.length) {
    const ids = Object.keys(SPEC).concat(allEx().filter(e => !SPEC[e.id]).map(e => e.id));
    ids.map(id => { const i = infoOf(id); return { id, i, hay: `${i.name} ${i.eq} ${i.group} ${i.focus}`.toLowerCase() }; })
      .filter(x => tokens.every(tk => x.hay.includes(tk)))
      .sort((a, b) => (b.i.name.toLowerCase().startsWith(tokens[0]) ? 1 : 0) - (a.i.name.toLowerCase().startsWith(tokens[0]) ? 1 : 0))
      .forEach(x => push(x.id, 'name'));
  }
  return { ms, rows };
}
function paintSearch() {
  const S = ui.search, box = $('#qs-results'); if (!box) return;
  const { ms, rows } = searchRows(S.q, S), q = S.q.trim();
  const first = new Set(ms.map(m => m.id));
  $('#qs-muscles').innerHTML = MUSCLES.slice().sort((a, b) => (first.has(b.id) ? 1 : 0) - (first.has(a.id) ? 1 : 0))
    .map(m => `<button class="chip small ${first.has(m.id) ? 'sel' : ''}" data-action="sm" data-m="${esc(m.label)}">${esc(m.label)}</button>`).join('');
  let h = '';
  if (ms.length) h += `<div class="coach" style="margin:0 0 10px">💡 <b>${esc(ms[0].label)}:</b> ${esc(ms[0].tip)}</div>`;
  if (!q) h += `<p class="hint" style="margin:4px 2px 10px">Start typing a muscle — like <b>sho</b> for shoulders — or tap one above.</p>`;
  else if (!rows.length) h += `<p class="hint" style="margin:4px 2px 10px">Nothing matches “${esc(q)}”${S.lvl !== 'all' ? ' in this filter — try All' : ''}. You can also create a custom exercise below.</p>`;
  h += rows.slice(0, 40).map(r => {
    const dn = (dayOf(r.id) || {}).name, shelved = !!state.shelf[r.id];
    const sub = `${r.eq ? r.eq + ' · ' : ''}${r.focus}${dn ? ' · in ' + dn : shelved ? ' · used before' : ''}`;
    return `<button class="li" data-action="s-add" data-id="${r.id}"><div class="grow"><div class="name" style="font-size:15.5px">${esc(r.name)}${r.why === 'top' ? '<span class="tag up">⭐ top pick</span>' : ''}</div><div class="sub">${esc(sub)}</div></div><span class="sub" style="font-size:20px">＋</span></button>`;
  }).join('');
  if (rows.length > 40) h += `<p class="hint" style="text-align:center">Showing 40 of ${rows.length} — keep typing to narrow it down.</p>`;
  box.innerHTML = h;
}
function searchSheet() {
  const S = ui.search = ui.search || { q: '', scope: 'today', lvl: state.programId === 'beginner' ? 'beginner' : 'all' };
  const seg = (action, key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-action="${action}" data-v="${v}" class="${S[key] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  openSheet(`<div class="searchbar"><h2>Find exercises</h2>
    <input id="qs" class="search" type="search" value="${esc(S.q)}" placeholder="Muscle or exercise — try “shoulders”" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Search exercises"></div>
    <div class="chips" id="qs-muscles"></div>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 12px"><span class="hint">Add:</span>${seg('sscope', 'scope', [['today', 'Today only'], ['keep', 'Keep in plan']])}${seg('slvl', 'lvl', [['all', 'All'], ['gym', 'Gym'], ['beginner', 'Beginner']])}</div>
    <div id="qs-results"></div>
    <div class="stack" style="margin-top:8px"><button class="btn" data-action="edit-new">Create a custom exercise</button><button class="btn" data-action="sheet-close">Close</button></div>`, 'finder');
  paintSearch();
}
function searchAdd(id) {
  ui.fromSearch = true;
  if (inProgram(id) || state.shelf[id]) {              // already known (other day, or used before): no weight question
    if (inProgram(id)) { addExtra(id); render(); searchSheet(); toast('Added for today'); return; }
    return doAdd(id);
  }
  setupSheet('add', null, id);
}

// ── catch-up: exercises skipped in a recent session on another day
function catchUp() {
  const now = Date.now();
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    if (now - new Date(s.date) > 6 * DAY_MS) break;
    if (s.day === state.day || (state.catchDone || []).includes(s.id)) continue;
    const day = state.days.find(d => d.id === s.day); if (!day) continue;
    const covered = ex => state.sessions.some(x => new Date(x.date) >= new Date(s.date) && x.ex.some(e => e.id === ex.id || (GROUP_OF[e.id] && GROUP_OF[e.id] === GROUP_OF[ex.id])));
    const missed = day.exercises.filter(e => !covered(e) && !inToday(e.id));
    if (missed.length) return { s, day, missed: missed.slice(0, 6) };
  }
  return null;
}
function catchCard() {
  const c = catchUp(); if (!c) return '';
  const m = MUSCLES.find(x => x.groups.includes(GROUP_OF[c.missed[0].id]));
  return `<section class="card catch"><div class="row between"><div class="name" style="font-size:15.5px">↩︎ Skipped something?</div><button class="icon-btn" data-action="catch-dismiss" data-id="${c.s.id}" aria-label="Dismiss">✕</button></div>
    <div class="sub" style="margin:2px 0 10px;font-size:14px">In your <b>${esc(c.day.name)}</b> workout (${daysAgo(c.s.date)}) you didn’t do: ${esc(c.missed.map(e => e.name).join(', '))}.</div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary sm" data-action="catch-add" data-id="${c.s.id}">Add them to today</button>${m ? `<button class="btn sm" data-action="catch-find" data-m="${esc(m.label)}">Find ${esc(m.label.toLowerCase())} options</button>` : ''}</div></section>`;
}

// ── programs: "My program" and "Beginner" each keep their own days, history, drafts and shelf
const PROG_KEYS = ['days', 'sessions', 'drafts', 'shelf', 'mode', 'day'];
function beginnerDays() {
  const mk = ids => ids.map(id => buildFromSpec(SPEC[id]));
  return [
    { id: 'b1', name: 'Lower Body Basics', exercises: mk(['sumosq', 'bwrevlunge', 'bgluteb', 'sidelegraise', 'bwcalf']) },
    { id: 'b2', name: 'Cardio & Movement', exercises: mk(['jumpingjack', 'mtnclimber', 'highknees', 'skaters', 'kneeplank']) },
    { id: 'b3', name: 'Upper Body & Core', exercises: mk(['kneepushup', 'snowangel', 'lightohp', 'bdeadbug', 'bbirddog', 'superman']) },
    { id: 'b4', name: 'Stretch & Mobility', exercises: mk(['catcow', 'childpose', 'hipflexor', 'hamstretch', 'figure4']) },
  ];
}
function switchProgram(id) {
  if (state.programId === id) return;
  state.programs[state.programId] = Object.fromEntries(PROG_KEYS.map(k => [k, state[k]]));
  const nxt = state.programs[id] || (id === 'beginner'
    ? { days: beginnerDays(), sessions: [], drafts: {}, shelf: {}, mode: 'hyp', day: 'b1' }
    : { days: defaults().days, sessions: [], drafts: {}, shelf: {}, mode: 'hyp', day: 'legs' });
  PROG_KEYS.forEach(k => { state[k] = nxt[k]; });
  delete state.programs[id]; state.programId = id;
  ui.search = null; ui.chat = null; ui.tab = 'train'; rest = null; clearInterval(restT);
  state.day = nextDay().id; save(); window.scrollTo(0, 0); render();
  toast(id === 'beginner' ? '🌱 Beginner program' : 'My program');
}

/* ───────────────────────── personality: quotes, facts, coach ───────────────────────── */
// Quotes: three pools, one from each shown every week (plus an optional slide from your own saved quotes).
// Where the true author isn't well established I credit "Unknown" / "Proverb" / "Attributed to …" rather than guess.
const W = (flag, tag, t, rom, en, by, story) => ({ t, rom, en, by, story, tag: `${flag} ${tag}` });
const WORLD = [
  W('🇯🇵', 'Japanese proverb', '七転び八起き', 'Nana korobi, ya oki', 'Fall seven times, get up eight.', 'Japanese proverb', 'Literally “seven rolls, eight rises.” It’s the spirit behind Daruma dolls, which pop back upright however you knock them over.'),
  W('🇯🇵', 'Japanese proverb', '継続は力なり', 'Keizoku wa chikara nari', 'Continuing is power.', 'Japanese proverb', 'Often translated “persistence is strength” — the quiet motto of anyone who keeps showing up.'),
  W('🇯🇵', 'Japanese proverb', '石の上にも三年', 'Ishi no ue ni mo san-nen', 'Even on a stone, three years.', 'Japanese proverb', 'Sit on a cold stone for three years and it warms up. Patience pays off.'),
  W('🇯🇵', 'Japanese · Zeami', '初心忘るべからず', 'Shoshin wasuru bekarazu', 'Never forget your beginner’s mind.', 'Zeami, Noh theatre master', 'Stay humble and curious. Even after years of lifting, you’re still learning the movement.'),
  W('🇨🇳', 'Chinese · Laozi', '千里之行，始於足下', 'Qiān lǐ zhī xíng, shǐ yú zú xià', 'A journey of a thousand li begins beneath your feet.', 'Laozi, Tao Te Ching', 'The original “thousand miles, single step” line. A li is roughly half a kilometre.'),
  W('🇨🇳', 'Chinese proverb', '不怕慢，就怕站', 'Bú pà màn, jiù pà zhàn', 'Don’t fear going slowly — fear standing still.', 'Chinese proverb', 'Small weight jumps and slow progress are fine. Skipping the gym is the only real mistake.'),
  W('🇨🇳', 'Chinese proverb', '冰冻三尺，非一日之寒', 'Bīng dòng sān chǐ, fēi yī rì zhī hán', 'Three feet of ice doesn’t form in a single cold day.', 'Chinese proverb', 'Big results are the pile-up of many ordinary days.'),
  W('🇪🇸', 'Spanish proverb', 'Poco a poco se va lejos.', '', 'Little by little, you go far.', 'Spanish proverb', 'Also how every personal record actually happens.'),
  W('🇪🇸', 'Spanish saying', 'El que la sigue, la consigue.', '', 'Whoever keeps at it, gets it.', 'Spanish saying', 'It rhymes in Spanish, which makes it easy to repeat between sets.'),
  W('🏛️', 'Latin motto', 'Per aspera ad astra.', '', 'Through hardships to the stars.', 'Latin motto', 'The way up goes through difficulty — which is exactly what the last rep feels like.'),
  W('🏛️', 'Latin · Juvenal', 'Mens sana in corpore sano.', '', 'A sound mind in a sound body.', 'Juvenal, Satires', 'Juvenal wrote it as a prayer — you should pray for a healthy mind in a healthy body. One of the oldest fitness lines there is.'),
  W('🏛️', 'Latin proverb', 'Fortes fortuna adiuvat.', '', 'Fortune favours the brave.', 'Latin proverb (Terence)', 'A version appears in a play by the Roman writer Terence, in the 2nd century BC.'),
  W('🏛️', 'Olympic motto', 'Citius, Altius, Fortius.', '', 'Faster, Higher, Stronger.', 'Olympic motto', 'Introduced by Pierre de Coubertin, who credited his friend Father Henri Didon.'),
  W('🇩🇪', 'German proverb', 'Ohne Fleiß kein Preis.', '', 'No prize without hard work.', 'German proverb', 'The German cousin of “no pain, no gain.”'),
  W('🇫🇷', 'French proverb', 'C’est en forgeant qu’on devient forgeron.', '', 'By forging, one becomes a blacksmith.', 'French proverb', 'Practice makes perfect — reps make the lifter.'),
  W('🇮🇹', 'Italian proverb', 'Chi va piano va sano e va lontano.', '', 'He who goes slowly goes safely, and goes far.', 'Italian proverb', 'Joint-friendly progression, in proverb form.'),
  W('🇰🇷', 'Korean proverb', '시작이 반이다', 'Sijagi bani-da', 'Starting is half the battle.', 'Korean proverb', 'Literally “the start is half.” Just getting to the gym is half the work.'),
  W('🇰🇪', 'Swahili proverb', 'Haba na haba hujaza kibaba.', '', 'Little by little fills the measure.', 'Swahili proverb', 'Small weight jumps add up. A kibaba is a small measuring cup.'),
  W('🇵🇹', 'Portuguese proverb', 'Água mole em pedra dura, tanto bate até que fura.', '', 'Soft water on hard stone keeps hitting until it pierces.', 'Portuguese proverb', 'Consistency beats force — a drip at a time, water drills through rock.'),
  W('🌙', 'Arabic proverb', 'الصبر مفتاح الفرج', 'Aṣ-ṣabr miftāḥ al-faraj', 'Patience is the key to relief.', 'Arabic proverb', 'Results — and recovery — come to those who can wait.'),
  W('🇬🇷', 'Greek · Delphic maxim', 'Μηδὲν ἄγαν', 'Mēdèn ágan', 'Nothing in excess.', 'Delphic maxim', 'Said to be inscribed at the Temple of Apollo at Delphi. Great advice for rest days and for not overtraining.'),
];
const WS = '✍️ Words of wisdom', IR = '🏋️ Iron wisdom';
const Q = (tag, t, by, story) => ({ t, by, story, tag });
const WISDOM = [
  Q(WS, 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Will Durant', 'Often credited to Aristotle, but it’s Will Durant summarising Aristotle’s ideas in The Story of Philosophy (1926).'),
  Q(WS, 'Success is the sum of small efforts, repeated day in and day out.', 'Robert Collier'),
  Q(WS, 'I hated every minute of training, but I said, “Don’t quit. Suffer now and live the rest of your life as a champion.”', 'Muhammad Ali'),
  Q(WS, 'Don’t count the days, make the days count.', 'Muhammad Ali'),
  Q(WS, 'Perseverance is not a long race; it is many short races one after the other.', 'Walter Elliot'),
  Q(WS, 'Well done is better than well said.', 'Benjamin Franklin'),
  Q(WS, 'Discipline is the bridge between goals and accomplishment.', 'Jim Rohn'),
  Q(WS, 'Motivation gets you started. Habit keeps you going.', 'Jim Ryun'),
  Q(WS, 'Energy and persistence conquer all things.', 'Benjamin Franklin'),
  Q(WS, 'It’s not whether you get knocked down, it’s whether you get up.', 'Vince Lombardi'),
  Q(WS, 'Hard work beats talent when talent doesn’t work hard.', 'Tim Notke'),
  Q(WS, 'Nothing will work unless you do.', 'Maya Angelou'),
  Q(WS, 'Do what you can, with what you’ve got, where you are.', 'Theodore Roosevelt', 'Roosevelt credited the line to a friend, “Squire Bill Widener,” in his autobiography.'),
  Q(WS, 'The best time to plant a tree was twenty years ago. The second best time is now.', 'Proverb'),
  Q(WS, 'Slow is smooth, smooth is fast.', 'Proverb'),
  Q(WS, 'Rome wasn’t built in a day.', 'Proverb'),
];
const LIFT = [
  Q(IR, 'The iron never lies to you.', 'Henry Rollins', 'From his essay “Iron and the Soul” on what lifting teaches you: the weight is the weight, no matter what you tell yourself.'),
  Q(IR, 'The last three or four reps is what makes the muscle grow.', 'Arnold Schwarzenegger', 'From the 1977 documentary Pumping Iron — Arnold on pushing through the hardest reps.'),
  Q(IR, 'Carry the calf every day, and one day you’ll be carrying the bull.', 'Legend of Milo of Croton', 'The Greek wrestler Milo supposedly lifted a newborn calf every day until it was a full-grown bull — the original “progressive overload” story. Probably a legend, but the principle is real.'),
  Q(IR, 'I fear not the man who has practiced 10,000 kicks once, but the man who has practiced one kick 10,000 times.', 'Attributed to Bruce Lee', 'There’s no firm source for this one, but the idea — deliberate repetition — is solid.'),
  Q(IR, 'Exercise is king. Nutrition is queen. Put them together and you’ve got a kingdom.', 'Jack LaLanne'),
  Q(IR, 'The only bad workout is the one that didn’t happen.', 'Unknown'),
  Q(IR, 'The pain you feel today will be the strength you feel tomorrow.', 'Unknown'),
  Q(IR, 'Small daily improvements are the key to staggering long-term results.', 'Unknown'),
  Q(IR, 'Show up. Do the work. Repeat.', 'Unknown'),
  Q(IR, 'Rest is part of the program, not a break from it.', 'Unknown'),
  Q(IR, 'The body achieves what the mind believes.', 'Unknown'),
  Q(IR, 'Do something today that your future self will thank you for.', 'Unknown'),
  Q(IR, 'Strive for progress, not perfection.', 'Unknown'),
];
const FACTS = [
  'Your gluteus maximus is the largest muscle in your body — which is why hip thrusts and squats are such efficient lifts.',
  'Soreness (DOMS) usually peaks 1–3 days after a workout. It isn’t lactic acid — that clears within about an hour.',
  'Early strength gains come mostly from your nervous system learning the movement, not from bigger muscles. That’s why the first weeks feel so fast.',
  'Muscle is roughly 75% water, and even mild dehydration can hurt performance. Sip water through your session.',
  'After a hard session, muscle protein synthesis stays elevated for around 24–48 hours — one reason to spread protein across the day.',
  'Tendons and ligaments adapt more slowly than muscle, so small, steady weight jumps protect your joints.',
  'Lifting weights increases bone density, which helps protect against fractures later in life.',
  'Adults who don’t strength-train can lose roughly 3–8% of their muscle mass per decade after age 30.',
  'Resting 2–3 minutes between heavy sets generally lets you lift more total reps than resting just 60 seconds.',
  'How often you train a muscle matters less than your total weekly hard sets. Splitting those sets across 2+ sessions can help by keeping each set high-quality (Schoenfeld et al., 2019 meta-analysis).',
  'Pound for pound, muscle burns roughly three times more calories at rest than fat does.',
  'Much of your growth hormone release happens during deep sleep — sleep is a legit training tool.',
  'You’re stronger lowering a weight than lifting it, so a controlled 2–3 second lowering phase is a free way to make sets count.',
  'You have 600+ skeletal muscles. Face pulls and rear-delt flys work the small ones behind your shoulders that desk time neglects.',
  'Research suggests about 1.6 g of protein per kg of body weight per day captures most of the muscle-building benefit (Morton et al., 2018).',
  'A few lighter ramp-up sets before your first heavy set can make the working weight feel smoother and safer.',
  'Muscles appear to keep a “memory” — regaining strength after a break is faster than building it the first time.',
  'Pallof presses train your core to resist rotation — a different job from crunches, and just as important for a stable spine.',
  'Calves are built for endurance, so higher reps (10–15+) with a full stretch at the bottom tend to work well.',
  'Consistency beats intensity: three steady sessions a week for a year beats one heroic month.',
];
const CHEERS = ['Crushed it', 'Strong work', 'Another one in the bank', 'Session complete', 'Beast mode: done', 'Look at you go'];
const DAY_EMOJI = { legs: '🦵', pull: '🧗', push: '💪', b1: '🌱', b2: '🏃', b3: '🤸', b4: '🧘' };
const FEEL_MSG = {
  energized: 'Love that energy — a great day to chase a rep PR. 🔥',
  normal: 'Solid. Stick to the plan and let the numbers climb.',
  tired: 'Tired days count too. Hold your weights, nail the form, keep it efficient.',
  sore: 'Warm up a little longer today and skip the PR hunting. Gentle movement helps soreness.',
};
const QUESTIONS = [
  { k: 'days', q: 'How many days a week can you realistically train?', opts: [['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']], get: () => String(state.goalDays), set: v => { state.goalDays = +v; } },
  { k: 'exp', q: 'How long have you been lifting?', opts: [['new', 'Under 6 months'], ['mid', '6 months – 2 years'], ['vet', '2+ years']], get: () => state.exp, set: v => { state.exp = v; } },
  { k: 'goal', q: 'What’s your main goal right now?', opts: [['muscle', 'Build muscle'], ['strength', 'Get stronger'], ['both', 'Both']], get: () => state.goal, set: v => { state.goal = v; } },
  { k: 'sleep', q: 'How much do you usually sleep?', opts: [['lt6', 'Under 6 h'], ['67', '6–7 h'], ['78', '7–8 h'], ['8', '8 h+']], get: () => state.sleepAvg, set: v => { state.sleepAvg = v; } },
  { k: 'protein', q: 'How’s your protein intake?', opts: [['low', 'Barely think about it'], ['ok', 'Decent'], ['dialed', 'Dialed in']], get: () => state.protein, set: v => { state.protein = v; } },
];

const localMs = () => { const d = new Date(); return d.getTime() - d.getTimezoneOffset() * 60000; };
const todayStr = () => new Date(localMs()).toISOString().slice(0, 10);
const dailyFact = () => FACTS[(Math.floor(localMs() / DAY_MS) + ui.factOffset) % FACTS.length];
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const todayRec = () => (state.today && state.today.date === todayStr()) ? state.today : null;
const lowDay = () => { const t = todayRec(); return !!t && (t.energy === 'tired' || t.sleep === 'lt6'); };

function weekStart(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function countInWeek(ws) { const end = new Date(ws); end.setDate(end.getDate() + 7); return state.sessions.filter(s => { const t = new Date(s.date); return t >= ws && t < end; }).length; }
const weekCount = () => countInWeek(weekStart());
function streakWeeks() {
  let ws = weekStart(), n = 0;
  for (let i = 0; i < 260; i++) { if (countInWeek(ws) >= state.goalDays) n++; else if (i > 0) break; ws = new Date(ws); ws.setDate(ws.getDate() - 7); }
  return n;
}
function lastOf(id) { for (let i = state.sessions.length - 1; i >= 0; i--) if (state.sessions[i].day === id) return state.sessions[i]; return null; }
function nextDay() {
  const ds = state.days.map((d, i) => ({ d, i, t: (lastOf(d.id) ? new Date(lastOf(d.id).date).getTime() : -1) }));
  ds.sort((a, b) => a.t - b.t || a.i - b.i);
  return ds[0].d;
}
function daysAgo(iso) {
  const a = new Date(iso); a.setHours(0, 0, 0, 0); const b = new Date(); b.setHours(0, 0, 0, 0);
  const n = Math.round((b - a) / DAY_MS); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}
function readyList() {
  return allEx().filter(ex => { if (ex.load === 'bw') return false; const m = emode(ex), h = hist(ex.id, m); return h.length && evaluate(ex, m).action === 'up' && ex[wkey(ex)] <= h[0].w + 0.01; });
}
function stalledList() {
  return allEx().filter(ex => { if (ex.load === 'bw') return false; const m = emode(ex), h = hist(ex.id, m); return h.length && evaluate(ex, m).action === 'down' && ex[wkey(ex)] >= h[0].w - 0.01; });
}

function suggestions() {
  const out = [], t = todayRec(), nd = nextDay(), last = lastOf(nd.id), n = state.sessions.length;
  out.push({ icon: '🎯', title: `Up next: ${nd.name}`, upnext: true,
    text: last ? `You last trained it ${daysAgo(last.date)}. Keeping the rotation even keeps every muscle group fresh.` : 'You haven’t logged this one yet — a perfect place to start.',
    label: state.day === nd.id ? null : `Open ${nd.name}`, act: `goday:${nd.id}` });

  if (t && lowDay()) out.push({ icon: '🛌', hot: true, title: 'Low-energy day', text: 'Keep today’s weights where they are, trim to your main lifts, and focus on clean reps. I won’t push weight increases after this session.' });
  else if (t && t.energy === 'sore') out.push({ icon: '💢', hot: true, title: 'Feeling sore', text: 'Add a few extra warm-up sets, move through a full range of motion, and skip chasing PRs today.' });
  else if (t && t.energy === 'energized') out.push({ icon: '⚡', title: 'You’re fired up', text: 'Good day to push a main lift for a rep PR — keep form tight and rest fully between heavy sets.' });

  const g = state.goalDays, c = weekCount(), rem = g - c, left = 6 - ((new Date().getDay() + 6) % 7);
  if (rem <= 0) out.push({ icon: '🏆', title: 'Weekly goal hit', text: `${c}/${g} workouts done this week. Extra sessions are optional — recovery counts too.` });
  else if (rem >= left + 1) out.push({ icon: '📅', hot: true, title: 'Every day counts this week', text: `${c} of ${g} done with ${left + 1} day${left ? 's' : ''} left including today. A short session beats skipping.`, label: `Open ${nd.name}`, act: `goday:${nd.id}` });
  else out.push({ icon: '📅', title: `${c} of ${g} workouts this week`, text: `${rem} more to go and ${left + 1} day${left ? 's' : ''} left including today. You’re on track.` });

  if (state.programId === 'beginner') out.push({ icon: '🌱', title: 'Beginner tips', text: 'Move with control, breathe, and stop if something hurts. Rest 30–60 seconds between sets, take a rest day between hard days, and add reps before making a move harder.' });
  const ready = readyList();
  if (ready.length) out.push({ icon: '⬆️', hot: true, title: `Ready to go heavier (${ready.length})`, text: `${ready.slice(0, 4).map(e => e.name).join(', ')}${ready.length > 4 ? '…' : ''} — you’ve earned the next step up.`, label: 'See Progress', act: 'tab:progress' });
  const stalled = stalledList();
  if (stalled.length) out.push({ icon: '🧱', hot: true, title: 'Time to deload', text: `${stalled.slice(0, 3).map(e => e.name).join(', ')} stalled or missed reps repeatedly. Drop about 10%, check sleep and food, then rebuild.`, label: 'See Progress', act: 'tab:progress' });

  if (state.programId !== 'beginner' && state.mode === 'hyp' && n >= 6) {
    const strReady = allEx().filter(ex => { if (!ex.strength) return false; const h = hist(ex.id, 'hyp')[0]; return h && isTop(h, { sets: h.sets, max: h.max }); });
    if (strReady.length >= 2 || state.goal === 'strength') out.push({ icon: '🏋️', title: 'Try a 5×5 strength block', text: strReady.length >= 2 ? `${strReady.length} of your compound lifts have maxed out the 3×10–12 range. A 4–6 week 5×5 block on those lifts is a great next step (isolation stays 3×10–12).` : 'You want to get stronger — 5×5 on your compound lifts is the classic way. Isolation work stays 3×10–12.', label: 'Switch to 5×5', act: 'mode:str' });
  }
  if (state.programId !== 'beginner' && state.mode === 'str') {
    const oldest = (() => { let d = null; for (let i = state.sessions.length - 1; i >= 0 && state.sessions[i].mode === 'str'; i--) d = state.sessions[i].date; return d; })();
    if (oldest && Date.now() - new Date(oldest) > 35 * DAY_MS) out.push({ icon: '🔄', title: 'Time to cycle back?', text: 'You’ve been in 5×5 for 5+ weeks. Switching back to 3×10–12 for a few weeks lets joints recover and builds muscle.', label: 'Switch to 3×10', act: 'mode:hyp' });
    else out.push({ icon: '🔥', title: 'Warm up for 5×5', text: 'Before your first heavy set, do 2–3 ramp-up sets (about 50%, 70%, 85% of the working weight) with fewer reps.' });
  }
  if (n >= 3 && state.goalDays <= 3) out.push({ icon: '🔁', title: 'Spread your weekly sets', text: 'Total weekly hard sets matter most, but splitting them across two sessions keeps each set fresh. If you can fit a 4th day, repeat Push or Pull as a shorter session.' });

  if (state.sleepAvg === 'lt6' || state.sleepAvg === '67') out.push({ icon: '😴', title: 'Sleep is your free supplement', text: 'Aim for 7–9 hours. Short sleep slows recovery and makes the same weights feel heavier.' });
  if (state.protein === 'low') out.push({ icon: '🍗', title: 'Protein check', text: 'Aim for about 1.6 g per kg of body weight per day (≈0.7 g per lb), spread over 3–4 meals.' });
  if (state.exp === 'new') out.push({ icon: '🌱', title: 'Beginner gains are real', text: 'New lifters can often add weight every 1–2 weeks. Prioritise clean form and let the weight follow.' });
  if (state.exp === 'vet') out.push({ icon: '📈', title: 'Progress takes patience', text: 'Gains come slower with experience. Lean on 5×5 blocks, small jumps, and a planned easy week every 6–8 weeks.' });

  const unanswered = QUESTIONS.filter(q => !q.get()).length;
  if (unanswered) out.push({ icon: '💬', title: 'Help me coach you', text: `${unanswered} quick question${unanswered > 1 ? 's' : ''} in this tab will make my advice a lot more personal.`, label: 'Answer them', act: 'tab:coach' });
  return out;
}

function ring(n, g) {
  const c = 2 * Math.PI * 22, p = Math.min(1, n / Math.max(1, g));
  return `<div class="ring ${n >= g ? 'full' : ''}" aria-label="${n} of ${g} workouts this week"><svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" class="bg"/><circle cx="28" cy="28" r="22" class="fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg><span>${n}/${g}</span></div>`;
}
const factBtn = () => `<button class="fact" data-action="fact-next"><span class="ico">💡</span><span class="grow"><b>Did you know?</b> ${esc(dailyFact())}</span><i>↻</i></button>`;

function feelCard() {
  const t = todayRec();
  const ch = (k, v, l) => `<button class="chip ${t && t[k] === v ? 'sel' : ''}" data-action="feel" data-k="${k}" data-v="${v}">${l}</button>`;
  const sleep = `<div class="chips wrap">${ch('sleep', 'lt6', '😵 Under 6 h')}${ch('sleep', 'ok', '👍 6–8 h')}${ch('sleep', 'good', '🌙 8 h+')}</div>`;
  if (!t || !t.energy || ui.editFeel) {
    return `<section class="card"><div class="name" style="font-size:16px">How are you feeling today?</div><div class="chips wrap" style="margin-top:8px">${ch('energy', 'energized', '⚡ Energized')}${ch('energy', 'normal', '🙂 Normal')}${ch('energy', 'tired', '😴 Tired')}${ch('energy', 'sore', '💢 Sore')}</div><div class="sub" style="margin:2px 0 6px">Sleep last night?</div>${sleep}</section>`;
  }
  return `<section class="card"><div class="row between"><div class="grow"><div class="name" style="font-size:15px">${FEEL_MSG[t.energy]}</div>${lowDay() ? '<div class="sub" style="margin-top:3px">I won’t push weight increases after today’s session.</div>' : ''}</div><button class="btn sm" data-action="feel-edit">Change</button></div>${!t.sleep ? `<div class="sub" style="margin:10px 0 6px">Sleep last night?</div>${sleep}` : ''}</section>`;
}

function viewHero() {
  const nd = nextDay(), c = weekCount(), g = state.goalDays, st = streakWeeks();
  const tip = suggestions().find(s => s.hot);
  const dayName = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  return `<section class="hero">
    <div class="row between"><div class="grow"><div class="greet">${greeting()}${state.name ? ', ' + esc(state.name) : ''} 👋</div>
      <div class="sub">${dayName} · Up next: <b>${DAY_EMOJI[nd.id] || ''} ${esc(nd.name)}</b>${st ? ` · 🔥 ${st}-week streak` : ''}</div></div>${ring(c, g)}</div>
    <div style="margin-top:8px"><button class="linkbtn" style="padding-left:0" data-action="program" data-p="${state.programId === 'beginner' ? 'main' : 'beginner'}">${state.programId === 'beginner' ? '🌱 Beginner program · switch to My program' : '🌱 Try the Beginner program'}</button></div>
  </section>${quoteSection()}${factBlock()}${feelCard()}${tip ? `<button class="banner tip" data-action="sug" data-act="${esc(tip.act || 'tab:coach')}"><b>${tip.icon} ${esc(tip.title)}</b><span>${esc(tip.text)}</span></button>` : ''}`;
}

function viewCoach() {
  let h = `<button class="ask-ai" data-action="ask-free" style="margin-top:0"><span>✨</span><span class="grow">Ask the coach anything…</span><i>→</i></button><div class="h2" style="margin-top:4px">Coach says</div>` + suggestions().map(s => `<div class="card sug"><div class="row" style="align-items:flex-start"><span class="ico">${s.icon}</span><div class="grow"><div class="name" style="font-size:15.5px">${esc(s.title)}</div><div class="prose" style="margin-top:3px">${esc(s.text)}</div>${s.label ? `<button class="btn primary sm" style="margin-top:10px" data-action="sug" data-act="${esc(s.act)}">${esc(s.label)}</button>` : ''}</div></div></div>`).join('');
  h += `<div class="h2">Help me coach you</div><p class="hint" style="margin:0 4px 10px">Answer these and my suggestions get more personal. You can change any answer later.</p>`;
  h += QUESTIONS.map(Q => `<div class="card"><div class="name" style="font-size:15.5px;margin-bottom:8px">${esc(Q.q)}</div><div class="chips wrap" style="padding-bottom:0">${Q.opts.map(([v, l]) => `<button class="chip ${Q.get() === v ? 'sel' : ''}" data-action="ans" data-k="${Q.k}" data-v="${v}">${esc(l)}</button>`).join('')}</div></div>`).join('');
  h += `<div class="h2">Did you know?</div>${factBlock()}`;
  return h;
}

function onboardSheet() {
  openSheet(`<h2>Welcome 👋</h2><p class="lead">Two quick things so I can make this feel like yours.</p>
    <label class="field"><span>What should I call you?</span><input id="ob-name" autocomplete="given-name" value="${esc(state.name)}" placeholder="Your name"></label>
    <div class="q"><h3>How many days a week do you want to train?</h3><div class="chips wrap">${[2, 3, 4, 5].map(n => `<button class="chip ${state.goalDays === n ? 'sel' : ''}" data-action="ob-days" data-v="${n}">${n}</button>`).join('')}</div></div>
    <div class="stack"><button class="btn primary" data-action="ob-save">Let’s go</button><button class="btn" data-action="ob-skip">Skip for now</button></div>`);
}

function confetti() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = ['#a3e635', '#60a5fa', '#fb923c', '#f472b6', '#fbbf24'];
  for (let i = 0; i < 44; i++) {
    const s = document.createElement('i');
    s.style.left = Math.random() * 100 + '%'; s.style.background = cols[i % cols.length];
    s.style.animationDelay = Math.random() * 0.5 + 's'; s.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
    box.appendChild(s);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3400);
}

/* ───────────────────────── quotes: weekly trio, save, share, add your own ───────────────────────── */
const weekNo = () => Math.floor((localMs() / DAY_MS - 4) / 7);
function weeklyQuotes() {
  const w = weekNo() + ui.qOffset;
  const out = [WORLD[w % WORLD.length], WISDOM[(w * 5 + 2) % WISDOM.length], LIFT[(w * 3 + 1) % LIFT.length]];
  if (state.qlist.length) {
    const m = state.qlist[(Math.floor(localMs() / DAY_MS) + ui.qOffset) % state.qlist.length];
    out.push(Object.assign({}, m, { tag: m.custom ? '💛 Your own quote' : '♥ From your saved quotes' }));
  }
  return out;
}
const isSaved = q => state.qlist.some(x => x.t === q.t);
const shareText = q => `“${q.en ? `${q.t}${q.rom ? ' (' + q.rom + ')' : ''} — ${q.en}` : q.t}” — ${q.by || 'Unknown'}`;
const quoteTopic = q => `Quote: “${q.t}” — ${q.by || 'Unknown'}${q.rom ? `. Romanization: ${q.rom}` : ''}${q.en ? `. Translation: ${q.en}` : ''}`;

function slideHtml(q, i) {
  const foreign = !!q.en, saved = isSaved(q), open = ui.story === q.t;
  return `<article class="qslide ${foreign ? 'foreign' : ''}"><div class="qtag">${esc(q.tag)}</div>
    <p class="qtext">${foreign ? esc(q.t) : '“' + esc(q.t) + '”'}</p>
    ${q.rom ? `<p class="qrom">${esc(q.rom)}</p>` : ''}${q.en ? `<p class="qen">“${esc(q.en)}”</p>` : ''}
    <div class="qby">— ${esc(q.by || 'Unknown')}</div>
    ${open && q.story ? `<div class="qstory">${esc(q.story)}</div>` : ''}
    <div class="qact"><button data-action="q-fav" data-i="${i}" class="${saved ? 'on' : ''}" aria-label="${saved ? 'Remove from saved' : 'Save quote'}">${saved ? '♥' : '♡'}</button><button data-action="q-share" data-i="${i}" aria-label="Share">↗</button><button data-action="q-ask" data-i="${i}">✨ Explain</button>${q.story ? `<button data-action="q-story" data-i="${i}">${open ? 'Hide' : 'Story'} ▾</button>` : ''}</div></article>`;
}
function quoteSection() {
  const qs = ui.quotes = weeklyQuotes();
  if (ui.qIndex > qs.length - 1) ui.qIndex = 0;
  return `<div class="qcar" id="qcar">${qs.map(slideHtml).join('')}</div>
    <div class="qbar"><div class="qdots">${qs.map((_, i) => `<i class="${i === ui.qIndex ? 'on' : ''}"></i>`).join('')}</div>
    <button class="linkbtn" data-action="q-surprise">🔀 Surprise me</button><button class="linkbtn" data-action="q-collection">💛 My quotes (${state.qlist.length})</button></div>`;
}
function bindCarousel() {
  const car = $('#qcar'); if (!car || !car.firstElementChild) return;
  const step = () => car.firstElementChild.offsetWidth + 10;
  car.scrollLeft = (ui.qIndex || 0) * step();
  car.addEventListener('scroll', () => {
    const i = Math.max(0, Math.min(car.children.length - 1, Math.round(car.scrollLeft / step())));
    if (i !== ui.qIndex) { ui.qIndex = i; document.querySelectorAll('.qdots i').forEach((d, k) => d.classList.toggle('on', k === i)); }
  }, { passive: true });
}
function collectionSheet() {
  openSheet(`<h2>💛 My quotes</h2><p class="lead">Quotes you save (♡) or write yourself appear as a bonus slide.</p>
    ${state.qlist.length ? state.qlist.map((q, i) => `<div class="rev"><div class="grow"><div class="prose" style="color:var(--text);margin:0">${q.en ? esc(q.t) + ' — “' + esc(q.en) + '”' : '“' + esc(q.t) + '”'}</div><div class="why">— ${esc(q.by || 'Unknown')}</div></div><button class="icon-btn" data-action="q-del" data-i="${i}" aria-label="Remove">✕</button></div>`).join('') : '<p class="hint">Nothing yet — tap ♡ on a quote, or add your own below.</p>'}
    <div class="h2" style="margin-top:14px">Add your own</div>
    <label class="field"><span>Quote</span><input id="q-text" maxlength="240" placeholder="Something that gets you moving" autocomplete="off"></label>
    <label class="field"><span>Who said it? (optional)</span><input id="q-by" maxlength="60" placeholder="You, a coach, a song…" autocomplete="off"></label>
    <div class="stack"><button class="btn primary" data-action="q-add">Add quote</button><button class="btn" data-action="sheet-close">Close</button></div>`);
}

/* ───────────────────────── AI coach chat (talks to /api/ask) ───────────────────────── */
const askBtn = () => `<button class="ask-ai" data-action="ask-fact"><span>✨</span><span class="grow">Ask a follow-up about this…</span><i>→</i></button>`;
const factBlock = () => factBtn() + askBtn();
const CHAT_SUGG = {
  fact: ['Explain this in simple terms', 'Is that still the latest research?', 'How does this apply to my program?', 'What’s the catch or exception?'],
  quote: ['What’s the story behind this?', 'How can I use this in my training?', 'Is it attributed correctly?'],
  free: ['How do I know when to add weight?', 'How many sets per week do I need?', 'How long should I rest between sets?', 'What should I eat after lifting?'],
};
function coachContext() {
  const days = state.days.map(d => `${d.name}: ${d.exercises.map(e => e.name).join(', ')}`).join(' | ').slice(0, 900);
  return `Program (${state.goalDays} days/week target; currently ${state.mode === 'str' ? '5×5 strength' : '3×10 volume'} mode): ${days}. Goal: ${state.goal || 'not set'}. Experience: ${state.exp || 'not set'}. Workouts logged: ${state.sessions.length}. Units: ${state.unit}.`;
}
function fmtAI(s) {
  let html = '', list = false;
  for (const ln of esc(s).split('\n')) {
    const m = ln.match(/^\s*[-*•]\s+(.*)/);
    if (m) { if (!list) { html += '<ul>'; list = true; } html += `<li>${m[1]}</li>`; }
    else { if (list) { html += '</ul>'; list = false; } if (ln.trim()) html += `<p>${ln}</p>`; }
  }
  if (list) html += '</ul>';
  return html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
function openChat(topic, kind) {
  if (!ui.chat || ui.chat.topic !== topic) ui.chat = { topic, kind, msgs: [], busy: false, needPass: false, error: '' };
  openSheet(`<div class="chat-head"><h2>Ask the coach ✨</h2>${topic ? `<div class="chat-topic">${esc(topic)}</div>` : ''}</div>
    <div class="chat-log" id="chat-log"></div>
    <div class="chips wrap chat-sugg" id="chat-sugg">${CHAT_SUGG[kind].map(q => `<button class="chip" data-action="chat-sugg" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div class="chat-err" id="chat-error" hidden></div>
    <div class="field" id="chat-pass" hidden><span>Coach passcode</span><div class="row"><input id="chat-pass-input" type="password" autocomplete="off" placeholder="The ASK_PASSCODE you set in Vercel"><button type="button" class="btn primary sm" data-action="chat-pass-save">Save</button></div></div>
    <form id="chat-form" class="chat-form"><input id="chat-input" autocomplete="off" enterkeyhint="send" maxlength="600" placeholder="Ask a question…"><button class="btn primary sm" type="submit">Send</button></form>
    <div class="hint" style="margin-top:6px;text-align:center">AI can make mistakes — double-check anything important.</div>`, 'chat');
  paintChat();
}
function chatBody() {
  const c = ui.chat;
  const intro = `<div class="bub ai"><p>${c.kind === 'free' ? 'Ask me anything about training, recovery or nutrition.' : 'Ask me anything about this. I’ll be straight about what’s solid and what’s still debated.'}</p></div>`;
  return intro + c.msgs.map(m => `<div class="bub ${m.role === 'user' ? 'me' : 'ai'}">${m.role === 'user' ? `<p>${esc(m.content)}</p>` : (m.content ? fmtAI(m.content) : '<span class="dots"><i></i><i></i><i></i></span>')}</div>`).join('');
}
function paintChat() {
  const log = $('#chat-log'); if (!log || !ui.chat) return;
  const c = ui.chat;
  log.innerHTML = chatBody(); log.scrollTop = log.scrollHeight;
  $('#chat-sugg').hidden = c.msgs.length > 0;
  $('#chat-pass').hidden = !c.needPass;
  const er = $('#chat-error'); er.hidden = !c.error; er.textContent = c.error || '';
}
function paintLastBubble() {
  const log = $('#chat-log'); if (!log || !ui.chat) return;
  const bubs = log.querySelectorAll('.bub.ai'), b = bubs[bubs.length - 1], m = ui.chat.msgs[ui.chat.msgs.length - 1];
  if (!b || !m || !m.content) return;
  const near = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
  b.innerHTML = fmtAI(m.content); if (near) log.scrollTop = log.scrollHeight;
}
async function sendChat(text) {
  const c = ui.chat; text = (text || '').trim();
  if (!c || c.busy || !text) return;
  const fail = msg => { c.msgs.splice(-2, 2); c.busy = false; c.error = msg; paintChat(); const i = $('#chat-input'); if (i) i.value = text; };
  c.busy = true; c.error = ''; c.msgs.push({ role: 'user', content: text });
  const a = { role: 'assistant', content: '' }; c.msgs.push(a); paintChat();
  let res;
  try {
    res = await fetch('/api/ask', {
      method: 'POST',
      headers: Object.assign({ 'content-type': 'application/json' }, state.askKey ? { 'x-app-key': state.askKey } : {}),
      body: JSON.stringify({ messages: c.msgs.slice(0, -1).map(m => ({ role: m.role, content: m.content })), topic: c.topic || undefined, context: coachContext() }),
    });
  } catch (e) { return fail('Couldn’t reach the coach. Check your connection and try again.'); }
  if (!res.ok) {
    let j = {}; try { j = await res.json(); } catch (e) { }
    if (res.status === 401) c.needPass = true;
    return fail(j.message || (res.status === 404 ? 'The AI coach only works on the deployed site — it isn’t available here.' : 'The coach had a hiccup. Try again.'));
  }
  if ((res.headers.get('content-type') || '').includes('application/json')) { const j = await res.json().catch(() => ({})); a.content = j.message || '…'; c.busy = false; paintChat(); return; }
  try {
    const reader = res.body.getReader(), dec = new TextDecoder();
    for (; ;) { const { done, value } = await reader.read(); if (done) break; a.content += dec.decode(value, { stream: true }); paintLastBubble(); }
  } catch (e) { if (!a.content) return fail('The connection dropped. Try again.'); }
  if (!a.content.trim()) return fail('The coach had nothing to say. Try again.');
  c.busy = false; paintChat();
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'chat-form') return;
  e.preventDefault(); const i = $('#chat-input'), v = i.value; i.value = ''; sendChat(v);
});

/* ───────────────────────── toast / sheets ───────────────────────── */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
function openSheet(html, cls = '') {
  $('#sheet-root').innerHTML = `<div class="backdrop" data-action="sheet-bg"><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  document.body.style.overflow = 'hidden';
}
function closeSheet() { $('#sheet-root').innerHTML = ''; document.body.style.overflow = ''; ui.fromSearch = false; }

/* ───────────────────────── views ───────────────────────── */
function render() {
  const y = window.scrollY;
  const v = { train: viewTrain, coach: viewCoach, progress: viewProgress, history: viewHistory, more: viewMore }[ui.tab]();
  $('#view').innerHTML = v; ui.pop = null; bindCarousel(); paintTimer();
  document.body.dataset.day = state.day;
  $('#title').textContent = { train: 'Train', coach: 'Coach', progress: 'Progress', history: 'History', more: 'More' }[ui.tab];
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  document.querySelectorAll('.unit button').forEach(b => b.classList.toggle('on', b.dataset.unit === state.unit));
  window.scrollTo(0, y);
}

function checkinDue() {
  const n = state.sessions.length;
  if (n < 4) return false;
  return !state.lastCheckin || Date.now() - new Date(state.lastCheckin) > 28 * DAY_MS;
}
const checkinBanner = () => checkinDue() ? `<button class="banner" data-action="checkin"><b>Time for a 2-minute check-in</b><span>Answer a few questions and I’ll adjust your weights.</span></button>` : '';

function viewTrain() {
  const day = curDay(), dr = state.drafts[day.id];
  const logged = draftLogged(day.id);
  let h = viewHero() + checkinBanner() + catchCard();
  h += `<div class="chips">${state.days.map(d => `<button class="chip ${d.id === day.id ? 'on' : ''}" data-action="day" data-id="${d.id}">${DAY_EMOJI[d.id] || ''} ${esc(d.name)}${draftLogged(d.id) ? ' •' : ''}</button>`).join('')}</div>`;
  if (state.programId === 'beginner') h += `<p class="hint" style="margin:0 4px 14px">🌱 <b>Beginner program.</b> Form first, rest 30–60 seconds between sets, and add reps before making things harder. Tap the chips on a card for easier or harder versions.</p>`;
  else h += `<div class="seg full" style="margin-bottom:6px"><button data-action="mode" data-mode="hyp" class="${state.mode === 'hyp' ? 'on' : ''}">3 × 10  Volume</button><button data-action="mode" data-mode="str" class="${state.mode === 'str' ? 'on' : ''}">5 × 5  Strength</button></div>`;
  if (state.programId !== 'beginner') h += `<p class="hint" style="margin:6px 4px 14px">${state.mode === 'str' ? 'Main compound lifts go heavy for 5×5. Isolation &amp; core stay at 3×10–15 to protect your joints.' : 'Tap ⏱ to time your rest. When you finish an exercise, mark it done.'}</p>`;
  h += exercisesFor(day).map(card).join('');
  h += noteCard(day, dr);
  h += `<div class="stack" style="margin-top:6px">
    <button class="btn primary" data-action="finish" ${logged ? '' : 'disabled'}>Finish workout${logged ? ` · ${logged} exercise${logged === 1 ? '' : 's'} done` : ''}</button>
    ${logged ? `<button class="btn" data-action="clear-draft">Discard this workout</button>` : ''}
    <button class="btn" data-action="add-ex">+ Add exercise</button>
  </div>`;
  return h;
}

function noteCard(day, dr) {
  const missed = day.exercises.filter(e => !markOf(((dr && dr.ex) || {})[e.id], scheme(e, emode(e)))).map(e => e.name);
  const logged = draftLogged(day.id);
  const chips = [['Felt strong 💪'], ['Low energy 😴'], ['Short on time ⏱'], ['Joint niggle 🩹']];
  if (logged && missed.length) chips.unshift([`Didn’t get to: ${missed.length > 3 ? missed.slice(0, 3).join(', ') + ' +' + (missed.length - 3) + ' more' : missed.join(', ')}`]);
  return `<section class="card note-card"><div class="name" style="font-size:16px">📝 Workout notes</div>
    <div class="sub" style="margin-bottom:8px">Anything worth remembering? Skipped something, felt off, a niggle…</div>
    <textarea id="wnote" rows="3" maxlength="600" placeholder="e.g. Ran out of time — didn’t get to shoulders">${esc((dr && dr.note) || '')}</textarea>
    <div class="chips wrap" style="padding:8px 0 0">${chips.map(([t]) => `<button class="chip small" data-action="note-add" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></section>`;
}
function card(ex) {
  const m = emode(ex), sc = scheme(ex, m);
  const d = (draftFor(state.day).ex)[ex.id];
  const bw = ex.load === 'bw';
  const w = d ? d.w : ex[wkey(ex)];
  const reps = d ? d.reps : [];
  const nLogged = reps.filter(r => r != null).length;
  const last = hist(ex.id, m)[0];
  const mk = markOf(d, sc), done = mk === 'hit';
  let tag = '';
  if (!bw && last && w > last.w + 0.01) tag = `<span class="tag up">↑ ${fmtW(w - last.w)}</span>`;
  else if (!bw && last && w < last.w - 0.01) tag = `<span class="tag down">↓ ${fmtW(last.w - w)}</span>`;
  const newTag = ex.isNew && !last ? '<span class="tag new">new</span>' : '';
  const guest = isGuest(ex), gday = guest ? (dayOf(ex.id) || {}).name : '';

  let stepper = '';
  if (!bw) {
    const sub = ex.load === 'hand' ? 'per hand' : ex.perSide ? (ex.bar ? `${fmtW(Math.max(0, (w - ex.bar) / 2))} ${state.unit} / side + ${fmtW(ex.bar)} bar` : `${fmtW(w / 2)} ${state.unit} / side`) : (ex.note && ex.id === 'bbcurl' ? 'plates + bar' : 'total');
    stepper = `<div class="stepper">
      <button data-action="wstep" data-id="${ex.id}" data-dir="-1" aria-label="Lighter">−</button>
      <button class="val" data-action="wedit" data-id="${ex.id}"><b>${fmtW(w)} <span style="font-size:15px;color:var(--muted)">${state.unit}</span></b><small>${sub}</small></button>
      <button data-action="wstep" data-id="${ex.id}" data-dir="1" aria-label="Heavier">+</button></div>`;
  }
  const lastLine = last ? `Last: ${bw ? '' : wLabel(last.w) + ' · '}${repsLabel(last)}` : 'No history yet';
  let coach = '';
  if (!nLogged && last && !bw) {
    const ev = evaluate(ex, m);
    if (ev.action === 'hold' || ev.action === 'up' || ev.action === 'down') coach = `<div class="coach ${ev.action === 'hold' ? '' : ev.action}"><b>${esc(ev.title)}.</b> ${esc(ev.why)}</div>`;
  }
  const effort = nLogged ? `<div class="effort"><span class="hint">Felt:</span><div class="seg" role="group">${[['easy', 'Easy'], ['good', 'Good'], ['hard', 'Hard']].map(([k, t]) => `<button data-action="effort" data-id="${ex.id}" data-v="${k}" class="${(d.effort || 'good') === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>` : '';

  return `<section class="card ${done ? 'done' : ''}">
    <div class="row between"><div class="grow"><div class="name">${esc(ex.name)}${newTag}${tag}${guest ? `<span class="tag new">today${gday ? ' · from ' + esc(gday) : ''}</span>` : ''}</div>
      <div class="sub">${rangeLabel(sc, ex)}${eqOf(ex) ? ' · ' + esc(eqOf(ex)) : ''}${m === 'str' ? ' · strength' : ''}${ex.note ? ' · ' + esc(ex.note) : ''}</div></div>
      ${guest ? `<button class="icon-btn" data-action="rm-extra" data-id="${ex.id}" aria-label="Remove from today" title="Remove from today">✕</button>` : ''}
      <button class="icon-btn" data-action="ex-menu" data-id="${ex.id}" aria-label="Details">⋯</button></div>
    ${variantChips(ex)}
    ${ex.calib && !bw ? '<div class="coach" style="margin:10px 0 0">🎯 <b>Finding your weight.</b> Use +/− until the last rep of each set feels hard but doable (about 2 reps left). I’ll learn from today.</div>' : ''}
    ${stepper}
    ${timerBtn(ex)}
    <div class="markrow"><button class="markbtn ${mk === 'hit' ? 'on' : ''}" data-action="mark" data-id="${ex.id}" data-v="hit" aria-pressed="${mk === 'hit'}">${mk === 'hit' ? '✓ Done' : 'Mark done'} · all ${sc.sets} × ${sc.max}${ex.secs ? ' sec' : ''}</button><button class="markbtn short ${mk === 'short' ? 'on' : ''}" data-action="mark" data-id="${ex.id}" data-v="short" aria-pressed="${mk === 'short'}">Fell short</button></div>
    <div class="hint">${esc(lastLine)}</div>
    ${effort}${coach}
  </section>`;
}

function sparkline(vals) {
  if (vals.length < 2) return `<svg class="spark" viewBox="0 0 78 30"><circle cx="39" cy="15" r="3"/></svg>`;
  const mn = Math.min(...vals), mx = Math.max(...vals), span = mx - mn || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 72 + 3},${26 - ((v - mn) / span) * 22}`);
  const [lx, ly] = pts[pts.length - 1].split(',');
  return `<svg class="spark" viewBox="0 0 78 30"><polyline points="${pts.join(' ')}"/><circle cx="${lx}" cy="${ly}" r="3"/></svg>`;
}

function viewProgress() {
  let h = checkinBanner();
  if (!state.sessions.length) h += `<div class="empty">Log your first workout and your progress charts and “go heavier” prompts show up here.</div>`;
  for (const d of state.days) {
    h += `<div class="h2">${esc(d.name)}</div>`;
    for (const ex of d.exercises) {
      const m = emode(ex), all = hist(ex.id).slice().reverse(), ev = all.length ? evaluate(ex, m) : null;
      const readyUp = ev && ev.action === 'up' && ex[wkey(ex)] <= hist(ex.id, m)[0].w + 0.01;
      let status = '';
      if (readyUp) status = '<span class="tag up">ready ↑</span>';
      else if (ev && ev.action === 'down') status = '<span class="tag down">deload</span>';
      else if (ev && ev.action === 'hold') status = '<span class="tag">build reps</span>';
      h += `<button class="li" data-action="ex-detail" data-id="${ex.id}"><div class="grow"><div class="name" style="font-size:15.5px">${esc(ex.name)}${status}</div>
        <div class="sub">${ex.load === 'bw' ? 'Bodyweight' : wLabel(ex[wkey(ex)])} · ${all.length} session${all.length === 1 ? '' : 's'}</div></div>
        ${sparkline(all.slice(-10).map(s => toDisp(s.w)))}</button>`;
    }
  }
  return h;
}

function viewHistory() {
  if (!state.sessions.length) return `<div class="empty">No workouts yet.<br>Finish one on the Train tab and it appears here.</div>`;
  return state.sessions.slice().reverse().map(s => {
    const simple = s.ex.every(e => e.simple);
    const sets = s.ex.reduce((n, e) => n + e.reps.filter(r => r > 0).length, 0);
    const vol = s.ex.reduce((n, e) => n + e.reps.reduce((a, r) => a + r * e.w, 0), 0);
    return `<details class="hist"><summary><div class="row between"><div><div class="name">${esc(s.dayName)} <span class="tag">${s.mode === 'str' ? '5×5' : '3×10'}</span></div>
      <div class="sub">${fmtDate(s.date)} · ${s.ex.length} exercise${s.ex.length === 1 ? '' : 's'}${simple ? '' : ` · ${sets} sets`}${!simple && vol ? ` · ${Math.round(toDisp(vol)).toLocaleString()} ${state.unit} volume` : ''}${s.note ? ' · 📝' : ''}</div>${s.note ? `<div class="sub hnote">${esc(s.note)}</div>` : ''}</div><span class="sub">▾</span></div></summary>
      <table class="t"><tr><th>Exercise</th><th>Weight</th><th>Reps</th></tr>${s.ex.map(e => `<tr><td>${esc(e.name)}${e.pr ? ' 🏆' : ''}</td><td>${e.w ? wLabel(e.w) : 'BW'}</td><td>${repsLabel(e)}</td></tr>`).join('')}</table>
      ${s.note ? `<div class="note-show">📝 ${esc(s.note)}</div>` : ''}
      <div class="row" style="padding:10px 0 14px;gap:8px"><button class="btn sm" data-action="edit-note" data-id="${s.id}">${s.note ? 'Edit note' : '📝 Add note'}</button><button class="btn sm danger" data-action="del-session" data-id="${s.id}">Delete workout</button></div></details>`;
  }).join('');
}
const fmtDate = iso => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

function viewMore() {
  return `
  <div class="h2">Program</div>
  <div class="seg full"><button data-action="program" data-p="main" class="${state.programId !== 'beginner' ? 'on' : ''}">My program</button><button data-action="program" data-p="beginner" class="${state.programId === 'beginner' ? 'on' : ''}">🌱 Beginner</button></div>
  <p class="hint" style="margin:8px 4px">Each program keeps its own workouts and history. <b>Beginner</b> is bodyweight-first: lower body basics, cardio &amp; movement, upper body &amp; core, and stretching — with easier and harder versions of every move.</p>
  <div class="h2">Profile</div>
  <button class="btn" data-action="profile">${state.name ? 'Hi, ' + esc(state.name) + ' · ' : ''}Edit name &amp; weekly goal (${state.goalDays} days)</button>
  <div class="h2">Check-in</div>
  <button class="btn" data-action="checkin">Run a progress check-in</button>
  <p class="hint" style="margin:8px 4px">${state.lastCheckin ? 'Last: ' + fmtDate(state.lastCheckin) + '. ' : ''}I’ll prompt you about once a month.</p>

  <div class="h2">AI coach</div>
  <div class="card"><div class="name" style="font-size:16px">Coach passcode</div><div class="sub" style="margin-bottom:10px">Only needed if you set <b>ASK_PASSCODE</b> in Vercel (recommended, so strangers can’t spend your credits).</div>
    <div class="row"><label class="field" style="flex:1;margin:0"><input id="askkey" type="password" autocomplete="off" placeholder="Passcode" value="${esc(state.askKey)}"></label><button class="btn sm" data-action="askkey-save">Save</button></div></div>
  <button class="btn" style="margin-top:10px" data-action="ask-free">✨ Ask the coach a question</button>

  <div class="h2">How “go heavier” works</div>
  <div class="card prose">
    <p><b>Double progression.</b> Work inside a rep range (e.g. 3 × 10–12). Add reps first. When <b>every set hits the top of the range</b> and it didn’t feel like a grind, add the smallest jump next time and start back at the low end.</p>
    <p><b>2-for-2 rule.</b> Strength-coaching guidance (NSCA/ACSM) says to raise load roughly 2–10% once you can beat your target by 1–2 reps for two sessions in a row. A hard-feeling top set gets one repeat before going up.</p>
    <p><b>5 × 5.</b> Hit all 25 reps with good form → add the smallest step next session. Miss reps twice at the same weight → drop ~10% and rebuild.</p>
    <p><b>Stalls.</b> Three sessions without more total reps → deload ~10%. Plan an easy week every 6–8 weeks.</p>
    <p><b>Typical pace.</b> Newer lifters can often add weight every 1–2 weeks on main lifts; isolation lifts progress slower. There’s no single research number — these are well-supported guidelines, so listen to your joints first.</p>
  </div>

  <div class="h2">Data</div>
  <div class="stack">
    <button class="btn" data-action="export">Export backup (.json)</button>
    <button class="btn" data-action="import">Import backup</button>
    <button class="btn danger" data-action="reset">Reset everything</button>
  </div>
  <p class="hint" style="margin:10px 4px">Your data lives on this phone only (no account). Export a backup now and then — and note that clearing browser data will erase it.</p>

  <div class="h2">Install on your phone</div>
  <div class="card prose"><p><b>iPhone:</b> open in Safari → Share → <b>Add to Home Screen</b>.<br><b>Android:</b> Chrome menu → <b>Install app</b>. It then works offline in the gym.</p></div>`;
}

/* ───────────────────────── rest timer & wake lock ───────────────────────── */
let rest = null, restT = null, wake = null;
const restSecs = ex => ex.load === 'bw' ? 45 : ex.kind === 'compound' ? (emode(ex) === 'str' ? 180 : 120) : 75;
const fmtT = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const restLeft = () => !rest ? 0 : rest.running ? Math.max(0, Math.ceil((rest.end - Date.now()) / 1000)) : rest.left;
const timerBtn = ex => `<button class="timer" data-timer="${ex.id}" aria-label="Rest timer"><i class="tf"></i><span class="ti">⏱</span><span class="tt"></span><span class="th"></span></button>`;
function timerStart(ex) {
  const s = restSecs(ex);
  rest = { id: ex.id, name: ex.name, total: s, left: s, end: Date.now() + s * 1000, running: true, done: false };
  clearInterval(restT); restT = setInterval(tickRest, 250); paintTimer();
}
function timerTap(id) {            // tap: start → pause → resume
  const ex = findEx(id); if (!ex) return;
  if (!rest || rest.id !== id || rest.done) timerStart(ex);
  else if (rest.running) { rest.left = restLeft(); rest.running = false; }
  else { rest.end = Date.now() + rest.left * 1000; rest.running = true; }
  paintTimer();
}
function timerReset() { rest = null; clearInterval(restT); paintTimer(); }   // long-press: reset
function tickRest() {
  if (!rest) { clearInterval(restT); return; }
  if (rest.running && restLeft() <= 0) {
    rest.running = false; rest.left = 0; rest.done = true; clearInterval(restT);
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { }
    toast('Rest over — next set');
  }
  paintTimer();
}
function paintTimer() {
  document.querySelectorAll('.timer').forEach(el => {
    const ex = findEx(el.dataset.timer); if (!ex) return;
    const own = rest && rest.id === ex.id;
    const left = own ? restLeft() : restSecs(ex), total = own ? rest.total : restSecs(ex);
    const st = !own ? 'idle' : rest.done ? 'done' : rest.running ? 'run' : 'pause';
    el.className = 'timer ' + st;
    el.querySelector('.tt').textContent = st === 'done' ? 'Time’s up ✓' : st === 'idle' ? `Rest ${fmtT(left)}` : fmtT(left) + (st === 'pause' ? ' · paused' : '');
    el.querySelector('.th').textContent = { idle: 'tap to start', run: 'tap to pause · hold to reset', pause: 'tap to resume · hold to reset', done: 'tap to restart' }[st];
    el.querySelector('.tf').style.width = own && !rest.done ? `${(left / total) * 100}%` : '0';
  });
  const bar = $('#rest'), show = !!rest && !rest.done;
  document.body.classList.toggle('resting', show);
  bar.hidden = !show;
  if (!show) { bar.innerHTML = ''; return; }
  if (!bar.firstChild) bar.innerHTML = `<div><div class="lbl" id="rest-name"></div><div class="t" id="rest-t"></div></div><div class="grow"></div><button data-action="rest-add">+30s</button><button data-action="rest-pause" id="rest-pb"></button><button data-action="rest-skip">Reset</button><div class="bar" id="rest-bar"></div>`;
  $('#rest-name').textContent = rest.name;
  $('#rest-t').textContent = fmtT(restLeft());
  $('#rest-pb').textContent = rest.running ? 'Pause' : 'Resume';
  $('#rest-bar').style.width = `${(restLeft() / rest.total) * 100}%`;
}
async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Object.keys(state.drafts).some(draftLogged)) keepAwake(); });

/* ───────────────────────── rest timer gestures (tap / hold) ───────────────────────── */
(() => {
  const view = $('#view'); let press = null;
  view.addEventListener('pointerdown', e => {
    const s = e.target.closest('.timer'); if (!s) return;
    const isTimer = true;
    press = { el: s, timer: isTimer, long: false, x: e.clientX, y: e.clientY };
    press.t = setTimeout(() => {
      if (!press) return; press.long = true;
      try { navigator.vibrate && navigator.vibrate(15); } catch (x) { }
      timerReset(); toast('Timer reset');
    }, isTimer ? 600 : 450);
  });
  view.addEventListener('pointerup', () => {
    if (!press) return; clearTimeout(press.t); const p = press; press = null;
    if (p.long) return;
    timerTap(p.el.dataset.timer);
  });
  view.addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press = null; } });
  view.addEventListener('pointermove', e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.t); press = null; } });
  view.addEventListener('contextmenu', e => { if (e.target.closest('.timer')) e.preventDefault(); });
})();

/* ───────────────────────── finish workout → review ───────────────────────── */
function bestE1(w, reps) { const r = Math.max(0, ...reps); return w && r ? e1rm(w, r) : 0; }
function finishWorkout() {
  const day = curDay(), dr = state.drafts[day.id];
  if (!dr) return;
  const items = [];
  for (const ex of exercisesFor(day)) {
    const d = dr.ex[ex.id]; if (!d) continue;
    const m = emode(ex), sc = scheme(ex, m);
    const reps = Array.from({ length: sc.sets }, (_, i) => d.reps[i] || 0);
    if (!reps.some(r => r > 0)) continue;
    const w = ex.load === 'bw' ? 0 : d.w;
    const prev = hist(ex.id).reduce((b, s) => Math.max(b, bestE1(s.w, s.reps)), 0);
    const pr = w > 0 && prev > 0 && bestE1(w, reps) > prev * 1.001;
    items.push({ ex, d, rec: { id: ex.id, name: ex.name, w, reps, effort: d.effort || 'good', m, sets: sc.sets, min: sc.min, max: sc.max, pr: pr || undefined, simple: d.simple || undefined } });
  }
  if (!items.length) return toast('Log at least one set first');
  const low = lowDay(), before = weekCount();
  const note = ((dr && dr.note) || '').trim();
  state.sessions.push({ id: uid(), date: new Date().toISOString(), day: day.id, dayName: day.name, mode: state.mode, ex: items.map(i => i.rec), note: note || undefined });
  items.forEach(i => { if (i.ex.load !== 'bw') i.ex[i.rec.m === 'str' ? 'wStr' : 'wHyp'] = i.d.w; delete i.ex.calib; });
  delete state.drafts[day.id];
  save();

  const after = weekCount(), goalHit = before < state.goalDays && after >= state.goalDays;
  const recs = items.map(i => ({ ex: i.ex, key: i.rec.m === 'str' ? 'wStr' : 'wHyp', rec: evaluate(i.ex, i.rec.m) }));
  const sets = items.reduce((n, i) => n + i.rec.reps.filter(r => r > 0).length, 0);
  const prs = items.filter(i => i.rec.pr).map(i => i.ex.name);
  const actionable = recs.filter(r => r.rec.action === 'up' || r.rec.action === 'down');
  const cheer = CHEERS[state.sessions.length % CHEERS.length] + (state.name ? ', ' + esc(state.name) : '') + '!';
  ui.pending = recs;
  openSheet(`<h2>${cheer} 🎉</h2><p class="lead">${items.length} exercise${items.length === 1 ? '' : 's'} logged.</p>
    ${prs.length ? `<div class="coach up" style="margin:0 0 10px">🏆 <b>New PR${prs.length > 1 ? 's' : ''}:</b> ${esc(prs.join(', '))}</div>` : ''}
    ${goalHit ? `<div class="coach up" style="margin:0 0 10px">🔥 <b>Weekly goal hit</b> — ${after}/${state.goalDays} workouts this week!</div>` : ''}
    ${low ? `<div class="coach warn" style="margin:0 0 10px">Low-energy day, so I’ve left weight increases unticked. Tick them if you disagree.</div>` : ''}
    <p class="lead" style="margin-bottom:4px">Here’s what I suggest for next time:</p>
    ${recs.map((r, i) => {
      const { action, title, why } = r.rec;
      const ctl = (action === 'up' || action === 'down') ? `<input type="checkbox" data-i="${i}" ${(low && action === 'up') ? '' : 'checked'} aria-label="Apply">` : `<span style="width:26px;flex:0 0 auto"></span>`;
      return `<div class="rev">${ctl}<div class="grow"><div class="name" style="font-size:15.5px">${esc(r.ex.name)}</div><div class="big ${action === 'up' || action === 'down' ? action : ''}" style="font-weight:700;font-size:14.5px">${esc(title)}</div><div class="why">${esc(why)}</div></div></div>`;
    }).join('')}
    <div class="stack" style="margin-top:14px"><button class="btn primary" data-action="review-apply">${actionable.length ? 'Apply checked changes' : 'Done'}</button></div>`);
  confetti();
  render();
}
function applyReview() {
  const boxes = document.querySelectorAll('.rev input[type=checkbox]');
  let n = 0;
  boxes.forEach(b => { if (b.checked) { const r = ui.pending[+b.dataset.i]; if (r && r.rec.toKg != null) { r.ex[r.key] = r.rec.toKg; n++; } } });
  ui.pending = null; save(); closeSheet(); render();
  toast(n ? `Updated ${n} weight${n > 1 ? 's' : ''} for next time` : 'Saved');
}

/* ───────────────────────── weight editor ───────────────────────── */
function weightSheet(id) {
  const ex = findEx(id), d = dex(ex);
  openSheet(`<h2>${esc(ex.name)}</h2><p class="lead">Weight in ${state.unit}${ex.load === 'hand' ? ' per hand' : ''}</p>
    <input id="wv" class="big-input" inputmode="decimal" value="${fmtW(d.w)}" aria-label="Weight">
    <div class="stack"><button class="btn primary" data-action="wsave" data-id="${id}">Save</button><button class="btn" data-action="sheet-close">Cancel</button></div>`);
  setTimeout(() => { const i = $('#wv'); if (i) { i.focus(); i.select(); } }, 120);
}
const parseNum = s => { const n = parseFloat(String(s).replace(',', '.')); return isNaN(n) ? null : n; };

/* ───────────────────────── exercise detail / edit ───────────────────────── */
function detailSheet(id) {
  const ex = findEx(id), m = emode(ex), h = hist(id), ev = evaluate(ex, m);
  const best = h.reduce((b, s) => { const r = Math.max(...s.reps, 0); return s.w && r ? Math.max(b, e1rm(s.w, r)) : b; }, 0);
  openSheet(`<h2>${esc(ex.name)}</h2>
    <p class="lead">${ex.kind === 'compound' ? 'Compound' : 'Isolation'} · ${ex.load === 'bw' ? 'bodyweight' : `3×10 weight ${wLabel(ex.wHyp)}${ex.strength ? ` · 5×5 weight ${wLabel(ex.wStr)}` : ''}`}${best ? ` · est. 1RM ${wLabel(best)}` : ''}</p>
    <div class="coach ${ev.action === 'up' ? 'up' : ev.action === 'down' ? 'down' : ''}" style="margin:0 0 14px"><b>${esc(ev.title)}.</b> ${esc(ev.why)}</div>
    ${h.length ? `<table class="t"><tr><th>Date</th><th>Weight</th><th>Reps</th></tr>${h.slice(0, 8).map(s => `<tr><td>${new Date(s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td><td>${s.w ? wLabel(s.w) : 'BW'}</td><td>${repsLabel(s)}${s.m === 'str' ? ' <span class="tag">5×5</span>' : ''}</td></tr>`).join('')}</table>` : '<p class="hint">No sessions logged yet.</p>'}
    <div class="stack" style="margin-top:16px">${GROUP_OF[id] && dayOf(id) ? `<button class="btn" data-action="swap" data-id="${id}">⇄ Swap variation (barbell, dumbbell, machine…)</button>` : ''}<button class="btn" data-action="edit-ex" data-id="${id}">Edit exercise</button><button class="btn" data-action="sheet-close">Close</button></div>`);
}

function editSheet(id) {
  const isNew = !id;
  const ex = isNew ? E({ id: uid(), name: '', wHyp: 10, kind: 'accessory' }) : findEx(id);
  const sel = (v, cur) => v === cur ? 'selected' : '';
  openSheet(`${isNew ? '<button class="btn primary" data-action="add-ex" style="margin-bottom:12px">🔎 Find an exercise instead</button>' : ''}<h2>${isNew ? 'Or create a custom one' : 'Edit exercise'}</h2><p class="lead">${isNew ? 'Added to ' + esc(curDay().name) + '.' : 'Weights are in ' + state.unit + '.'}</p>
    <label class="field"><span>Name</span><input id="f-name" value="${esc(ex.name)}" autocomplete="off"></label>
    <div class="grid2">
      <label class="field"><span>Type</span><select id="f-kind"><option value="compound" ${sel('compound', ex.kind)}>Compound (can do 5×5)</option><option value="accessory" ${sel('accessory', ex.kind)}>Isolation / core</option></select></label>
      <label class="field"><span>Load</span><select id="f-load"><option value="total" ${sel('total', ex.load)}>Total weight</option><option value="hand" ${sel('hand', ex.load)}>Per hand</option><option value="bw" ${sel('bw', ex.load)}>Bodyweight</option></select></label>
    </div>
    <div class="grid2">
      <label class="field"><span>Sets (3×10 mode)</span><input id="f-sets" inputmode="numeric" value="${ex.sets}"></label>
      <label class="field"><span>Rep range</span><div class="grid2"><input id="f-min" inputmode="numeric" value="${ex.min}" aria-label="Min reps"><input id="f-max" inputmode="numeric" value="${ex.max}" aria-label="Max reps"></div></label>
    </div>
    <div class="grid2">
      <label class="field"><span>3×10 weight</span><input id="f-whyp" inputmode="decimal" value="${fmtW(ex.wHyp)}"></label>
      <label class="field"><span>5×5 weight</span><input id="f-wstr" inputmode="decimal" value="${fmtW(ex.wStr)}"></label>
    </div>
    <div class="grid2">
      <label class="field"><span>Jump size</span><input id="f-inc" inputmode="decimal" value="${fmtW(ex.inc)}"></label>
      <label class="field"><span>Do 5×5 on strength days</span><select id="f-str"><option value="1" ${sel('1', ex.strength ? '1' : '0')}>Yes</option><option value="0" ${sel('0', ex.strength ? '1' : '0')}>No</option></select></label>
    </div>
    <label class="field"><span>Show “/side” on barbell</span><select id="f-side"><option value="0" ${sel('0', ex.perSide ? '1' : '0')}>No</option><option value="1" ${sel('1', ex.perSide ? '1' : '0')}>Yes</option></select></label>
    <label class="field"><span>Bar weight (0 = none)</span><input id="f-bar" inputmode="decimal" value="${ex.bar ? fmtW(ex.bar) : 0}"></label>
    <label class="field"><span>Note</span><input id="f-note" value="${esc(ex.note)}"></label>
    <div class="stack"><button class="btn primary" data-action="save-ex" data-id="${isNew ? '' : id}">Save</button>
    ${isNew ? '' : `<button class="btn danger" data-action="del-ex" data-id="${id}">Delete exercise</button>`}
    <button class="btn" data-action="sheet-close">Cancel</button></div>`);
}
function saveEx(id) {
  const name = $('#f-name').value.trim(); if (!name) return toast('Give it a name');
  const g = k => $('#f-' + k).value;
  const min = Math.max(1, parseInt(g('min')) || 10), max = Math.max(min, parseInt(g('max')) || min);
  const o = {
    name, kind: g('kind'), load: g('load'), sets: Math.min(10, Math.max(1, parseInt(g('sets')) || 3)), min, max,
    wHyp: fromDisp(parseNum(g('whyp')) ?? 0), wStr: fromDisp(parseNum(g('wstr')) ?? 0),
    inc: Math.max(0.25, fromDisp(parseNum(g('inc')) ?? 2.5)), strength: g('str') === '1' && g('kind') === 'compound',
    perSide: g('side') === '1', note: $('#f-note').value.trim(), bar: Math.max(0, fromDisp(parseNum(g('bar')) || 0)),
  };
  if (id) Object.assign(findEx(id), o);
  else curDay().exercises.push(E(Object.assign({ id: uid() }, o)));
  // keep any in-progress draft weight in sync with a manual edit
  if (id) { const d = (state.drafts[state.day] || { ex: {} }).ex[id]; if (d && !d.reps.some(r => r != null)) delete state.drafts[state.day].ex[id]; }
  save(); closeSheet(); render(); toast('Saved');
}

/* ───────────────────────── monthly check-in ───────────────────────── */
const PAIN = { knees: ['squat', 'bss', 'legext'], hips: ['hipthrust', 'addabd', 'rdl', 'bss'], 'lower back': ['rdl', 'squat', 'sarow', 'latrow', 'hipthrust'],
  shoulders: ['dbbench', 'incline', 'shoulder', 'lateral', 'facepull', 'rear', 'latpd'], elbows: ['bbcurl', 'hammer', 'ohtri', 'pushdown'], wrists: ['bbcurl', 'dbbench', 'hammer', 'incline', 'shoulder'] };
let ci = null;
function checkinSheet() {
  ci = ci || { feel: null, pain: [], sleep: null, goal: null };
  const chip = (grp, v, t) => `<button class="chip ${(grp === 'pain' ? ci.pain.includes(v) : ci[grp] === v) ? 'sel' : ''}" data-action="ci-set" data-g="${grp}" data-v="${v}">${t}</button>`;
  const n = state.sessions.length;
  openSheet(`<h2>Progress check-in</h2><p class="lead">You’ve logged ${n} workout${n === 1 ? '' : 's'}. Four quick questions:</p>
    <div class="q"><h3>1. How do your working weights feel overall?</h3><div class="chips">${chip('feel', 'easy', 'Too easy')}${chip('feel', 'right', 'About right')}${chip('feel', 'heavy', 'Too heavy')}</div></div>
    <div class="q"><h3>2. Any joint pain or niggles? <span class="hint">(pick all)</span></h3><div class="chips">${['knees', 'hips', 'lower back', 'shoulders', 'elbows', 'wrists'].map(p => chip('pain', p, p[0].toUpperCase() + p.slice(1))).join('')}${chip('pain', 'none', 'None')}</div></div>
    <div class="q"><h3>3. Sleep &amp; recovery lately?</h3><div class="chips">${chip('sleep', 'good', 'Good')}${chip('sleep', 'ok', 'OK')}${chip('sleep', 'poor', 'Poor / always sore')}</div></div>
    <div class="q"><h3>4. Main goal right now?</h3><div class="chips">${chip('goal', 'muscle', 'Build muscle')}${chip('goal', 'strength', 'Get stronger')}${chip('goal', 'both', 'Both')}</div></div>
    <div class="stack"><button class="btn primary" data-action="ci-done" ${(ci.feel && ci.sleep && ci.goal && ci.pain.length) ? '' : 'disabled'}>See recommendations</button><button class="btn" data-action="sheet-close">Not now</button></div>`);
}
function stepAll(fn, ids) {
  let n = 0;
  allEx().forEach(ex => {
    if (ex.load === 'bw' || !fn(ex) || (ids && ids.has(ex.id))) return;
    ex.wHyp = stepW(ex, ex.wHyp, +1); if (ex.strength) ex.wStr = stepW(ex, ex.wStr, +1); n++;
  });
  return n;
}
function scaleAll(fn, f, ids) {
  allEx().forEach(ex => { if (ex.load === 'bw' || !fn(ex)) return; if (ids && ids.has(ex.id)) return; ex.wHyp = scaleW(ex.wHyp, f); ex.wStr = scaleW(ex.wStr, f); });
}
function checkinResults() {
  const hurt = new Set(); const parts = ci.pain.filter(p => p !== 'none');
  parts.forEach(p => PAIN[p].forEach(id => hurt.add(id)));
  const recs = [];
  const hurtNames = [...hurt].map(id => findEx(id)).filter(Boolean).map(e => e.name);
  if (parts.length) recs.push({ t: `Pain in your ${parts.join(', ')}: don’t add weight on ${hurtNames.join(', ')}. Stay in the 10–12 rep range, slow the lowering phase, and get your form checked. If it lingers beyond 1–2 weeks, see a physio.` });
  if (ci.sleep === 'poor') recs.push({ t: 'Recovery is the bottleneck. Take a deload week: ~10% lighter on everything, same exercises. Then reassess sleep and food before pushing again.', label: 'Apply −10% to all weights', fn: () => scaleAll(() => true, 0.9) });
  else if (ci.feel === 'easy') recs.push({ t: 'Weights feel too easy. Add one step on your compound lifts' + (hurt.size ? ' (skipping the sore areas).' : '.'), label: 'Add one step to compounds', fn: () => stepAll(e => e.kind === 'compound', hurt) });
  else if (ci.feel === 'heavy') recs.push({ t: 'Weights feel too heavy. Take ~10% off the compounds for 2 weeks and rebuild with clean reps.', label: 'Reduce compounds 10%', fn: () => scaleAll(e => e.kind === 'compound', 0.9) });
  else recs.push({ t: 'Weights feel about right — keep following the post-workout suggestions.' });
  if (ci.goal === 'strength' && state.mode === 'hyp') recs.push({ t: 'You want strength: run a 4–6 week 5×5 block on your compound lifts (isolation stays 3×10–12). Heavier loads build strength faster; muscle growth is similar when sets are taken close to failure (Schoenfeld 2017).', label: 'Switch to 5×5', fn: () => { state.mode = 'str'; resetMarks(); } });
  if (ci.goal === 'muscle' && state.mode === 'str') recs.push({ t: 'For muscle growth 3×10–12 is plenty. Consider switching back after your strength block.', label: 'Switch to 3×10', fn: () => { state.mode = 'hyp'; resetMarks(); } });
  if (state.sessions.length >= 12 && state.mode === 'hyp' && ci.goal !== 'muscle' && ci.goal !== 'strength') recs.push({ t: 'You have 12+ sessions logged — you’re ready to try a 5×5 block on your compounds when you want a change.', label: 'Try 5×5 mode', fn: () => { state.mode = 'str'; resetMarks(); } });
  ci.recs = recs;
  openSheet(`<h2>Recommendations</h2><p class="lead">Based on your answers:</p>
    ${recs.map((r, i) => `<div class="card" style="margin-bottom:10px"><div class="prose" style="margin-bottom:${r.fn ? 10 : 0}px">${esc(r.t)}</div>${r.fn ? `<button class="btn primary sm" data-action="ci-apply" data-i="${i}">${esc(r.label)}</button>` : ''}</div>`).join('')}
    <div class="stack"><button class="btn" data-action="ci-finish">Done</button></div>`);
}

/* ───────────────────────── backup ───────────────────────── */
function noteSheet(id) {
  const sess = state.sessions.find(x => x.id === id); if (!sess) return;
  openSheet(`<h2>📝 Note</h2><p class="lead">${esc(sess.dayName)} · ${fmtDate(sess.date)}</p>
    <textarea id="enote" class="note-area" rows="5" maxlength="600" placeholder="e.g. Skipped shoulders — ran out of time">${esc(sess.note || '')}</textarea>
    <div class="stack" style="margin-top:12px"><button class="btn primary" data-action="save-note" data-id="${id}">Save note</button><button class="btn" data-action="sheet-close">Cancel</button></div>`);
}
function exportData() {
  const blob = new Blob([JSON.stringify(state, (k, v) => k === 'askKey' ? undefined : v, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `liftlog-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Backup downloaded');
}
$('#import-file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const s = JSON.parse(await f.text());
    if (!s || !Array.isArray(s.days) || !Array.isArray(s.sessions)) throw new Error('bad');
    if (!confirm(`Replace current data with this backup (${s.sessions.length} workouts)?`)) return;
    state = Object.assign(defaults(), s); save(); render(); toast('Backup restored');
  } catch (err) { toast('That file isn’t a valid backup'); }
});

/* ───────────────────────── event delegation ───────────────────────── */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-action]'); if (!t) return;
  const a = t.dataset.action, id = t.dataset.id;
  if (a === 'sheet-bg') { if (e.target === t) closeSheet(); return; }
  switch (a) {
    case 'tab': ui.tab = t.dataset.tab; window.scrollTo(0, 0); render(); break;
    case 'unit': state.unit = t.dataset.unit; save(); render(); break;
    case 'day': state.day = id; save(); render(); break;
    case 'mode': {
      if (state.mode === t.dataset.mode) break;
      if (Object.keys(state.drafts).some(draftLogged) && !confirm('Switching clears what you’ve marked done in this workout. Switch anyway?')) break;
      state.mode = t.dataset.mode; resetMarks(); save(); render(); break;
    }
    case 'wstep': { const ex = findEx(id), d = dex(ex); d.w = stepW(ex, d.w, +t.dataset.dir); save(); render(); break; }
    case 'wedit': weightSheet(id); break;
    case 'wsave': {
      const v = parseNum($('#wv').value); if (v == null || v < 0) return toast('Enter a number');
      dex(findEx(id)).w = fromDisp(v); save(); closeSheet(); render(); break;
    }
    case 'effort': dex(findEx(id)).effort = t.dataset.v; save(); render(); break;
    case 'finish': finishWorkout(); break;
    case 'clear-draft': if (confirm('Discard this workout, including what you’ve marked and any note?')) { delete state.drafts[state.day]; save(); render(); } break;
    case 'review-apply': applyReview(); break;
    case 'ex-menu': case 'ex-detail': detailSheet(id); break;
    case 'edit-ex': editSheet(id); break;
    case 'add-ex': case 'search': ui.search = null; searchSheet(); break;
    case 'edit-new': editSheet(null); break;
    case 'sscope': ui.search.scope = t.dataset.v; searchSheet(); break;
    case 'slvl': ui.search.lvl = t.dataset.v; searchSheet(); break;
    case 'sm': { ui.search.q = t.dataset.m; const qi = $('#qs'); if (qi) qi.value = t.dataset.m; paintSearch(); break; }
    case 's-add': searchAdd(id); break;
    case 'setup-cancel': if (ui.fromSearch) searchSheet(); else closeSheet(); break;
    case 'rm-extra': { const dr = draftFor(state.day); dr.extra = (dr.extra || []).filter(x => x !== id); delete dr.ex[id]; save(); render(); break; }
    case 'catch-dismiss': (state.catchDone ||= []).push(id); save(); render(); break;
    case 'catch-add': { const c = catchUp(); if (c) { c.missed.forEach(e => addExtra(e.id)); (state.catchDone ||= []).push(c.s.id); save(); render(); toast(`Added ${c.missed.length} for today`); } break; }
    case 'catch-find': ui.search = ui.search || null; ui.search = Object.assign(ui.search || { scope: 'today', lvl: state.programId === 'beginner' ? 'beginner' : 'all' }, { q: t.dataset.m }); searchSheet(); break;
    case 'program': switchProgram(t.dataset.p); break;
    case 'swap': swapSheet(id); break;
    case 'do-swap': case 'vchip': chooseVariant(id, t.dataset.to); break;
    case 'setup-go': setupGo(false); break;
    case 'setup-light': setupGo(true); break;
    case 'save-ex': saveEx(id || null); break;
    case 'del-ex':
      if (confirm('Delete this exercise? Past workouts keep their history.')) {
        state.days.forEach(d => { d.exercises = d.exercises.filter(x => x.id !== id); });
        Object.values(state.drafts).forEach(dr => delete dr.ex[id]);
        save(); closeSheet(); render();
      } break;
    case 'del-session': if (confirm('Delete this workout?')) { state.sessions = state.sessions.filter(s => s.id !== id); save(); render(); } break;
    case 'sheet-close': closeSheet(); break;
    case 'rest-skip': timerReset(); break;
    case 'rest-add': if (rest && !rest.done) { if (rest.running) rest.end += 30000; else rest.left += 30; rest.total += 30; paintTimer(); } break;
    case 'rest-pause': if (rest) timerTap(rest.id); break;
    case 'mark': {
      const ex = findEx(id); if (!ex) break;
      const sc = scheme(ex, emode(ex)), d = dex(ex), dr = draftFor(state.day), want = t.dataset.v;
      if (markOf(d, sc) === want) { d.reps = []; d.mark = null; d.simple = false; }
      else {
        d.mark = want; d.simple = true; d.reps = Array(sc.sets).fill(want === 'hit' ? sc.max : Math.max(0, sc.min - 1));
        if (!dr.started) dr.started = new Date().toISOString();
        try { navigator.vibrate && navigator.vibrate(10); } catch (e) { } keepAwake();
      }
      save(); render(); break;
    }
    case 'ask-fact': openChat(dailyFact(), 'fact'); break;
    case 'ask-free': openChat('', 'free'); break;
    case 'chat-sugg': sendChat(t.dataset.q); break;
    case 'chat-pass-save': { const v = $('#chat-pass-input').value.trim(); if (!v) break; state.askKey = v; save(); ui.chat.needPass = false; ui.chat.error = ''; paintChat(); const i = $('#chat-input'); if (i && i.value.trim()) { const q = i.value; i.value = ''; sendChat(q); } break; }
    case 'askkey-save': state.askKey = $('#askkey').value.trim(); save(); toast(state.askKey ? 'Passcode saved' : 'Passcode cleared'); break;
    case 'q-fav': { const q = ui.quotes[+t.dataset.i]; if (!q) break; if (isSaved(q)) state.qlist = state.qlist.filter(x => x.t !== q.t); else state.qlist.push({ t: q.t, by: q.by, rom: q.rom, en: q.en, story: q.story, tag: q.tag, custom: q.custom }); save(); render(); toast(isSaved(q) ? 'Saved ♥' : 'Removed from saved'); break; }
    case 'q-share': { const q = ui.quotes[+t.dataset.i]; if (!q) break; const txt = shareText(q); if (navigator.share) navigator.share({ text: txt }).catch(() => { }); else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('Copied to clipboard')); break; }
    case 'q-ask': { const q = ui.quotes[+t.dataset.i]; if (q) openChat(quoteTopic(q), 'quote'); break; }
    case 'q-story': { const q = ui.quotes[+t.dataset.i]; if (q) { ui.story = ui.story === q.t ? null : q.t; render(); } break; }
    case 'q-surprise': ui.qOffset++; ui.qIndex = 0; ui.story = null; render(); break;
    case 'q-collection': collectionSheet(); break;
    case 'q-add': { const txt = $('#q-text').value.trim(); if (!txt) return toast('Type a quote first'); state.qlist.push({ t: txt, by: $('#q-by').value.trim() || 'Me', tag: '💛 Your own quote', custom: true }); save(); collectionSheet(); render(); toast('Added 💛'); break; }
    case 'q-del': state.qlist.splice(+t.dataset.i, 1); save(); collectionSheet(); render(); break;
    case 'checkin': ci = null; checkinSheet(); break;
    case 'ci-set': {
      const g = t.dataset.g, v = t.dataset.v;
      if (g === 'pain') { if (v === 'none') ci.pain = ['none']; else { ci.pain = ci.pain.filter(p => p !== 'none'); ci.pain = ci.pain.includes(v) ? ci.pain.filter(p => p !== v) : [...ci.pain, v]; } }
      else ci[g] = v;
      const sc = $('.sheet').scrollTop; checkinSheet(); $('.sheet').scrollTop = sc; break;
    }
    case 'ci-done': checkinResults(); break;
    case 'ci-apply': { const r = ci.recs[+t.dataset.i]; r.fn(); save(); t.textContent = 'Applied ✓'; t.disabled = true; render(); break; }
    case 'ci-finish': if (ci.goal) state.goal = ci.goal; state.lastCheckin = new Date().toISOString(); state.checkins.push({ date: state.lastCheckin, answers: { feel: ci.feel, pain: ci.pain, sleep: ci.sleep, goal: ci.goal } }); save(); closeSheet(); render(); break;
    case 'fact-next': ui.factOffset++; render(); break;
    case 'feel': {
      const d = todayRec() || { date: todayStr() };
      state.today = Object.assign({}, d, { date: todayStr(), [t.dataset.k]: t.dataset.v });
      if (t.dataset.k === 'energy') ui.editFeel = false;
      save(); render(); break;
    }
    case 'feel-edit': ui.editFeel = true; render(); break;
    case 'ans': { const Q = QUESTIONS.find(q => q.k === t.dataset.k); if (Q) { Q.set(t.dataset.v); save(); render(); toast('Got it ✓'); } break; }
    case 'sug': {
      const [k, v] = t.dataset.act.split(':');
      if (k === 'goday') { state.day = v; ui.tab = 'train'; }
      else if (k === 'tab') ui.tab = v;
      else if (k === 'mode') {
        if (Object.keys(state.drafts).some(draftLogged) && !confirm('Switching clears what you’ve marked done in this workout. Switch anyway?')) break;
        state.mode = v; resetMarks(); ui.tab = 'train';
      }
      save(); window.scrollTo(0, 0); render(); break;
    }
    case 'profile': onboardSheet(); break;
    case 'ob-days': state.goalDays = +t.dataset.v; { const nm = $('#ob-name'); if (nm) state.name = nm.value.trim(); } save(); onboardSheet(); break;
    case 'ob-save': { const nm = $('#ob-name'); if (nm) state.name = nm.value.trim(); state.onboarded = true; save(); closeSheet(); render(); toast(state.name ? `Nice to meet you, ${state.name}!` : 'Saved'); break; }
    case 'ob-skip': state.onboarded = true; save(); closeSheet(); break;
    case 'note-add': {
      const ta = $('#wnote'); if (!ta) break;
      const add = t.dataset.t; ta.value = ta.value.trim() ? ta.value.trim() + '\n' + add : add;
      draftFor(state.day).note = ta.value; save(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); break;
    }
    case 'edit-note': noteSheet(id); break;
    case 'save-note': { const sess = state.sessions.find(x => x.id === id); if (sess) { const v = $('#enote').value.trim(); if (v) sess.note = v; else delete sess.note; save(); closeSheet(); render(); toast(v ? 'Note saved' : 'Note removed'); } break; }
    case 'export': exportData(); break;
    case 'import': $('#import-file').click(); break;
    case 'reset': if (confirm('Erase ALL workouts and settings on this device?') && confirm('Really erase everything? This cannot be undone.')) { state = defaults(); save(); render(); toast('Reset'); } break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'wnote') { draftFor(state.day).note = e.target.value; save(); }
  else if (e.target.id === 'qs' && ui.search) { ui.search.q = e.target.value; paintSearch(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
  if (e.key === 'Enter' && e.target.id === 'wv') { const b = document.querySelector('[data-action=wsave]'); b && b.click(); }
});

/* ───────────────────────── boot ───────────────────────── */
if (!Object.keys(state.drafts).some(draftLogged)) state.day = nextDay().id;
render();
if (!state.onboarded) setTimeout(onboardSheet, 600);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
if (Object.keys(state.drafts).some(draftLogged)) keepAwake();
})();
