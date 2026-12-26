/* Upwork Watch — reads one JSON and draws the board. No framework, no build. */

let GIST = new URLSearchParams(location.hash.slice(1)).get('g')
  || localStorage.getItem('gist')
  || '';
if (GIST) localStorage.setItem('gist', GIST);

const DEMO = new URLSearchParams(location.hash.slice(1)).has('demo');
const DATA = id => DEMO
  ? `demo-status.json?t=${Date.now()}`
  : `https://gist.githubusercontent.com/ragabk452/${id}/raw/status.json?t=${Date.now()}`;
const LI = id => `https://gist.githubusercontent.com/ragabk452/${id}/raw/linkedin.json?t=${Date.now()}`;

const $ = id => document.getElementById(id);
const AR = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });

// Egyptian counting: ٢ دقيقة is wrong, دقيقتين is right, and 3-10 take the plural.
function arCount(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}
function agoLabel(iso) {
  const mins = Math.round((Date.now() - new Date(iso)) / 60000);
  if (mins < 2) return 'دلوقتي';
  if (mins < 60) return 'من ' + arCount(mins, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return 'من ' + arCount(hrs, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  const days = Math.round(hrs / 24);
  return 'من ' + arCount(days, 'يوم', 'يومين', 'أيام', 'يوم');
}

function verdictFor(d) {
  if (d.connects === 0) return 'مفيش Connects، يعني مفيش عروض. الكتالوج هو القناة الوحيدة دلوقتي.';
  if (d.connects === null) return 'مش قادر أقرأ رصيد الـ Connects.';
  if (d.connects < 10) return 'رصيد قليل — يكفي عرض أو اتنين.';
  return 'في رصيد يكفي لعروض.';
}

function drawRow(l) {
  const li = document.createElement('li');
  li.className = 'row';

  const head = document.createElement('div');
  head.className = 'row-head';
  const name = document.createElement('span');
  name.className = 'row-name';
  name.textContent = l.short;
  const pos = document.createElement('span');
  pos.className = 'row-pos';
  if (l.rank) {
    pos.replaceChildren(
      Object.assign(document.createElement('b'), { textContent: String(l.rank) }),
      document.createTextNode(` من ${l.pool ?? '—'}`),
    );
  } else {
    pos.textContent = 'مش في أول صفحة';
  }
  head.append(name, pos);

  const track = document.createElement('div');
  track.className = 'track';
  if (l.rank && l.pool > 1) {
    const at = ((l.rank - 1) / (l.pool - 1)) * 100;
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', `المركز ${l.rank} من ${l.pool} في بحث ${l.query}`);
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.style.setProperty('--at', `calc(${at}% - ${at / 100} * 10px)`);
    track.append(mark);
  } else {
    track.dataset.absent = 'true';
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', `مش ظاهر في بحث ${l.query}`);
  }

  const foot = document.createElement('div');
  foot.className = 'row-foot';
  const v = document.createElement('bdi');
  v.dir = 'ltr';
  v.textContent = `${l.views ?? 0} ${l.views === 1 ? 'view' : 'views'}`;
  const o = document.createElement('bdi');
  o.dir = 'ltr';
  o.textContent = `${l.orders ?? 0} ${l.orders === 1 ? 'order' : 'orders'}`;
  foot.append(v, o);
  if (typeof l.delta === 'number' && l.delta !== 0) {
    const dd = document.createElement('bdi');
    dd.dir = 'ltr';
    dd.className = 'delta';
    dd.dataset.dir = l.delta > 0 ? 'up' : 'down';
    dd.textContent = `${l.delta > 0 ? '▲' : '▼'} ${Math.abs(l.delta)}`;
    foot.append(dd);
  }

  li.append(head, track, foot);
  return li;
}


/* ---------- the queue ----------
   A day's worth of comments, drawn as a checklist because it is meant to empty.
   Nothing here writes to LinkedIn: انسخ puts the text on the clipboard, افتح البوست
   hands over to the LinkedIn app, and the Post itself stays Kareem's. اتبعت is his
   own mark, kept per day so yesterday's ticks never hide today's work. */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const doneKey = day => `sent:${day}`;
function doneSet(day) {
  try { return new Set(JSON.parse(localStorage.getItem(doneKey(day)) || '[]')); }
  catch { return new Set(); }
}
function markDone(day, url, on) {
  const set = doneSet(day);
  on ? set.add(url) : set.delete(url);
  localStorage.setItem(doneKey(day), JSON.stringify([...set]));
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // iOS refuses the async API outside a short gesture window; fall back.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

let LI_DATA = null;

function drawQueueItem(it, day, done) {
  const li = document.createElement('li');
  li.className = 'q';
  li.dataset.done = done ? 'true' : 'false';

  const check = document.createElement('button');
  check.type = 'button';
  check.className = 'q-check';
  check.setAttribute('aria-pressed', done ? 'true' : 'false');
  check.setAttribute('aria-label', `اتبعت لـ ${it.who}`);
  check.addEventListener('click', () => {
    markDone(day, it.url, li.dataset.done !== 'true');
    renderLi(LI_DATA);
  });

  const who = document.createElement('p');
  who.className = 'q-who';
  who.textContent = it.who;

  const why = document.createElement('p');
  why.className = 'q-why';
  why.textContent = [it.role, it.why].filter(Boolean).join(' — ');

  const body = document.createElement('div');
  body.className = 'q-body';
  body.append(who, why);
  li.append(check, body);

  if (done) return li;   // a sent comment needs no warning, no text and no buttons

  if (it.hold) {
    const hold = document.createElement('p');
    hold.className = 'q-hold';
    hold.setAttribute('role', 'note');
    hold.textContent = it.hold;
    body.append(hold);
  }

  // The comment is written in the post's own language, so it carries its own direction.
  const text = document.createElement('p');
  text.className = 'q-text';
  text.dir = /^[\u0600-\u06FF]/.test(it.comment.trim()) ? 'rtl' : 'ltr';
  text.textContent = it.comment;
  text.hidden = true;

  const peek = document.createElement('button');
  peek.type = 'button';
  peek.className = 'q-peek';
  peek.textContent = 'اقرا التعليق';
  peek.setAttribute('aria-expanded', 'false');
  peek.addEventListener('click', () => {
    text.hidden = !text.hidden;
    peek.textContent = text.hidden ? 'اقرا التعليق' : 'اخفيه';
    peek.setAttribute('aria-expanded', String(!text.hidden));
  });

  const acts = document.createElement('div');
  acts.className = 'q-acts';

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'q-act';
  copy.dataset.primary = 'true';
  copy.textContent = 'انسخ التعليق';
  copy.addEventListener('click', async () => {
    const ok = await copyText(it.comment);
    if (!ok) { text.hidden = false; peek.textContent = 'اخفيه'; copy.textContent = 'انسخه من فوق'; return; }
    copy.textContent = 'اتنسخ';
    copy.dataset.copied = 'true';
    copy.dataset.primary = 'false';
    setTimeout(() => {
      copy.textContent = 'انسخ التعليق';
      copy.dataset.copied = 'false';
      copy.dataset.primary = 'true';
    }, 2200);
  });

  const open = document.createElement('a');
  open.className = 'q-act';
  open.href = it.url;
  open.target = '_blank';
  open.rel = 'noopener';
  open.textContent = 'افتح البوست';

  acts.append(copy, open, peek);
  body.append(text, acts);
  return li;
}

function renderLi(d) {
  LI_DATA = d;
  const left = $('li-left');
  const say = $('li-say');
  const empty = $('li-empty');
  const stale = $('li-stale');
  const badge = $('t-li-n');

  if (!d || !d.ok || !d.items?.length) {
    left.textContent = '—';
    say.textContent = 'لسه مفيش تعليقات اتكتبت النهاردة.';
    $('li-list').replaceChildren();
    empty.hidden = false;
    empty.textContent = 'البحث بيشتغل ٨:٤٧ الصبح. لو عدّى الميعاد ومفيش حاجة، الماك غالبًا كان نايم.';
    stale.hidden = true;
    badge.hidden = true;
    return;
  }

  const day = d.day;
  const done = doneSet(day);
  // Unsent first, in the order they were chosen; sent ones sink.
  const items = [...d.items].sort((a, b) => done.has(a.url) - done.has(b.url));
  const leftN = d.items.filter(i => !done.has(i.url)).length;

  left.textContent = leftN;
  $('li-list').replaceChildren(...items.map(it => drawQueueItem(it, day, done.has(it.url))));

  if (leftN === 0) {
    say.textContent = 'خلصت تعليقات النهاردة.';
    empty.hidden = false;
    empty.textContent = 'الجاية بكرة الصبح. شوف لوحة Upwork لحد ما تيجي.';
  } else {
    say.textContent = `اتفحص ${d.candidates ?? '—'} بوست، دول أحسن ${d.items.length}.`;
    empty.hidden = true;
  }

  const old = day !== today();
  stale.hidden = !old;
  stale.textContent = old ? `دول تعليقات ${day}، مش بتوع النهاردة. الماك غالبًا كان نايم.` : '';

  badge.hidden = leftN === 0;
  badge.textContent = leftN;

  // On a cold open there was no cached reading to choose a screen with, so choose now.
  if (!userPicked) showView(openingView());
}

/* ---------- the two screens ---------- */
const TABS = [
  { tab: 't-li', view: 'v-li' },
  { tab: 't-board', view: 'v-board' },
];
let userPicked = false;
function showView(id) {
  TABS.forEach(t => {
    const on = t.tab === id;
    const tab = $(t.tab);
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $(t.view).hidden = !on;
  });
  localStorage.setItem('view', id);
  scrollTo({ top: 0 });
}
TABS.forEach(t => $(t.tab).addEventListener('click', () => { userPicked = true; showView(t.tab); }));
$('t-li').parentElement.addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  // RTL: the left arrow walks forward through the tabs.
  const i = TABS.findIndex(t => $(t.tab).getAttribute('aria-selected') === 'true');
  const next = TABS[(i + (e.key === 'ArrowLeft' ? 1 : TABS.length - 1)) % TABS.length];
  userPicked = true;
  showView(next.tab);
  $(next.tab).focus();
});

function render(d) {
  $('connects').textContent = d.connects ?? '—';
  $('verdict').textContent = verdictFor(d);

  const rows = $('rows');
  rows.replaceChildren(...d.listings.map(drawRow));

  const moved = $('moved');
  const changes = d.since?.changes ?? [];
  if (changes.length) {
    const list = $('moved-list');
    list.replaceChildren(...changes.map(c => {
      const li = document.createElement('li');
      li.dataset.level = c.level;
      const t = document.createElement('span');
      t.textContent = c.text;
      li.append(t);
      return li;
    }));
    moved.hidden = false;
  } else {
    moved.hidden = true;
  }

  const age = (Date.now() - new Date(d.at)) / 3600000;
  const stamp = $('stamp');
  stamp.textContent = `آخر قراءة ${agoLabel(d.at)}`;
  stamp.title = AR.format(new Date(d.at));

  const note = $('note');
  const problems = [];
  if (age > 12) problems.push('الأرقام دي قديمة، الماك غالبًا كان مقفول.');
  if (d.errors?.length) problems.push('القراءة الأخيرة فيها مشاكل: ' + d.errors.join(' / '));
  if (!d.ok) problems.push('القراءة الأخيرة ما نجحتش.');
  note.hidden = problems.length === 0;
  note.textContent = problems.join(' ');
}

function fail(msg) {
  $('connects').textContent = '—';
  $('verdict').textContent = msg;
  $('rows').replaceChildren();
  $('stamp').textContent = '';
  const note = $('note');
  note.hidden = false;
  note.textContent = 'جرّب تحديث، أو افتح اللينك اللي فيه ‎#g=‎ تاني.';
}

/* ---------- first run ----------
   Installed on the home screen there is no address bar, and on iOS the app gets
   its own storage, so the id from the browser does not travel with it. Ask once. */
function askForLink() {
  $('board-all').hidden = true;
  $('setup').hidden = false;
  $('stamp').textContent = '';
  $('refresh').hidden = true;
  $('gist-in').focus();
}

function idFrom(text) {
  const m = String(text).trim().match(/\b[0-9a-f]{20,40}\b/i);
  return m ? m[0].toLowerCase() : '';
}

$('setup').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('gist-in');
  const err = $('setup-err');
  const id = idFrom(input.value);
  if (!id) {
    input.setAttribute('aria-invalid', 'true');
    err.hidden = false;
    err.textContent = 'مش لاقي الكود في اللي اتلصق. اللينك بيبقى آخره ‎#g=‎ وبعدها حروف وأرقام.';
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  err.hidden = true;
  GIST = id;
  localStorage.setItem('gist', id);
  $('setup').hidden = true;
  $('board-all').hidden = false;
  $('refresh').hidden = false;
  load();
});

