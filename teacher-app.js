/* ============================================================
   EduTrack – Teacher Portal Logic
   Includes: Class-filtered CRUD + Excel/CSV Import & Export
   ============================================================ */
'use strict';

/* ---- Auth guard (runs immediately) ---- */
const SESSION = Auth.requireTeacher();
if (!SESSION) throw new Error('Not authenticated');

const CLASS_NUM = SESSION.classNum;   // This teacher's class

/* ============================================================
   SHARED DATA LAYER
   ============================================================ */
const DB = {
  students:   () => JSON.parse(localStorage.getItem('et_students')   || '[]'),
  attendance: () => JSON.parse(localStorage.getItem('et_attendance') || '{}'),
  marks:      () => JSON.parse(localStorage.getItem('et_marks')      || '{}'),
  settings:   () => JSON.parse(localStorage.getItem('et_settings')   || '{"schoolName":"Springfield High School","academicYear":"2025-2026"}'),
  save: (key, data) => localStorage.setItem('et_' + key, JSON.stringify(data)),
};

/* ---- Class-filtered helpers ---- */
const myStudents = () => DB.students().filter(s => s.classNum === CLASS_NUM);

/* ============================================================
   SHARED UTILITIES
   ============================================================ */
const AVATAR_COLORS = ['#6c5ce7','#00cec9','#fd79a8','#e17055','#00b894','#fdcb6e','#a29bfe','#74b9ff','#55efc4','#fab1a0','#81ecec','#ffeaa7'];
const SUBJECTS = ['Math', 'Science', 'English', 'History', 'Computer'];

function avatarColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}
function initials(name) { return name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase(); }
function formatDate(iso) { if (!iso) return '—'; const d = new Date(iso); return d.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }); }
function formatDateStr(str) { if (!str) return '—'; const [y,m,d] = str.split('-'); const M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return `${parseInt(d)} ${M[parseInt(m)-1]} ${y}`; }

function getGrade(pct) {
  if (pct === null || pct === undefined) return '—';
  if (pct >= 90) return 'A+'; if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+'; if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';  if (pct >= 40) return 'D';
  return 'F';
}
function gradeClass(pct) {
  if (pct === null) return '';
  if (pct >= 70) return 'grade-A'; if (pct >= 55) return 'grade-B';
  if (pct >= 40) return 'grade-C'; if (pct >= 33) return 'grade-D';
  return 'grade-F';
}

function sumMarks(examData) {
  if (!examData) return null;
  let total = 0, hasAny = false;
  SUBJECTS.forEach(sub => { if (examData[sub] !== undefined) { total += examData[sub]; hasAny = true; } });
  return hasAny ? total : null;
}

function getStudentAvgPct(id) {
  const sm = DB.marks()[id];
  if (!sm) return null;
  const totals = Object.values(sm).map(exam => { const t = sumMarks(exam); return t !== null ? (t / 500) * 100 : null; }).filter(v => v !== null);
  return totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : null;
}

function getStudentAttPct(id) {
  const att = DB.attendance();
  if (!att[CLASS_NUM]) return null;
  let total = 0, present = 0;
  Object.values(att[CLASS_NUM]).forEach(dateData => {
    if (dateData[id] !== undefined) { total++; if (dateData[id] === 'present' || dateData[id] === 'late') present++; }
  });
  return total ? (present / total) * 100 : null;
}

/* ============================================================
   TOAST
   ============================================================ */
function toast(msg, type = 'success', duration = 3500) {
  const icons = { success:'✅', error:'❌', info:'ℹ️', warning:'⚠️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type]}</span><span class="toast-msg">${msg}</span>`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => { el.style.animation = 'slideOutRight 0.3s ease forwards'; setTimeout(() => el.remove(), 300); }, duration);
}

/* ============================================================
   MODAL HELPERS
   ============================================================ */
function openModal(id)  { document.getElementById(id).classList.add('open'); document.body.style.overflow = 'hidden'; }
function closeModal(id) { document.getElementById(id).classList.remove('open'); document.body.style.overflow = ''; }
function closeModalOnOverlay(e, id) { if (e.target === document.getElementById(id)) closeModal(id); }

/* ============================================================
   NAVIGATION
   ============================================================ */
const PAGE_LABELS = { tdashboard:'Dashboard', tstudents:'Students', tattendance:'Attendance', tmarks:'Exam Marks', timport:'Import / Export', treports:'Report Cards' };

function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');
  const navEl = document.getElementById('nav-' + page);
  if (navEl) navEl.classList.add('active');
  document.getElementById('breadcrumb').textContent = PAGE_LABELS[page] || page;
  switch (page) {
    case 'tdashboard':  renderDashboard(); break;
    case 'tstudents':   renderStudentTable(); break;
    case 'tattendance': renderAttendanceTable(); renderAttendanceHistory(); break;
    case 'tmarks':      renderMarksTable(); break;
    case 'treports':    populateReportDropdown(); break;
  }
  return false;
}

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const mw = document.getElementById('main-wrapper');
  if (window.innerWidth <= 900) sb.classList.toggle('open');
  else { sb.classList.toggle('collapsed'); mw.classList.toggle('expanded'); }
}

