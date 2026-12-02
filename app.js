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
  const e = Object.assign({ sets: 3, kind: 'accessory', load: 'total', perSide: false, strength: false, inc: 2.5, isNew: false, note: '', min: 10, max: 12 }, o);
  if (e.wStr == null) e.wStr = e.wHyp;
  return e;
};

function defaults() {
  return {
    v: 1, unit: 'kg', mode: 'hyp', day: 'legs', rest: true,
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
    sessions: [], drafts: {}, lastCheckin: null, checkins: [],
    name: '', goalDays: 3, exp: null, sleepAvg: null, protein: null, goal: null, onboarded: false, today: null,
  };
}

let state = load();
const ui = { tab: 'train', factOffset: 0, pop: null, editFeel: false };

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
const findEx = id => allEx().find(e => e.id === id);
const curDay = () => state.days.find(d => d.id === state.day) || state.days[0];
const emode = ex => (state.mode === 'str' && ex.strength && ex.load !== 'bw') ? 'str' : 'hyp';
const wkey = ex => emode(ex) === 'str' ? 'wStr' : 'wHyp';
const scheme = (ex, m) => m === 'str' ? { sets: 5, min: 5, max: 5 } : { sets: ex.sets, min: ex.min, max: ex.max };
const rangeLabel = sc => `${sc.sets} × ${sc.min === sc.max ? sc.max : sc.min + '–' + sc.max}`;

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

const draftFor = id => (state.drafts[id] ||= { started: null, ex: {} });
function dex(ex) {
  const dr = draftFor(state.day);
  return (dr.ex[ex.id] ||= { w: ex[wkey(ex)], reps: [], effort: 'good' });
}
const draftLogged = dayId => Object.values((state.drafts[dayId] || { ex: {} }).ex).reduce((n, d) => n + d.reps.filter(r => r != null).length, 0);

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
    if (top && eff !== 'hard') return { action: 'info', title: 'Ready to progress', why: `You hit ${sc.max} on every set. Add reps, slow the tempo, or hold a weight.` };
    return { action: 'hold', title: 'Add reps', why: `Aim for ${sc.max} reps on every set.` };
  }
  if (top && (eff !== 'hard' || prevTop)) {
    const to = stepW(ex, l.w, +1);
    return { action: 'up', toKg: to, title: `Go up to ${wLabel(to)}`,
      why: eff === 'easy' ? `All ${sc.sets} sets hit ${sc.max} and it felt easy — time to add weight.` : prevTop ? `You’ve hit every rep two sessions in a row (2-for-2 rule).` : `All ${sc.sets} sets hit ${sc.max} reps without a grind.` };
  }
  if (top) return { action: 'hold', title: 'Repeat once', why: 'You got every rep but it felt hard. Repeat this weight; if you hit it again, go up.' };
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

