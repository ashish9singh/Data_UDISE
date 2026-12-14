const $ = s => document.querySelector(s),
      esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": ''' }[c]));

/* Default Hindi WhatsApp Template & Placeholders */
const DEFAULT_WA_TPL = `आदरणीय प्रधानाध्यापक श्री/श्रीमती {hm}, {school} (UDISE: {udise}), जिला अभिलेख के अनुसार आपके विद्यालय में शिक्षकों की संख्या में अंतर पाया गया है — UDISE पर {tU} तथा eShikshakosh पर {tE} शिक्षक दर्ज हैं। कृपया छात्रों की संख्या के अंतर की भी जाँच करें — UDISE पर सत्र 2026-27 में {s2627} तथा सत्र 2025-26 में {s2526} छात्र दर्ज हैं। कृपया शीघ्र सुधार/सत्यापन करें।`;

const WA_VARS = [
  ['{hm}', 'प्रधानाध्यापक (HM)'],
  ['{school}', 'विद्यालय (School)'],
  ['{udise}', 'UDISE कोड'],
  ['{block}', 'प्रखंड (Block)'],
  ['{tU}', 'शिक्षक UDISE'],
  ['{tE}', 'शिक्षक eShiksha'],
  ['{s2526}', 'छात्र 25-26'],
  ['{s2627}', 'छात्र 26-27']
];

const CACHE_KEY = 'sp_schools_cache_v1';
const WA_TPL_KEY = 'sp_wa_hindi_tpl_v1';

const getWaTpl = () => {
  try { return localStorage.getItem(WA_TPL_KEY) || DEFAULT_WA_TPL; } catch (_) { return DEFAULT_WA_TPL; }
};

const formatWaMsg = (s, tpl = getWaTpl()) => {
  const map = {
    '{hm}': s.hm || 'महोदय/महोदया',
    '{school}': s.school || '',
    '{udise}': s.udise || '',
    '{block}': s.block || '',
    '{tU}': s.tU || '0',
    '{tE}': s.tE || '0',
    '{s2526}': s.s2526 || '0',
    '{s2627}': s.s2627 || '0'
  };
  return tpl.replace(/\{(hm|school|udise|block|tU|tE|s2526|s2627)\}/g, k => map[k]);
};

const waUrl = (s, tpl) => {
  const ph = phoneFull(s.phone);
  return ph ? `https://api.whatsapp.com/send?phone=${ph}&text=${encodeURIComponent(formatWaMsg(s, tpl))}` : '';
};

const FIELDS = [
  ['udise', 'UDISE Code'], ['school', 'School Name', 'w'], ['block', 'Block'], ['hm', 'HM Name'],
  ['phone', 'Phone (HM/School)'], ['tU', 'Total Teachers – UDISE'], ['tE', 'Total Teachers – eShikshakosh'],
  ['s2526', 'Students 2025-26'], ['s2627', 'Students 2026-27'], ['remark', 'Teacher Remark', 'w']
];
const CSV_HEAD = ['UDISE_CODE', 'SCHOOL_NAME', 'BLOCK', 'HM_NAME', 'PHONE', 'TOT_TEACHER_UDISE', 'TOT_TEACHER_ESHIKSHAKOSH', 'TOT_STUDENTS_26_27', 'TOT_STUDENTS_25_26', 'REMARK'];

let token = sessionStorage.tok,
    role = sessionStorage.role,
    loginRole = 'teacher',
    ALL = [],
    list = [],
    idx = 0,
    csvData = null,
    editing = null,
    nextRow = null;

const toast = m => {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
};