/* ============================================================
   DASHBOARD
   ============================================================ */
function renderDashboard() {
  const students = myStudents();
  document.getElementById('t-stat-total').textContent = students.length;

  const attPcts = students.map(s => getStudentAttPct(s.id)).filter(v => v !== null);
  const avgAtt = attPcts.length ? (attPcts.reduce((a, b) => a + b, 0) / attPcts.length).toFixed(1) + '%' : '—';
  document.getElementById('t-stat-att').textContent = avgAtt;

  const markPcts = students.map(s => getStudentAvgPct(s.id)).filter(v => v !== null);
  const classAvg = markPcts.length ? (markPcts.reduce((a, b) => a + b, 0) / markPcts.length).toFixed(1) + '%' : '—';
  document.getElementById('t-stat-avg').textContent = classAvg;

  const sorted = [...students].filter(s => getStudentAvgPct(s.id) !== null).sort((a, b) => (getStudentAvgPct(b.id) || 0) - (getStudentAvgPct(a.id) || 0));
  document.getElementById('t-stat-topper').textContent = sorted.length ? sorted[0].name.split(' ')[0] : '—';

  /* Student list */
  const listEl = document.getElementById('t-recent-list');
  listEl.innerHTML = students.length ? students.map(s => `
    <div class="recent-item">
      <div class="student-avatar" style="background:${avatarColor(s.name)}">${initials(s.name)}</div>
      <div class="recent-info">
        <div class="recent-name">${s.name}</div>
        <div class="recent-meta">Roll: ${s.rollNo}</div>
      </div>
      <div class="grade-badge ${gradeClass(getStudentAvgPct(s.id))}">${getGrade(getStudentAvgPct(s.id))}</div>
    </div>
  `).join('') : '<div class="empty-state" style="padding:20px;"><p>No students yet.</p></div>';
}

/* ============================================================
   STUDENT MANAGEMENT
   ============================================================ */
function openStudentModal(id = null) {
  document.getElementById('student-form').reset();
  document.getElementById('student-id-hidden').value = '';
  if (id) {
    const s = DB.students().find(x => x.id === id);
    if (!s) return;
    document.getElementById('student-modal-title').textContent = 'Edit Student';
    document.getElementById('student-submit-btn').textContent  = 'Save Changes';
    document.getElementById('student-id-hidden').value = s.id;
    document.getElementById('s-name').value    = s.name;
    document.getElementById('s-roll').value    = s.rollNo;
    document.getElementById('s-gender').value  = s.gender;
    document.getElementById('s-dob').value     = s.dob || '';
    document.getElementById('s-blood').value   = s.blood || '';
    document.getElementById('s-parent').value  = s.parent;
    document.getElementById('s-contact').value = s.contact;
    document.getElementById('s-email').value   = s.email || '';
    document.getElementById('s-address').value = s.address || '';
  } else {
    document.getElementById('student-modal-title').textContent = 'Add New Student';
    document.getElementById('student-submit-btn').textContent  = 'Add Student';
  }
  openModal('student-modal');
}

function saveStudent(e) {
  e.preventDefault();
  const students = DB.students();
  const editId   = document.getElementById('student-id-hidden').value;
  const data = {
    id:       editId || 'S' + Date.now(),
    name:     document.getElementById('s-name').value.trim(),
    rollNo:   document.getElementById('s-roll').value.trim(),
    classNum: CLASS_NUM,
    gender:   document.getElementById('s-gender').value,
    dob:      document.getElementById('s-dob').value,
    blood:    document.getElementById('s-blood').value,
    address:  document.getElementById('s-address').value.trim(),
    parent:   document.getElementById('s-parent').value.trim(),
    contact:  document.getElementById('s-contact').value.trim(),
    email:    document.getElementById('s-email').value.trim(),
    addedOn:  editId ? (students.find(s => s.id === editId)?.addedOn || new Date().toISOString()) : new Date().toISOString(),
  };
  if (editId) { const i = students.findIndex(s => s.id === editId); if (i !== -1) students[i] = data; toast('Student updated!'); }
  else { students.push(data); toast('Student added!'); }
  DB.save('students', students);
  closeModal('student-modal');
  renderStudentTable();
}

function deleteStudent(id) {
  const s = DB.students().find(x => x.id === id);
  if (!s) return;
  document.getElementById('confirm-text').textContent = `Delete "${s.name}"? All marks and attendance will also be removed.`;
  document.getElementById('confirm-action-btn').onclick = () => {
    DB.save('students', DB.students().filter(x => x.id !== id));
    const m = DB.marks(); delete m[id]; DB.save('marks', m);
    closeModal('confirm-modal'); renderStudentTable(); toast('Student deleted.', 'warning');
  };
  openModal('confirm-modal');
}

