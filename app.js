/* ============================================================
   EduTrack – Smart School Student Management System
   Full JavaScript Logic with LocalStorage Persistence
   ============================================================ */

'use strict';

// ============================================================
// DATA STORE
// ============================================================
const DB = {
  students:   () => {
    if (DB.settings().source === 'sheets' && !localStorage.getItem('et_sheets_last_synced')) return [];
    return JSON.parse(localStorage.getItem('et_students')   || '[]');
  },
  attendance: () => {
    if (DB.settings().source === 'sheets' && !localStorage.getItem('et_sheets_last_synced')) return {};
    return JSON.parse(localStorage.getItem('et_attendance') || '{}');
  },
  marks:      () => {
    if (DB.settings().source === 'sheets' && !localStorage.getItem('et_sheets_last_synced')) return {};
    return JSON.parse(localStorage.getItem('et_marks')      || '{}');
  },
  settings:   () => {
    const local = localStorage.getItem('et_settings');
    if (local) {
      const parsed = JSON.parse(local);
      if (window.CONFIG) {
        return Object.assign({}, window.CONFIG, parsed);
      }
      return parsed;
    }
    if (window.CONFIG) return window.CONFIG;
    return {
      schoolName: "Springfield High School",
      academicYear: "2025-2026",
      source: "sheets",
      sheets: []
    };
  },

  save: (key, data) => {
    if (key === 'settings' && window.CONFIG) return;
    localStorage.setItem('et_' + key, JSON.stringify(data));
  },
};

// ============================================================
// COLOUR PALETTE FOR AVATARS
// ============================================================
const AVATAR_COLORS = [
  '#6c5ce7', '#00cec9', '#fd79a8', '#e17055', '#00b894', '#fdcb6e',
  '#a29bfe', '#74b9ff', '#55efc4', '#fab1a0', '#81ecec', '#ffeaa7',
];

function avatarColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

function initials(name) {
  return name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
}

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================
function toast(msg, type = 'success', duration = 3500) {
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type]}</span><span class="toast-msg">${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.animation = 'slideOutRight 0.3s ease forwards';
    setTimeout(() => el.remove(), 300);
  }, duration);
}

// ============================================================
// NAVIGATION
// ============================================================
const PAGE_TITLES = {
  dashboard: 'Dashboard',
  students: 'Students',
  attendance: 'Attendance',
  marks: 'Exam Marks',
  reports: 'Report Cards',
  analytics: 'Analytics',
  teachers: 'Teachers',
};

function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');

  const navItem = document.getElementById('nav-' + page);
  if (navItem) navItem.classList.add('active');

  document.getElementById('breadcrumb').textContent = PAGE_TITLES[page] || page;

  // Refresh page data
  switch (page) {
    case 'dashboard': renderDashboard(); break;
    case 'students': renderStudentTable(); break;
    case 'attendance': renderAttendanceHistory(); break;
    case 'marks': renderMarksTable(); break;
    case 'reports': populateReportDropdown(); generateReportCard(); break;
    case 'analytics': renderAnalytics(); break;
    case 'teachers': renderTeachersPage(); break;
  }

  return false;
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const main = document.querySelector('.main-wrapper');
  if (window.innerWidth <= 900) {
    sidebar.classList.toggle('open');
  } else {
    sidebar.classList.toggle('collapsed');
    main.classList.toggle('expanded');
  }
}

// ============================================================
// TOPBAR DATE
// ============================================================
function updateDate() {
  const now = new Date();
  const opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
  document.getElementById('topbar-date').textContent = now.toLocaleDateString('en-IN', opts);
}

// ============================================================
// GLOBAL SEARCH
// ============================================================
function globalSearch(query) {
  if (!query.trim()) return;
  // Switch to students page and apply filter
  showPage('students');
  const s = document.getElementById('student-search');
  if (s) { s.value = query; renderStudentTable(); }
}

// ============================================================
// DASHBOARD
// ============================================================
function renderDashboard() {
  const students = DB.students();
  const marks = DB.marks();
  const att = DB.attendance();

  // Stat: Total
  document.getElementById('stat-total').textContent = students.length;

  // Stat: Class Average
  let allPcts = [];
  students.forEach(s => {
    const sm = marks[s.id];
    if (sm) {
      Object.values(sm).forEach(exam => {
        const total = sumMarks(exam);
        if (total !== null) allPcts.push((total / 500) * 100);
      });
    }
  });
  const classAvg = allPcts.length ? (allPcts.reduce((a, b) => a + b, 0) / allPcts.length).toFixed(1) : 0;
  document.getElementById('stat-avg').textContent = classAvg + '%';

  // Stat: Top Performers (>= 75%)
  const toppers = students.filter(s => {
    const pct = getStudentAvgPct(s.id);
    return pct !== null && pct >= 75;
  });
  document.getElementById('stat-toppers').textContent = toppers.length;

  // Stat: Avg Attendance
  const attPcts = students.map(s => getStudentAttPct(s.id)).filter(v => v !== null);
  const avgAtt = attPcts.length ? (attPcts.reduce((a, b) => a + b, 0) / attPcts.length).toFixed(1) : 0;
  document.getElementById('stat-attendance').textContent = avgAtt + '%';

  // Recent Students
  const recentEl = document.getElementById('recent-students-list');
  const recent = [...students].reverse().slice(0, 6);
  recentEl.innerHTML = recent.length ? recent.map(s => `
    <div class="recent-item" onclick="showPage('students')">
      <div class="student-avatar" style="background:${avatarColor(s.name)}">${initials(s.name)}</div>
      <div class="recent-info">
        <div class="recent-name">${s.name}</div>
        <div class="recent-meta">Class ${s.classNum} · ${s.rollNo}</div>
      </div>
      <div class="grade-badge ${gradeClass(getStudentAvgPct(s.id))}">${getGrade(getStudentAvgPct(s.id))}</div>
    </div>
  `).join('') : '<div class="empty-state" style="padding:24px;"><p>No students added yet.</p></div>';

  // Quick Stats
  const qsEl = document.getElementById('quick-stats-content');
  const todayStr = new Date().toISOString().split('T')[0];
  let todayPresent = 0, todayTotal = 0;
  Object.values(att).forEach(dateMap => {
    if (dateMap[todayStr]) {
      Object.values(dateMap[todayStr]).forEach(status => {
        todayTotal++;
        if (status === 'present') todayPresent++;
      });
    }
  });
  const settings = DB.settings();
  qsEl.innerHTML = `
    <div class="quick-stat-row">
      <span class="quick-stat-label">🏫 School</span>
      <span class="quick-stat-value">${settings.schoolName}</span>
    </div>
    <div class="quick-stat-row">
      <span class="quick-stat-label">📅 Academic Year</span>
      <span class="quick-stat-value">${settings.academicYear}</span>
    </div>
    <div class="quick-stat-row">
      <span class="quick-stat-label">📋 Today's Attendance</span>
      <span class="quick-stat-value">${todayTotal ? todayPresent + '/' + todayTotal : 'Not marked'}</span>
    </div>
    <div class="quick-stat-row">
      <span class="quick-stat-label">📊 Class Average</span>
      <span class="quick-stat-value">${classAvg}%</span>
    </div>
    <div class="quick-stat-row">
      <span class="quick-stat-label">🏆 Top Performers</span>
      <span class="quick-stat-value">${toppers.length} student${toppers.length !== 1 ? 's' : ''}</span>
    </div>
  `;

  // Top Performers
  const sorted = [...students]
    .map(s => ({ ...s, pct: getStudentAvgPct(s.id) }))
    .filter(s => s.pct !== null)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 8);

  const topEl = document.getElementById('top-performers-list');
  topEl.innerHTML = sorted.length ? sorted.map((s, i) => {
    const rank = i + 1;
    const rankClass = rank === 1 ? 'rank-1' : rank === 2 ? 'rank-2' : rank === 3 ? 'rank-3' : 'rank-n';
    return `
      <div class="performer-item">
        <div class="performer-rank ${rankClass}">${rank}</div>
        <div class="student-avatar" style="background:${avatarColor(s.name)};width:32px;height:32px;font-size:0.72rem;">${initials(s.name)}</div>
        <div class="performer-info">
          <div class="performer-name">${s.name}</div>
          <div class="performer-class">Class ${s.classNum}</div>
        </div>
        <div class="performer-score">${s.pct.toFixed(1)}%</div>
      </div>
    `;
  }).join('') : '<div class="empty-state" style="padding:24px;"><p>No marks entered yet.</p></div>';
}