let pend = 0;
async function call(action, body, silent = false) {
  if (!window.API_URL || window.API_URL.includes('PASTE')) throw new Error('API_URL is not set in config.js');
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 35000);
  if (!silent) { pend++; $('#busy').hidden = false; }
  try {
    const r = await fetch(window.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, action, token }),
      signal: ac.signal
    });
    const j = await r.json().catch(() => ({ error: 'Cannot reach server. Check internet / Apps Script deployment.' }));
    if (j.error) {
      if (token && /login again/i.test(j.error)) logout();
      throw new Error(j.error);
    }
    return j;
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'Server took too long. Please try again.' : e.message === 'Failed to fetch' ? 'No internet connection.' : e.message);
  } finally {
    clearTimeout(tm);
    if (!silent && !--pend) $('#busy').hidden = true;
  }
}
const api = (p, body, silent) => call(p, body || {}, silent);

const view = v => {
  ['vLogin', 'vTeacher', 'vAdmin'].forEach(x => $('#' + x).hidden = x !== v);
  $('#top').hidden = v === 'vLogin';
  $('#navT').classList.toggle('on', v === 'vTeacher');
  $('#navA').classList.toggle('on', v === 'vAdmin');
};

/* Login */
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  loginRole = b.dataset.r;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  $('#pw').focus();
});

async function login() {
  $('#loginErr').textContent = '';
  $('#loginBtn').disabled = true;
  try {
    const j = await call('login', { role: loginRole, password: $('#pw').value });
    token = sessionStorage.tok = j.token;
    role = sessionStorage.role = j.role;
    $('#pw').value = '';
    start();
  } catch (e) {
    $('#loginErr').textContent = e.message;
  }
  $('#loginBtn').disabled = false;
}
$('#loginForm').onsubmit = e => { e.preventDefault(); login(); };
$('#showPw').onclick = () => {
  const p = $('#pw');
  p.type = p.type === 'password' ? 'text' : 'password';
  $('#showPw').textContent = p.type === 'password' ? 'Show' : 'Hide';
  p.focus();
};

function logout() {
  sessionStorage.clear();
  token = role = null;
  view('vLogin');
}
$('#logout').onclick = logout;

/* Fast Boot: Load cached data immediately (0ms), then sync fresh data in background */
function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return false;
    const rows = JSON.parse(raw);
    if (Array.isArray(rows) && rows.length) {
      ALL = rows;
      hydrateViews();
      return true;
    }
  } catch (_) {}
  return false;
}

function saveCache(rows) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(rows)); } catch (_) {}
}

function hydrateViews() {
  fillBlocks();
  if (!filtInit) {
    filtInit = 1;
    $('#filt').open = !$('#fBlock').value;
  }
  applyFilter();
  if (role === 'admin') {
    updateWaPreview();
    renderAdmin();
  }
}

async function start() {
  $('#who').textContent = role === 'admin' ? 'Admin' : 'Teacher';
  $('#navA').hidden = $('#navT').hidden = role !== 'admin';
  view(role === 'admin' ? 'vAdmin' : 'vTeacher');
  const hadCache = loadCache();
  await refresh(hadCache); // Silent background sync if cached data already rendered!
}

async function refresh(silent = false) {
  try {
    const res = await api('schools', {}, silent);
    ALL = res.rows || [];
    lastLoad = Date.now();
    saveCache(ALL);
    hydrateViews();
    if (silent) toast('Data synced ✓');
  } catch (e) {
    if (!ALL.length) toast(e.message);
  }
}
$('#refresh').onclick = () => refresh(false);
$('#navT').onclick = () => view('vTeacher');
$('#navA').onclick = () => { view('vAdmin'); renderAdmin(); };

const blocks = () => [...new Set(ALL.map(r => r.block.trim()).filter(Boolean))].sort();
function fillBlocks() {
  for (const id of ['#fBlock', '#aBlock']) {
    let v = $(id).value;
    if (!v && id === '#fBlock') {
      try { v = localStorage.blk || ''; } catch (_) {}
    }
    $(id).innerHTML = '<option value="">All blocks</option>' + blocks().map(b => `<option>${esc(b)}</option>`).join('');
    $(id).value = v;
    if ($(id).selectedIndex < 0) $(id).value = '';
  }
  prevF[0] = $('#fBlock').value;
}

/* Teacher View */
const num = v => { const n = parseInt(String(v).replace(/[^\d-]/g, ''), 10); return isNaN(n) ? null : n; };