function renderStudentTable() {
  const search = (document.getElementById('t-student-search')?.value || '').toLowerCase();
  const students = myStudents().filter(s => !search || s.name.toLowerCase().includes(search) || s.rollNo.toLowerCase().includes(search));
  const tbody = document.getElementById('t-students-tbody');
  const empty = document.getElementById('t-students-empty');
  if (!students.length) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  tbody.innerHTML = students.map(s => {
    const pct = getStudentAvgPct(s.id);
    const att = getStudentAttPct(s.id);
    return `<tr>
      <td><div style="display:flex;align-items:center;gap:10px;">
        <div class="student-avatar" style="background:${avatarColor(s.name)};width:34px;height:34px;font-size:0.75rem;">${initials(s.name)}</div>
        <div><div style="font-weight:600;color:var(--text-primary);">${s.name}</div><div style="font-size:0.72rem;color:var(--text-muted);">${formatDate(s.addedOn)}</div></div>
      </div></td>
      <td><code style="font-size:0.8rem;background:rgba(255,255,255,0.05);padding:2px 6px;border-radius:4px;">${s.rollNo}</code></td>
      <td>${s.gender}</td><td>${s.parent}</td><td>${s.contact}</td>
      <td>${pct !== null ? `<span style="font-weight:700;color:${pct>=75?'var(--green)':pct>=50?'var(--yellow)':'var(--red)'};">${pct.toFixed(1)}%</span>` : '<span style="color:var(--text-muted);">—</span>'}</td>
      <td>${att !== null ? `<span style="color:${att>=75?'var(--green)':att>=50?'var(--yellow)':'var(--red)'};">${att.toFixed(1)}%</span>` : '<span style="color:var(--text-muted);">—</span>'}</td>
      <td><div style="display:flex;gap:6px;">
        <button class="btn btn-icon" onclick="openStudentModal('${s.id}')">✏️</button>
        <button class="btn btn-icon" onclick="showPage('treports');setTimeout(()=>{document.getElementById('t-report-student').value='${s.id}';generateReportCard();},100)">📄</button>
        <button class="btn btn-icon" style="color:var(--red);" onclick="deleteStudent('${s.id}')">🗑️</button>
      </div></td>
    </tr>`;
  }).join('');
}

/* ============================================================
   ATTENDANCE
   ============================================================ */
function renderAttendanceTable() {
  const date  = document.getElementById('t-att-date').value;
  const tbody = document.getElementById('t-att-tbody');
  const empty = document.getElementById('t-att-empty');
  const table = document.getElementById('t-att-table');
  const students = myStudents();

  if (!students.length) { table.style.display = 'none'; empty.style.display = 'block'; return; }
  const att  = DB.attendance();
  const existing = att[CLASS_NUM]?.[date] || {};
  table.style.display = 'table'; empty.style.display = 'none';

  tbody.innerHTML = students.map(s => {
    const status = existing[s.id] || 'present';
    const mkRadio = (v, cls, lbl) => `<input type="radio" name="att-${s.id}" id="att-${s.id}-${v}" class="att-radio" value="${v}" ${status===v?'checked':''} onchange="updateAttSummary()"><label for="att-${s.id}-${v}" class="att-radio-label ${cls}">${lbl}</label>`;
    return `<tr>
      <td><div style="display:flex;align-items:center;gap:10px;">
        <div class="student-avatar" style="background:${avatarColor(s.name)};width:32px;height:32px;font-size:0.72rem;">${initials(s.name)}</div>
        <span style="font-weight:600;">${s.name}</span></div></td>
      <td><code style="font-size:0.8rem;">${s.rollNo}</code></td>
      <td><div class="att-radio-group">
        ${mkRadio('present','present-lbl','✅ Present')}
        ${mkRadio('absent', 'absent-lbl', '❌ Absent')}
        ${mkRadio('late',   'late-lbl',   '⏰ Late')}
      </div></td>
      <td><input type="text" class="filter-input" style="width:160px;padding:6px 10px;" id="remark-${s.id}" placeholder="Optional remark..." value="${existing['remark_'+s.id]||''}" /></td>
    </tr>`;
  }).join('');
  updateAttSummary();
}

function updateAttSummary() {
  let p=0, a=0, l=0;
  myStudents().forEach(s => {
    const radios = document.getElementsByName('att-'+s.id);
    radios.forEach(r => { if(r.checked){ if(r.value==='present')p++; else if(r.value==='absent')a++; else l++; }});
  });
  document.getElementById('t-att-present').textContent = 'Present: ' + p;
  document.getElementById('t-att-absent').textContent  = 'Absent: '  + a;
  document.getElementById('t-att-late').textContent    = 'Late: '    + l;
}

function saveAttendance() {
  const date = document.getElementById('t-att-date').value;
  if (!date) { toast('Please select a date.', 'warning'); return; }
  const students = myStudents();
  if (!students.length) { toast('No students in your class.', 'warning'); return; }

  const att = DB.attendance();
  if (!att[CLASS_NUM]) att[CLASS_NUM] = {};
  if (!att[CLASS_NUM][date]) att[CLASS_NUM][date] = {};

  students.forEach(s => {
    const radios = document.getElementsByName('att-'+s.id);
    radios.forEach(r => { if(r.checked) att[CLASS_NUM][date][s.id] = r.value; });
    const remark = document.getElementById('remark-'+s.id)?.value || '';
    if (remark) att[CLASS_NUM][date]['remark_'+s.id] = remark;
    else delete att[CLASS_NUM][date]['remark_'+s.id];
  });

  DB.save('attendance', att);
  renderAttendanceHistory();
  toast('Attendance saved for ' + formatDateStr(date) + '!');
}