// ============================================================
// STUDENT MANAGEMENT
// ============================================================
function openStudentModal(id = null) {
  const form = document.getElementById('student-form');
  form.reset();
  document.getElementById('student-id-hidden').value = '';

  if (id) {
    // Edit mode
    const s = DB.students().find(x => x.id === id);
    if (!s) return;
    document.getElementById('student-modal-title').textContent = 'Edit Student';
    document.getElementById('student-submit-btn').textContent = 'Save Changes';
    document.getElementById('student-id-hidden').value = s.id;
    document.getElementById('s-name').value = s.name;
    document.getElementById('s-roll').value = s.rollNo;
    document.getElementById('s-class').value = s.classNum;
    document.getElementById('s-gender').value = s.gender;
    document.getElementById('s-dob').value = s.dob || '';
    document.getElementById('s-blood').value = s.blood || '';
    document.getElementById('s-address').value = s.address || '';
    document.getElementById('s-parent').value = s.parent;
    document.getElementById('s-contact').value = s.contact;
    document.getElementById('s-email').value = s.email || '';
  } else {
    document.getElementById('student-modal-title').textContent = 'Add New Student';
    document.getElementById('student-submit-btn').textContent = 'Add Student';
  }

  openModal('student-modal');
}

function saveStudent(e) {
  e.preventDefault();
  const students = DB.students();
  const editId = document.getElementById('student-id-hidden').value;

  const data = {
    id: editId || 'S' + Date.now(),
    name: document.getElementById('s-name').value.trim(),
    rollNo: document.getElementById('s-roll').value.trim(),
    classNum: document.getElementById('s-class').value,
    gender: document.getElementById('s-gender').value,
    dob: document.getElementById('s-dob').value,
    blood: document.getElementById('s-blood').value,
    address: document.getElementById('s-address').value.trim(),
    parent: document.getElementById('s-parent').value.trim(),
    contact: document.getElementById('s-contact').value.trim(),
    email: document.getElementById('s-email').value.trim(),
    addedOn: editId ? (students.find(s => s.id === editId)?.addedOn || new Date().toISOString()) : new Date().toISOString(),
  };

  if (editId) {
    const idx = students.findIndex(s => s.id === editId);
    if (idx !== -1) students[idx] = data;
    toast('Student updated successfully!', 'success');
  } else {
    students.push(data);
    toast('Student added successfully!', 'success');
  }

  DB.save('students', students);
  closeModal('student-modal');
  renderStudentTable();
}

function deleteStudent(id) {
  const students = DB.students();
  const s = students.find(x => x.id === id);
  if (!s) return;

  document.getElementById('confirm-text').textContent = `Delete "${s.name}"? All their marks and attendance will also be removed. This cannot be undone.`;
  document.getElementById('confirm-action-btn').onclick = () => {
    // Remove student
    DB.save('students', students.filter(x => x.id !== id));
    // Remove marks
    const m = DB.marks();
    delete m[id];
    DB.save('marks', m);
    // Remove attendance
    const att = DB.attendance();
    Object.keys(att).forEach(cls => {
      Object.keys(att[cls]).forEach(date => {
        delete att[cls][date][id];
      });
    });
    DB.save('attendance', att);
    closeModal('confirm-modal');
    renderStudentTable();
    toast('Student deleted.', 'warning');
  };

  openModal('confirm-modal');
}