function applyFilter(keep) {
  const cur = keep ?? list[idx]?.row, b = $('#fBlock').value, st = $('#fStatus').value;
  list = ALL.filter(r => (!b || r.block.trim() === b) && okSt(r, st));
  const i = list.findIndex(r => r.row === cur);
  idx = i >= 0 ? i : Math.min(idx, Math.max(list.length - 1, 0));
  if (i < 0 && keep == null) idx = 0;
  $('#fJump').innerHTML = list.map((r, i) => `<option value="${i}">${r.remark.trim() ? '✓ ' : ''}${esc(r.school)}</option>`).join('');
  renderSchool();
}

function phoneFull(p) {
  let d = String(p ?? '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '0') d = d.slice(1);
  if (d.length === 10) d = '91' + d;
  return d.length >= 11 ? d : '';
}

function diffBox(id, a, b) {
  const el = $(id), x = num(a), y = num(b);
  if (x == null || y == null) {
    el.className = 'stat';
    el.querySelector('b').textContent = '—';
    return;
  }
  const d = x - y;
  el.className = 'stat ' + (d ? 'bad' : 'good');
  el.querySelector('b').textContent = d > 0 ? '+' + d : d;
}

function renderSchool() {
  updateProg();
  const has = list.length > 0;
  $('#empty').hidden = has;
  $('#school').hidden = !has;
  $('#bar').hidden = !has;
  if (!has) return;
  const s = list[idx];
  $('#counter').textContent = `School ${idx + 1} of ${list.length}`;
  $('#fJump').value = idx;
  $('#doneBadge').hidden = !s.remark.trim();
  $('#doneBadge').textContent = 'Remark saved' + (s.remarkAt ? ' · ' + s.remarkAt : '');
  $('#sName').textContent = s.school;
  $('#sMeta').textContent = [s.udise && 'UDISE: ' + s.udise, s.block && 'Block: ' + s.block].filter(Boolean).join('  •  ');
  $('#sHm').textContent = [s.hm && 'HM: ' + s.hm, s.phone && '📱 ' + s.phone].filter(Boolean).join('  •  ');
  $('#bar').hidden = false;
  for (const k of ['tU', 'tE', 's2526', 's2627']) $('#' + k).textContent = s[k] || '—';
  diffBox('#tD', s.tU, s.tE);
  diffBox('#sD', s.s2526, s.s2627);
  const ph = phoneFull(s.phone), c = $('#callBtn'), w = $('#waBtn');
  c.classList.toggle('off', !ph);
  w.classList.toggle('off', !ph);
  c.href = ph ? 'tel:+' + ph : '#';
  w.href = ph ? waUrl(s) : '#';
  $('#remark').value = s.remark;
  $('#remark').dataset.orig = s.remark;
  cnt();
  $('#tErr').textContent = '';
  $('#prev').disabled = idx === 0;
  $('#next').disabled = idx >= list.length - 1;
}

const dirty = () => !$('#school').hidden && $('#remark').value !== $('#remark').dataset.orig;
function go(i) {
  if (i < 0 || i >= list.length) return;
  if (dirty() && !confirm('You have an unsaved remark. Leave without submitting?')) return renderSchool();
  idx = i;
  renderSchool();
  scrollTo(0, 0);
}
$('#prev').onclick = () => go(idx - 1);
$('#next').onclick = () => go(idx + 1);
$('#fJump').onchange = e => { go(+e.target.value); $('#filt').open = false; };

let prevF = ['', ''];
$('#fBlock').onchange = $('#fStatus').onchange = () => {
  if (dirty() && !confirm('Unsaved remark will be lost. Continue?')) {
    $('#fBlock').value = prevF[0];
    $('#fStatus').value = prevF[1];
    return;
  }
  prevF = [$('#fBlock').value, $('#fStatus').value];
  try { localStorage.blk = prevF[0]; } catch (_) {}
  idx = 0;
  applyFilter(-1);
  $('#filt').open = false;
};

$('#submit').onclick = async () => {
  const s = list[idx], t = $('#remark').value.trim();
  if (!t) { $('#tErr').textContent = 'Please write a remark before submitting.'; return; }
  $('#submit').disabled = true;
  $('#tErr').textContent = '';
  try {
    await api('remark', { row: s.row, school: s.school, remark: t });
    s.remark = t;
    saveCache(ALL);
    nextRow = list[idx + 1]?.row ?? null;
    applyFilter(s.row);
    $('#okNext').textContent = nextRow ? 'Next school →' : 'Close';
    $('#okStay').hidden = !nextRow;
    navigator.vibrate && navigator.vibrate(30);
    $('#okDlg').showModal();
  } catch (e) {
    $('#tErr').textContent = e.message;
  }
  $('#submit').disabled = false;
};
$('#okStay').onclick = () => $('#okDlg').close();
$('#okNext').onclick = () => {
  $('#okDlg').close();
  if (nextRow) {
    let i = list.findIndex(r => r.row === nextRow);
    if (i < 0) i = Math.min(idx, list.length - 1);
    idx = i;
    renderSchool();
    scrollTo(0, 0);
  } else toast('You have reached the last school');
};

/* Admin Hindi WhatsApp Composer */
function initWaComposer() {
  const box = $('#waVars'), ta = $('#waTpl');
  if (!box || !ta) return;
  ta.value = getWaTpl();
  box.innerHTML = WA_VARS.map(([code, label]) => `<button type="button" data-v="${code}">+ ${esc(label)}</button>`).join('');
  box.onclick = e => {
    const v = e.target.dataset.v;
    if (!v) return;
    const st = ta.selectionStart ?? ta.value.length, en = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, st) + v + ta.value.slice(en);
    ta.focus();
    ta.setSelectionRange(st + v.length, st + v.length);
    updateWaPreview();
  };
  let prevTimer;
  ta.oninput = () => {
    clearTimeout(prevTimer);
    prevTimer = setTimeout(() => {
      updateWaPreview();
      renderAdmin(); // Live-update all WhatsApp links in table/cards
    }, 180);
  };
  $('#waSaveTpl').onclick = () => {
    const txt = ta.value.trim() || DEFAULT_WA_TPL;
    ta.value = txt;
    try { localStorage.setItem(WA_TPL_KEY, txt); } catch (_) {}
    $('#waSavedTag').hidden = false;
    setTimeout(() => $('#waSavedTag').hidden = true, 2200);
    updateWaPreview();
    renderAdmin();
    toast('Hindi WhatsApp template saved');
  };
  $('#waResetTpl').onclick = () => {
    ta.value = DEFAULT_WA_TPL;
    try { localStorage.removeItem(WA_TPL_KEY); } catch (_) {}
    updateWaPreview();
    renderAdmin();
    toast('Reset to default Hindi message');
  };
  updateWaPreview();
}