/* ───────────────────────── personality: quotes, facts, coach ───────────────────────── */
// Quotes rotate weekly. Where the true author isn't well established I credit "Unknown" / "Proverb".
const QUOTES = [
  ['We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Will Durant'],
  ['It does not matter how slowly you go as long as you do not stop.', 'Confucius'],
  ['Success is the sum of small efforts, repeated day in and day out.', 'Robert Collier'],
  ['I hated every minute of training, but I said, “Don’t quit. Suffer now and live the rest of your life as a champion.”', 'Muhammad Ali'],
  ['A journey of a thousand miles begins with a single step.', 'Lao Tzu'],
  ['Fall seven times, stand up eight.', 'Japanese proverb'],
  ['Perseverance is not a long race; it is many short races one after the other.', 'Walter Elliot'],
  ['Well done is better than well said.', 'Benjamin Franklin'],
  ['Don’t count the days, make the days count.', 'Muhammad Ali'],
  ['The best time to plant a tree was twenty years ago. The second best time is now.', 'Proverb'],
  ['Discipline is the bridge between goals and accomplishment.', 'Jim Rohn'],
  ['Motivation gets you started. Habit keeps you going.', 'Jim Ryun'],
  ['The pain you feel today will be the strength you feel tomorrow.', 'Unknown'],
  ['Strive for progress, not perfection.', 'Unknown'],
  ['Do something today that your future self will thank you for.', 'Unknown'],
  ['Slow is smooth, smooth is fast.', 'Proverb'],
  ['The only bad workout is the one that didn’t happen.', 'Unknown'],
  ['Energy and persistence conquer all things.', 'Benjamin Franklin'],
  ['Rome wasn’t built in a day.', 'Proverb'],
  ['Small daily improvements are the key to staggering long-term results.', 'Unknown'],
  ['The iron never lies to you.', 'Henry Rollins'],
  ['Show up. Do the work. Repeat.', 'Unknown'],
  ['Hard work beats talent when talent doesn’t work hard.', 'Tim Notke'],
  ['Rest is part of the program, not a break from it.', 'Unknown'],
  ['It’s not whether you get knocked down, it’s whether you get up.', 'Vince Lombardi'],
  ['The body achieves what the mind believes.', 'Unknown'],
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
  'Training a muscle about twice a week tends to build more muscle than once a week when total volume is equal (Schoenfeld et al., 2016).',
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
const DAY_EMOJI = { legs: '🦵', pull: '🧗', push: '💪' };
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
const weeklyQuote = () => QUOTES[Math.floor((localMs() / DAY_MS - 4) / 7) % QUOTES.length];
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

  const ready = readyList();
  if (ready.length) out.push({ icon: '⬆️', hot: true, title: `Ready to go heavier (${ready.length})`, text: `${ready.slice(0, 4).map(e => e.name).join(', ')}${ready.length > 4 ? '…' : ''} — you’ve earned the next step up.`, label: 'See Progress', act: 'tab:progress' });
  const stalled = stalledList();
  if (stalled.length) out.push({ icon: '🧱', hot: true, title: 'Time to deload', text: `${stalled.slice(0, 3).map(e => e.name).join(', ')} stalled or missed reps repeatedly. Drop about 10%, check sleep and food, then rebuild.`, label: 'See Progress', act: 'tab:progress' });

  if (state.mode === 'hyp' && n >= 6) {
    const strReady = allEx().filter(ex => { if (!ex.strength) return false; const h = hist(ex.id, 'hyp')[0]; return h && isTop(h, { sets: h.sets, max: h.max }); });
    if (strReady.length >= 2 || state.goal === 'strength') out.push({ icon: '🏋️', title: 'Try a 5×5 strength block', text: strReady.length >= 2 ? `${strReady.length} of your compound lifts have maxed out the 3×10–12 range. A 4–6 week 5×5 block on those lifts is a great next step (isolation stays 3×10–12).` : 'You want to get stronger — 5×5 on your compound lifts is the classic way. Isolation work stays 3×10–12.', label: 'Switch to 5×5', act: 'mode:str' });
  }
  if (state.mode === 'str') {
    const oldest = (() => { let d = null; for (let i = state.sessions.length - 1; i >= 0 && state.sessions[i].mode === 'str'; i--) d = state.sessions[i].date; return d; })();
    if (oldest && Date.now() - new Date(oldest) > 35 * DAY_MS) out.push({ icon: '🔄', title: 'Time to cycle back?', text: 'You’ve been in 5×5 for 5+ weeks. Switching back to 3×10–12 for a few weeks lets joints recover and builds muscle.', label: 'Switch to 3×10', act: 'mode:hyp' });
    else out.push({ icon: '🔥', title: 'Warm up for 5×5', text: 'Before your first heavy set, do 2–3 ramp-up sets (about 50%, 70%, 85% of the working weight) with fewer reps.' });
  }
  if (n >= 3 && state.goalDays <= 3) out.push({ icon: '🔁', title: 'Hit each muscle twice a week', text: 'Research suggests training a muscle about twice a week builds more than once. If you can fit a 4th day, repeat Push or Pull as a shorter session.' });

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
  const nd = nextDay(), c = weekCount(), g = state.goalDays, st = streakWeeks(), [q, a] = weeklyQuote();
  const tip = suggestions().find(s => s.hot);
  const dayName = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  return `<section class="hero">
    <div class="row between"><div class="grow"><div class="greet">${greeting()}${state.name ? ', ' + esc(state.name) : ''} 👋</div>
      <div class="sub">${dayName} · Up next: <b>${DAY_EMOJI[nd.id] || ''} ${esc(nd.name)}</b>${st ? ` · 🔥 ${st}-week streak` : ''}</div></div>${ring(c, g)}</div>
    <blockquote><p>“${esc(q)}”</p><footer>— ${esc(a)} <span>Quote of the week</span></footer></blockquote>
  </section>${factBtn()}${feelCard()}${tip ? `<button class="banner tip" data-action="sug" data-act="${esc(tip.act || 'tab:coach')}"><b>${tip.icon} ${esc(tip.title)}</b><span>${esc(tip.text)}</span></button>` : ''}`;
}

