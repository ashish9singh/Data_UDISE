const $ = s => document.querySelector(s),
      esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Default Hindi WhatsApp Template & Placeholders */
const DEFAULT_WA_TPL = `आदरणीय प्रधानाध्यापक श्री/श्रीमती {hm}, {school} (UDISE: {udise}), जिला अभिलेख के अनुसार आपके विद्यालय में शिक्षकों की संख्या में अंतर पाया गया है — UDISE पर {tU} तथा eShikshakosh पर {tE} शिक्षक दर्ज हैं। कृपया छात्रों की संख्या के अंतर की भी जाँच करें — UDISE पर सत्र 2026-27 में {s2627} तथा सत्र 2025-26 में {s2526} छात्र दर्ज हैं। कृपया शीघ्र सुधार/सत्यापन करें। ~ जिला शिक्षा कार्यालय, पटना`;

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
  if (role === 'admin') loadFlashAdmin(); else showFlash();
  await refresh(hadCache);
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
  const d = Math.abs(x - y);
  el.className = 'stat ' + (d ? 'bad' : 'good');
  el.querySelector('b').textContent = d;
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
      renderAdmin();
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
$('#addBtn').onclick = () => { setATab('m', true); setTimeout(() => $('#addFields input')?.focus(), 50); };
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
const stamp = () => new Date().toISOString().slice(0, 10);
const SAMPLE_UDISE = '09999999999';
const CSV_KEYS = ['udise', 'school', 'block', 'hm', 'phone', 'tU', 'tE', 's2627', 's2526', 'remark'];

$('#tplBtn').onclick = () => dl('schools_template.csv', toCSV([CSV_HEAD, [SAMPLE_UDISE, 'Sample Primary School', 'Sample Block', 'Ram Kumar', '9876543210', '5', '4', '120', '115', '']]));
$('#exportBtn').onclick = () => dl('schools_export_' + stamp() + '.csv', toCSV([[...CSV_HEAD, 'REMARK_AT'], ...ALL.map(r => [...CSV_KEYS, 'remarkAt'].map(k => r[k]))]));

/* Excel (SheetJS is bundled in /vendor and loaded only when needed) */
let xlsxP;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return xlsxP = xlsxP || new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'vendor/xlsx.full.min.js';
    sc.onload = () => res(window.XLSX);
    sc.onerror = () => { xlsxP = null; rej(new Error('Excel engine could not load. Check internet once, then retry.')); };
    document.head.appendChild(sc);
  });
}
const cell = (k, v) => ['udise', 'phone'].includes(k) ? String(v ?? '') : (/^\d+$/.test(String(v ?? '').trim()) && String(v).length < 10 ? Number(v) : String(v ?? ''));
const addSheet = (X, wb, name, aoa, widths) => {
  const ws = X.utils.aoa_to_sheet(aoa);
  ws['!cols'] = widths.map(w => ({ wch: w }));
  X.utils.book_append_sheet(wb, ws, name);
};
const saveXlsx = (X, wb, name) => X.writeFile(wb, name);
const xlsxRun = async fn => {
  try { const X = await loadXLSX(); fn(X); } catch (e) { toast(e.message); }
};
const schoolRows = rows => rows.map(r => [r.block, r.udise, r.school, r.hm, r.phone, num(r.tU) ?? '', num(r.tE) ?? '', num(r.s2526) ?? '', num(r.s2627) ?? '', r.remark.trim() ? 'Done' : 'Pending', r.remark, r.remarkAt || '']);
const SCHOOL_HEAD = ['Block', 'UDISE', 'School', 'HM', 'Phone', 'Teachers UDISE', 'Teachers eShiksha', 'Students 25-26', 'Students 26-27', 'Status', 'Remark', 'Remark at'];
const SCHOOL_W = [16, 14, 34, 20, 14, 12, 12, 12, 12, 10, 40, 18];