function renderAttendanceHistory() {
  const att  = DB.attendance();
  const el   = document.getElementById('t-att-history');
  const data = att[CLASS_NUM] || {};
  const entries = Object.entries(data).sort(([a],[b]) => b.localeCompare(a));
  if (!entries.length) { el.innerHTML = '<div class="empty-state" style="padding:24px;"><p>No attendance records yet.</p></div>'; return; }

  el.innerHTML = entries.slice(0, 20).map(([date, d]) => {
    const students = myStudents();
    let p=0,a=0,l=0;
    students.forEach(s => { const v=d[s.id]; if(v==='present')p++; else if(v==='absent')a++; else if(v==='late')l++; });
    return `<div class="att-history-entry">
      <div><div class="att-history-date">${formatDateStr(date)}</div></div>
      <div class="att-history-stats">
        <span class="att-pill att-present" style="font-size:0.75rem;padding:3px 10px;">✅ ${p}</span>
        <span class="att-pill att-absent" style="font-size:0.75rem;padding:3px 10px;">❌ ${a}</span>
        <span class="att-pill att-late" style="font-size:0.75rem;padding:3px 10px;">⏰ ${l}</span>
      </div>
    </div>`;
  }).join('');
}

/* ============================================================
   MARKS
   ============================================================ */
function renderMarksTable() {
  const examType = document.getElementById('t-marks-exam').value;
  const students = myStudents();
  const tbody = document.getElementById('t-marks-tbody');
  const empty = document.getElementById('t-marks-empty');
  const table = document.getElementById('t-marks-table');

  if (!students.length) { table.style.display='none'; empty.style.display='block'; return; }
  table.style.display='table'; empty.style.display='none';

  const allMarks = DB.marks();
  tbody.innerHTML = students.map(s => {
    const sm = allMarks[s.id]?.[examType] || {};
    const subInputs = SUBJECTS.map(sub => `<td><input type="number" class="marks-input" id="mark-${s.id}-${sub}" min="0" max="100" value="${sm[sub]!==undefined?sm[sub]:''}" onchange="updateRowTotal('${s.id}')" oninput="updateRowTotal('${s.id}')" /></td>`).join('');
    const total = sumMarksFromDOM(s.id);
    const pct   = total !== null ? ((total/500)*100).toFixed(1) : '—';
    const grade = total !== null ? getGrade((total/500)*100) : '—';
    const grCls = total !== null ? gradeClass((total/500)*100) : '';
    return `<tr>
      <td><div style="display:flex;align-items:center;gap:8px;">
        <div class="student-avatar" style="background:${avatarColor(s.name)};width:30px;height:30px;font-size:0.7rem;">${initials(s.name)}</div>
        <span style="font-weight:600;">${s.name}</span>
      </div></td>
      ${subInputs}
      <td id="total-${s.id}" style="font-weight:700;">${total!==null?total:'—'}</td>
      <td id="pct-${s.id}" style="font-weight:600;">${pct}${total!==null?'%':''}</td>
      <td><span class="grade-badge ${grCls}" id="grade-${s.id}">${grade}</span></td>
    </tr>`;
  }).join('');
  renderClassStats();
}

function sumMarksFromDOM(id) {
  let total=0, hasAny=false;
  SUBJECTS.forEach(sub => { const el=document.getElementById('mark-'+id+'-'+sub); if(el&&el.value!==''){hasAny=true;total+=Math.min(100,Math.max(0,parseFloat(el.value)||0));} });
  return hasAny ? total : null;
}

function updateRowTotal(id) {
  const total = sumMarksFromDOM(id);
  const pct   = total !== null ? (total/500)*100 : null;
  const tEl=document.getElementById('total-'+id), pEl=document.getElementById('pct-'+id), gEl=document.getElementById('grade-'+id);
  if(tEl) tEl.textContent = total!==null?total:'—';
  if(pEl) pEl.textContent = pct!==null?pct.toFixed(1)+'%':'—';
  if(gEl) { gEl.textContent=getGrade(pct); gEl.className='grade-badge '+(pct!==null?gradeClass(pct):''); }
}

function saveMarks() {
  const examType = document.getElementById('t-marks-exam').value;
  const students = myStudents();
  if (!students.length) { toast('No students in your class.', 'warning'); return; }
  const allMarks = DB.marks();
  students.forEach(s => {
    if(!allMarks[s.id]) allMarks[s.id]={};
    const sm={};
    SUBJECTS.forEach(sub => { const el=document.getElementById('mark-'+s.id+'-'+sub); if(el&&el.value!=='') sm[sub]=Math.min(100,Math.max(0,parseFloat(el.value)||0)); });
    if(Object.keys(sm).length>0) allMarks[s.id][examType]=sm;
  });
  DB.save('marks',allMarks);
  renderClassStats();
  toast('Marks saved for Class '+CLASS_NUM+' – '+examType+'!');
}