function updateWaPreview() {
  const el = $('#waPreview'), ta = $('#waTpl');
  if (!el || !ta) return;
  const sample = ALL[0] || {
    hm: 'राम कुमार',
    school: 'उत्क्रमित मध्य विद्यालय',
    udise: '10280100101',
    block: 'दानापुर',
    tU: '6',
    tE: '5',
    s2526: '210',
    s2627: '195'
  };
  el.textContent = formatWaMsg(sample, ta.value);
}

/* Admin Table & Fast Incremental Rendering */
let sort = { k: '', d: 1 }, filteredAdmin = [], adminLimit = 60;

function renderAdmin(resetLimit = true) {
  if (resetLimit) adminLimit = 60;
  renderStats();
  const q = $('#aSearch').value.toLowerCase(), b = $('#aBlock').value, st = $('#aStatus').value;
  let f = ALL.filter(r => (!b || r.block.trim() === b) && okSt(r, st) && (!q || [r.school, r.udise, r.hm, r.phone].join(' ').toLowerCase().includes(q)));
  if (sort.k) {
    f = [...f].sort((x, y) => {
      const a = sv(x), c = sv(y), n = num(a), m = num(c);
      return sort.d * (n != null && m != null ? n - m : String(a).localeCompare(String(c), undefined, { numeric: true }));
    });
  }
  filteredAdmin = f;
  paintAdminRows();
}