$('#tplXlsx').onclick = () => xlsxRun(X => {
  const wb = X.utils.book_new(), ws = X.utils.aoa_to_sheet([
    CSV_HEAD,
    [SAMPLE_UDISE, 'Sample Primary School', 'Sample Block', 'Ram Kumar', '9876543210', 5, 4, 120, 115, '']
  ]);
  ws['!cols'] = [14, 30, 16, 20, 14, 18, 24, 18, 18, 30].map(w => ({ wch: w }));
  X.utils.book_append_sheet(wb, ws, 'Schools');
  addSheet(X, wb, 'Instructions', [
    ['How to use this template'],
    ['1. Fill one school per row in the "Schools" sheet. Keep the header row unchanged.'],
    ['2. UDISE_CODE and PHONE: type as text (do not remove leading zeros). Phone = 10 digits.'],
    ['3. Teacher / student counts must be numbers only.'],
    ['4. Delete or overwrite the sample row (UDISE ' + SAMPLE_UDISE + ') – it is skipped automatically if left.'],
    ['5. Existing schools are matched by UDISE (or school name) and updated; new schools are added.'],
    ['6. Empty cells are ignored. Teacher remarks are never overwritten by empty REMARK cells.'],
    ['7. In the Admin page choose this file under "Upload Excel / CSV to sync" and press Sync.']
  ], [100]);
  saveXlsx(X, wb, 'schools_template.xlsx');
});

$('#exportXlsx').onclick = () => xlsxRun(X => {
  const wb = X.utils.book_new();
  addSheet(X, wb, 'Schools', [CSV_HEAD, ...ALL.map(r => CSV_KEYS.map(k => cell(k, r[k])))], [14, 34, 16, 20, 14, 18, 24, 18, 18, 40]);
  saveXlsx(X, wb, 'schools_export_' + stamp() + '.xlsx');
});

const dashAoa = () => {
  const st = blockStats().sort(DSORT.az), T = st.reduce((a, o) => ({ n: a.n + o.n, d: a.d + o.d, t: a.t + o.t, s: a.s + o.s }), { n: 0, d: 0, t: 0, s: 0 });
  return [
    ['Block', 'Schools', 'Done', 'Pending', '% Done', 'Teacher mismatch', 'Student mismatch'],
    ...st.map(o => [o.block, o.n, o.d, o.p, o.pct + '%', o.t, o.s]),
    ['TOTAL', T.n, T.d, T.n - T.d, pctOf(T.d, T.n) + '%', T.t, T.s]
  ];
};
$('#dashCsv').onclick = $('#numCsv').onclick = () => dl('block_dashboard_' + stamp() + '.csv', toCSV(dashAoa()));
$('#dashXlsx').onclick = $('#numXlsx').onclick = () => xlsxRun(X => {
  const wb = X.utils.book_new(), byBlock = (a, b) => a.block.localeCompare(b.block, undefined, { numeric: true });
  addSheet(X, wb, 'Block Dashboard', dashAoa(), [20, 10, 10, 10, 10, 18, 18]);
  addSheet(X, wb, 'Pending Schools', [SCHOOL_HEAD, ...schoolRows(ALL.filter(r => !r.remark.trim()).sort(byBlock))], SCHOOL_W);
  addSheet(X, wb, 'All Schools', [SCHOOL_HEAD, ...schoolRows([...ALL].sort(byBlock))], SCHOOL_W);
  saveXlsx(X, wb, 'block_dashboard_' + stamp() + '.xlsx');
});
function exportBlockXlsx(b) {
  const key = b === '(no block)' ? '' : b, rows = ALL.filter(r => r.block.trim() === key);
  xlsxRun(X => {
    const wb = X.utils.book_new();
    addSheet(X, wb, 'Pending', [SCHOOL_HEAD, ...schoolRows(rows.filter(r => !r.remark.trim()))], SCHOOL_W);
    addSheet(X, wb, 'Done', [SCHOOL_HEAD, ...schoolRows(rows.filter(r => r.remark.trim()))], SCHOOL_W);
    saveXlsx(X, wb, 'block_' + (b.replace(/[^\w\u0900-\u097F-]+/g, '_') || 'all') + '_' + stamp() + '.xlsx');
  });
}