function renderClassStats() {
  const examType = document.getElementById('t-marks-exam').value;
  const students = myStudents();
  const allMarks = DB.marks();
  const el = document.getElementById('t-class-stats-content');
  if(!students.length){el.innerHTML='<div class="empty-state" style="padding:16px;"><p>No students yet.</p></div>';return;}

  const subTotals={}; SUBJECTS.forEach(s=>subTotals[s]=[]);
  students.forEach(s => {
    const sm=allMarks[s.id]?.[examType]||{};
    SUBJECTS.forEach(sub=>{if(sm[sub]!==undefined)subTotals[sub].push(sm[sub]);});
  });
  const avgPcts=students.map(s=>{const sm=allMarks[s.id]?.[examType]||{};const total=SUBJECTS.reduce((a,sub)=>a+(sm[sub]||0),0);return SUBJECTS.some(sub=>sm[sub]!==undefined)?(total/500)*100:null;}).filter(v=>v!==null);
  const classAvg=avgPcts.length?(avgPcts.reduce((a,b)=>a+b,0)/avgPcts.length).toFixed(1):'—';
  const highest=avgPcts.length?Math.max(...avgPcts).toFixed(1):'—';
  const lowest=avgPcts.length?Math.min(...avgPcts).toFixed(1):'—';
  const colors=['#6c5ce7','#00cec9','#fd79a8','#fdcb6e','#00b894'];
  el.innerHTML=`<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px;">
    <div style="background:rgba(0,184,148,0.08);border:1px solid rgba(0,184,148,0.2);border-radius:12px;padding:16px;text-align:center;"><div style="font-size:1.5rem;font-weight:700;color:var(--green);">${classAvg}%</div><div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">Class Average</div></div>
    <div style="background:rgba(108,92,231,0.08);border:1px solid rgba(108,92,231,0.2);border-radius:12px;padding:16px;text-align:center;"><div style="font-size:1.5rem;font-weight:700;color:var(--purple-light);">${highest}%</div><div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">Highest Score</div></div>
    <div style="background:rgba(225,112,85,0.08);border:1px solid rgba(225,112,85,0.2);border-radius:12px;padding:16px;text-align:center;"><div style="font-size:1.5rem;font-weight:700;color:var(--orange);">${lowest}%</div><div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">Lowest Score</div></div>
  </div>
  <div class="subject-avg">${SUBJECTS.map((sub,i)=>{const vals=subTotals[sub];const avg=vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length):0;return`<div class="subject-row"><div class="subject-name"><span>${sub}</span><span style="font-weight:600;color:${colors[i]};">${avg.toFixed(1)}/100</span></div><div class="subject-bar"><div class="subject-fill" style="width:${avg}%;background:${colors[i]};"></div></div></div>`;}).join('')}</div>`;
}

/* ============================================================
   REPORT CARDS
   ============================================================ */
function populateReportDropdown() {
  const sel = document.getElementById('t-report-student');
  const cur = sel.value;
  sel.innerHTML = '<option value="">Select Student</option>';
  myStudents().forEach(s => { const o=document.createElement('option');o.value=s.id;o.textContent=s.name+' – Roll '+s.rollNo;sel.appendChild(o); });
  if(cur) sel.value=cur;
}

function generateReportCard() {
  const id = document.getElementById('t-report-student').value;
  const container = document.getElementById('t-report-card-container');
  if (!id) { container.innerHTML='<div class="empty-state"><div class="empty-icon">📄</div><p>Select a student to generate their report card.</p></div>'; return; }
  const student = DB.students().find(s=>s.id===id);
  if(!student) return;
  const sm = DB.marks()[id] || {};
  const settings = DB.settings();
  const attPct = getStudentAttPct(id);
  const avgPct = getStudentAvgPct(id);
  const exams = Object.keys(sm);
  const subjectRows = SUBJECTS.map(sub => {
    const examScores = exams.map(ex=>sm[ex]?.[sub]!==undefined?sm[ex][sub]:'—');
    const nums=examScores.filter(v=>typeof v==='number');
    const avg=nums.length?(nums.reduce((a,b)=>a+b,0)/nums.length).toFixed(1):'—';
    return {sub,examScores,avg};
  });
  const grade = getGrade(avgPct);
  container.innerHTML=`<div class="report-card">
    <div class="report-card-header">
      <div class="report-school-name">🎓 ${settings.schoolName}</div>
      <div class="report-tagline">Academic Year: ${settings.academicYear} | Official Report Card</div>
      <div class="report-student-info">
        <div class="report-avatar" style="background:${avatarColor(student.name)}">${initials(student.name)}</div>
        <div>
          <div class="report-student-name">${student.name}</div>
          <div class="report-student-meta">Roll No: ${student.rollNo} | Class ${student.classNum} | ${student.gender}</div>
        </div>
      </div>
    </div>
    <div class="report-card-body">
      <div class="report-result-box">
        <div class="result-item"><div class="result-value">${avgPct!==null?avgPct.toFixed(1)+'%':'—'}</div><div class="result-label">Overall %</div>${avgPct!==null?`<div class="report-progress-bar"><div class="report-progress-fill" style="width:${avgPct}%"></div></div>`:''}</div>
        <div class="result-item"><div class="result-value" style="font-size:2rem;">${grade}</div><div class="result-label">Final Grade</div></div>
        <div class="result-item"><div class="result-value" style="color:var(--teal);">${attPct!==null?attPct.toFixed(1)+'%':'—'}</div><div class="result-label">Attendance</div>${attPct!==null?`<div class="report-progress-bar"><div class="report-progress-fill report-attendance-bar" style="width:${attPct}%"></div></div>`:''}</div>
        <div class="result-item"><div class="result-value" style="font-size:1.2rem;">${exams.length}</div><div class="result-label">Exams Taken</div></div>
      </div>
      <h3 style="font-family:'Space Grotesk',sans-serif;font-size:0.9rem;font-weight:600;color:var(--text-secondary);margin-bottom:12px;text-transform:uppercase;letter-spacing:0.05em;">Subject-wise Performance</h3>
      <table class="report-marks-table">
        <thead><tr><th>Subject</th>${exams.map(ex=>`<th>${ex}</th>`).join('')}<th>Average</th><th>Grade</th></tr></thead>
        <tbody>${subjectRows.map(row=>{const n=parseFloat(row.avg);return`<tr><td style="font-weight:600;color:var(--text-primary);">${row.sub}</td>${row.examScores.map(v=>`<td>${v}</td>`).join('')}<td style="font-weight:700;color:${n>=75?'var(--green)':n>=50?'var(--yellow)':'var(--red)'};">${row.avg}</td><td><span class="grade-badge ${gradeClass(n)}">${getGrade(n)}</span></td></tr>`;}).join('')}</tbody>
      </table>
      <div style="margin-top:24px;display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-muted);border-top:1px solid var(--border);padding-top:16px;">
        <span>Generated on: ${new Date().toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}</span>
        <span>Class ${CLASS_NUM} Teacher: ${SESSION.name}</span>
      </div>
    </div>
  </div>`;
}