function paintAdminRows() {
  const tpl = $('#waTpl')?.value || getWaTpl();
  const slice = filteredAdmin.slice(0, adminLimit);
  const isMobile = window.innerWidth <= 760;

  if (!isMobile) {
    $('#aBody').innerHTML = slice.map(r => {
      const m = mism(r), link = waUrl(r, tpl);
      return `<tr>
        <td>${esc(r.udise)}</td>
        <td>${esc(r.school)}</td>
        <td>${esc(r.block)}</td>
        <td>${esc(r.hm)}</td>
        <td>${esc(r.phone)}</td>
        <td class="${m.t ? 'bad' : ''}">${esc(r.tU)} / ${esc(r.tE)}</td>
        <td class="${m.s ? 'bad' : ''}">${esc(r.s2526)} / ${esc(r.s2627)}</td>
        <td>${esc(r.remark)}<br><small class="muted">${esc(r.remarkAt)}</small></td>
        <td><div class="act-cell">
          <a class="mini-wa ${link ? '' : 'off'}" href="${link || '#'}" target="_blank" rel="noopener" title="Send Hindi WhatsApp">💬 WA</a>
          <button data-e="${r.row}">Edit</button>
          <button data-d="${r.row}">Del</button>
        </div></td>
      </tr>`;
    }).join('');
  } else {
    $('#aCards').innerHTML = slice.map(r => {
      const m = mism(r), link = waUrl(r, tpl);
      return `<div class="sc">
        <b>${esc(r.school)}</b>
        <p class="muted">${esc(r.block)}${r.udise ? ' • UDISE ' + esc(r.udise) : ''}</p>
        <p>HM: ${esc(r.hm) || '—'} ${r.phone ? '• 📱 ' + esc(r.phone) : ''}</p>
        <p class="${m.t ? 'bad' : ''}">Teachers U/E: ${esc(r.tU) || '—'} / ${esc(r.tE) || '—'}</p>
        <p class="${m.s ? 'bad' : ''}">Students 25-26 / 26-27: ${esc(r.s2526) || '—'} / ${esc(r.s2627) || '—'}</p>
        ${r.remark ? `<p>📝 ${esc(r.remark)}</p>` : '<p class="muted">No remark yet</p>'}
        <div class="row">
          <a class="mini-wa ${link ? '' : 'off'}" href="${link || '#'}" target="_blank" rel="noopener">💬 WhatsApp (हिंदी)</a>
          <button data-e="${r.row}">Edit</button>
          <button data-d="${r.row}">Delete</button>
        </div>
      </div>`;
    }).join('');
  }

  $('#aCount').textContent = `Showing ${slice.length} of ${filteredAdmin.length} (total ${ALL.length}). Red = mismatch.`;
  $('#aMoreBtn').hidden = slice.length >= filteredAdmin.length;
}

$('#aMoreBtn').onclick = () => {
  adminLimit += 80;
  paintAdminRows();
};

$('#aHead').onclick = e => {
  const k = e.target.dataset.s;
  if (!k) return;
  sort = sort.k === k ? { k, d: -sort.d } : { k, d: 1 };
  renderAdmin();
};

let dt;
$('#aSearch').oninput = () => { clearTimeout(dt); dt = setTimeout(() => renderAdmin(), 150); };
$('#aBlock').onchange = $('#aStatus').onchange = () => renderAdmin();

