/* Upwork Watch — reads one JSON and draws the board. No framework, no build. */

let GIST = new URLSearchParams(location.hash.slice(1)).get('g')
  || localStorage.getItem('gist')
  || '';
if (GIST) localStorage.setItem('gist', GIST);

const DEMO = new URLSearchParams(location.hash.slice(1)).has('demo');
const DATA = id => DEMO
  ? `demo-status.json?t=${Date.now()}`
  : `https://gist.githubusercontent.com/ragabk452/${id}/raw/status.json?t=${Date.now()}`;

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
  } catch (e) {
    const cached = localStorage.getItem('last');
    if (cached) {
      render(JSON.parse(cached));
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

$('refresh').addEventListener('click', load);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
load();

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