/* ============================================================
   CSV PARSING UTILITIES
   ============================================================ */
function parseCSVRow(row) {
  const result = []; let cur = ''; let inQ = false;
  for (let i = 0; i < row.length; i++) {
    if (row[i] === '"') { inQ = !inQ; }
    else if (row[i] === ',' && !inQ) { result.push(cur.trim()); cur = ''; }
    else cur += row[i];
  }
  result.push(cur.trim());
  return result;
}

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const headers = parseCSVRow(lines[0]);
  return lines.slice(1).filter(l => l.trim()).map(line => {
    const vals = parseCSVRow(line);
    const obj = {};
    headers.forEach((h, i) => obj[h.trim()] = (vals[i] || '').trim());
    return obj;
  });
}

/* ============================================================
   TEMPLATE DOWNLOADS
   ============================================================ */
function downloadTemplate(type) {
  const students = myStudents();
  let csv = '';

  if (type === 'students') {
    csv = 'Roll No,Full Name,Gender,Date of Birth (YYYY-MM-DD),Blood Group,Address,Parent/Guardian Name,Contact Number,Parent Email\n';
    if (students.length) {
      csv += students.map(s => `"${s.rollNo}","${s.name}","${s.gender}","${s.dob||''}","${s.blood||''}","${s.address||''}","${s.parent}","${s.contact}","${s.email||''}"`).join('\n');
    } else {
      csv += '2024001,Student Full Name,Male,2010-01-15,O+,123 Main St,Parent Name,9876543210,parent@email.com';
    }
  } else if (type === 'marks') {
    csv = 'Roll No,Student Name,Exam Type,Math,Science,English,History,Computer\n';
    if (students.length) {
      csv += students.map(s => `"${s.rollNo}","${s.name}","Unit Test 1",,,,,`).join('\n');
    } else {
      csv += '2024001,Student Name,Unit Test 1,85,90,78,82,88';
    }
  } else if (type === 'attendance') {
    const today = new Date().toISOString().split('T')[0];
    csv = 'Roll No,Student Name,Date (YYYY-MM-DD),Status (Present/Absent/Late),Remark\n';
    if (students.length) {
      csv += students.map(s => `"${s.rollNo}","${s.name}","${today}","Present",""`).join('\n');
    } else {
      csv += `2024001,Student Name,${today},Present,`;
    }
  }

  downloadCSV(csv, `class${CLASS_NUM}_${type}_template_${new Date().toISOString().split('T')[0]}.csv`);
  toast(`${type} template downloaded!`);
}

function downloadCSV(content, filename) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* ============================================================
   EXCEL / CSV IMPORT
   ============================================================ */
let parsedImportData = null;

/* Drop Zone setup */
function setupDropZone() {
  const zone = document.getElementById('drop-zone');
  if (!zone) return;
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', e => {
    e.preventDefault(); zone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  });
}

function handleFileSelect(input) {
  if (input.files.length) processFile(input.files[0]);
}

function processFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['csv','xlsx','xls'].includes(ext)) { toast('Please upload a .csv or .xlsx file', 'error'); return; }

  if (ext === 'csv') {
    const reader = new FileReader();
    reader.onload = e => { const rows = parseCSV(e.target.result); showImportPreview(rows); };
    reader.readAsText(file);
  } else {
    /* Load SheetJS on demand for xlsx */
    if (typeof XLSX !== 'undefined') {
      readXlsx(file);
    } else {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      script.onload = () => readXlsx(file);
      script.onerror = () => toast('Could not load Excel parser. Please use CSV format.', 'error');
      document.head.appendChild(script);
      toast('Loading Excel parser…', 'info');
    }
  }
}

