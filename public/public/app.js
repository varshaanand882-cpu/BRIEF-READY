const $ = id => document.getElementById(id);
const el = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('⚠️ Could not save in this browser'); } };
let projects = load('projects', []), current = null, filter = '', timer;

function toast(text) { $('status').textContent = text; clearTimeout(timer); timer = setTimeout(() => ($('status').textContent = ''), 5000); }
function show() {
  const id = location.hash.slice(1) || 'home', page = $(id) ? id : 'home';
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === page));
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + page));
}
const count = (d, s) => d.items.filter(i => i.status === s).length;

function highlight(quote) {
  const text = current?.source || '', i = quote ? text.indexOf(quote) : -1;
  if (i < 0) return $('original').replaceChildren(text);
  $('original').replaceChildren(text.slice(0, i), el('mark', quote), text.slice(i + quote.length));
}
function cards() {
  $('items').replaceChildren(...(current?.data.items || []).filter(i => !filter || i.status === filter).map(i => {
    const c = el('button', '', 'card ' + i.status);
    c.append(el('b', `${i.status} · ${i.category}`), el('span', i.point), el('small', i.quote && `“${i.quote}”`));
    c.onclick = () => highlight(i.quote);
    return c;
  }));
}
function render() {
  const d = current?.data;
  const pct = d?.items.length ? Math.round(count(d, 'Confirmed') / d.items.length * 100) : 0;
  $('score').textContent = d ? `${count(d, 'Confirmed')} of ${d.items.length} points confirmed (${pct}%)` : 'Nothing analysed yet.';
  $('bar').value = pct;
  $('change').textContent = current?.change || '';
  highlight('');
  $('warnings').replaceChildren(...(d?.vague.length ? [el('p', '🌫 Vague words: ' + d.vague.join(', '))] : []), ...(d?.conflicts || []).map(c => el('p', '⚠️ Possible conflict: ' + c)));
  cards();
  $('briefText').value = current?.brief || '';
  $('qText').value = current?.questions || '';
}
function dashboard() {
  const all = s => projects.reduce((n, p) => n + count(p.data, s), 0);
  $('stats').replaceChildren(...[['Saved projects', projects.length], ['Confirmed points', all('Confirmed')], ['Unclear points', all('Unclear')], ['Missing decisions', all('Missing')]].map(([label, n]) => {
    const box = el('div', label, 'panel'); box.prepend(el('b', n, 'big')); return box;
  }));
  $('list').replaceChildren(...projects.map(p => {
    const box = el('div', '', 'panel'), open = el('button', '📂 Open'), del = el('button', '🗑 Delete');
    open.onclick = () => { current = p; $('title').value = p.title; $('input').value = p.source; render(); location.hash = 'results'; };
    del.onclick = () => {
      if (del.textContent !== 'Click again to delete') return (del.textContent = 'Click again to delete');
      projects = projects.filter(x => x !== p); if (current === p) fresh(); store('projects', projects); dashboard();
    };
    box.append(el('h3', p.title), open, del); return box;
  }));
}
function fresh() { current = null; ['title', 'input', 'reply'].forEach(id => ($(id).value = '')); render(); }
function save() { store('projects', projects); dashboard(); }

async function analyze(text, isReply) {
  const buttons = [$('analyze'), $('addReply'), $('clear')];
  buttons.forEach(b => (b.disabled = true)); toast('⏳ Analysing…');
  try {
    const res = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    const old = current;
    const project = old || { id: Date.now() };
    const change = isReply && old ? `Since your reply: confirmed ${count(old.data, 'Confirmed')} → ${count(data, 'Confirmed')}, missing ${count(old.data, 'Missing')} → ${count(data, 'Missing')}` : '';
    const me = load('profile', {});
    Object.assign(project, {
      title: $('title').value.trim() || text.slice(0, 40), source: text.trim(), data, change,
      brief: 'PROJECT BRIEF (draft)\n\n' + data.items.map(i => `[ ] ${i.category}: ${i.status === 'Confirmed' ? i.point : 'To be confirmed (' + i.point + ')'}`).join('\n'),
      questions: 'Hi! Before I start, could you confirm:\n\n' + data.questions.map((q, n) => `${n + 1}. [${q.priority}] ${q.text}`).join('\n') + (me.name ? `\n\nThanks,\n${me.name}${me.role ? ', ' + me.role : ''}` : '')
    });
    current = project;
    projects = [project, ...projects.filter(p => p.id !== project.id)];
    $('input').value = project.source;
    render(); save(); toast('✅ Done and saved'); location.hash = 'results';
    return true;
  } catch (e) { toast('❌ ' + e.message); }
  finally { buttons.forEach(b => (b.disabled = false)); }
}
async function copy(id) {
  try { await navigator.clipboard.writeText($(id).value); toast('✅ Copied'); }
  catch { $(id).select(); toast('Press Ctrl+C to copy'); }
}

$('analyze').onclick = () => analyze($('input').value);
$('input').onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !$('analyze').disabled) $('analyze').click(); };
$('sample').onclick = () => { fresh(); $('title').value = 'Skincare shop'; $('input').value = 'Need a modern website quickly for our 12 herbal skincare products with cart and checkout. Maybe add a blog later. We will share photos soon. Budget around 25k, launch before end of next month.'; };
$('clear').onclick = fresh;
$('addReply').onclick = async () => {
  if (!current || !$('reply').value.trim()) return toast('Analyze a request and paste a reply first');
  if (await analyze(`${current.source}\n\nClient reply: ${$('reply').value}`, true)) $('reply').value = '';
};
document.querySelectorAll('[data-f]').forEach(b => (b.onclick = () => { filter = b.dataset.f; cards(); }));
for (const [id, key] of [['briefText', 'brief'], ['qText', 'questions']]) $(id).oninput = () => { if (current) { current[key] = $(id).value; save(); } };
$('copyBrief').onclick = () => copy('briefText');
$('copyQ').onclick = () => copy('qText');
$('download').onclick = () => Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([$('briefText').value])), download: 'brief.txt' }).click();
$('whatsapp').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent($('qText').value), '_blank');
$('email').onclick = () => (location.href = 'mailto:?subject=Project questions&body=' + encodeURIComponent($('qText').value));
$('save').onclick = () => { store('profile', { name: $('name').value.trim(), role: $('role').value.trim() }); toast('✅ Profile saved'); };
const me = load('profile', {}); $('name').value = me.name || ''; $('role').value = me.role || '';
window.onhashchange = show; show(); dashboard(); render();