$('#csv').onchange = async e => {
  const f = e.target.files[0];
  csvData = null;
  $('#syncBtn').disabled = true;
  if (!f) return;
  let rows;
  try {
    if (/\.xlsx?$/i.test(f.name)) {
      const X = await loadXLSX(), wb = X.read(await f.arrayBuffer(), { type: 'array' }),
            ws = wb.Sheets[wb.SheetNames.includes('Schools') ? 'Schools' : wb.SheetNames[0]];
      rows = X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }).map(r => r.map(v => String(v ?? '').trim())).filter(r => r.some(Boolean));
    } else rows = parseCSV(await f.text());
  } catch (x) { $('#csvInfo').textContent = 'Could not read file: ' + x.message; return; }
  if (rows.length < 2) { $('#csvInfo').textContent = 'File has no data rows.'; return; }
  const body = rows.slice(1).filter(r => String(r[0]).trim() !== SAMPLE_UDISE), skip = rows.length - 1 - body.length;
  if (!body.length) { $('#csvInfo').textContent = 'Only the sample row was found – add your schools first.'; return; }
  csvData = { headers: rows[0], rows: body };
  $('#csvInfo').textContent = `${body.length} rows found${skip ? ' (sample row skipped)' : ''}. Columns: ${csvData.headers.join(', ')}`;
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

const pctOf = (d, n) => n ? Math.round(d * 100 / n) : 0;

function blockStats() {
  const bl = {};
  ALL.forEach(r => {
    const k = r.block.trim() || '(no block)', o = bl[k] = bl[k] || { block: k, n: 0, d: 0, t: 0, s: 0 }, m = mism(r);
    o.n++;
    if (r.remark.trim()) o.d++;
    if (m.t) o.t++;
    if (m.s) o.s++;
  });
  return Object.values(bl).map(o => ({ ...o, p: o.n - o.d, pct: pctOf(o.d, o.n) }));
}

const DSORT = {
  pend: (a, b) => b.p - a.p || a.block.localeCompare(b.block),
  pct: (a, b) => a.pct - b.pct || b.p - a.p,
  pcth: (a, b) => b.pct - a.pct || a.block.localeCompare(b.block),
  az: (a, b) => a.block.localeCompare(b.block, undefined, { numeric: true }),
  mis: (a, b) => (b.t + b.s) - (a.t + a.s) || a.block.localeCompare(b.block)
};
const COL = p => p >= 75 ? 'g' : p >= 40 ? 'a' : 'r';
const NOTHING = '<p class="muted">Nothing to show.</p>';

function drawDonut(id, lg, parts, big, small) {
  const tot = parts.reduce((a, p) => a + p[0], 0);
  let acc = 0;
  const stops = tot ? parts.map(([n, c]) => { const f = acc, t = acc += n * 100 / tot; return `${c} ${f}% ${t}%`; }).join(',') : 'var(--soft) 0 100%';
  $(id).style.background = `conic-gradient(${stops})`;
  $(id).querySelector('b').textContent = big;
  $(id).querySelector('small').textContent = small;
  $(lg).innerHTML = parts.map(([n, c, l]) => `<li><i style="background:${c}"></i>${l}<b>${n}</b><em>${pctOf(n, tot)}%</em></li>`).join('');
}
const hrow = (block, label, bars, val, cls = '') => `<div class="hb"${block != null ? ` data-bp="${esc(block)}" role="button" tabindex="0"` : ''} title="${esc(label)}"><span class="hl">${esc(label)}</span><div class="ht ${cls}">${bars}</div><span class="hv">${val}</span></div>`;