function readXlsx(file) {
  const reader = new FileReader();
  reader.onload = e => {
    const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    showImportPreview(rows);
  };
  reader.readAsArrayBuffer(file);
}

function showImportPreview(rows) {
  if (!rows.length) { toast('No data found in file.', 'warning'); return; }
  parsedImportData = rows;
  const type = document.getElementById('import-type').value;

  /* Build preview table */
  const headers = Object.keys(rows[0]);
  const thead = document.getElementById('preview-thead');
  const tbody = document.getElementById('preview-tbody');

  thead.innerHTML = '<tr>' + headers.map(h => `<th>${h}</th>`).join('') + '</tr>';
  tbody.innerHTML = rows.slice(0, 20).map((row, idx) => {
    const isValid = validateImportRow(row, type);
    return `<tr class="${isValid?'':'import-row-warn'}">` + headers.map(h => `<td>${row[h] || ''}</td>`).join('') + '</tr>';
  }).join('');

  document.getElementById('preview-title').textContent = `Preview (${rows.length} rows)`;
  document.getElementById('import-preview').style.display = 'block';

  const validRows  = rows.filter(r => validateImportRow(r, type)).length;
  const skipRows   = rows.length - validRows;
  document.getElementById('preview-stats').innerHTML = `
    <div class="preview-stats-row">
      <span class="stat-ok">✅ ${validRows} valid row${validRows!==1?'s':''} will be imported</span>
      ${skipRows ? `<span class="stat-skip">⚠️ ${skipRows} row${skipRows!==1?'s':''} skipped (missing required fields)</span>` : ''}
    </div>`;
}

function validateImportRow(row, type) {
  if (type === 'students')   return !!(row['Roll No'] && row['Full Name']);
  if (type === 'marks')      return !!(row['Roll No']);
  if (type === 'attendance') return !!(row['Roll No'] && row['Date (YYYY-MM-DD)']);
  return true;
}

function clearImportPreview() {
  parsedImportData = null;
  document.getElementById('import-preview').style.display = 'none';
  document.getElementById('file-input').value = '';
}

function confirmImport() {
  if (!parsedImportData) { toast('No data to import.', 'warning'); return; }
  const type = document.getElementById('import-type').value;
  let result;

  if (type === 'students')   result = importStudents(parsedImportData);
  else if (type === 'marks') result = importMarks(parsedImportData);
  else                       result = importAttendance(parsedImportData);

  const msgs = [`✅ Imported: ${result.added} added`];
  if (result.updated) msgs.push(`✏️ ${result.updated} updated`);
  if (result.skipped) msgs.push(`⚠️ ${result.skipped} skipped`);
  toast(msgs.join('  ·  '), result.skipped > 0 ? 'warning' : 'success', 5000);

  clearImportPreview();
  showPage('t' + (type === 'attendance' ? 'attendance' : type === 'marks' ? 'marks' : 'students'));
}

/* --- Import Students --- */
function importStudents(rows) {
  const students = DB.students();
  let added=0, updated=0, skipped=0;

  rows.forEach(row => {
    const rollNo = (row['Roll No'] || '').trim();
    const name   = (row['Full Name'] || row['Student Name'] || '').trim();
    if (!rollNo || !name) { skipped++; return; }

    const existing = students.findIndex(s => s.rollNo === rollNo && s.classNum === CLASS_NUM);
    const data = {
      id:       existing >= 0 ? students[existing].id : 'S' + Date.now() + Math.random().toString(36).substr(2,4),
      name, rollNo,
      classNum: CLASS_NUM,
      gender:   (row['Gender'] || 'Male').trim(),
      dob:      (row['Date of Birth (YYYY-MM-DD)'] || row['DOB'] || '').trim(),
      blood:    (row['Blood Group'] || '').trim(),
      address:  (row['Address'] || '').trim(),
      parent:   (row['Parent/Guardian Name'] || row['Parent Name'] || '').trim(),
      contact:  (row['Contact Number'] || row['Contact'] || '').trim(),
      email:    (row['Parent Email'] || row['Email'] || '').trim(),
      addedOn:  existing >= 0 ? students[existing].addedOn : new Date().toISOString(),
    };
    if (existing >= 0) { students[existing] = data; updated++; }
    else { students.push(data); added++; }
  });

  DB.save('students', students);
  return { added, updated, skipped };
}

/* --- Import Marks --- */
function importMarks(rows) {
  const students = DB.students().filter(s => s.classNum === CLASS_NUM);
  const allMarks = DB.marks();
  let added=0, skipped=0;

  rows.forEach(row => {
    const rollNo   = (row['Roll No'] || '').trim();
    const examType = (row['Exam Type'] || 'Unit Test 1').trim();
    const student  = students.find(s => s.rollNo === rollNo);
    if (!student) { skipped++; return; }

    if (!allMarks[student.id]) allMarks[student.id] = {};
    const sm = {};
    SUBJECTS.forEach(sub => {
      const val = parseFloat(row[sub] || row[sub+' (/100)'] || '');
      if (!isNaN(val)) sm[sub] = Math.min(100, Math.max(0, val));
    });
    if (Object.keys(sm).length === 0) { skipped++; return; }
    allMarks[student.id][examType] = sm;
    added++;
  });

  DB.save('marks', allMarks);
  return { added, updated: 0, skipped };
}

