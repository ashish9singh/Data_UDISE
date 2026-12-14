const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* WhatsApp message – edit here if you want to change the wording */
const WA_MSG=s=>`Dear Mr/Ms ${s.hm}, HM ${s.school}, you are kindly requested to check the teachers difference as ${s.tU} are on UDISE and ${s.tE} are on eShikshakosh as per district record. Pls check the students difference also as ${s.s2627} are in 2026-27 session and ${s.s2526} are in 2025-26 session on your school UDISE.`;
const FIELDS=[['udise','UDISE Code'],['school','School Name','w'],['block','Block'],['hm','HM Name'],['phone','Phone (HM/School)'],['tU','Total Teachers – UDISE'],['tE','Total Teachers – eShikshakosh'],['s2526','Students 2025-26'],['s2627','Students 2026-27'],['remark','Teacher Remark','w']];
const CSV_HEAD=['UDISE_CODE','SCHOOL_NAME','BLOCK','HM_NAME','PHONE','TOT_TEACHER_UDISE','TOT_TEACHER_ESHIKSHAKOSH','TOT_STUDENTS_26_27','TOT_STUDENTS_25_26','REMARK'];
let token=sessionStorage.tok,role=sessionStorage.role,loginRole='teacher',ALL=[],list=[],idx=0,csvData=null,editing=null,nextRow=null;
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)};
async function call(action,body){if(!window.API_URL||window.API_URL.includes('PASTE'))throw new Error('API_URL is not set in config.js');
 const r=await fetch(window.API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,action,token})});
 const j=await r.json().catch(()=>({error:'Cannot reach server. Check API_URL / deployment.'}));
 if(j.error){if(token&&/login again/i.test(j.error))logout();throw new Error(j.error)}return j}
const api=(p,body)=>call(p,body||{});
const view=v=>{['vLogin','vTeacher','vAdmin'].forEach(x=>$('#'+x).hidden=x!==v);$('#top').hidden=v==='vLogin';$('#navT').classList.toggle('on',v==='vTeacher');$('#navA').classList.toggle('on',v==='vAdmin')};
/* login */
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{loginRole=b.dataset.r;document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b))});
async function login(){$('#loginErr').textContent='';$('#loginBtn').disabled=true;
 try{const j=await call('login',{role:loginRole,password:$('#pw').value});
  token=sessionStorage.tok=j.token;role=sessionStorage.role=j.role;$('#pw').value='';start()}catch(e){$('#loginErr').textContent=e.message}$('#loginBtn').disabled=false}
$('#loginBtn').onclick=login;$('#pw').onkeydown=e=>e.key==='Enter'&&login();
function logout(){sessionStorage.clear();token=role=null;view('vLogin')}$('#logout').onclick=logout;
async function start(){$('#who').textContent=role==='admin'?'Admin':'Teacher';$('#navA').hidden=$('#navT').hidden=role!=='admin';view('vTeacher');await refresh()}
async function refresh(){try{ALL=(await api('schools')).rows;fillBlocks();applyFilter();renderAdmin()}catch(e){toast(e.message)}}
$('#refresh').onclick=refresh;$('#navT').onclick=()=>view('vTeacher');$('#navA').onclick=()=>view('vAdmin');
const blocks=()=>[...new Set(ALL.map(r=>r.block.trim()).filter(Boolean))].sort();
function fillBlocks(){for(const id of['#fBlock','#aBlock']){const v=$(id).value;$(id).innerHTML='<option value="">All blocks</option>'+blocks().map(b=>`<option>${esc(b)}</option>`).join('');$(id).value=v}}
/* teacher */
const num=v=>{const n=parseInt(String(v).replace(/[^\d-]/g,''),10);return isNaN(n)?null:n};
function applyFilter(keep){const cur=keep??list[idx]?.row,b=$('#fBlock').value,st=$('#fStatus').value;
 list=ALL.filter(r=>(!b||r.block.trim()===b)&&(!st||(st==='d')===!!r.remark.trim()));
 const i=list.findIndex(r=>r.row===cur);idx=i>=0?i:Math.min(idx,Math.max(list.length-1,0));if(i<0&&keep==null)idx=0;
 $('#fJump').innerHTML=list.map((r,i)=>`<option value="${i}">${r.remark.trim()?'✓ ':''}${esc(r.school)}</option>`).join('');renderSchool()}