const handleAdminAction = async e => {
  const t = e.target, er = t.dataset.e, dr = t.dataset.d;
  if (er) openForm(ALL.find(r => r.row == er));
  if (dr) {
    const s = ALL.find(r => r.row == dr);
    if (!confirm(`Delete "${s.school}" permanently from the sheet?`)) return;
    try {
      await api('school', { op: 'delete', row: s.row, school: s.school });
      toast('Deleted');
      refresh(false);
    } catch (x) {
      toast(x.message);
    }
  }
};
$('#aBody').onclick = handleAdminAction;
$('#aCards').onclick = handleAdminAction;

function openForm(s) {
  editing = s;
  $('#dTitle').textContent = s ? 'Edit school' : 'Add school';
  $('#dErr').textContent = '';
  $('#fields').innerHTML = FIELDS.map(([k, l, w]) => `<label class="${w || ''}">${l}${k === 'remark' ? `<textarea name="${k}" rows="2">${esc(s?.[k])}</textarea>` : `<input name="${k}" value="${esc(s?.[k])}">`}</label>`).join('');
  $('#dlg').showModal();
}
$('#addBtn').onclick = () => openForm(null);
$('#dCancel').onclick = () => $('#dlg').close();
$('#form').onsubmit = async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData($('#form')));
  $('#dSave').disabled = true;
  try {
    await api('school', editing ? { op: 'update', row: editing.row, data } : { op: 'add', data });
    $('#dlg').close();
    toast('Saved');
    refresh(false);
  } catch (x) {
    $('#dErr').textContent = x.message;
  }
  $('#dSave').disabled = false;
};

/* CSV */
function parseCSV(t) {
  t = t.replace(/^\uFEFF/, '');
  const rows = [];
  let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; }
      else c += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { r.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      r.push(c); c = ''; rows.push(r); r = [];
    } else c += ch;
  }
  if (c || r.length) { r.push(c); rows.push(r); }
  return rows.filter(x => x.some(v => v.trim()));
}
const toCSV = a => a.map(r => r.map(v => /[",\n\r]/.test(v = String(v ?? '')) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\r\n');
const dl = (name, txt) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + txt], { type: 'text/csv' }));
  a.download = name;
  a.click();
};
$('#tplBtn').onclick = () => dl('schools_template.csv', toCSV([CSV_HEAD, ['09999999999', 'Sample Primary School', 'Sample Block', 'Ram Kumar', '9876543210', '5', '4', '120', '115', '']]));
$('#exportBtn').onclick = () => dl('schools_export.csv', toCSV([[...CSV_HEAD, 'REMARK_AT'], ...ALL.map(r => ['udise', 'school', 'block', 'hm', 'phone', 'tU', 'tE', 's2627', 's2526', 'remark', 'remarkAt'].map(k => r[k]))]));

$('#csv').onchange = async e => {
  const f = e.target.files[0];
  csvData = null;
  $('#syncBtn').disabled = true;
  if (!f) return;
  const rows = parseCSV(await f.text());
  if (rows.length < 2) { $('#csvInfo').textContent = 'CSV has no data rows.'; return; }
  csvData = { headers: rows[0], rows: rows.slice(1) };
  $('#csvInfo').textContent = `${csvData.rows.length} rows found. Columns: ${csvData.headers.join(', ')}`;
  $('#syncBtn').disabled = false;
};
$('#syncBtn').onclick = async () => {
  if (!csvData || !confirm(`Sync ${csvData.rows.length} rows to the Google Sheet?`)) return;
  $('#syncBtn').disabled = true;
  $('#csvInfo').textContent = 'Syncing…';
  try {
    const r = await api('sync', csvData);
    $('#csvInfo').textContent = `Done – updated: ${r.updated}, added: ${r.added}, unchanged: ${r.unchanged}, skipped: ${r.skipped}`;
    $('#csv').value = '';
    csvData = null;
    refresh(false);
  } catch (x) {
    $('#csvInfo').textContent = 'Error: ' + x.message;
    $('#syncBtn').disabled = false;
  }
};