function viewCoach() {
  let h = `<div class="h2" style="margin-top:4px">Coach says</div>` + suggestions().map(s => `<div class="card sug"><div class="row" style="align-items:flex-start"><span class="ico">${s.icon}</span><div class="grow"><div class="name" style="font-size:15.5px">${esc(s.title)}</div><div class="prose" style="margin-top:3px">${esc(s.text)}</div>${s.label ? `<button class="btn primary sm" style="margin-top:10px" data-action="sug" data-act="${esc(s.act)}">${esc(s.label)}</button>` : ''}</div></div></div>`).join('');
  h += `<div class="h2">Help me coach you</div><p class="hint" style="margin:0 4px 10px">Answer these and my suggestions get more personal. You can change any answer later.</p>`;
  h += QUESTIONS.map(Q => `<div class="card"><div class="name" style="font-size:15.5px;margin-bottom:8px">${esc(Q.q)}</div><div class="chips wrap" style="padding-bottom:0">${Q.opts.map(([v, l]) => `<button class="chip ${Q.get() === v ? 'sel' : ''}" data-action="ans" data-k="${Q.k}" data-v="${v}">${esc(l)}</button>`).join('')}</div></div>`).join('');
  h += `<div class="h2">Did you know?</div>${factBtn()}`;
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

/* ───────────────────────── toast / sheets ───────────────────────── */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
function openSheet(html) {
  $('#sheet-root').innerHTML = `<div class="backdrop" data-action="sheet-bg"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  document.body.style.overflow = 'hidden';
}
function closeSheet() { $('#sheet-root').innerHTML = ''; document.body.style.overflow = ''; }

/* ───────────────────────── views ───────────────────────── */
function render() {
  const y = window.scrollY;
  const v = { train: viewTrain, coach: viewCoach, progress: viewProgress, history: viewHistory, more: viewMore }[ui.tab]();
  $('#view').innerHTML = v; ui.pop = null;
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
  let h = viewHero() + checkinBanner();
  h += `<div class="chips">${state.days.map(d => `<button class="chip ${d.id === day.id ? 'on' : ''}" data-action="day" data-id="${d.id}">${DAY_EMOJI[d.id] || ''} ${esc(d.name)}${draftLogged(d.id) ? ' •' : ''}</button>`).join('')}</div>`;
  h += `<div class="seg full" style="margin-bottom:6px"><button data-action="mode" data-mode="hyp" class="${state.mode === 'hyp' ? 'on' : ''}">3 × 10  Volume</button><button data-action="mode" data-mode="str" class="${state.mode === 'str' ? 'on' : ''}">5 × 5  Strength</button></div>`;
  h += `<p class="hint" style="margin:6px 4px 14px">${state.mode === 'str' ? 'Main compound lifts go heavy for 5×5. Isolation &amp; core stay at 3×10–15 to protect your joints.' : 'Tap a circle to log a set at the target reps. Tap again to lower it. Hold to add a rep.'}</p>`;
  h += day.exercises.map(card).join('');
  h += `<div class="stack" style="margin-top:6px">
    <button class="btn primary" data-action="finish" ${logged ? '' : 'disabled'}>Finish workout${logged ? ` · ${logged} sets` : ''}</button>
    ${logged ? `<button class="btn" data-action="clear-draft">Discard this workout</button>` : ''}
    <button class="btn" data-action="add-ex">+ Add exercise</button>
  </div>`;
  return h;
}

function card(ex) {
  const m = emode(ex), sc = scheme(ex, m);
  const d = (draftFor(state.day).ex)[ex.id];
  const bw = ex.load === 'bw';
  const w = d ? d.w : ex[wkey(ex)];
  const reps = d ? d.reps : [];
  const nLogged = reps.filter(r => r != null).length;
  const last = hist(ex.id, m)[0];
  const done = nLogged >= sc.sets;
  let tag = '';
  if (!bw && last && w > last.w + 0.01) tag = `<span class="tag up">↑ ${fmtW(w - last.w)}</span>`;
  else if (!bw && last && w < last.w - 0.01) tag = `<span class="tag down">↓ ${fmtW(last.w - w)}</span>`;
  const newTag = ex.isNew && !last ? '<span class="tag new">new</span>' : '';

  let stepper = '';
  if (!bw) {
    const sub = ex.load === 'hand' ? 'per hand' : ex.perSide ? `${fmtW(w / 2)} ${state.unit} / side` : (ex.note && ex.id === 'bbcurl' ? 'plates + bar' : 'total');
    stepper = `<div class="stepper">
      <button data-action="wstep" data-id="${ex.id}" data-dir="-1" aria-label="Lighter">−</button>
      <button class="val" data-action="wedit" data-id="${ex.id}"><b>${fmtW(w)} <span style="font-size:15px;color:var(--muted)">${state.unit}</span></b><small>${sub}</small></button>
      <button data-action="wstep" data-id="${ex.id}" data-dir="1" aria-label="Heavier">+</button></div>`;
  }
  const sets = Array.from({ length: sc.sets }, (_, i) => {
    const r = reps[i];
    const cls = r == null ? 'empty' : r === 0 ? 'zero' : r < sc.min ? 'low' : 'ok';
    return `<div class="set ${cls}${ui.pop === ex.id + ':' + i ? ' pop' : ''}" data-ex="${ex.id}" data-i="${i}" role="button" aria-label="Set ${i + 1}">${r == null ? `<span>${sc.max}</span>` : r}</div>`;
  }).join('');

  const lastLine = last ? `Last: ${bw ? '' : wLabel(last.w) + ' · '}${last.reps.join(' / ')}` : 'No history yet';
  let coach = '';
  if (!nLogged && last && !bw) {
    const ev = evaluate(ex, m);
    if (ev.action === 'hold' || ev.action === 'up' || ev.action === 'down') coach = `<div class="coach ${ev.action === 'hold' ? '' : ev.action}"><b>${esc(ev.title)}.</b> ${esc(ev.why)}</div>`;
  }
  const effort = nLogged ? `<div class="effort"><span class="hint">Felt:</span><div class="seg" role="group">${[['easy', 'Easy'], ['good', 'Good'], ['hard', 'Hard']].map(([k, t]) => `<button data-action="effort" data-id="${ex.id}" data-v="${k}" class="${(d.effort || 'good') === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>` : '';

  return `<section class="card ${done ? 'done' : ''}">
    <div class="row between"><div class="grow"><div class="name">${esc(ex.name)}${newTag}${tag}</div>
      <div class="sub">${rangeLabel(sc)}${m === 'str' ? ' · strength' : ''}${ex.note ? ' · ' + esc(ex.note) : ''}</div></div>
      <button class="icon-btn" data-action="ex-menu" data-id="${ex.id}" aria-label="Details">⋯</button></div>
    ${stepper}
    <div class="sets">${sets}</div>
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
    const sets = s.ex.reduce((n, e) => n + e.reps.filter(r => r > 0).length, 0);
    const vol = s.ex.reduce((n, e) => n + e.reps.reduce((a, r) => a + r * e.w, 0), 0);
    return `<details class="hist"><summary><div class="row between"><div><div class="name">${esc(s.dayName)} <span class="tag">${s.mode === 'str' ? '5×5' : '3×10'}</span></div>
      <div class="sub">${fmtDate(s.date)} · ${s.ex.length} exercises · ${sets} sets${vol ? ` · ${Math.round(toDisp(vol)).toLocaleString()} ${state.unit} volume` : ''}</div></div><span class="sub">▾</span></div></summary>
      <table class="t"><tr><th>Exercise</th><th>Weight</th><th>Reps</th></tr>${s.ex.map(e => `<tr><td>${esc(e.name)}${e.pr ? ' 🏆' : ''}</td><td>${e.w ? wLabel(e.w) : 'BW'}</td><td>${e.reps.join(' / ')}</td></tr>`).join('')}</table>
      <div style="padding:10px 0 14px"><button class="btn sm danger" data-action="del-session" data-id="${s.id}">Delete workout</button></div></details>`;
  }).join('');
}
const fmtDate = iso => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

function viewMore() {
  return `
  <div class="h2">Profile</div>
  <button class="btn" data-action="profile">${state.name ? 'Hi, ' + esc(state.name) + ' · ' : ''}Edit name &amp; weekly goal (${state.goalDays} days)</button>
  <div class="h2">Check-in</div>
  <button class="btn" data-action="checkin">Run a progress check-in</button>
  <p class="hint" style="margin:8px 4px">${state.lastCheckin ? 'Last: ' + fmtDate(state.lastCheckin) + '. ' : ''}I’ll prompt you about once a month.</p>

  <div class="h2">Preferences</div>
  <div class="card row between"><div><div class="name" style="font-size:16px">Rest timer</div><div class="sub">Auto-starts after each set (75s–3min)</div></div>
    <div class="seg"><button data-action="rest-toggle" data-v="1" class="${state.rest ? 'on' : ''}">On</button><button data-action="rest-toggle" data-v="0" class="${!state.rest ? 'on' : ''}">Off</button></div></div>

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
function startRest(ex) {
  if (!state.rest) return;
  const secs = ex.load === 'bw' ? 45 : ex.kind === 'compound' ? (emode(ex) === 'str' ? 180 : 120) : 75;
  rest = { end: Date.now() + secs * 1000, total: secs, name: ex.name };
  const el = $('#rest'); el.innerHTML = '';
  clearInterval(restT); restT = setInterval(tickRest, 250); tickRest();
}
function tickRest() {
  const el = $('#rest');
  if (!rest) { el.hidden = true; el.innerHTML = ''; clearInterval(restT); document.body.classList.remove('resting'); return; }
  const left = Math.ceil((rest.end - Date.now()) / 1000);
  if (left <= 0) { rest = null; clearInterval(restT); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('resting'); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { } toast('Rest over — next set'); return; }
  if (!el.firstChild) el.innerHTML = `<div><div class="lbl">Rest</div><div class="t" id="rest-t"></div></div><div class="grow"></div><button data-action="rest-add">+30s</button><button data-action="rest-skip">Skip</button><div class="bar" id="rest-bar"></div>`;
  el.hidden = false; document.body.classList.add('resting');
  $('#rest-t').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('#rest-bar').style.width = `${(left / rest.total) * 100}%`;
}
async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Object.keys(state.drafts).some(draftLogged)) keepAwake(); });

/* ───────────────────────── set logging (tap / hold) ───────────────────────── */
function tapSet(el) {
  const ex = findEx(el.dataset.ex); if (!ex) return;
  const i = +el.dataset.i, m = emode(ex), sc = scheme(ex, m), d = dex(ex), dr = draftFor(state.day);
  const cur = d.reps[i];
  if (cur == null) {
    d.reps[i] = sc.max; ui.pop = ex.id + ':' + i; if (!dr.started) dr.started = new Date().toISOString();
    startRest(ex); keepAwake();
    try { navigator.vibrate && navigator.vibrate(10); } catch (e) { }
  } else if (cur > 0) d.reps[i] = cur - 1;
  else d.reps[i] = null;
  for (let k = 0; k < sc.sets; k++) if (d.reps[k] === undefined) d.reps[k] = null;
  save(); render();
}
function bumpSet(el) {
  const ex = findEx(el.dataset.ex); if (!ex) return;
  const i = +el.dataset.i, sc = scheme(ex, emode(ex)), d = dex(ex), dr = draftFor(state.day);
  d.reps[i] = d.reps[i] == null ? sc.max : Math.min(99, d.reps[i] + 1);
  for (let k = 0; k < sc.sets; k++) if (d.reps[k] === undefined) d.reps[k] = null;
  if (!dr.started) dr.started = new Date().toISOString();
  save(); render();
}
(() => {
  const view = $('#view'); let press = null;
  view.addEventListener('pointerdown', e => {
    const s = e.target.closest('.set'); if (!s) return;
    press = { el: s, long: false, x: e.clientX, y: e.clientY };
    press.t = setTimeout(() => { if (press) { press.long = true; try { navigator.vibrate && navigator.vibrate(15); } catch (x) { } bumpSet(press.el); } }, 450);
  });
  view.addEventListener('pointerup', () => { if (!press) return; clearTimeout(press.t); const p = press; press = null; if (!p.long) tapSet(p.el); });
  view.addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press = null; } });
  view.addEventListener('pointermove', e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.t); press = null; } });
  view.addEventListener('contextmenu', e => { if (e.target.closest('.set')) e.preventDefault(); });
})();