function renderStudentTable() {
  const students = DB.students();
  const search = (document.getElementById('student-search')?.value || '').toLowerCase();
  const filterClass = document.getElementById('filter-class')?.value || '';
  const filterGender = document.getElementById('filter-gender')?.value || '';

  const filtered = students.filter(s => {
    const matchSearch = !search || s.name.toLowerCase().includes(search) || s.rollNo.toLowerCase().includes(search) || (s.id || '').toLowerCase().includes(search);
    const matchClass = !filterClass || s.classNum === filterClass;
    const matchGender = !filterGender || s.gender === filterGender;
    return matchSearch && matchClass && matchGender;
  });

  const tbody = document.getElementById('students-tbody');
  const empty = document.getElementById('students-empty');

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }

  empty.style.display = 'none';
  tbody.innerHTML = filtered.map(s => {
    const pct = getStudentAvgPct(s.id);
    const grade = getGrade(pct);
    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="student-avatar" style="background:${avatarColor(s.name)};width:34px;height:34px;font-size:0.75rem;">${initials(s.name)}</div>
            <div>
              <div style="font-weight:600;color:var(--text-primary);">${s.name}</div>
              <div style="font-size:0.73rem;color:var(--text-muted);">Added ${formatDate(s.addedOn)}</div>
            </div>
          </div>
        </td>
        <td><code style="font-size:0.8rem;background:rgba(255,255,255,0.05);padding:2px 6px;border-radius:4px;">${s.rollNo}</code></td>
        <td><span class="grade-badge grade-B">Class ${s.classNum}</span></td>
        <td style="color:var(--text-secondary);">${s.gender}</td>
        <td>${s.parent}</td>
        <td>${s.contact}</td>
        <td>
          ${pct !== null ? `<span style="font-weight:700;color:${pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--yellow)' : 'var(--red)'};">${pct.toFixed(1)}%</span>` : '<span style="color:var(--text-muted);">—</span>'}
        </td>
        <td>
          <div style="display:flex;gap:6px;">
            ${(DB.settings().source === 'sheets') ? '' : `<button class="btn btn-icon" title="Edit" onclick="openStudentModal('${s.id}')">✏️</button>`}
            <button class="btn btn-icon" title="Report" onclick="showPage('reports');setTimeout(()=>{document.getElementById('report-student').value='${s.id}';generateReportCard();},100)">📄</button>
            ${(DB.settings().source === 'sheets') ? '' : `<button class="btn btn-icon" title="Delete" onclick="deleteStudent('${s.id}')" style="color:var(--red);">🗑️</button>`}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ============================================================
// ATTENDANCE
// ============================================================
function initAttendancePage() {
  const dateEl = document.getElementById('attendance-date');
  if (!dateEl.value) dateEl.value = new Date().toISOString().split('T')[0];
  dateEl.onchange = renderAttendanceTable;
}

function renderAttendanceTable() {
  const classNum = document.getElementById('attendance-class').value;
  const date = document.getElementById('attendance-date').value;
  const tbody = document.getElementById('attendance-tbody');
  const empty = document.getElementById('attendance-empty');
  const table = document.getElementById('attendance-table');

  if (!classNum || !date) {
    tbody.innerHTML = '';
    table.style.display = 'none';
    empty.style.display = 'block';
    return;
  }

  const students = DB.students().filter(s => s.classNum === classNum);

  if (students.length === 0) {
    tbody.innerHTML = '';
    table.style.display = 'none';
    empty.style.display = 'block';
    empty.querySelector('p').textContent = 'No students in this class.';
    return;
  }

  const att = DB.attendance();
  const existing = att[classNum]?.[date] || {};

  table.style.display = 'table';
  empty.style.display = 'none';

  tbody.innerHTML = students.map(s => {
    const status = existing[s.id] || 'present';
    const isSheets = (DB.settings().source === 'sheets');
    const makeRadio = (val, cls, lbl) => `
      <input type="radio" name="att-${s.id}" id="att-${s.id}-${val}" class="att-radio" value="${val}" ${status === val ? 'checked' : ''} onchange="updateAttSummary()" ${isSheets ? 'disabled' : ''}>
      <label for="att-${s.id}-${val}" class="att-radio-label ${cls}" style="${isSheets ? 'cursor:default;opacity:0.8;' : ''}">${lbl}</label>
    `;
    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="student-avatar" style="background:${avatarColor(s.name)};width:32px;height:32px;font-size:0.72rem;">${initials(s.name)}</div>
            <span style="font-weight:600;">${s.name}</span>
          </div>
        </td>
        <td><code style="font-size:0.8rem;">${s.rollNo}</code></td>
        <td>
          <div class="att-radio-group">
            ${makeRadio('present', 'present-lbl', '✅ Present')}
            ${makeRadio('absent', 'absent-lbl', '❌ Absent')}
            ${makeRadio('late', 'late-lbl', '⏰ Late')}
          </div>
        </td>
        <td>
          <input type="text" class="filter-input" style="width:160px;padding:6px 10px;" id="remark-${s.id}" placeholder="Optional remark..." value="${existing['remark_' + s.id] || ''}" ${(DB.settings().source === 'sheets') ? 'disabled' : ''} />
        </td>
      </tr>
    `;
  }).join('');

  updateAttSummary();
}

function updateAttSummary() {
  const classNum = document.getElementById('attendance-class').value;
  if (!classNum) return;
  const students = DB.students().filter(s => s.classNum === classNum);
  let present = 0, absent = 0, late = 0;
  students.forEach(s => {
    const radios = document.getElementsByName('att-' + s.id);
    radios.forEach(r => { if (r.checked) { if (r.value === 'present') present++; else if (r.value === 'absent') absent++; else late++; } });
  });
  document.getElementById('att-count-present').textContent = 'Present: ' + present;
  document.getElementById('att-count-absent').textContent = 'Absent: ' + absent;
  document.getElementById('att-count-late').textContent = 'Late: ' + late;
}

function saveAttendance() {
  const classNum = document.getElementById('attendance-class').value;
  const date = document.getElementById('attendance-date').value;

  if (!classNum || !date) { toast('Please select a class and date.', 'warning'); return; }

  const students = DB.students().filter(s => s.classNum === classNum);
  if (students.length === 0) { toast('No students in this class.', 'warning'); return; }

  const att = DB.attendance();
  if (!att[classNum]) att[classNum] = {};
  if (!att[classNum][date]) att[classNum][date] = {};

  students.forEach(s => {
    const radios = document.getElementsByName('att-' + s.id);
    radios.forEach(r => { if (r.checked) att[classNum][date][s.id] = r.value; });
    const remark = document.getElementById('remark-' + s.id)?.value || '';
    if (remark) att[classNum][date]['remark_' + s.id] = remark;
    else delete att[classNum][date]['remark_' + s.id];
  });

  DB.save('attendance', att);
  renderAttendanceHistory();
  toast('Attendance saved for ' + formatDateStr(date) + '!', 'success');
}

function renderAttendanceHistory() {
  const att = DB.attendance();
  const el = document.getElementById('attendance-history');
  const classNum = document.getElementById('attendance-class').value;

  let entries = [];
  Object.entries(att).forEach(([cls, dateMap]) => {
    if (classNum && cls !== classNum) return;
    Object.entries(dateMap).forEach(([date, data]) => {
      const students = DB.students().filter(s => s.classNum === cls);
      let p = 0, a = 0, l = 0;
      students.forEach(s => {
        const v = data[s.id];
        if (v === 'present') p++; else if (v === 'absent') a++; else if (v === 'late') l++;
      });
      entries.push({ date, cls, p, a, l });
    });
  });

  entries.sort((a, b) => b.date.localeCompare(a.date));

  if (entries.length === 0) {
    el.innerHTML = '<div class="empty-state" style="padding:24px;"><p>No attendance records yet.</p></div>';
    return;
  }

  el.innerHTML = entries.slice(0, 20).map(e => `
    <div class="att-history-entry">
      <div>
        <div class="att-history-date">${formatDateStr(e.date)}</div>
        <div style="font-size:0.75rem;color:var(--text-muted);">Class ${e.cls}</div>
      </div>
      <div class="att-history-stats">
        <span class="att-pill att-present" style="font-size:0.75rem;padding:3px 10px;">✅ ${e.p}</span>
        <span class="att-pill att-absent" style="font-size:0.75rem;padding:3px 10px;">❌ ${e.a}</span>
        <span class="att-pill att-late" style="font-size:0.75rem;padding:3px 10px;">⏰ ${e.l}</span>
      </div>
    </div>
  `).join('');
}

function getStudentAttPct(id) {
  const att = DB.attendance();
  const student = DB.students().find(s => s.id === id);
  if (!student) return null;
  let total = 0, present = 0;
  const cls = student.classNum;
  if (!att[cls]) return null;
  Object.values(att[cls]).forEach(dateData => {
    if (dateData[id] !== undefined) {
      total++;
      if (dateData[id] === 'present' || dateData[id] === 'late') present++;
    }
  });
  return total ? (present / total) * 100 : null;
}

// ============================================================
// MARKS
// ============================================================
const SUBJECTS = ['Math', 'Science', 'English', 'History', 'Computer'];

function renderMarksTable() {
  const classNum = document.getElementById('marks-class').value;
  const examType = document.getElementById('marks-exam').value;
  const tbody = document.getElementById('marks-tbody');
  const empty = document.getElementById('marks-empty');
  const table = document.getElementById('marks-table');

  if (!classNum) {
    tbody.innerHTML = '';
    table.style.display = 'none';
    empty.style.display = 'block';
    renderClassStats(null);
    return;
  }

  const students = DB.students().filter(s => s.classNum === classNum);

  if (students.length === 0) {
    tbody.innerHTML = '';
    table.style.display = 'none';
    empty.style.display = 'block';
    empty.querySelector('p').textContent = 'No students in this class.';
    return;
  }

  const allMarks = DB.marks();

  table.style.display = 'table';
  empty.style.display = 'none';

  tbody.innerHTML = students.map(s => {
    const sm = allMarks[s.id]?.[examType] || {};
    const isSheets = (DB.settings().source === 'sheets');
    const subInputs = SUBJECTS.map(sub => {
      const val = sm[sub] !== undefined ? sm[sub] : '';
      return `<td><input type="number" class="marks-input" id="mark-${s.id}-${sub}" min="0" max="100" value="${val}" onchange="updateRowTotal('${s.id}')" oninput="updateRowTotal('${s.id}')" ${isSheets ? 'disabled' : ''} /></td>`;
    }).join('');

    const total = sumMarksFromDOM(s.id);
    const pct = total !== null ? ((total / 500) * 100).toFixed(1) : '—';
    const grade = total !== null ? getGrade((total / 500) * 100) : '—';
    const grCls = total !== null ? gradeClass((total / 500) * 100) : '';

    return `
      <tr id="row-${s.id}">
        <td>
          <div style="display:flex;align-items:center;gap:8px;">
            <div class="student-avatar" style="background:${avatarColor(s.name)};width:30px;height:30px;font-size:0.7rem;">${initials(s.name)}</div>
            <div>
              <div style="font-weight:600;color:var(--text-primary);">${s.name}</div>
              <div style="font-size:0.72rem;color:var(--text-muted);">Class ${s.classNum}</div>
            </div>
          </div>
        </td>
        ${subInputs}
        <td id="total-${s.id}" style="font-weight:700;color:var(--text-primary);">${total !== null ? total : '—'}</td>
        <td id="pct-${s.id}" style="font-weight:600;">${pct}${total !== null ? '%' : ''}</td>
        <td><span class="grade-badge ${grCls}" id="grade-${s.id}">${grade}</span></td>
      </tr>
    `;
  }).join('');

  renderClassStats(classNum);
}

function updateRowTotal(id) {
  const total = sumMarksFromDOM(id);
  const pct = total !== null ? (total / 500) * 100 : null;
  const grade = pct !== null ? getGrade(pct) : '—';

  const totalEl = document.getElementById('total-' + id);
  const pctEl = document.getElementById('pct-' + id);
  const gradeEl = document.getElementById('grade-' + id);

  if (totalEl) totalEl.textContent = total !== null ? total : '—';
  if (pctEl) pctEl.textContent = pct !== null ? pct.toFixed(1) + '%' : '—';
  if (gradeEl) { gradeEl.textContent = grade; gradeEl.className = 'grade-badge ' + (pct !== null ? gradeClass(pct) : ''); }
}

function sumMarksFromDOM(id) {
  let total = 0, hasAny = false;
  for (const sub of SUBJECTS) {
    const el = document.getElementById('mark-' + id + '-' + sub);
    if (el && el.value !== '') {
      hasAny = true;
      total += Math.min(100, Math.max(0, parseFloat(el.value) || 0));
    }
  }
  return hasAny ? total : null;
}

function saveMarks() {
  const classNum = document.getElementById('marks-class').value;
  const examType = document.getElementById('marks-exam').value;
  if (!classNum) { toast('Please select a class first.', 'warning'); return; }

  const students = DB.students().filter(s => s.classNum === classNum);
  const allMarks = DB.marks();

  students.forEach(s => {
    if (!allMarks[s.id]) allMarks[s.id] = {};
    const sm = {};
    SUBJECTS.forEach(sub => {
      const el = document.getElementById('mark-' + s.id + '-' + sub);
      if (el && el.value !== '') sm[sub] = Math.min(100, Math.max(0, parseFloat(el.value) || 0));
    });
    if (Object.keys(sm).length > 0) allMarks[s.id][examType] = sm;
  });

  DB.save('marks', allMarks);
  renderClassStats(classNum);
  toast('Marks saved for Class ' + classNum + ' – ' + examType + '!', 'success');
}

function renderClassStats(classNum) {
  const el = document.getElementById('class-stats-content');
  if (!classNum) { el.innerHTML = '<div class="empty-state" style="padding:16px;"><p>Select a class to see statistics.</p></div>'; return; }

  const students = DB.students().filter(s => s.classNum === classNum);
  if (!students.length) { el.innerHTML = '<div class="empty-state" style="padding:16px;"><p>No students in this class.</p></div>'; return; }

  const allMarks = DB.marks();
  const examType = document.getElementById('marks-exam').value;

  let subTotals = {};
  SUBJECTS.forEach(s => subTotals[s] = []);

  students.forEach(s => {
    const sm = allMarks[s.id]?.[examType] || {};
    SUBJECTS.forEach(sub => { if (sm[sub] !== undefined) subTotals[sub].push(sm[sub]); });
  });

  const avgPcts = students.map(s => {
    const sm = allMarks[s.id]?.[examType] || {};
    const total = SUBJECTS.reduce((a, sub) => a + (sm[sub] || 0), 0);
    return SUBJECTS.some(sub => sm[sub] !== undefined) ? (total / 500) * 100 : null;
  }).filter(v => v !== null);

  const classAvg = avgPcts.length ? (avgPcts.reduce((a, b) => a + b, 0) / avgPcts.length).toFixed(1) : '—';
  const highest = avgPcts.length ? Math.max(...avgPcts).toFixed(1) : '—';
  const lowest = avgPcts.length ? Math.min(...avgPcts).toFixed(1) : '—';

  el.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px;">
      <div style="background:rgba(0,184,148,0.08);border:1px solid rgba(0,184,148,0.2);border-radius:12px;padding:16px;text-align:center;">
        <div style="font-size:1.5rem;font-weight:700;color:var(--green);">${classAvg}%</div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">Class Average</div>
      </div>
      <div style="background:rgba(108,92,231,0.08);border:1px solid rgba(108,92,231,0.2);border-radius:12px;padding:16px;text-align:center;">
        <div style="font-size:1.5rem;font-weight:700;color:var(--purple-light);">${highest}%</div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">Highest Score</div>
      </div>
      <div style="background:rgba(225,112,85,0.08);border:1px solid rgba(225,112,85,0.2);border-radius:12px;padding:16px;text-align:center;">
        <div style="font-size:1.5rem;font-weight:700;color:var(--orange);">${lowest}%</div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">Lowest Score</div>
      </div>
    </div>
    <div class="subject-avg">
      ${SUBJECTS.map((sub, i) => {
    const vals = subTotals[sub];
    const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    const colors = ['#6c5ce7', '#00cec9', '#fd79a8', '#fdcb6e', '#00b894'];
    return `
          <div class="subject-row">
            <div class="subject-name">
              <span>${sub}</span>
              <span style="font-weight:600;color:${colors[i]};">${avg.toFixed(1)}/100</span>
            </div>
            <div class="subject-bar">
              <div class="subject-fill" style="width:${avg}%;background:${colors[i]};"></div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
}

function sumMarks(examData) {
  if (!examData || typeof examData !== 'object') return null;
  let total = 0, hasAny = false;
  SUBJECTS.forEach(sub => { if (examData[sub] !== undefined) { total += examData[sub]; hasAny = true; } });
  return hasAny ? total : null;
}

function getStudentAvgPct(id) {
  const allMarks = DB.marks();
  const sm = allMarks[id];
  if (!sm) return null;
  let totals = [];
  Object.values(sm).forEach(exam => {
    const t = sumMarks(exam);
    if (t !== null) totals.push((t / 500) * 100);
  });
  return totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : null;
}

function getGrade(pct) {
  if (pct === null || pct === undefined) return '—';
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

function gradeClass(pct) {
  if (pct === null || pct === undefined) return '';
  if (pct >= 70) return 'grade-A';
  if (pct >= 55) return 'grade-B';
  if (pct >= 40) return 'grade-C';
  if (pct >= 33) return 'grade-D';
  return 'grade-F';
}

// ============================================================
// REPORT CARDS
// ============================================================
function populateReportDropdown() {
  const sel = document.getElementById('report-student');
  const students = DB.students();
  const curVal = sel.value;
  sel.innerHTML = '<option value="">Select Student</option>';
  students.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.name} – Class ${s.classNum}`;
    sel.appendChild(opt);
  });
  if (curVal) sel.value = curVal;
}

function generateReportCard() {
  const id = document.getElementById('report-student').value;
  const container = document.getElementById('report-card-container');

  if (!id) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📄</div><p>Select a student to generate their report card.</p></div>`;
    return;
  }

  const student = DB.students().find(s => s.id === id);
  if (!student) return;

  const allMarks = DB.marks();
  const sm = allMarks[id] || {};
  const settings = DB.settings();
  const attPct = getStudentAttPct(id);
  const avgPct = getStudentAvgPct(id);
  const grade = getGrade(avgPct);

  const exams = Object.keys(sm);

  // Build subject rows across all exams
  const subjectRows = SUBJECTS.map(sub => {
    const examScores = exams.map(ex => sm[ex]?.[sub] !== undefined ? sm[ex][sub] : '—');
    const nums = examScores.filter(v => typeof v === 'number');
    const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : '—';
    return { sub, examScores, avg };
  });

  // Remarks based on performance
  const remarks = getRemarks(avgPct, attPct);

  container.innerHTML = `
    <div class="report-card" id="printable-report">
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
        <!-- Info Grid -->
        <div class="report-info-grid">
          <div class="report-info-item">
            <div class="report-info-label">Date of Birth</div>
            <div class="report-info-value">${student.dob ? formatDateStr(student.dob) : 'N/A'}</div>
          </div>
          <div class="report-info-item">
            <div class="report-info-label">Blood Group</div>
            <div class="report-info-value">${student.blood || 'N/A'}</div>
          </div>
          <div class="report-info-item">
            <div class="report-info-label">Parent / Guardian</div>
            <div class="report-info-value">${student.parent}</div>
          </div>
          <div class="report-info-item">
            <div class="report-info-label">Contact</div>
            <div class="report-info-value">${student.contact}</div>
          </div>
        </div>

        <!-- Result Summary -->
        <div class="report-result-box">
          <div class="result-item">
            <div class="result-value">${avgPct !== null ? avgPct.toFixed(1) + '%' : '—'}</div>
            <div class="result-label">Overall %</div>
            ${avgPct !== null ? `<div class="report-progress-bar"><div class="report-progress-fill" style="width:${avgPct}%"></div></div>` : ''}
          </div>
          <div class="result-item">
            <div class="result-value" style="font-size:2rem;">${grade}</div>
            <div class="result-label">Final Grade</div>
          </div>
          <div class="result-item">
            <div class="result-value" style="color:var(--teal);">${attPct !== null ? attPct.toFixed(1) + '%' : '—'}</div>
            <div class="result-label">Attendance</div>
            ${attPct !== null ? `<div class="report-progress-bar"><div class="report-progress-fill report-attendance-bar" style="width:${attPct}%"></div></div>` : ''}
          </div>
          <div class="result-item">
            <div class="result-value" style="font-size:1.2rem;">${exams.length}</div>
            <div class="result-label">Exams Taken</div>
          </div>
        </div>

        <!-- Marks Table -->
        <h3 style="font-family:'Space Grotesk',sans-serif;font-size:0.9rem;font-weight:600;color:var(--text-secondary);margin-bottom:12px;text-transform:uppercase;letter-spacing:0.05em;">Subject-wise Performance</h3>
        <table class="report-marks-table">
          <thead>
            <tr>
              <th>Subject</th>
              ${exams.map(ex => `<th>${ex}</th>`).join('')}
              <th>Average</th>
              <th>Grade</th>
            </tr>
          </thead>
          <tbody>
            ${subjectRows.map(row => {
    const avgNum = parseFloat(row.avg);
    return `
                <tr>
                  <td style="font-weight:600;color:var(--text-primary);">${row.sub}</td>
                  ${row.examScores.map(v => `<td>${v}</td>`).join('')}
                  <td style="font-weight:700;color:${avgNum >= 75 ? 'var(--green)' : avgNum >= 50 ? 'var(--yellow)' : 'var(--red)'};">${row.avg}</td>
                  <td><span class="grade-badge ${gradeClass(avgNum)}">${getGrade(avgNum)}</span></td>
                </tr>
              `;
  }).join('')}
          </tbody>
        </table>

        <!-- Remarks -->
        <h3 style="font-family:'Space Grotesk',sans-serif;font-size:0.9rem;font-weight:600;color:var(--text-secondary);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.05em;">Teacher's Remarks</h3>
        <div class="report-remarks">"${remarks}"</div>

        <!-- Signatures Block -->
        <div style="margin-top:50px;display:flex;justify-content:space-between;margin-bottom:20px;padding:0 10px;">
          <div style="text-align:center;width:160px;border-top:1px dashed var(--text-muted);font-size:0.82rem;color:var(--text-secondary);padding-top:8px;font-weight:500;">Class Teacher Signature</div>
          <div style="text-align:center;width:160px;border-top:1px dashed var(--text-muted);font-size:0.82rem;color:var(--text-secondary);padding-top:8px;font-weight:500;">Principal Signature</div>
        </div>

        <div style="margin-top:24px;display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-muted);border-top:1px solid var(--border);padding-top:16px;">
          <span>Generated on: ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <span>Official Springfield High School Record</span>
        </div>
      </div>
    </div>
  `;
}

function getRemarks(avgPct, attPct) {
  if (avgPct === null) return 'Insufficient data. Please enter exam marks to generate remarks.';
  if (avgPct >= 90) return 'An outstanding performer! Demonstrates exceptional academic ability and a strong commitment to excellence. Keep up the remarkable work!';
  if (avgPct >= 80) return 'Excellent performance with consistent dedication. Shows great potential and a commendable grasp of all subjects.';
  if (avgPct >= 70) return 'Very good academic performance. Shows solid understanding and efforts. Can aim for distinction with focused preparation.';
  if (avgPct >= 60) return 'Good performance overall. Shows satisfactory understanding. Encouraged to put in extra effort in weaker subjects.';
  if (avgPct >= 50) return 'Average performance. With more regular study habits and practice, this student can significantly improve results.';
  if (avgPct >= 40) return 'Below-average performance. Requires additional support and guidance. Parents are advised to monitor progress closely.';
  return 'Unsatisfactory performance. Immediate intervention and dedicated effort needed. Please meet with the class teacher.';
}

function downloadReportPDF() {
  const container = document.getElementById('report-card-container');
  if (container.querySelector('.empty-state')) { toast('Please select a student first.', 'warning'); return; }
  
  const element = document.getElementById('printable-report');
  if (!element) return;
  
  const studentSelect = document.getElementById('report-student');
  const studentName = studentSelect.options[studentSelect.selectedIndex].text.split(' – ')[0].replace(/\s+/g, '_');
  
  toast('Generating PDF...', 'info');

  const opt = {
    margin:       12,
    filename:     `Report_Card_${studentName}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { 
      scale: 2, 
      useCORS: true,
      backgroundColor: '#13142a'
    },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };

  html2pdf().from(element).set(opt).save()
    .then(() => toast('Report card downloaded successfully!', 'success'))
    .catch(err => {
      console.error('PDF error:', err);
      toast('Failed to download PDF. Please try again.', 'error');
    });
}

// ============================================================
// ANALYTICS
// ============================================================
function renderAnalytics() {
  renderGradeDistribution();
  renderSubjectAverages();
  renderClassComparison();
  renderAtRiskStudents();
}

function renderGradeDistribution() {
  const students = DB.students();
  const dist = { 'A+': 0, 'A': 0, 'B+': 0, 'B': 0, 'C': 0, 'D': 0, 'F': 0 };
  students.forEach(s => {
    const pct = getStudentAvgPct(s.id);
    if (pct !== null) dist[getGrade(pct)]++;
  });

  const total = Object.values(dist).reduce((a, b) => a + b, 0);
  const colors = { 'A+': '#00b894', 'A': '#55efc4', 'B+': '#6c5ce7', 'B': '#a29bfe', 'C': '#fdcb6e', 'D': '#e17055', 'F': '#ff4d6d' };

  const el = document.getElementById('grade-distribution');
  el.innerHTML = Object.entries(dist).map(([g, count]) => `
    <div class="grade-bar-row">
      <div class="grade-bar-label" style="color:${colors[g]};">${g}</div>
      <div class="grade-bar-track">
        <div class="grade-bar-fill" style="width:${total ? (count / total) * 100 : 0}%;background:${colors[g]};"></div>
      </div>
      <div class="grade-bar-count">${count}</div>
    </div>
  `).join('');
}

function renderSubjectAverages() {
  const students = DB.students();
  const allMarks = DB.marks();
  const subTotals = {};
  SUBJECTS.forEach(s => subTotals[s] = []);

  students.forEach(s => {
    const sm = allMarks[s.id];
    if (!sm) return;
    Object.values(sm).forEach(exam => {
      SUBJECTS.forEach(sub => { if (exam[sub] !== undefined) subTotals[sub].push(exam[sub]); });
    });
  });

  const colors = ['#6c5ce7', '#00cec9', '#fd79a8', '#fdcb6e', '#00b894'];
  const el = document.getElementById('subject-averages');
  el.innerHTML = SUBJECTS.map((sub, i) => {
    const vals = subTotals[sub];
    const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    return `
      <div class="subject-row">
        <div class="subject-name">
          <span>${sub}</span>
          <span style="font-weight:600;color:${colors[i]};">${avg.toFixed(1)}/100</span>
        </div>
        <div class="subject-bar">
          <div class="subject-fill" style="width:${avg}%;background:${colors[i]};"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderClassComparison() {
  const students = DB.students();
  const classData = {};

  students.forEach(s => {
    const pct = getStudentAvgPct(s.id);
    if (!classData[s.classNum]) classData[s.classNum] = [];
    if (pct !== null) classData[s.classNum].push(pct);
  });

  const el = document.getElementById('class-comparison');
  const sorted = Object.keys(classData).sort((a, b) => parseInt(a) - parseInt(b));

  if (!sorted.length) {
    el.innerHTML = '<div class="empty-state" style="padding:24px;"><p>No data available.</p></div>';
    return;
  }

  el.innerHTML = `<div class="class-comparison-chart">` +
    sorted.map(cls => {
      const vals = classData[cls];
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      return `
        <div class="class-row">
          <div class="class-label">Class ${cls}</div>
          <div class="class-bar-track">
            <div class="class-bar-fill" style="width:${avg}%;"></div>
          </div>
          <div class="class-pct">${avg.toFixed(1)}%</div>
        </div>
      `;
    }).join('') + `</div>`;
}

function renderAtRiskStudents() {
  const students = DB.students();
  const el = document.getElementById('at-risk-students');

  const atRisk = students
    .map(s => ({ ...s, pct: getStudentAvgPct(s.id) }))
    .filter(s => s.pct !== null && s.pct < 40)
    .sort((a, b) => a.pct - b.pct);

  if (!atRisk.length) {
    el.innerHTML = '<div class="empty-state" style="padding:24px;"><div style="font-size:2rem;">🎉</div><p>Great news! No students are currently at risk.</p></div>';
    return;
  }

  el.innerHTML = atRisk.map(s => `
    <div class="at-risk-item">
      <div class="student-avatar" style="background:${avatarColor(s.name)};width:34px;height:34px;font-size:0.75rem;">${initials(s.name)}</div>
      <div style="flex:1;">
        <div style="font-weight:600;font-size:0.88rem;">${s.name}</div>
        <div style="font-size:0.75rem;color:var(--text-muted);">Class ${s.classNum} · Roll: ${s.rollNo}</div>
      </div>
      <div class="at-risk-pct">${s.pct.toFixed(1)}%</div>
      <span class="badge badge-danger">At Risk</span>
    </div>
  `).join('');
}

// ============================================================
// SETTINGS
// ============================================================
function openSettings() {
  const settings = DB.settings();
  const schoolNameInput = document.getElementById('school-name-input');
  const academicYearInput = document.getElementById('academic-year-input');

  if (schoolNameInput) schoolNameInput.value = settings.schoolName || '';
  if (academicYearInput) academicYearInput.value = settings.academicYear || '';

  // Clear existing links from settings modal
  const container = document.getElementById('sheets-links-list');
  if (container) {
    container.innerHTML = '';
    // Load configured sheets
    const sheets = settings.sheets || [];
    sheets.forEach(s => addSheetLinkRow(s.classNum, s.url));
  }

  openModal('settings-modal');
}

function saveSettingsFromUI() {
  const schoolName = document.getElementById('school-name-input').value.trim();
  const academicYear = document.getElementById('academic-year-input').value.trim();
  
  if (!schoolName || !academicYear) {
    toast('School Name and Academic Year are required.', 'error');
    return;
  }

  const sheets = [];
  const rows = document.querySelectorAll('.sheet-link-row');
  let hasInvalid = false;

  rows.forEach(row => {
    const classSelect = row.querySelector('.sheet-class-select');
    const urlInput = row.querySelector('.sheet-url-input');
    
    if (classSelect && urlInput) {
      const classNum = classSelect.value;
      const url = urlInput.value.trim();
      
      if (!classNum || !url) {
        hasInvalid = true;
        return;
      }
      
      sheets.push({ classNum, url });
    }
  });

  if (hasInvalid) {
    toast('Please fill out both Class and URL for all sheet mappings.', 'error');
    return;
  }

  // Save to localStorage
  const currentSettings = DB.settings();
  const updatedSettings = Object.assign({}, currentSettings, {
    schoolName,
    academicYear,
    sheets
  });

  localStorage.setItem('et_settings', JSON.stringify(updatedSettings));
  
  toast('Configuration saved successfully!', 'success');
  closeModal('settings-modal');

  // Apply source UI
  applyDataSourceUI();

  // Refresh current active view
  const activePage = document.querySelector('.page.active')?.id?.replace('page-', '');
  if (activePage) showPage(activePage);
}

function exportData() {
  const data = {
    students: DB.students(),
    attendance: DB.attendance(),
    marks: DB.marks(),
    settings: DB.settings(),
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'edutrack-data-' + new Date().toISOString().split('T')[0] + '.json';
  a.click();
  URL.revokeObjectURL(url);
  toast('Data exported successfully!', 'success');
}

function clearAllData() {
  if (confirm('Are you absolutely sure? This will delete ALL students, marks, and attendance records permanently!')) {
    localStorage.removeItem('et_students');
    localStorage.removeItem('et_attendance');
    localStorage.removeItem('et_marks');
    closeModal('settings-modal');
    showPage('dashboard');
    toast('All data cleared.', 'warning');
  }
}

// ============================================================
// MODAL HELPERS
// ============================================================
function openModal(id) {
  document.getElementById(id).classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  document.body.style.overflow = '';
}

function closeModalOnOverlay(e, id) {
  if (e.target === document.getElementById(id)) closeModal(id);
}

// ============================================================
// UTILITY FUNCTIONS
// ============================================================
function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateStr(str) {
  if (!str) return '—';
  const [y, m, d] = str.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parseInt(d)} ${months[parseInt(m) - 1]} ${y}`;
}

// ============================================================
// DEMO DATA
// ============================================================
function seedDemoData() {
  if (DB.settings().source === 'sheets') return; // Do not seed in Google Sheets mode
  if (DB.students().length > 0) return; // Don't seed if data exists

  const demoStudents = [
    { id: 'S001', name: 'Aarav Sharma', rollNo: '2024001', classNum: '9', gender: 'Male', dob: '2010-03-15', blood: 'O+', parent: 'Rajesh Sharma', contact: '9876543210', email: 'rajesh@email.com', address: '12 MG Road, Delhi', addedOn: '2024-06-01T10:00:00Z' },
    { id: 'S002', name: 'Priya Patel', rollNo: '2024002', classNum: '9', gender: 'Female', dob: '2010-07-22', blood: 'A+', parent: 'Suresh Patel', contact: '9876543211', email: 'suresh@email.com', address: '45 Brigade Road, Pune', addedOn: '2024-06-01T10:05:00Z' },
    { id: 'S003', name: 'Rohan Verma', rollNo: '2024003', classNum: '9', gender: 'Male', dob: '2010-01-08', blood: 'B+', parent: 'Anil Verma', contact: '9876543212', email: '', address: '78 Anna Nagar, Chennai', addedOn: '2024-06-01T10:10:00Z' },
    { id: 'S004', name: 'Sneha Nair', rollNo: '2024004', classNum: '9', gender: 'Female', dob: '2010-11-30', blood: 'AB+', parent: 'Mohan Nair', contact: '9876543213', email: '', address: '23 Park St, Kolkata', addedOn: '2024-06-01T10:15:00Z' },
    { id: 'S005', name: 'Arjun Gupta', rollNo: '2024005', classNum: '9', gender: 'Male', dob: '2010-09-14', blood: 'O-', parent: 'Vikas Gupta', contact: '9876543214', email: '', address: '56 Koregaon, Pune', addedOn: '2024-06-02T09:00:00Z' },
    { id: 'S006', name: 'Ananya Singh', rollNo: '2024006', classNum: '10', gender: 'Female', dob: '2009-05-20', blood: 'A-', parent: 'Ramesh Singh', contact: '9876543215', email: '', address: '89 Sector 14, Noida', addedOn: '2024-06-02T09:10:00Z' },
    { id: 'S007', name: 'Kabir Mehta', rollNo: '2024007', classNum: '10', gender: 'Male', dob: '2009-12-05', blood: 'B-', parent: 'Nilesh Mehta', contact: '9876543216', email: '', address: '34 Indiranagar, Blore', addedOn: '2024-06-02T09:20:00Z' },
    { id: 'S008', name: 'Riya Krishnan', rollNo: '2024008', classNum: '10', gender: 'Female', dob: '2009-08-18', blood: 'O+', parent: 'Suresh Krishnan', contact: '9876543217', email: '', address: '67 T Nagar, Chennai', addedOn: '2024-06-02T09:30:00Z' },
  ];

  const demoMarks = {
    S001: { 'Midterm': { Math: 88, Science: 92, English: 85, History: 78, Computer: 95 }, 'Final Exam': { Math: 91, Science: 89, English: 88, History: 82, Computer: 94 } },
    S002: { 'Midterm': { Math: 76, Science: 70, English: 88, History: 82, Computer: 79 }, 'Final Exam': { Math: 80, Science: 74, English: 90, History: 85, Computer: 83 } },
    S003: { 'Midterm': { Math: 55, Science: 60, English: 50, History: 48, Computer: 62 }, 'Final Exam': { Math: 58, Science: 63, English: 54, History: 51, Computer: 65 } },
    S004: { 'Midterm': { Math: 92, Science: 95, English: 91, History: 88, Computer: 97 }, 'Final Exam': { Math: 94, Science: 96, English: 93, History: 90, Computer: 98 } },
    S005: { 'Midterm': { Math: 35, Science: 40, English: 30, History: 38, Computer: 45 }, 'Final Exam': { Math: 40, Science: 44, English: 35, History: 42, Computer: 48 } },
    S006: { 'Midterm': { Math: 82, Science: 85, English: 80, History: 75, Computer: 88 }, 'Final Exam': { Math: 86, Science: 88, English: 84, History: 79, Computer: 90 } },
    S007: { 'Midterm': { Math: 68, Science: 72, English: 65, History: 60, Computer: 70 }, 'Final Exam': { Math: 72, Science: 76, English: 70, History: 65, Computer: 74 } },
    S008: { 'Midterm': { Math: 48, Science: 52, English: 55, History: 42, Computer: 50 }, 'Final Exam': { Math: 52, Science: 56, English: 58, History: 46, Computer: 54 } },
  };

  // Demo attendance (last 5 days for class 9 and 10)
  const demoAtt = { '9': {}, '10': {} };
  const today = new Date();
  for (let i = 0; i < 5; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split('T')[0];
    demoAtt['9'][key] = { S001: 'present', S002: 'present', S003: i === 2 ? 'absent' : 'present', S004: 'present', S005: i % 2 === 0 ? 'late' : 'absent' };
    demoAtt['10'][key] = { S006: 'present', S007: i === 1 ? 'absent' : 'present', S008: 'present' };
  }

  DB.save('students', demoStudents);
  DB.save('marks', demoMarks);
  DB.save('attendance', demoAtt);
}

// ============================================================
// TEACHER MANAGEMENT (Admin Side)
// ============================================================
function renderTeachersPage() {
  const teachers = JSON.parse(localStorage.getItem('et_teachers') || '[]');
  const tbody = document.getElementById('teachers-tbody');
  const empty = document.getElementById('teachers-empty');
  if (!teachers.length) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  tbody.innerHTML = teachers.map(t => `
    <tr>
      <td><div style="display:flex;align-items:center;gap:10px;">
        <div class="student-avatar" style="background:${avatarColor(t.name)};width:34px;height:34px;font-size:0.75rem;">${initials(t.name)}</div>
        <div><div style="font-weight:600;color:var(--text-primary);">${t.name}</div><div style="font-size:0.72rem;color:var(--text-muted);">${t.email || 'No email'}</div></div>
      </div></td>
      <td><code style="font-size:0.8rem;background:rgba(255,255,255,0.05);padding:2px 8px;border-radius:4px;">${t.username}</code></td>
      <td><span class="grade-badge grade-B">Class ${t.classNum}</span></td>
      <td style="color:var(--text-secondary);">${t.subject || '—'}</td>
      <td style="color:var(--text-secondary);">${t.email || '—'}</td>
      <td><span class="role-dot" style="display:inline-block;margin-right:6px;"></span><span style="font-size:0.78rem;color:var(--green);">Active</span></td>
      <td><div style="display:flex;gap:6px;">
        <button class="btn btn-icon" onclick="openTeacherModal('${t.id}')">✏️</button>
        <button class="btn btn-icon" style="color:var(--red);" onclick="deleteTeacher('${t.id}')">🗑️</button>
      </div></td>
    </tr>
  `).join('');
}

function openTeacherModal(id = null) {
  document.getElementById('teacher-form').reset();
  document.getElementById('teacher-id-hidden').value = '';
  if (id) {
    const teachers = JSON.parse(localStorage.getItem('et_teachers') || '[]');
    const t = teachers.find(x => x.id === id);
    if (!t) return;
    document.getElementById('teacher-modal-title').textContent = 'Edit Teacher Account';
    document.getElementById('teacher-submit-btn').textContent = 'Save Changes';
    document.getElementById('teacher-id-hidden').value = t.id;
    document.getElementById('t-name').value = t.name;
    document.getElementById('t-username').value = t.username;
    document.getElementById('t-password').value = t.password;
    document.getElementById('t-class').value = t.classNum;
    document.getElementById('t-subject').value = t.subject || '';
    document.getElementById('t-email').value = t.email || '';
  } else {
    document.getElementById('teacher-modal-title').textContent = 'Add Teacher Account';
    document.getElementById('teacher-submit-btn').textContent = 'Add Teacher';
  }
  openModal('teacher-modal');
}

function saveTeacher(e) {
  e.preventDefault();
  const teachers = JSON.parse(localStorage.getItem('et_teachers') || '[]');
  const editId = document.getElementById('teacher-id-hidden').value;
  const username = document.getElementById('t-username').value.trim();

  // Check username uniqueness
  const dup = teachers.find(t => t.username === username && t.id !== editId);
  if (dup) { toast('Username already taken. Choose a different one.', 'error'); return; }

  const data = {
    id: editId || 'T' + Date.now(),
    name: document.getElementById('t-name').value.trim(),
    username,
    password: document.getElementById('t-password').value.trim(),
    classNum: document.getElementById('t-class').value,
    subject: document.getElementById('t-subject').value.trim(),
    email: document.getElementById('t-email').value.trim(),
    createdOn: editId ? (teachers.find(t => t.id === editId)?.createdOn || new Date().toISOString()) : new Date().toISOString(),
  };
  if (editId) { const i = teachers.findIndex(t => t.id === editId); if (i !== -1) teachers[i] = data; toast('Teacher updated!'); }
  else { teachers.push(data); toast('Teacher account created!'); }
  localStorage.setItem('et_teachers', JSON.stringify(teachers));
  closeModal('teacher-modal');
  renderTeachersPage();
}

function deleteTeacher(id) {
  const teachers = JSON.parse(localStorage.getItem('et_teachers') || '[]');
  const t = teachers.find(x => x.id === id);
  if (!t) return;
  document.getElementById('confirm-text').textContent = `Delete teacher account for "${t.name}"? They will no longer be able to log in.`;
  document.getElementById('confirm-action-btn').onclick = () => {
    localStorage.setItem('et_teachers', JSON.stringify(teachers.filter(x => x.id !== id)));
    closeModal('confirm-modal');
    renderTeachersPage();
    toast('Teacher account deleted.', 'warning');
  };
  openModal('confirm-modal');
}

// ============================================================
// GOOGLE SHEETS SYNC
// ============================================================


function addSheetLinkRow(classNum = '', url = '') {
  const container = document.getElementById('sheets-links-list');
  if (!container) return;
  
  const div = document.createElement('div');
  div.className = 'sheet-link-row';
  div.style.display = 'flex';
  div.style.gap = '12px';
  div.style.alignItems = 'center';
  div.style.marginBottom = '8px';
  
  div.innerHTML = `
    <select class="filter-select sheet-class-select" style="min-width: 100px; padding: 8px 12px; margin-bottom: 0;">
      <option value="">Class</option>
      ${[1,2,3,4,5,6,7,8,9,10].map(c => `<option value="${c}" ${classNum.toString() === c.toString() ? 'selected' : ''}>Class ${c}</option>`).join('')}
    </select>
    <input type="text" class="form-input sheet-url-input" placeholder="Google Spreadsheet Link or ID" style="flex: 1; padding: 8px 12px; margin-bottom: 0;" value="${url}" />
    <button type="button" class="btn btn-icon" style="color: var(--red); padding: 8px;" onclick="this.parentElement.remove()">🗑️</button>
  `;
  container.appendChild(div);
}

function applyDataSourceUI() {
  const settings = DB.settings();
  const isSheets = (settings.source === 'sheets');

  // Show/hide topbar elements
  const topbar = document.getElementById('sheets-sync-topbar');
  if (topbar) topbar.style.display = isSheets ? 'flex' : 'none';

  // Show/hide banner
  const banner = document.getElementById('sheets-sync-banner');
  if (banner) banner.style.display = isSheets ? 'flex' : 'none';

  // Show/hide nav-teachers
  const navTeachers = document.getElementById('nav-teachers');
  if (navTeachers) navTeachers.style.display = isSheets ? 'none' : 'flex';

  // Show/hide entry buttons
  const addStudentBtn = document.getElementById('add-student-btn');
  const addStudentEmptyBtn = document.getElementById('add-student-empty-btn');
  const saveAttendanceBtn = document.getElementById('save-attendance-btn');
  const saveMarksBtn = document.getElementById('save-marks-btn');

  if (addStudentBtn) addStudentBtn.style.display = isSheets ? 'none' : 'inline-block';
  if (addStudentEmptyBtn) addStudentEmptyBtn.style.display = isSheets ? 'none' : 'inline-block';
  if (saveAttendanceBtn) saveAttendanceBtn.style.display = isSheets ? 'none' : 'inline-block';
  if (saveMarksBtn) saveMarksBtn.style.display = isSheets ? 'none' : 'inline-block';

  // Update Last Synced status label in topbar
  const label = document.getElementById('sheets-sync-status-label');
  if (label) {
    const lastSynced = localStorage.getItem('et_sheets_last_synced') || 'Never';
    label.textContent = 'Last Synced: ' + lastSynced;
  }
}

function getSheetId(url) {
  const match = url.match(/\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : url.trim();
}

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
    headers.forEach((h, i) => {
      const cleanH = h.replace(/^"|"$/g, '').trim();
      const cleanVal = (vals[i] || '').replace(/^"|"$/g, '').trim();
      obj[cleanH] = cleanVal;
    });
    return obj;
  });
}

async function syncGoogleSheets() {
  const settings = DB.settings();
  if (settings.source !== 'sheets' || !settings.sheets || !settings.sheets.length) {
    toast('No Google Sheets configured. Check Settings.', 'warning');
    return;
  }

  const spinner = document.getElementById('sync-spinner');
  const btnText = document.getElementById('sync-btn-text');

  if (spinner) spinner.style.display = 'inline-block';
  if (btnText) btnText.textContent = 'Syncing...';

  try {
    const allStudents = [];
    const allMarks = {};
    const allAttendance = {};
    const failedClasses = [];

    for (const config of settings.sheets) {
      const sheetId = getSheetId(config.url);
      if (!sheetId) {
        failedClasses.push(`Class ${config.classNum} (Invalid URL)`);
        continue;
      }
      const classNum = config.classNum;

      // 1. Fetch Students
      try {
        const studentsUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Students`;
        const res = await fetch(studentsUrl);
        if (!res.ok) throw new Error('Returned status ' + res.status);
        const text = await res.text();
        const rows = parseCSV(text);
        
        rows.forEach(row => {
          const rollNo = row['Roll No'];
          const name = row['Full Name'] || row['Student Name'];
          if (!rollNo || !name) return;
          allStudents.push({
            id: 'S' + rollNo,
            rollNo: rollNo,
            name: name,
            classNum: classNum,
            gender: row['Gender'] || 'Male',
            dob: row['Date of Birth'] || row['Date of Birth (YYYY-MM-DD)'] || '',
            blood: row['Blood Group'] || '',
            address: row['Address'] || '',
            parent: row['Parent Name'] || row['Parent/Guardian Name'] || '',
            contact: row['Contact'] || row['Contact Number'] || '',
            email: row['Email'] || row['Parent Email'] || '',
            addedOn: new Date().toISOString()
          });
        });
      } catch (err) {
        console.error(`Error syncing students for class ${classNum}:`, err);
        failedClasses.push(`Class ${classNum} (Students)`);
        continue;
      }

      // 2. Fetch Marks
      try {
        const marksUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Marks`;
        const res = await fetch(marksUrl);
        if (!res.ok) throw new Error('Returned status ' + res.status);
        const text = await res.text();
        const rows = parseCSV(text);
        
        rows.forEach(row => {
          const rollNo = row['Roll No'];
          const examType = row['Exam Type'];
          if (!rollNo || !examType) return;
          const studentId = 'S' + rollNo;
          if (!allMarks[studentId]) allMarks[studentId] = {};

          const sm = {};
          const subjects = ['Math', 'Science', 'English', 'History', 'Computer'];
          subjects.forEach(sub => {
            const val = parseFloat(row[sub]);
            if (!isNaN(val)) sm[sub] = Math.min(100, Math.max(0, val));
          });
          if (Object.keys(sm).length > 0) {
            allMarks[studentId][examType] = sm;
          }
        });
      } catch (err) {
        console.error(`Error syncing marks for class ${classNum}:`, err);
        failedClasses.push(`Class ${classNum} (Marks)`);
        continue;
      }

      // 3. Fetch Attendance
      try {
        const attUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Attendance`;
        const res = await fetch(attUrl);
        if (!res.ok) throw new Error('Returned status ' + res.status);
        const text = await res.text();
        const rows = parseCSV(text);
        
        rows.forEach(row => {
          const rollNo = row['Roll No'];
          const date = row['Date'] || row['Date (YYYY-MM-DD)'];
          let status = (row['Status'] || row['Status (Present/Absent/Late)'] || 'present').trim().toLowerCase();
          const remark = row['Remark'] || '';

          if (!rollNo || !date) return;
          const studentId = 'S' + rollNo;
          if (!allAttendance[classNum]) allAttendance[classNum] = {};
          if (!allAttendance[classNum][date]) allAttendance[classNum][date] = {};

          if (status.startsWith('p')) status = 'present';
          else if (status.startsWith('a')) status = 'absent';
          else if (status.startsWith('l')) status = 'late';
          else status = 'present';

          allAttendance[classNum][date][studentId] = status;
          if (remark) {
            allAttendance[classNum][date]['remark_' + studentId] = remark;
          }
        });
      } catch (err) {
        console.error(`Error syncing attendance for class ${classNum}:`, err);
        failedClasses.push(`Class ${classNum} (Attendance)`);
        continue;
      }
    }

    if (failedClasses.length > 0) {
      toast(`Sync failed for: ${failedClasses.join(', ')}. Verify spreadsheet sharing permissions ("Anyone with link can view") and tab names!`, 'error', 6000);
      return;
    }

    // Save to localStorage
    DB.save('students', allStudents);
    DB.save('marks', allMarks);
    DB.save('attendance', allAttendance);

    // Save sync timestamp
    const syncTime = new Date().toLocaleString('en-IN');
    localStorage.setItem('et_sheets_last_synced', syncTime);

    const label = document.getElementById('sheets-sync-status-label');
    if (label) label.textContent = 'Last Synced: ' + syncTime;

    toast('Google Sheets synced successfully!', 'success');

    // Refresh current active view
    const activePage = document.querySelector('.page.active')?.id?.replace('page-', '');
    if (activePage) showPage(activePage);

  } catch (error) {
    console.error('Failed to sync Google Sheets:', error);
    toast('Failed to sync Google Sheets: ' + error.message, 'error');
  } finally {
    if (spinner) spinner.style.display = 'none';
    if (btnText) btnText.textContent = '🔄 Sync Sheets';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Seed demo data on first load
  seedDemoData();

  // Apply data source UI settings on load
  applyDataSourceUI();

  // Update clock
  updateDate();
  setInterval(updateDate, 60000);

  // Init attendance date
  initAttendancePage();

  // Show dashboard
  showPage('dashboard');

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay.open').forEach(m => {
        m.classList.remove('open');
        document.body.style.overflow = '';
      });
    }
  });

  console.log('%c🎓 EduTrack Loaded!', 'color:#6c5ce7;font-size:16px;font-weight:bold;');
  console.log('%cSmart School Student Management System', 'color:#a29bfe;font-size:12px;');
});