function phoneFull(p){let d=String(p).replace(/\D/g,'');if(d.length===11&&d[0]==='0')d=d.slice(1);if(d.length===10)d='91'+d;return d.length>=11?d:''}
function diffBox(id,a,b){const el=$(id),x=num(a),y=num(b);if(x==null||y==null){el.className='stat';el.querySelector('b').textContent='—';return}const d=x-y;el.className='stat '+(d?'bad':'good');el.querySelector('b').textContent=d>0?'+'+d:d}
function renderSchool(){const has=list.length>0;$('#empty').hidden=has;$('#school').hidden=!has;if(!has)return;const s=list[idx];
 $('#counter').textContent=`School ${idx+1} of ${list.length}`;$('#fJump').value=idx;$('#doneBadge').hidden=!s.remark.trim();
 $('#sName').textContent=s.school;$('#sMeta').textContent=[s.udise&&'UDISE: '+s.udise,s.block&&'Block: '+s.block,s.hm&&'HM: '+s.hm,s.phone&&'📱 '+s.phone].filter(Boolean).join('  •  ');
 for(const k of['tU','tE','s2526','s2627'])$('#'+k).textContent=s[k]||'—';diffBox('#tD',s.tU,s.tE);diffBox('#sD',s.s2526,s.s2627);
 const ph=phoneFull(s.phone),c=$('#callBtn'),w=$('#waBtn');c.classList.toggle('off',!ph);w.classList.toggle('off',!ph);
 c.href=ph?'tel:+'+ph:'#';w.href=ph?`https://wa.me/${ph}?text=${encodeURIComponent(WA_MSG(s))}`:'#';
 $('#remark').value=s.remark;$('#remark').dataset.orig=s.remark;$('#tErr').textContent='';$('#prev').disabled=idx===0;$('#next').disabled=idx>=list.length-1}
const dirty=()=>!$('#school').hidden&&$('#remark').value!==$('#remark').dataset.orig;
function go(i){if(i<0||i>=list.length)return;if(dirty()&&!confirm('You have an unsaved remark. Leave without submitting?'))return renderSchool();idx=i;renderSchool();scrollTo(0,0)}
$('#prev').onclick=()=>go(idx-1);$('#next').onclick=()=>go(idx+1);$('#fJump').onchange=e=>go(+e.target.value);
$('#fBlock').onchange=$('#fStatus').onchange=()=>{if(dirty()&&!confirm('Unsaved remark will be lost. Continue?')){return}idx=0;applyFilter(-1)};
$('#submit').onclick=async()=>{const s=list[idx],t=$('#remark').value.trim();if(!t){$('#tErr').textContent='Please write a remark before submitting.';return}
 $('#submit').disabled=true;$('#tErr').textContent='';
 try{await api('remark',{row:s.row,school:s.school,remark:t});s.remark=t;nextRow=list[idx+1]?.row??null;applyFilter(s.row);
  $('#okNext').textContent=nextRow?'Next school →':'Close';$('#okStay').hidden=!nextRow;$('#okDlg').showModal()}catch(e){$('#tErr').textContent=e.message}$('#submit').disabled=false};
$('#okStay').onclick=()=>$('#okDlg').close();
$('#okNext').onclick=()=>{$('#okDlg').close();if(nextRow){let i=list.findIndex(r=>r.row===nextRow);if(i<0)i=Math.min(idx,list.length-1);idx=i;renderSchool();scrollTo(0,0)}else toast('You have reached the last school')};
/* admin table */
function renderAdmin(){const q=$('#aSearch').value.toLowerCase(),b=$('#aBlock').value;
 const f=ALL.filter(r=>(!b||r.block.trim()===b)&&(!q||[r.school,r.udise,r.hm,r.phone].join(' ').toLowerCase().includes(q)));
 $('#aBody').innerHTML=f.slice(0,300).map(r=>`<tr><td>${esc(r.udise)}</td><td>${esc(r.school)}</td><td>${esc(r.block)}</td><td>${esc(r.hm)}</td><td>${esc(r.phone)}</td><td>${esc(r.tU)} / ${esc(r.tE)}</td><td>${esc(r.s2526)} / ${esc(r.s2627)}</td><td>${esc(r.remark)}<br><small class="muted">${esc(r.remarkAt)}</small></td><td><button data-e="${r.row}">Edit</button> <button data-d="${r.row}">Delete</button></td></tr>`).join('');
 $('#aCount').textContent=`Showing ${Math.min(f.length,300)} of ${f.length} (total ${ALL.length})`}