function renderStats() {
  const m = ALL.map(mism), N = ALL.length, done = ALL.filter(r => r.remark.trim()).length,
        tm = m.filter(x => x.t).length, sm = m.filter(x => x.s).length, am = m.filter(x => x.t || x.s).length;
  $('#stats').innerHTML = [['Total schools', N], ['Remarks done', done], ['Remarks pending', N - done], ['Teacher mismatch', tm], ['Student mismatch', sm]]
    .map(([l, v]) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`).join('');
  const pc = pctOf(done, N);
  $('#allProg').style.width = pc + '%';
  $('#allProgT').textContent = `Overall: ${done} of ${N} schools done (${pc}%)`;

  drawDonut('#dn1', '#lg1', [[done, '#16a34a', 'Remark done'], [N - done, '#f59e0b', 'Pending']], pc + '%', 'done');
  const oT = m.filter(x => x.t && !x.s).length, oS = m.filter(x => x.s && !x.t).length, bo = m.filter(x => x.t && x.s).length;
  drawDonut('#dn2', '#lg2', [[oT, '#ef4444', 'Teacher only'], [oS, '#8b5cf6', 'Student only'], [bo, '#f97316', 'Both'], [N - am, '#16a34a', 'Fully matching']], am, 'with mismatch');

  const st = blockStats().sort(DSORT[$('#dSort').value] || DSORT.pend),
        maxN = Math.max(1, ...st.map(o => o.n)), maxM = Math.max(1, ...st.map(o => Math.max(o.t, o.s)));

  $('#chStack').innerHTML = st.map(o => hrow(o.block, o.block, `<i class="seg g" style="width:${o.d / maxN * 100}%"></i><i class="seg a" style="width:${o.p / maxN * 100}%"></i>`, `${o.d}/${o.n}`)).join('') || NOTHING;
  $('#chPct').innerHTML = st.map(o => hrow(o.block, o.block, `<i class="seg ${COL(o.pct)}" style="width:${o.pct}%"></i>`, o.pct + '%')).join('') || NOTHING;
  $('#chMis').innerHTML = st.map(o => hrow(o.block, o.block, `<i class="seg r" style="width:${o.t / maxM * 100}%"></i><i class="seg v" style="width:${o.s / maxM * 100}%"></i>`, `${o.t} · ${o.s}`, 'two')).join('') || NOTHING;

  const top = (a, b) => {
    const rows = ALL.map(r => ({ r, d: Math.abs((num(r[a]) || 0) - (num(r[b]) || 0)), x: num(r[a]), y: num(r[b]) })).filter(o => o.d > 0 && o.x != null && o.y != null).sort((p, q) => q.d - p.d).slice(0, 10), mx = rows[0]?.d || 1;
    return rows.map(o => hrow(null, o.r.school, `<i class="seg r" style="width:${o.d / mx * 100}%"></i>`, `${o.x} vs ${o.y}`)).join('') || '<p class="muted">No differences found 🎉</p>';
  };
  $('#chTopT').innerHTML = top('tU', 'tE');
  $('#chTopS').innerHTML = top('s2526', 's2627');

  const bands = [['0–24%', 0, 24], ['25–49%', 25, 49], ['50–74%', 50, 74], ['75–99%', 75, 99], ['100%', 100, 100]].map(([l, lo, hi]) => [l, st.filter(o => o.pct >= lo && o.pct <= hi).length]), mb = Math.max(1, ...bands.map(b => b[1]));
  $('#chBand').innerHTML = bands.map(([l, n], i) => `<div class="vc"><div class="vbar ${['r', 'r', 'a', 'g', 'g'][i]}" style="height:${Math.max(n / mb * 100, n ? 6 : 0)}%"><b>${n}</b></div><small>${l}</small></div>`).join('');

  $('#blkCards').innerHTML = st.map(o => `<div class="bc">
    <div class="row between" style="margin:0"><b>${esc(o.block)}</b><span class="badge ${o.pct === 100 ? 'ok' : ''}">${o.pct}%</span></div>
    <div class="progbar"><i style="width:${o.pct}%"></i></div>
    <p class="bnums"><span>✓ ${o.d} done</span><span>⏳ ${o.p} pending</span><span>${o.n} total</span></p>
    <p class="bnums ${o.t || o.s ? 'bad' : ''}"><span>Teacher mismatch: ${o.t}</span><span>Student mismatch: ${o.s}</span></p>
    <div class="row" style="margin:6px 0 0"><button data-bp="${esc(o.block)}">View pending</button><button data-bx="${esc(o.block)}">⬇ Excel</button></div>
  </div>`).join('') || NOTHING;

  /* numeric table */
  const cols = [['block', 'Block'], ['n', 'Schools'], ['d', 'Done'], ['p', 'Pending'], ['pct', '% Done'], ['t', 'Teacher mismatch'], ['s', 'Student mismatch']];
  $('#blkHead').innerHTML = '<tr>' + cols.map(([k, l]) => `<th data-k="${k}" style="cursor:pointer">${l}${tS.k === k ? (tS.d > 0 ? ' ▲' : ' ▼') : ' ↕'}</th>`).join('') + '</tr>';
  const ts = [...st].sort((a, b) => tS.d * (tS.k === 'block' ? a.block.localeCompare(b.block, undefined, { numeric: true }) : a[tS.k] - b[tS.k]));
  const T = st.reduce((a, o) => ({ n: a.n + o.n, d: a.d + o.d, t: a.t + o.t, s: a.s + o.s }), { n: 0, d: 0, t: 0, s: 0 });
  $('#blkBody').innerHTML = ts.map(o => `<tr><td>${esc(o.block)}</td><td>${o.n}</td><td>${o.d}</td><td>${o.p}</td><td>${o.pct}% <span class="mbar"><i style="width:${o.pct}%"></i></span></td><td class="${o.t ? 'bad' : ''}">${o.t}</td><td class="${o.s ? 'bad' : ''}">${o.s}</td></tr>`).join('')
    + `<tr class="tot"><td>TOTAL</td><td>${T.n}</td><td>${T.d}</td><td>${T.n - T.d}</td><td>${pctOf(T.d, T.n)}%</td><td>${T.t}</td><td>${T.s}</td></tr>`;
}
let tS = { k: 'block', d: 1 };
$('#blkHead').onclick = e => {
  const k = e.target.closest('th')?.dataset.k;
  if (!k) return;
  tS = tS.k === k ? { k, d: -tS.d } : { k, d: k === 'block' ? 1 : -1 };
  renderStats();
};
$('#dSort').onchange = renderStats;

/* Admin tabs */
const ATABS = ['g', 'n', 'u', 'm'];
function setATab(t, scroll) {
  if (!ATABS.includes(t)) t = 'g';
  document.querySelectorAll('#aTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  ATABS.forEach(x => $('#t' + x.toUpperCase()).hidden = x !== t);
  try { sessionStorage.aTab = t; } catch (_) {}
  if (scroll) scrollTo(0, 0);
}
$('#aTabs').onclick = e => { const t = e.target.closest('button')?.dataset.t; if (t) setATab(t, true); };

function viewPending(b) {
  $('#aBlock').value = b === '(no block)' ? '' : b;
  $('#aStatus').value = 'p';
  $('#aSearch').value = '';
  setATab('n');
  renderAdmin();
  $('#aSearch').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
$('#tG').onclick = e => {
  const bp = e.target.closest('[data-bp]'), bx = e.target.closest('[data-bx]');
  if (bp) viewPending(bp.dataset.bp);
  else if (bx) exportBlockXlsx(bx.dataset.bx);
};
$('#tG').onkeydown = e => { if (e.key === 'Enter' && e.target.dataset.bp != null) viewPending(e.target.dataset.bp); };
$('#dashPrint').onclick = () => print();

/* Add individual school (inline form) */
$('#addFields').innerHTML = FIELDS.filter(f => f[0] !== 'remark').map(([k, l, w]) => `<label class="${w || ''}">${l}<input name="${k}"${k === 'school' ? ' required' : ''}${k === 'phone' ? ' inputmode="tel"' : ''}${['tU', 'tE', 's2526', 's2627'].includes(k) ? ' inputmode="numeric"' : ''}></label>`).join('');
$('#addForm').onsubmit = async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  $('#addSave').disabled = true;
  $('#addErr').textContent = '';
  try {
    await api('school', { op: 'add', data });
    toast('School added ✓');
    e.target.reset();
    refresh(false);
  } catch (x) { $('#addErr').textContent = x.message; }
  $('#addSave').disabled = false;
};

const cnt = () => { $('#cnt').textContent = $('#remark').value.length + ' / 2000'; };
$('#remark').oninput = cnt;
$('#remark').onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); $('#submit').click(); } };

addEventListener('online', () => $('#offline').hidden = true);
addEventListener('offline', () => $('#offline').hidden = false);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && token && Date.now() - lastLoad > 3e5 && !dirty()) refresh(true);
});

/* Flash message: admin sets it, teachers see it in a dialog on every login */
const FLASH_KEY = 'sp_flash_v1';
function openFlash(f) {
  $('#flTitleShow').textContent = f.title || 'Notice';
  $('#flBody').textContent = f.text;
  const d = $('#flashDlg');
  if (!d.open) d.showModal();
}
async function showFlash() {
  if (sessionStorage.flashShown) return;
  let f = null;
  try { f = (await api('flashGet', {}, true)).flash; try { localStorage.setItem(FLASH_KEY, JSON.stringify(f || {})); } catch (_) {} }
  catch (_) { try { f = JSON.parse(localStorage.getItem(FLASH_KEY) || 'null'); } catch (__) {} }
  if (f && f.enabled && String(f.text || '').trim()) { sessionStorage.flashShown = 1; openFlash(f); }
}
$('#flClose').onclick = $('#flX').onclick = () => $('#flashDlg').close();

async function loadFlashAdmin() {
  try {
    const f = (await api('flashGet', {}, true)).flash || {};
    $('#flOn').checked = !!f.enabled;
    $('#flTitle').value = f.title || '';
    $('#flText').value = f.text || '';
    $('#flInfo').textContent = f.updatedAt ? 'Last updated: ' + f.updatedAt : '';
  } catch (_) {}
}
async function saveFlash(enabled) {
  const text = $('#flText').value.trim();
  if (enabled && !text) { toast('Write a message first'); return; }
  try {
    const f = (await api('flashSet', { enabled, title: $('#flTitle').value.trim(), text })).flash || {};
    $('#flOn').checked = !!f.enabled;
    $('#flInfo').textContent = f.updatedAt ? 'Last updated: ' + f.updatedAt : '';
    toast(enabled ? 'Flash message published ✓' : 'Flash message turned off');
  } catch (e) {
    toast(/unknown|invalid action/i.test(e.message) ? 'Backend needs the flash-message update (see flash_backend.gs)' : e.message);
  }
}
$('#flSave').onclick = () => { $('#flOn').checked = true; saveFlash(true); };
$('#flOff').onclick = () => { $('#flOn').checked = false; saveFlash(false); };
$('#flPrev').onclick = () => { const t = $('#flText').value.trim(); if (t) openFlash({ title: $('#flTitle').value.trim(), text: t }); else toast('Write a message first'); };

/* Re-layout admin list when screen size/orientation crosses the mobile breakpoint */
let wasMobile = innerWidth <= 760;
addEventListener('resize', () => {
  const m = innerWidth <= 760;
  if (m !== wasMobile) { wasMobile = m; if (role === 'admin' && ALL.length) paintAdminRows(); }
});

setATab(sessionStorage.aTab);
initWaComposer();
if (token) start(); else view('vLogin');