/* ───────────────────────── finish workout → review ───────────────────────── */
function bestE1(w, reps) { const r = Math.max(0, ...reps); return w && r ? e1rm(w, r) : 0; }
function finishWorkout() {
  const day = curDay(), dr = state.drafts[day.id];
  if (!dr) return;
  const items = [];
  for (const ex of day.exercises) {
    const d = dr.ex[ex.id]; if (!d) continue;
    const m = emode(ex), sc = scheme(ex, m);
    const reps = Array.from({ length: sc.sets }, (_, i) => d.reps[i] || 0);
    if (!reps.some(r => r > 0)) continue;
    const w = ex.load === 'bw' ? 0 : d.w;
    const prev = hist(ex.id).reduce((b, s) => Math.max(b, bestE1(s.w, s.reps)), 0);
    const pr = w > 0 && prev > 0 && bestE1(w, reps) > prev * 1.001;
    items.push({ ex, d, rec: { id: ex.id, name: ex.name, w, reps, effort: d.effort || 'good', m, sets: sc.sets, min: sc.min, max: sc.max, pr: pr || undefined } });
  }
  if (!items.length) return toast('Log at least one set first');
  const low = lowDay(), before = weekCount();
  state.sessions.push({ id: uid(), date: new Date().toISOString(), day: day.id, dayName: day.name, mode: state.mode, ex: items.map(i => i.rec) });
  items.forEach(i => { if (i.ex.load !== 'bw') i.ex[i.rec.m === 'str' ? 'wStr' : 'wHyp'] = i.d.w; });
  delete state.drafts[day.id];
  save();

  const after = weekCount(), goalHit = before < state.goalDays && after >= state.goalDays;
  const recs = items.map(i => ({ ex: i.ex, key: i.rec.m === 'str' ? 'wStr' : 'wHyp', rec: evaluate(i.ex, i.rec.m) }));
  const sets = items.reduce((n, i) => n + i.rec.reps.filter(r => r > 0).length, 0);
  const prs = items.filter(i => i.rec.pr).map(i => i.ex.name);
  const actionable = recs.filter(r => r.rec.action === 'up' || r.rec.action === 'down');
  const cheer = CHEERS[state.sessions.length % CHEERS.length] + (state.name ? ', ' + esc(state.name) : '') + '!';
  ui.pending = recs;
  openSheet(`<h2>${cheer} 🎉</h2><p class="lead">${items.length} exercise${items.length === 1 ? '' : 's'} · ${sets} set${sets === 1 ? '' : 's'} logged.</p>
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
    ${h.length ? `<table class="t"><tr><th>Date</th><th>Weight</th><th>Reps</th></tr>${h.slice(0, 8).map(s => `<tr><td>${new Date(s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td><td>${s.w ? wLabel(s.w) : 'BW'}</td><td>${s.reps.join('/')}${s.m === 'str' ? ' <span class="tag">5×5</span>' : ''}</td></tr>`).join('')}</table>` : '<p class="hint">No sessions logged yet.</p>'}
    <div class="stack" style="margin-top:16px"><button class="btn" data-action="edit-ex" data-id="${id}">Edit exercise</button><button class="btn" data-action="sheet-close">Close</button></div>`);
}