$('#aSearch').oninput=$('#aBlock').onchange=renderAdmin;
$('#aBody').onclick=async e=>{const t=e.target,er=t.dataset.e,dr=t.dataset.d;if(er)openForm(ALL.find(r=>r.row==er));
 if(dr){const s=ALL.find(r=>r.row==dr);if(!confirm(`Delete "${s.school}" permanently from the sheet?`))return;try{await api('school',{op:'delete',row:s.row,school:s.school});toast('Deleted');refresh()}catch(x){toast(x.message)}}};
function openForm(s){editing=s;$('#dTitle').textContent=s?'Edit school':'Add school';$('#dErr').textContent='';
 $('#fields').innerHTML=FIELDS.map(([k,l,w])=>`<label class="${w||''}">${l}${k==='remark'?`<textarea name="${k}" rows="2">${esc(s?.[k])}</textarea>`:`<input name="${k}" value="${esc(s?.[k])}">`}</label>`).join('');$('#dlg').showModal()}
$('#addBtn').onclick=()=>openForm(null);$('#dCancel').onclick=()=>$('#dlg').close();
$('#form').onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData($('#form')));$('#dSave').disabled=true;
 try{await api('school',editing?{op:'update',row:editing.row,data}:{op:'add',data});$('#dlg').close();toast('Saved');refresh()}catch(x){$('#dErr').textContent=x.message}$('#dSave').disabled=false};
/* csv */
function parseCSV(t){t=t.replace(/^\uFEFF/,'');const rows=[];let r=[],c='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];
 if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}else if(ch==='"')q=true;else if(ch===','){r.push(c);c=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(c);c='';rows.push(r);r=[]}else c+=ch}
 if(c||r.length){r.push(c);rows.push(r)}return rows.filter(x=>x.some(v=>v.trim()))}
const toCSV=a=>a.map(r=>r.map(v=>/[",\n\r]/.test(v=String(v??''))?'"'+v.replace(/"/g,'""')+'"':v).join(',')).join('\r\n');
const dl=(name,txt)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+txt],{type:'text/csv'}));a.download=name;a.click()};
$('#tplBtn').onclick=()=>dl('schools_template.csv',toCSV([CSV_HEAD,['09999999999','Sample Primary School','Sample Block','Ram Kumar','9876543210','5','4','120','115','']]));
$('#exportBtn').onclick=()=>dl('schools_export.csv',toCSV([[...CSV_HEAD,'REMARK_AT'],...ALL.map(r=>['udise','school','block','hm','phone','tU','tE','s2627','s2526','remark','remarkAt'].map(k=>r[k]))]));
$('#csv').onchange=async e=>{const f=e.target.files[0];csvData=null;$('#syncBtn').disabled=true;if(!f)return;const rows=parseCSV(await f.text());
 if(rows.length<2){$('#csvInfo').textContent='CSV has no data rows.';return}csvData={headers:rows[0],rows:rows.slice(1)};
 $('#csvInfo').textContent=`${csvData.rows.length} rows found. Columns: ${csvData.headers.join(', ')}`;$('#syncBtn').disabled=false};
$('#syncBtn').onclick=async()=>{if(!csvData||!confirm(`Sync ${csvData.rows.length} rows to the Google Sheet?`))return;$('#syncBtn').disabled=true;$('#csvInfo').textContent='Syncing…';
 try{const r=await api('sync',csvData);$('#csvInfo').textContent=`Done – updated: ${r.updated}, added: ${r.added}, unchanged: ${r.unchanged}, skipped: ${r.skipped}`;$('#csv').value='';csvData=null;refresh()}catch(x){$('#csvInfo').textContent='Error: '+x.message;$('#syncBtn').disabled=false}};
if(token)start();else view('vLogin');