let lastLoad = 0, filtInit = 0;
const sv = r => sort.k === 'tdiff' ? Math.abs((num(r.tU) || 0) - (num(r.tE) || 0)) : sort.k === 'sdiff' ? Math.abs((num(r.s2526) || 0) - (num(r.s2627) || 0)) : r[sort.k];
$('#aSort').onchange = () => {
  const v = $('#aSort').value;
  sort = { k: v, d: v === 'tdiff' || v === 'sdiff' ? -1 : 1 };
  renderAdmin();
};

const QUICK = ['Data verified – correct', 'Will correct UDISE data', 'Will correct eShikshakosh data', 'Student data will be updated', 'Teacher transferred / retired'];
$('#chips').innerHTML = QUICK.map(q => `<button type="button">${esc(q)}</button>`).join('');
$('#chips').onclick = e => {
  if (e.target.tagName !== 'BUTTON') return;
  const r = $('#remark');
  r.value = (r.value.trim() ? r.value.trim().replace(/[.\s]*$/, '') + '. ' : '') + e.target.textContent;
  cnt();
};

let tx = 0, ty = 0;
const sc = $('#school');
sc.addEventListener('touchstart', e => { tx = e.changedTouches[0].clientX; ty = e.changedTouches[0].clientY; }, { passive: true });
sc.addEventListener('touchend', e => {
  if (/^(TEXTAREA|SELECT|INPUT)$/.test(e.target.tagName)) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
  if (Math.abs(dx) > 90 && Math.abs(dx) > 2 * Math.abs(dy)) go(idx + (dx < 0 ? 1 : -1));
}, { passive: true });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

const mism = r => {
  const a = num(r.tU), b = num(r.tE), c = num(r.s2526), d = num(r.s2627);
  return { t: a != null && b != null && a !== b, s: c != null && d != null && c !== d };
};
const okSt = (r, st) => !st || (st === 'm' ? (mism(r).t || mism(r).s) : (st === 'd') === !!r.remark.trim());

function updateProg() {
  const b = $('#fBlock').value, s = ALL.filter(r => !b || r.block.trim() === b), d = s.filter(r => r.remark.trim()).length, p = s.length ? Math.round(d * 100 / s.length) : 0;
  $('#progI').style.width = p + '%';
  const st = $('#fStatus'), n = list.length;
  $('#filtSum').textContent = `🔎 ${b || 'All blocks'} · ${st.options[st.selectedIndex].text} · ${n} school${n === 1 ? '' : 's'}`;
  $('#progT').textContent = `${d} of ${s.length} remarks done (${p}%)` + (b ? ` in ${b}` : '');
}

function renderStats() {
  const m = ALL.map(mism), done = ALL.filter(r => r.remark.trim()).length;
  $('#stats').innerHTML = [
    ['Total schools', ALL.length],
    ['Remarks done', done],
    ['Remarks pending', ALL.length - done],
    ['Teacher mismatch', m.filter(x => x.t).length],
    ['Student mismatch', m.filter(x => x.s).length]
  ].map(([l, v]) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`).join('');

  const bl = {};
  ALL.forEach((r, i) => {
    const k = r.block.trim() || '(no block)', o = bl[k] = bl[k] || { n: 0, d: 0, t: 0, s: 0 };
    o.n++;
    if (r.remark.trim()) o.d++;
    if (m[i].t) o.t++;
    if (m[i].s) o.s++;
  });
  $('#blkBody').innerHTML = Object.keys(bl).sort().map(k => `<tr><td>${esc(k)}</td><td>${bl[k].n}</td><td>${bl[k].d}</td><td>${bl[k].n - bl[k].d}</td><td>${bl[k].t}</td><td>${bl[k].s}</td></tr>`).join('');
}

const cnt = () => { $('#cnt').textContent = $('#remark').value.length + ' / 2000'; };
$('#remark').oninput = cnt;
$('#remark').onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); $('#submit').click(); } };

addEventListener('online', () => $('#offline').hidden = true);
addEventListener('offline', () => $('#offline').hidden = false);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && token && Date.now() - lastLoad > 3e5 && !dirty()) refresh(true);
});

initWaComposer();
if (token) start(); else view('vLogin');