function editSheet(id) {
  const isNew = !id;
  const ex = isNew ? E({ id: uid(), name: '', wHyp: 10, kind: 'accessory' }) : findEx(id);
  const sel = (v, cur) => v === cur ? 'selected' : '';
  openSheet(`<h2>${isNew ? 'Add exercise' : 'Edit exercise'}</h2><p class="lead">${isNew ? 'Added to ' + esc(curDay().name) + '.' : 'Weights are in ' + state.unit + '.'}</p>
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
    perSide: g('side') === '1', note: $('#f-note').value.trim(),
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
  if (ci.goal === 'strength' && state.mode === 'hyp') recs.push({ t: 'You want strength: run a 4–6 week 5×5 block on your compound lifts (isolation stays 3×10–12). Heavier loads build strength faster; muscle growth is similar when sets are taken close to failure (Schoenfeld 2017).', label: 'Switch to 5×5', fn: () => { state.mode = 'str'; state.drafts = {}; } });
  if (ci.goal === 'muscle' && state.mode === 'str') recs.push({ t: 'For muscle growth 3×10–12 is plenty. Consider switching back after your strength block.', label: 'Switch to 3×10', fn: () => { state.mode = 'hyp'; state.drafts = {}; } });
  if (state.sessions.length >= 12 && state.mode === 'hyp' && ci.goal !== 'muscle' && ci.goal !== 'strength') recs.push({ t: 'You have 12+ sessions logged — you’re ready to try a 5×5 block on your compounds when you want a change.', label: 'Try 5×5 mode', fn: () => { state.mode = 'str'; state.drafts = {}; } });
  ci.recs = recs;
  openSheet(`<h2>Recommendations</h2><p class="lead">Based on your answers:</p>
    ${recs.map((r, i) => `<div class="card" style="margin-bottom:10px"><div class="prose" style="margin-bottom:${r.fn ? 10 : 0}px">${esc(r.t)}</div>${r.fn ? `<button class="btn primary sm" data-action="ci-apply" data-i="${i}">${esc(r.label)}</button>` : ''}</div>`).join('')}
    <div class="stack"><button class="btn" data-action="ci-finish">Done</button></div>`);
}

/* ───────────────────────── backup ───────────────────────── */
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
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
      if (Object.keys(state.drafts).some(draftLogged)) { toast('Finish or discard your current workout first'); break; }
      state.mode = t.dataset.mode; state.drafts = {}; save(); render(); break;
    }
    case 'wstep': { const ex = findEx(id), d = dex(ex); d.w = stepW(ex, d.w, +t.dataset.dir); save(); render(); break; }
    case 'wedit': weightSheet(id); break;
    case 'wsave': {
      const v = parseNum($('#wv').value); if (v == null || v < 0) return toast('Enter a number');
      dex(findEx(id)).w = fromDisp(v); save(); closeSheet(); render(); break;
    }
    case 'effort': dex(findEx(id)).effort = t.dataset.v; save(); render(); break;
    case 'finish': finishWorkout(); break;
    case 'clear-draft': if (confirm('Discard the sets you’ve logged in this workout?')) { delete state.drafts[state.day]; save(); render(); } break;
    case 'review-apply': applyReview(); break;
    case 'ex-menu': case 'ex-detail': detailSheet(id); break;
    case 'edit-ex': editSheet(id); break;
    case 'add-ex': editSheet(null); break;
    case 'save-ex': saveEx(id || null); break;
    case 'del-ex':
      if (confirm('Delete this exercise? Past workouts keep their history.')) {
        state.days.forEach(d => { d.exercises = d.exercises.filter(x => x.id !== id); });
        Object.values(state.drafts).forEach(dr => delete dr.ex[id]);
        save(); closeSheet(); render();
      } break;
    case 'del-session': if (confirm('Delete this workout?')) { state.sessions = state.sessions.filter(s => s.id !== id); save(); render(); } break;
    case 'sheet-close': closeSheet(); break;
    case 'rest-skip': rest = null; tickRest(); break;
    case 'rest-add': if (rest) { rest.end += 30000; rest.total += 30; } break;
    case 'rest-toggle': state.rest = t.dataset.v === '1'; if (!state.rest) { rest = null; tickRest(); } save(); render(); break;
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
        if (Object.keys(state.drafts).some(draftLogged)) { toast('Finish or discard your current workout first'); break; }
        state.mode = v; state.drafts = {}; ui.tab = 'train';
      }
      save(); window.scrollTo(0, 0); render(); break;
    }
    case 'profile': onboardSheet(); break;
    case 'ob-days': state.goalDays = +t.dataset.v; { const nm = $('#ob-name'); if (nm) state.name = nm.value.trim(); } save(); onboardSheet(); break;
    case 'ob-save': { const nm = $('#ob-name'); if (nm) state.name = nm.value.trim(); state.onboarded = true; save(); closeSheet(); render(); toast(state.name ? `Nice to meet you, ${state.name}!` : 'Saved'); break; }
    case 'ob-skip': state.onboarded = true; save(); closeSheet(); break;
    case 'export': exportData(); break;
    case 'import': $('#import-file').click(); break;
    case 'reset': if (confirm('Erase ALL workouts and settings on this device?') && confirm('Really erase everything? This cannot be undone.')) { state = defaults(); save(); render(); toast('Reset'); } break;
  }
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
