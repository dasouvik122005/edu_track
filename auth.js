/* ============================================================
   EduTrack – Auth Module (Shared by all pages)
   ============================================================ */
'use strict';

const Auth = {
  SESSION_KEY: 'et_session',

  getSession() {
    try { return JSON.parse(sessionStorage.getItem(this.SESSION_KEY) || 'null'); }
    catch { return null; }
  },

  setSession(session) {
    sessionStorage.setItem(this.SESSION_KEY, JSON.stringify(session));
  },

  clearSession() {
    sessionStorage.removeItem(this.SESSION_KEY);
  },

  /* Call at top of admin pages */
  requireAdmin() {
    const s = this.getSession();
    if (!s) { window.location.replace('login.html'); return null; }
    if (s.role !== 'admin') { window.location.replace('teacher.html'); return null; }
    return s;
  },

  /* Call at top of teacher pages */
  requireTeacher() {
    const s = this.getSession();
    if (!s) { window.location.replace('login.html'); return null; }
    if (s.role !== 'teacher') { window.location.replace('index.html'); return null; }
    return s;
  },

  login(username, password) {
    username = (username || '').trim();
    password = (password || '').trim();
    if (!username || !password) return { success: false, error: 'Please enter both username and password.' };

    /* Admin check */
    const settings = window.CONFIG || JSON.parse(localStorage.getItem('et_settings') || '{}');
    const adminUser = settings.adminUsername || 'admin';
    const adminPass = settings.adminPassword || 'admin123';

    if (username === adminUser && password === adminPass) {
      this.setSession({ role: 'admin', userId: 'admin', name: 'Administrator', classNum: null, loginTime: new Date().toISOString() });
      return { success: true, role: 'admin' };
    }

    /* Teacher check */
    const teachers = JSON.parse(localStorage.getItem('et_teachers') || '[]');
    const teacher  = teachers.find(t => t.username === username && t.password === password);

    if (teacher) {
      this.setSession({ role: 'teacher', userId: teacher.id, name: teacher.name, classNum: teacher.classNum, subject: teacher.subject || '', loginTime: new Date().toISOString() });
      return { success: true, role: 'teacher' };
    }

    return { success: false, error: 'Invalid username or password.' };
  },

  logout() {
    this.clearSession();
    window.location.replace('login.html');
  }
};