/* --- Import Attendance --- */
function importAttendance(rows) {
  const students = DB.students().filter(s => s.classNum === CLASS_NUM);
  const att = DB.attendance();
  if (!att[CLASS_NUM]) att[CLASS_NUM] = {};
  let added=0, skipped=0;

  rows.forEach(row => {
    const rollNo = (row['Roll No'] || '').trim();
    const date   = (row['Date (YYYY-MM-DD)'] || row['Date'] || '').trim();
    let   status = (row['Status (Present/Absent/Late)'] || row['Status'] || 'present').trim().toLowerCase();
    const remark = (row['Remark'] || '').trim();

    if (!rollNo || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { skipped++; return; }
    if (!['present','absent','late'].includes(status)) {
      if (status.startsWith('p')) status='present';
      else if (status.startsWith('a')) status='absent';
      else if (status.startsWith('l')) status='late';
      else status='present';
    }
    const student = students.find(s => s.rollNo === rollNo);
    if (!student) { skipped++; return; }
    if (!att[CLASS_NUM][date]) att[CLASS_NUM][date] = {};
    att[CLASS_NUM][date][student.id] = status;
    if (remark) att[CLASS_NUM][date]['remark_'+student.id] = remark;
    added++;
  });

  DB.save('attendance', att);
  return { added, updated: 0, skipped };
}

/* ============================================================
   DATA EXPORT
   ============================================================ */
function exportData(type) {
  const students = myStudents();
  if (!students.length) { toast('No students to export.', 'warning'); return; }
  let csv = '';

  if (type === 'students') {
    csv = 'Roll No,Full Name,Class,Gender,Date of Birth,Blood Group,Address,Parent Name,Contact,Email\n';
    csv += students.map(s => `"${s.rollNo}","${s.name}","${s.classNum}","${s.gender}","${s.dob||''}","${s.blood||''}","${s.address||''}","${s.parent}","${s.contact}","${s.email||''}"`).join('\n');
  } else if (type === 'marks') {
    const allMarks = DB.marks();
    csv = 'Roll No,Student Name,Exam Type,Math,Science,English,History,Computer,Total,Percentage\n';
    const rows = [];
    students.forEach(s => {
      const sm = allMarks[s.id] || {};
      Object.entries(sm).forEach(([exam, data]) => {
        const total = SUBJECTS.reduce((a,sub)=>a+(data[sub]||0),0);
        const pct   = (total/500*100).toFixed(1);
        rows.push(`"${s.rollNo}","${s.name}","${exam}",${SUBJECTS.map(sub=>data[sub]!==undefined?data[sub]:'').join(',')},"${total}","${pct}%"`);
      });
    });
    csv += rows.join('\n');
  } else if (type === 'attendance') {
    const att = DB.attendance()[CLASS_NUM] || {};
    csv = 'Roll No,Student Name,Date,Status,Remark\n';
    const rows = [];
    Object.entries(att).sort(([a],[b])=>a.localeCompare(b)).forEach(([date, data]) => {
      students.forEach(s => {
        if (data[s.id]) rows.push(`"${s.rollNo}","${s.name}","${date}","${data[s.id]}","${data['remark_'+s.id]||''}"`);
      });
    });
    csv += rows.join('\n');
  }

  downloadCSV(csv, `class${CLASS_NUM}_${type}_${new Date().toISOString().split('T')[0]}.csv`);
  toast(`${type} data exported!`);
}

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  /* Populate teacher info in sidebar */
  const avatarEl = document.getElementById('teacher-badge-avatar');
  avatarEl.textContent  = initials(SESSION.name);
  avatarEl.style.background = avatarColor(SESSION.name);
  document.getElementById('teacher-badge-name').textContent  = SESSION.name;
  document.getElementById('teacher-badge-class').textContent = `Class ${CLASS_NUM} Teacher`;
  document.getElementById('topbar-avatar').textContent        = initials(SESSION.name);
  document.getElementById('class-chip').textContent           = `📚 Class ${CLASS_NUM}`;

  /* Dashboard greeting */
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  document.getElementById('dashboard-greeting').textContent = `${greet}, ${SESSION.name.split(' ')[0]} 👋`;
  document.getElementById('dashboard-subtitle').textContent = `Here's your Class ${CLASS_NUM} overview.`;
  document.getElementById('students-page-title').textContent = `Class ${CLASS_NUM} Students`;

  /* Set today's date on attendance */
  const dateEl = document.getElementById('t-att-date');
  dateEl.value = new Date().toISOString().split('T')[0];
  dateEl.onchange = renderAttendanceTable;

  /* Date in topbar */
  const now = new Date();
  document.getElementById('topbar-date').textContent = now.toLocaleDateString('en-IN', {weekday:'short',day:'numeric',month:'short',year:'numeric'});

  /* Setup drag and drop */
  setupDropZone();

  /* Load dashboard */
  showPage('tdashboard');

  /* ESC closes modals */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay.open').forEach(m => { m.classList.remove('open'); document.body.style.overflow=''; });
    }
  });
});