/* Its own request, and its own failure: a broken comments file must not blank the board. */
async function loadLi() {
  if (!GIST) { renderLi(null); return; }
  try {
    const r = await fetch(LI(GIST), { cache: 'no-store' });
    if (!r.ok) throw new Error('http ' + r.status);
    const d = await r.json();
    localStorage.setItem('lastLi', JSON.stringify(d));
    renderLi(d);
  } catch {
    const cached = localStorage.getItem('lastLi');
    renderLi(cached ? JSON.parse(cached) : null);
  }
}

async function load() {
  const btn = $('refresh');
  btn.dataset.busy = 'true';
  $('refresh-label').textContent = 'بيقرأ…';
  try {
    if (!GIST && !DEMO) throw new Error('no-gist');
    const r = await fetch(DATA(GIST), { cache: 'no-store' });
    if (!r.ok) throw new Error('http ' + r.status);
    const d = await r.json();
    localStorage.setItem('last', JSON.stringify(d));
    render(d);
    loadLi();
  } catch (e) {
    const cached = localStorage.getItem('last');
    if (cached) {
      render(JSON.parse(cached));
      loadLi();
      const note = $('note');
      note.hidden = false;
      note.textContent = 'مفيش نت — دي آخر نسخة محفوظة.';
    } else if (e.message === 'no-gist') {
      askForLink();
    } else {
      fail('مش قادر أجيب الداتا.');
    }
  } finally {
    btn.dataset.busy = 'false';
    $('refresh-label').textContent = 'تحديث';
  }
}

/* Opens where the work is: the queue while anything is unsent today, the board once
   it is empty — so the app answers without a tap either way. */
function openingView() {
  try {
    const d = JSON.parse(localStorage.getItem('lastLi') || 'null');
    if (d?.ok && d.day === today() && d.items.some(i => !doneSet(d.day).has(i.url))) return 't-li';
  } catch { /* fall through */ }
  return localStorage.getItem('view') === 't-li' ? 't-li' : 't-board';
}
showView(openingView());

$('refresh').addEventListener('click', load);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
load();

if ('serviceWorker' in navigator) {
  /* An installed app on the home screen has no reload button. Without this it would
     sit on an old build until the browser happened to re-check sw.js — which is exactly
     how the first version of تعليقات النهاردة failed to reach the phone. Check for a new
     worker every time the app is brought to the front, and reload once when one takes
     over, so the app is never more than one launch behind. */
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    }).catch(() => {});
  });
}
