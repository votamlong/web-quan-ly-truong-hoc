/**
 * EduCore Portal - Main SPA Dashboard Controller
 * Điều khiển toàn bộ 8 phân hệ theo phân quyền 4 vai trò:
 * Ban Giám Hiệu (Admin), Giáo viên (Teacher), Học sinh (Student), Phụ huynh (Parent).
 */

import { getAppConfig, saveAppConfig, calculateSubjectAverage } from './config.js';
import { apiService } from './apiService.js';
import { requireAuth, logout, ROLE_META, canAccessModule } from './auth.js';
import { getAIConfig, saveAIConfig, generateQuizWithAI, generateOfflineSampleQuiz } from './aiQuizGenerator.js';
import {
  downloadStudentImportTemplate,
  importStudentsFromExcel,
  exportStudentsToExcel,
  exportGradebookToExcel,
  exportTimetableToExcel,
  exportAttendanceToExcel
} from './excelHelper.js';

// ============================================================================
// GLOBAL STATE & UTILITIES
// ============================================================================
let currentUser = null;
let activeModule = 'overview';
let activeCharts = [];

const GRADE_LEVELS = [6, 7, 8, 9, 10, 11, 12];

const viewState = {
  academicTab: 'students',
  studentClassFilter: 'ALL',
  studentSearch: '',
  classGradeFilter: 'ALL',

  timetableTab: 'grid', // 'grid' | 'logs'
  timetableViewBy: 'class', // 'class' | 'teacher'
  timetableClassId: '10A1',
  timetableTeacherId: 'GV01',
  logClassFilter: 'ALL',

  attendanceTab: 'checkin', // 'checkin' | 'discipline'
  attClassId: '10A1',
  attDate: new Date().toISOString().split('T')[0],
  attSession: 'Sáng',
  disciplineClassFilter: 'ALL',

  gradeClassId: '10A1',
  gradeSubjectId: 'TOAN',
  gradeSemester: 'HK1',

  lmsTab: 'materials', // 'materials' | 'ai' | 'exams'
  lmsSubjectFilter: 'ALL',
  aiDraftQuestions: [],
  aiDraftMeta: {
    title: '',
    subjectId: 'TOAN',
    classId: '10A1',
    topic: '',
    sourceContent: '',
    questionCount: 5,
    difficulty: 'Thông hiểu',
    durationMinutes: 15,
    maxViolations: 3,
    gradeTarget: 'tx3'
  },

  portalTab: 'announcements', // 'announcements' | 'assets'
  annCategoryFilter: 'ALL'
};

const NAV_ITEMS = [
  { id: 'overview', label: 'Tổng quan', subtitle: 'Thống kê trực quan & Hoạt động nổi bật', icon: 'layout-dashboard' },
  { id: 'academic', label: 'Học vụ & Danh mục', subtitle: 'Quản lý Khối, Lớp, Học sinh, Giáo viên & Môn học', icon: 'school' },
  { id: 'timetable', label: 'Thời khóa biểu & Sổ đầu bài', subtitle: 'Xếp lịch thông minh chống trùng tiết & Sổ đầu bài điện tử', icon: 'calendar-clock' },
  { id: 'attendance', label: 'Điểm danh & Nề nếp', subtitle: 'Chuyên cần theo buổi & Bảng xếp hạng thi đua', icon: 'clipboard-check' },
  { id: 'gradebook', label: 'Sổ điểm & Phân tích', subtitle: 'Bảng điểm chuẩn TT22, Khóa sổ điểm & Biểu đồ phổ điểm', icon: 'bar-chart-3' },
  { id: 'lms', label: 'Học tập & Trợ lý AI', subtitle: 'Kho học liệu, Giao bài tập, AI soạn đề & Phòng thi trực tuyến', icon: 'sparkles' },
  { id: 'portal', label: 'Bảng tin & Thiết bị', subtitle: 'Thông báo toàn trường & Đăng ký phòng bộ môn, thiết bị', icon: 'megaphone' },
  { id: 'settings', label: 'Cài đặt & Kết nối', subtitle: 'Cấu hình Google Sheets API, AI Key & Sao lưu dữ liệu', icon: 'settings' }
];

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

function initials(name) {
  const parts = String(name || 'EC').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function destroyCharts() {
  activeCharts.forEach(c => {
    try { c.destroy(); } catch {}
  });
  activeCharts = [];
}

function createChart(canvasId, config) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || typeof window.Chart === 'undefined') return null;
  const chart = new window.Chart(canvas.getContext('2d'), config);
  activeCharts.push(chart);
  return chart;
}

// ============================================================================
// TOAST & MODAL SYSTEM
// ============================================================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const styles = {
    success: { icon: 'check-circle-2', cls: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
    error: { icon: 'alert-circle', cls: 'text-rose-600 bg-rose-50 border-rose-200' },
    warning: { icon: 'alert-triangle', cls: 'text-amber-600 bg-amber-50 border-amber-200' },
    info: { icon: 'info', cls: 'text-blue-600 bg-blue-50 border-blue-200' }
  };
  const cfg = styles[type] || styles.info;
  const el = document.createElement('div');
  el.className = `toast-item border ${cfg.cls}`;
  el.innerHTML = `
    <i data-lucide="${cfg.icon}" class="w-5 h-5 shrink-0 mt-0.5"></i>
    <div class="flex-1 text-slate-800 font-medium leading-snug">${esc(message)}</div>
    <button class="text-slate-400 hover:text-slate-600" aria-label="Đóng">
      <i data-lucide="x" class="w-4 h-4"></i>
    </button>
  `;
  const remove = () => {
    el.classList.add('toast-fade-out');
    setTimeout(() => el.remove(), 250);
  };
  el.querySelector('button').addEventListener('click', remove);
  container.appendChild(el);
  if (window.lucide) window.lucide.createIcons({ root: el });
  setTimeout(remove, 4200);
}

function openModal({ title, bodyHtml, maxWidth = 'max-w-xl', footerHtml = '' }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="active-modal-backdrop">
      <div class="modal-box ${maxWidth}" role="dialog" aria-modal="true">
        <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <h3 class="text-base font-extrabold text-slate-900">${esc(title)}</h3>
          <button type="button" id="close-modal-x" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <i data-lucide="x" class="w-5 h-5"></i>
          </button>
        </div>
        <div class="p-5 overflow-y-auto flex-1">${bodyHtml}</div>
        ${footerHtml ? `<div class="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;
  const close = () => closeModal();
  document.getElementById('close-modal-x')?.addEventListener('click', close);
  document.getElementById('active-modal-backdrop')?.addEventListener('click', e => {
    if (e.target.id === 'active-modal-backdrop') close();
  });
  if (window.lucide) window.lucide.createIcons({ root });
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

function confirmDialog(title, message, onConfirm, danger = true) {
  openModal({
    title,
    maxWidth: 'max-w-md',
    bodyHtml: `<p class="text-sm text-slate-600 leading-relaxed">${esc(message)}</p>`,
    footerHtml: `
      <button type="button" id="confirm-cancel-btn" class="btn-secondary text-xs">Hủy bỏ</button>
      <button type="button" id="confirm-ok-btn" class="${danger ? 'btn-danger' : 'btn-primary'} text-xs">Xác nhận</button>
    `
  });
  document.getElementById('confirm-cancel-btn')?.addEventListener('click', closeModal);
  document.getElementById('confirm-ok-btn')?.addEventListener('click', async () => {
    closeModal();
    await onConfirm();
  });
}

// ============================================================================
// INITIALIZATION & NAVIGATION
// ============================================================================
async function initApp() {
  currentUser = requireAuth();
  if (!currentUser) return;

  await apiService.init();
  const cfg = getAppConfig();
  viewState.gradeSemester = cfg.currentSemester || 'HK1';

  // Điều chỉnh bộ lọc mặc định theo vai trò
  if (currentUser.classId) {
    viewState.timetableClassId = currentUser.classId;
    viewState.attClassId = currentUser.classId;
    viewState.gradeClassId = currentUser.classId;
    viewState.aiDraftMeta.classId = currentUser.classId;
  }
  if (currentUser.teacherId) {
    viewState.timetableTeacherId = currentUser.teacherId;
    const teacher = apiService.getCollection('teachers').find(t => t.id === currentUser.teacherId);
    if (teacher?.subjectId) {
      viewState.gradeSubjectId = teacher.subjectId;
      viewState.aiDraftMeta.subjectId = teacher.subjectId;
    }
    if (teacher?.homeroomClass) {
      viewState.attClassId = teacher.homeroomClass;
      viewState.gradeClassId = teacher.homeroomClass;
      viewState.timetableClassId = teacher.homeroomClass;
    }
  }

  hydrateChrome();
  bindChromeEvents();
  renderSidebar();
  navigate('overview');
}

function hydrateChrome() {
  const cfg = getAppConfig();
  const roleInfo = ROLE_META[currentUser.role] || ROLE_META.student;
  const modeInfo = apiService.getModeInfo();

  document.getElementById('sidebar-school-name').textContent = cfg.schoolName;
  document.getElementById('sidebar-academic-year').textContent = `NH ${cfg.academicYear} • ${cfg.currentSemester}`;
  document.getElementById('sidebar-user-name').textContent = currentUser.fullName;

  const avatar = document.getElementById('sidebar-avatar');
  avatar.textContent = initials(currentUser.fullName);
  avatar.style.backgroundColor = currentUser.avatarColor || '#1d4ed8';

  const roleBadge = document.getElementById('sidebar-role-badge');
  roleBadge.textContent = roleInfo.label;
  roleBadge.className = `badge ${roleInfo.badgeClass} text-[10px] py-0.5 px-2`;

  const syncBadge = document.getElementById('sidebar-sync-badge');
  syncBadge.className = `px-3 py-2 rounded-lg text-[11px] font-semibold flex items-center gap-2 ${modeInfo.badgeClass}`;
  syncBadge.innerHTML = `<i data-lucide="database" class="w-3.5 h-3.5 shrink-0"></i><span class="truncate">${esc(modeInfo.label)}</span>`;

  document.getElementById('print-department').textContent = cfg.department;
  document.getElementById('print-school-name').textContent = cfg.schoolName;
}

function bindChromeEvents() {
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('mobile-sidebar-backdrop');
  const toggleSidebar = open => {
    sidebar.classList.toggle('-translate-x-full', !open);
    backdrop.classList.toggle('hidden', !open);
  };

  document.getElementById('open-sidebar-btn')?.addEventListener('click', () => toggleSidebar(true));
  document.getElementById('close-sidebar-btn')?.addEventListener('click', () => toggleSidebar(false));
  backdrop?.addEventListener('click', () => toggleSidebar(false));
  document.getElementById('logout-btn')?.addEventListener('click', logout);
  document.getElementById('header-print-btn')?.addEventListener('click', () => window.print());

  // Global Quick Search
  const searchInput = document.getElementById('global-search-input');
  const searchResults = document.getElementById('global-search-results');
  if (searchInput && searchResults) {
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim().toLowerCase();
      if (q.length < 2) {
        searchResults.classList.add('hidden');
        return;
      }
      const db = apiService.getDB();
      const hits = [];

      if (canAccessModule(currentUser, 'academic')) {
        (db.students || [])
          .filter(s => s.fullName.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) || s.classId.toLowerCase().includes(q))
          .slice(0, 4)
          .forEach(s => hits.push({
            type: 'Học sinh',
            title: `${s.fullName} (${s.classId})`,
            sub: `Mã HS: ${s.id} • PH: ${s.parentName}`,
            action: () => {
              viewState.academicTab = 'students';
              viewState.studentSearch = s.fullName;
              navigate('academic');
            }
          }));

        (db.teachers || [])
          .filter(t => t.fullName.toLowerCase().includes(q) || t.email.toLowerCase().includes(q))
          .slice(0, 3)
          .forEach(t => hits.push({
            type: 'Giáo viên',
            title: t.fullName,
            sub: `${t.email} • ${t.phone}`,
            action: () => {
              viewState.academicTab = 'teachers';
              navigate('academic');
            }
          }));
      }

      if (canAccessModule(currentUser, 'lms')) {
        (db.quizzes || [])
          .filter(qz => qz.title.toLowerCase().includes(q))
          .slice(0, 3)
          .forEach(qz => hits.push({
            type: 'Đề thi',
            title: qz.title,
            sub: `Lớp ${qz.classId} • ${qz.durationMinutes} phút`,
            action: () => {
              viewState.lmsTab = 'exams';
              navigate('lms');
            }
          }));
      }

      (db.announcements || [])
        .filter(a => a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach(a => hits.push({
          type: 'Thông báo',
          title: a.title,
          sub: `${a.category} • ${a.date}`,
          action: () => {
            viewState.portalTab = 'announcements';
            navigate('portal');
          }
        }));

      if (!hits.length) {
        searchResults.innerHTML = `<div class="p-3 text-xs text-slate-500 text-center">Không tìm thấy kết quả phù hợp cho "${esc(q)}"</div>`;
      } else {
        searchResults.innerHTML = hits
          .map((h, i) => `
            <button type="button" data-search-hit="${i}" class="w-full text-left px-3.5 py-2.5 hover:bg-blue-50 transition flex items-start gap-2.5">
              <span class="badge bg-blue-100 text-blue-700 text-[10px] mt-0.5">${esc(h.type)}</span>
              <div class="min-w-0">
                <div class="text-xs font-bold text-slate-800 truncate">${esc(h.title)}</div>
                <div class="text-[11px] text-slate-500 truncate">${esc(h.sub)}</div>
              </div>
            </button>
          `)
          .join('');
        searchResults.querySelectorAll('[data-search-hit]').forEach(btn => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-search-hit'));
            searchResults.classList.add('hidden');
            searchInput.value = '';
            hits[idx]?.action();
          });
        });
      }
      searchResults.classList.remove('hidden');
    });

    document.addEventListener('click', e => {
      if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
        searchResults.classList.add('hidden');
      }
    });
  }
}

function renderSidebar() {
  const nav = document.getElementById('sidebar-nav');
  if (!nav) return;
  const allowed = NAV_ITEMS.filter(item => canAccessModule(currentUser, item.id));
  nav.innerHTML = allowed
    .map(item => `
      <button type="button" class="nav-item ${activeModule === item.id ? 'active' : ''}" data-nav="${item.id}">
        <i data-lucide="${item.icon}" class="w-4 h-4 shrink-0"></i>
        <span class="truncate">${esc(item.label)}</span>
      </button>
    `)
    .join('');

  nav.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigate(btn.getAttribute('data-nav'));
      // Close mobile drawer
      document.getElementById('app-sidebar')?.classList.add('-translate-x-full');
      document.getElementById('mobile-sidebar-backdrop')?.classList.add('hidden');
    });
  });
  if (window.lucide) window.lucide.createIcons();
}

function navigate(moduleId) {
  if (!canAccessModule(currentUser, moduleId)) {
    showToast('Tài khoản của bạn không có quyền truy cập phân hệ này.', 'warning');
    moduleId = 'overview';
  }
  activeModule = moduleId;
  destroyCharts();
  renderSidebar();

  const meta = NAV_ITEMS.find(n => n.id === moduleId) || NAV_ITEMS[0];
  document.getElementById('page-title').textContent = meta.label;
  document.getElementById('page-subtitle').textContent = meta.subtitle;
  document.getElementById('print-doc-title').textContent = meta.label.toUpperCase();
  document.getElementById('print-doc-meta').textContent = `Ngày in: ${new Date().toLocaleDateString('vi-VN')} • Người xuất: ${currentUser.fullName}`;

  const renderers = {
    overview: renderOverview,
    academic: renderAcademic,
    timetable: renderTimetable,
    attendance: renderAttendance,
    gradebook: renderGradebook,
    lms: renderLMS,
    portal: renderPortal,
    settings: renderSettings
  };

  const fn = renderers[moduleId] || renderOverview;
  fn();
  if (window.lucide) window.lucide.createIcons();
}

// Helpers tra cứu nhanh
function getSubjectName(id) {
  return apiService.getCollection('subjects').find(s => s.id === id)?.name || id;
}
function getTeacherName(id) {
  return apiService.getCollection('teachers').find(t => t.id === id)?.fullName || id;
}
function getRoomName(id) {
  return apiService.getCollection('rooms').find(r => r.id === id)?.name || id;
}
function getStudentById(id) {
  return apiService.getCollection('students').find(s => s.id === id);
}

// ============================================================================
// MODULE 1: TỔNG QUAN (DASHBOARD OVERVIEW)
// ============================================================================
function renderOverview() {
  const db = apiService.getDB();
  const cfg = getAppConfig();
  const main = document.getElementById('main-content');
  const isStaff = currentUser.role === 'admin' || currentUser.role === 'teacher';

  if (isStaff) {
    // Tính toán thống kê toàn trường
    const totalStudents = db.students.length;
    const totalTeachers = db.teachers.length;
    const totalClasses = db.classes.length;
    const totalQuizzes = db.quizzes.length;

    // Phổ điểm toàn trường
    const rankCounts = { 'Tốt': 0, 'Khá': 0, 'Đạt': 0, 'Chưa đạt': 0 };
    db.grades.forEach(g => {
      const { avg, rank } = calculateSubjectAverage(g);
      if (avg !== null && rankCounts[rank] !== undefined) rankCounts[rank]++;
    });

    // Điểm thi đua theo lớp (cơ bản 100 điểm + cộng/trừ)
    const classScores = db.classes.map(c => {
      const delta = db.discipline
        .filter(d => d.classId === c.id)
        .reduce((acc, d) => acc + Number(d.points || 0), 0);
      return { classId: c.id, score: 100 + delta };
    }).sort((a, b) => b.score - a.score);

    // Chuyên cần
    const attCounts = { present: 0, excused: 0, unexcused: 0, late: 0 };
    db.attendance.forEach(a => {
      if (attCounts[a.status] !== undefined) attCounts[a.status]++;
    });

    const recentAnns = [...db.announcements]
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.date || '').localeCompare(a.date || ''))
      .slice(0, 3);

    main.innerHTML = `
      <div class="space-y-6">
        <!-- Welcome Banner -->
        <div class="edu-card p-5 sm:p-6 bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 text-white border-none">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div class="text-xs font-semibold uppercase tracking-wider text-sky-200 mb-1">
                ${esc(cfg.schoolName)} • Năm học ${esc(cfg.academicYear)} (${esc(cfg.currentSemester)})
              </div>
              <h2 class="text-xl sm:text-2xl font-extrabold">Xin chào, ${esc(currentUser.fullName)}!</h2>
              <p class="text-sm text-blue-100 mt-1">${esc(currentUser.title || ROLE_META[currentUser.role].label)} — Mọi dữ liệu trường học đã sẵn sàng.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-quick-nav="attendance" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold backdrop-blur-sm transition flex items-center gap-1.5">
                <i data-lucide="clipboard-check" class="w-4 h-4"></i> Điểm danh ngay
              </button>
              <button type="button" data-quick-nav="gradebook" class="px-3.5 py-2 rounded-xl bg-white text-blue-700 hover:bg-blue-50 text-xs font-bold shadow transition flex items-center gap-1.5">
                <i data-lucide="book-open" class="w-4 h-4"></i> Mở Sổ điểm
              </button>
              <button type="button" data-quick-nav="lms" class="px-3.5 py-2 rounded-xl bg-sky-900/40 hover:bg-sky-900/60 text-xs font-bold border border-white/20 transition flex items-center gap-1.5">
                <i data-lucide="sparkles" class="w-4 h-4"></i> Trợ lý AI Soạn đề
              </button>
            </div>
          </div>
        </div>

        <!-- KPI Row -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="edu-card edu-card-hover p-5">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs font-bold text-slate-500 uppercase">Tổng Học sinh</span>
              <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"><i data-lucide="users" class="w-5 h-5"></i></div>
            </div>
            <div class="text-3xl font-extrabold text-slate-900">${totalStudents}</div>
            <div class="text-xs text-emerald-600 font-semibold mt-1">Đang theo học tại ${totalClasses} lớp</div>
          </div>

          <div class="edu-card edu-card-hover p-5">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs font-bold text-slate-500 uppercase">Đội ngũ Giáo viên</span>
              <div class="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center"><i data-lucide="user-check" class="w-5 h-5"></i></div>
            </div>
            <div class="text-3xl font-extrabold text-slate-900">${totalTeachers}</div>
            <div class="text-xs text-slate-500 font-medium mt-1">${db.subjects.length} bộ môn • ${db.rooms.length} phòng học</div>
          </div>

          <div class="edu-card edu-card-hover p-5">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs font-bold text-slate-500 uppercase">Đề thi & Học liệu</span>
              <div class="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><i data-lucide="sparkles" class="w-5 h-5"></i></div>
            </div>
            <div class="text-3xl font-extrabold text-slate-900">${totalQuizzes} / ${db.materials.length}</div>
            <div class="text-xs text-indigo-600 font-semibold mt-1">${db.quizResults.length} lượt thi đã chấm tự động</div>
          </div>

          <div class="edu-card edu-card-hover p-5">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs font-bold text-slate-500 uppercase">Dẫn đầu Thi đua</span>
              <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><i data-lucide="trophy" class="w-5 h-5"></i></div>
            </div>
            <div class="text-3xl font-extrabold text-emerald-700">Lớp ${esc(classScores[0]?.classId || '—')}</div>
            <div class="text-xs text-slate-500 font-medium mt-1">${classScores[0]?.score || 100} điểm thi đua tuần</div>
          </div>
        </div>

        <!-- Charts Row -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div class="edu-card p-5 lg:col-span-5">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-extrabold text-slate-800">Phổ xếp loại Học lực toàn trường</h3>
              <span class="badge bg-blue-50 text-blue-700">Thông tư 22</span>
            </div>
            <div class="h-64"><canvas id="chart-overview-grades"></canvas></div>
          </div>

          <div class="edu-card p-5 lg:col-span-4">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-extrabold text-slate-800">Bảng xếp hạng Thi đua các lớp</h3>
              <span class="badge bg-emerald-50 text-emerald-700">Điểm nền 100</span>
            </div>
            <div class="h-64"><canvas id="chart-overview-emulation"></canvas></div>
          </div>

          <div class="edu-card p-5 lg:col-span-3">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-extrabold text-slate-800">Tỷ lệ Chuyên cần</h3>
              <span class="badge bg-slate-100 text-slate-600">Gần đây</span>
            </div>
            <div class="h-64"><canvas id="chart-overview-att"></canvas></div>
          </div>
        </div>

        <!-- Bottom: Announcements + Pending Equipment Bookings -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div class="edu-card p-5">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <i data-lucide="megaphone" class="w-4 h-4 text-blue-600"></i> Thông báo mới nhất
              </h3>
              <button type="button" data-quick-nav="portal" class="text-xs font-bold text-blue-600 hover:underline">Xem tất cả →</button>
            </div>
            <div class="space-y-3">
              ${recentAnns.map(a => `
                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="badge bg-blue-100 text-blue-700">${a.pinned ? '📌 ' : ''}${esc(a.category)}</span>
                    <span class="text-xs text-slate-400">${esc(a.date)}</span>
                  </div>
                  <div class="text-sm font-bold text-slate-800">${esc(a.title)}</div>
                  <p class="text-xs text-slate-500 mt-1 line-clamp-2">${esc(a.content)}</p>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="edu-card p-5">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <i data-lucide="monitor" class="w-4 h-4 text-sky-600"></i> Lịch mượn Phòng bộ môn & Thiết bị
              </h3>
              <button type="button" data-quick-nav="portal" class="text-xs font-bold text-blue-600 hover:underline">Quản lý →</button>
            </div>
            <div class="space-y-2.5">
              ${db.assetBookings.slice(0, 4).map(b => `
                <div class="p-3 rounded-xl border border-slate-100 flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="text-sm font-bold text-slate-800 truncate">${esc(b.assetName)}</div>
                    <div class="text-xs text-slate-500">${esc(b.teacherName)} • Lớp ${esc(b.classId)} • ${esc(b.date)} (${esc(b.period)})</div>
                  </div>
                  <span class="badge ${b.status === 'Đã duyệt' ? 'bg-emerald-100 text-emerald-700' : b.status === 'Chờ duyệt' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}">${esc(b.status)}</span>
                </div>
              `).join('') || '<p class="text-xs text-slate-400">Chưa có lượt đăng ký thiết bị nào.</p>'}
            </div>
          </div>
        </div>
      </div>
    `;

    createChart('chart-overview-grades', {
      type: 'bar',
      data: {
        labels: ['Tốt (≥8.0)', 'Khá (6.5-7.9)', 'Đạt (5.0-6.4)', 'Chưa đạt (<5.0)'],
        datasets: [{
          label: 'Số lượt môn',
          data: [rankCounts['Tốt'], rankCounts['Khá'], rankCounts['Đạt'], rankCounts['Chưa đạt']],
          backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444'],
          borderRadius: 8
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
    });

    createChart('chart-overview-emulation', {
      type: 'bar',
      data: {
        labels: classScores.map(c => `Lớp ${c.classId}`),
        datasets: [{
          label: 'Điểm thi đua',
          data: classScores.map(c => c.score),
          backgroundColor: '#2563eb',
          borderRadius: 8
        }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { suggestedMin: 90 } } }
    });

    createChart('chart-overview-att', {
      type: 'doughnut',
      data: {
        labels: ['Có mặt', 'Vắng CP', 'Vắng KP', 'Đi muộn'],
        datasets: [{
          data: [attCounts.present, attCounts.excused, attCounts.unexcused, attCounts.late],
          backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#0ea5e9'],
          borderWidth: 0
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '65%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } } }
    });
  } else {
    // Giao diện Tổng quan riêng cho HỌC SINH & PHỤ HUYNH
    const student = getStudentById(currentUser.studentId) || db.students[0];
    const myGrades = db.grades.filter(g => g.studentId === student.id);
    const subjectAvgs = myGrades.map(g => ({
      subject: getSubjectName(g.subjectId),
      ...calculateSubjectAverage(g),
      comment: g.comment
    })).filter(x => x.avg !== null);

    const overallGPA = subjectAvgs.length
      ? (subjectAvgs.reduce((a, b) => a + b.avg, 0) / subjectAvgs.length).toFixed(2)
      : '—';

    const myAtt = db.attendance.filter(a => a.studentId === student.id);
    const presentCount = myAtt.filter(a => a.status === 'present').length;
    const myDiscipline = db.discipline.filter(d => d.studentId === student.id);
    const discTotal = myDiscipline.reduce((a, d) => a + Number(d.points || 0), 0);
    const pendingQuizzes = db.quizzes.filter(q => q.classId === student.classId || q.classId === 'ALL');

    main.innerHTML = `
      <div class="space-y-6">
        <div class="edu-card p-6 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white border-none">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div class="text-xs font-semibold uppercase tracking-wider text-emerald-100 mb-1">
                ${currentUser.role === 'parent' ? 'Cổng Phụ huynh theo dõi học tập' : 'Cổng Học sinh thông minh'}
              </div>
              <h2 class="text-2xl font-extrabold">${esc(currentUser.fullName)}</h2>
              <p class="text-sm text-emerald-50 mt-1">
                Học sinh: <strong>${esc(student.fullName)}</strong> • Lớp <strong>${esc(student.classId)}</strong> • Mã HS: ${esc(student.id)}
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-quick-nav="gradebook" class="px-4 py-2 rounded-xl bg-white text-emerald-700 font-bold text-xs shadow hover:bg-emerald-50 transition">
                Xem Bảng điểm chi tiết
              </button>
              ${currentUser.role === 'student' ? `
                <button type="button" data-quick-nav="lms" class="px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs border border-white/25 transition">
                  Vào Phòng thi & Bài tập
                </button>
              ` : ''}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="edu-card p-5">
            <div class="text-xs font-bold text-slate-500 uppercase mb-2">Điểm TB Chung (${esc(cfg.currentSemester)})</div>
            <div class="text-3xl font-extrabold text-blue-700">${overallGPA}</div>
            <div class="text-xs text-slate-500 mt-1">Tính trên ${subjectAvgs.length} môn có điểm</div>
          </div>
          <div class="edu-card p-5">
            <div class="text-xs font-bold text-slate-500 uppercase mb-2">Chuyên cần</div>
            <div class="text-3xl font-extrabold text-emerald-600">${presentCount}/${myAtt.length || 1}</div>
            <div class="text-xs text-slate-500 mt-1">Buổi có mặt gần đây</div>
          </div>
          <div class="edu-card p-5">
            <div class="text-xs font-bold text-slate-500 uppercase mb-2">Điểm Nề nếp / Thi đua</div>
            <div class="text-3xl font-extrabold ${discTotal >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${discTotal >= 0 ? '+' : ''}${discTotal}</div>
            <div class="text-xs text-slate-500 mt-1">${myDiscipline.length} lượt ghi nhận</div>
          </div>
          <div class="edu-card p-5">
            <div class="text-xs font-bold text-slate-500 uppercase mb-2">Bài kiểm tra Online</div>
            <div class="text-3xl font-extrabold text-indigo-600">${pendingQuizzes.length}</div>
            <div class="text-xs text-slate-500 mt-1">Đề thi mở cho lớp ${esc(student.classId)}</div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div class="edu-card p-5 lg:col-span-7">
            <h3 class="text-sm font-extrabold text-slate-800 mb-4">Biểu đồ Kết quả Học tập theo Môn học</h3>
            <div class="h-64"><canvas id="chart-student-subjects"></canvas></div>
          </div>

          <div class="edu-card p-5 lg:col-span-5">
            <h3 class="text-sm font-extrabold text-slate-800 mb-3">Nhận xét Giáo viên & Nề nếp gần đây</h3>
            <div class="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              ${myDiscipline.map(d => `
                <div class="p-3 rounded-xl ${d.points >= 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-rose-50 border-rose-100'} border">
                  <div class="flex items-center justify-between text-xs font-bold mb-0.5">
                    <span class="${d.points >= 0 ? 'text-emerald-700' : 'text-rose-700'}">${d.points >= 0 ? `+${d.points} điểm thưởng` : `${d.points} điểm trừ`}</span>
                    <span class="text-slate-400">${esc(d.date)}</span>
                  </div>
                  <div class="text-xs text-slate-700">${esc(d.reason)}</div>
                  <div class="text-[11px] text-slate-400 mt-1">Ghi nhận bởi: ${esc(d.recordedBy)}</div>
                </div>
              `).join('')}
              ${subjectAvgs.filter(s => s.comment).slice(0, 3).map(s => `
                <div class="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
                  <div class="text-xs font-bold text-blue-800">Môn ${esc(s.subject)} (ĐTB: ${s.avg})</div>
                  <div class="text-xs text-slate-700 mt-0.5">${esc(s.comment)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    createChart('chart-student-subjects', {
      type: 'bar',
      data: {
        labels: subjectAvgs.map(s => s.subject),
        datasets: [{
          label: 'Điểm TB Môn',
          data: subjectAvgs.map(s => s.avg),
          backgroundColor: '#2563eb',
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, max: 10 } }
      }
    });
  }

  main.querySelectorAll('[data-quick-nav]').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-quick-nav')));
  });
}

// ============================================================================
// MODULE 2: HỌC VỤ & DANH MỤC (ACADEMIC MANAGEMENT + EXCEL IMPORT/EXPORT)
// ============================================================================
function renderAcademic() {
  const db = apiService.getDB();
  const main = document.getElementById('main-content');
  const isAdmin = currentUser.role === 'admin';

  main.innerHTML = `
    <div class="space-y-5">
      <!-- Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-3 tab-bar">
        <div class="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl overflow-x-auto">
          <button class="tab-btn ${viewState.academicTab === 'students' ? 'active' : ''}" data-acad-tab="students">Học sinh (${db.students.length})</button>
          <button class="tab-btn ${viewState.academicTab === 'classes' ? 'active' : ''}" data-acad-tab="classes">Khối & Lớp (${db.classes.length})</button>
          <button class="tab-btn ${viewState.academicTab === 'teachers' ? 'active' : ''}" data-acad-tab="teachers">Giáo viên (${db.teachers.length})</button>
          <button class="tab-btn ${viewState.academicTab === 'subjects' ? 'active' : ''}" data-acad-tab="subjects">Môn học & Phòng (${db.subjects.length})</button>
        </div>
      </div>

      <div id="academic-tab-body"></div>
    </div>
  `;

  main.querySelectorAll('[data-acad-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      viewState.academicTab = btn.getAttribute('data-acad-tab');
      renderAcademic();
      if (window.lucide) window.lucide.createIcons();
    });
  });

  const body = document.getElementById('academic-tab-body');

  if (viewState.academicTab === 'students') {
    const filtered = db.students.filter(s => {
      const matchClass = viewState.studentClassFilter === 'ALL' || s.classId === viewState.studentClassFilter;
      const q = viewState.studentSearch.trim().toLowerCase();
      const matchQ = !q || s.fullName.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) || (s.parentName || '').toLowerCase().includes(q);
      return matchClass && matchQ;
    });

    body.innerHTML = `
      <div class="edu-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5 flex-1">
            <select id="student-class-filter" class="edu-select w-40">
              <option value="ALL">Tất cả các lớp</option>
              ${db.classes.map(c => `<option value="${esc(c.id)}" ${viewState.studentClassFilter === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
            </select>
            <input id="student-search-box" type="text" value="${esc(viewState.studentSearch)}" placeholder="Tìm theo tên, mã HS, phụ huynh..." class="edu-input w-64" />
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="btn-dl-student-tpl" class="btn-secondary text-xs">
              <i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Tải mẫu Excel
            </button>
            <label class="btn-secondary text-xs cursor-pointer">
              <i data-lucide="upload" class="w-4 h-4"></i> Nhập Excel (.xlsx)
              <input type="file" id="input-import-students" accept=".xlsx,.xls,.csv" class="hidden" />
            </label>
            <button type="button" id="btn-export-students" class="btn-success text-xs">
              <i data-lucide="download" class="w-4 h-4"></i> Xuất Excel
            </button>
            <button type="button" id="btn-add-student" class="btn-primary text-xs">
              <i data-lucide="plus" class="w-4 h-4"></i> Thêm học sinh
            </button>
          </div>
        </div>

        <div class="edu-table-wrap">
          <table class="edu-table">
            <thead>
              <tr>
                <th>Mã HS</th>
                <th>Họ và tên</th>
                <th>Lớp</th>
                <th>Giới tính</th>
                <th>Ngày sinh</th>
                <th>Phụ huynh & SĐT</th>
                <th>Trạng thái</th>
                <th class="text-right no-print">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(s => `
                <tr>
                  <td class="font-mono text-xs font-bold text-blue-700">${esc(s.id)}</td>
                  <td class="font-bold text-slate-800">${esc(s.fullName)}</td>
                  <td><span class="badge bg-blue-50 text-blue-700">${esc(s.classId)}</span></td>
                  <td>${esc(s.gender)}</td>
                  <td class="text-xs text-slate-600">${esc(s.dob)}</td>
                  <td class="text-xs">
                    <div class="font-semibold text-slate-700">${esc(s.parentName)}</div>
                    <div class="text-slate-400">${esc(s.parentPhone)}</div>
                  </td>
                  <td><span class="badge bg-emerald-100 text-emerald-700">${esc(s.status || 'Đang học')}</span></td>
                  <td class="text-right no-print">
                    <div class="inline-flex gap-1">
                      <button type="button" data-edit-student="${esc(s.id)}" class="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50" title="Sửa"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                      ${isAdmin ? `<button type="button" data-del-student="${esc(s.id)}" class="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50" title="Xóa"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') || `<tr><td colspan="8" class="text-center py-8 text-slate-400">Không có học sinh nào khớp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('student-class-filter')?.addEventListener('change', e => {
      viewState.studentClassFilter = e.target.value;
      renderAcademic();
    });
    document.getElementById('student-search-box')?.addEventListener('input', e => {
      viewState.studentSearch = e.target.value;
      renderAcademic();
    });
    document.getElementById('btn-dl-student-tpl')?.addEventListener('click', () => {
      downloadStudentImportTemplate();
      showToast('Đã tải xuống file Excel mẫu nhập danh sách học sinh!', 'success');
    });
    document.getElementById('btn-export-students')?.addEventListener('click', () => {
      exportStudentsToExcel(filtered, viewState.studentClassFilter);
      showToast(`Đã xuất ${filtered.length} học sinh ra file Excel!`, 'success');
    });
    document.getElementById('input-import-students')?.addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const imported = await importStudentsFromExcel(file);
        const existing = [...db.students];
        let added = 0;
        let updated = 0;
        imported.forEach(item => {
          const idx = existing.findIndex(x => x.id === item.id);
          if (idx >= 0) { existing[idx] = item; updated++; }
          else { existing.push(item); added++; }
        });
        await apiService.saveCollection('students', existing);
        showToast(`Nhập Excel thành công: +${added} học sinh mới, cập nhật ${updated} học sinh.`, 'success');
        renderAcademic();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        e.target.value = '';
      }
    });

    document.getElementById('btn-add-student')?.addEventListener('click', () => openStudentModal(null));
    body.querySelectorAll('[data-edit-student]').forEach(btn => {
      btn.addEventListener('click', () => {
        const st = db.students.find(x => x.id === btn.getAttribute('data-edit-student'));
        if (st) openStudentModal(st);
      });
    });
    body.querySelectorAll('[data-del-student]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-student');
        confirmDialog('Xóa học sinh', `Bạn chắc chắn muốn xóa học sinh mã ${id} khỏi danh sách?`, async () => {
          await apiService.remove('students', id);
          showToast('Đã xóa học sinh khỏi hệ thống.', 'info');
          renderAcademic();
        });
      });
    });
  } else if (viewState.academicTab === 'classes') {
    const filteredClasses = [...db.classes]
      .filter(c => viewState.classGradeFilter === 'ALL' || Number(c.gradeLevel) === Number(viewState.classGradeFilter))
      .sort((a, b) => Number(a.gradeLevel) - Number(b.gradeLevel) || String(a.name).localeCompare(String(b.name)));

    body.innerHTML = `
      <div class="edu-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <h3 class="text-sm font-extrabold text-slate-800">Danh sách Khối & Lớp học (Khối 6 - 12)</h3>
            <select id="class-grade-filter" class="edu-select w-36">
              <option value="ALL">Tất cả khối</option>
              ${GRADE_LEVELS.map(g => `<option value="${g}" ${String(viewState.classGradeFilter) === String(g) ? 'selected' : ''}>Khối ${g}</option>`).join('')}
            </select>
          </div>
          ${isAdmin ? `<button type="button" id="btn-add-class" class="btn-primary text-xs"><i data-lucide="plus" class="w-4 h-4"></i> Thêm lớp mới</button>` : ''}
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          ${filteredClasses.map(c => {
            const count = db.students.filter(s => s.classId === c.id).length;
            return `
              <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-lg font-extrabold text-blue-700">Lớp ${esc(c.name)}</span>
                  <span class="badge bg-blue-100 text-blue-700">Khối ${c.gradeLevel}</span>
                </div>
                <div class="text-xs text-slate-600 space-y-1">
                  <div><strong>GVCN:</strong> ${esc(getTeacherName(c.homeroomTeacherId))}</div>
                  <div><strong>Phòng cố định:</strong> ${esc(getRoomName(c.roomId))}</div>
                  <div><strong>Sĩ số hiện tại:</strong> ${count} / ${c.capacity} HS</div>
                  <div class="text-slate-500 italic">${esc(c.note || '')}</div>
                </div>
                ${isAdmin ? `
                  <div class="pt-2 border-t border-slate-200 flex justify-end gap-3">
                    <button type="button" data-edit-class="${esc(c.id)}" class="text-xs font-bold text-blue-600 hover:underline">Sửa</button>
                    <button type="button" data-del-class="${esc(c.id)}" class="text-xs font-bold text-rose-600 hover:underline">Xóa lớp</button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('') || `<div class="col-span-full text-center py-8 text-xs text-slate-400">Chưa có lớp học nào thuộc khối đã chọn.</div>`}
        </div>
      </div>
    `;
    document.getElementById('class-grade-filter')?.addEventListener('change', e => {
      viewState.classGradeFilter = e.target.value;
      renderAcademic();
    });
    document.getElementById('btn-add-class')?.addEventListener('click', () => openClassModal(null));
    body.querySelectorAll('[data-edit-class]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cls = db.classes.find(x => x.id === btn.getAttribute('data-edit-class'));
        if (cls) openClassModal(cls);
      });
    });
    body.querySelectorAll('[data-del-class]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-class');
        confirmDialog('Xóa lớp học', `Xác nhận xóa lớp ${id}?`, async () => {
          await apiService.remove('classes', id);
          showToast(`Đã xóa lớp ${id}.`, 'info');
          renderAcademic();
        });
      });
    });
  } else if (viewState.academicTab === 'teachers') {
    body.innerHTML = `
      <div class="edu-card p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-extrabold text-slate-800">Danh sách Đội ngũ Giáo viên</h3>
          ${isAdmin ? `<button type="button" id="btn-add-teacher" class="btn-primary text-xs"><i data-lucide="plus" class="w-4 h-4"></i> Thêm giáo viên</button>` : ''}
        </div>
        <div class="edu-table-wrap">
          <table class="edu-table">
            <thead>
              <tr>
                <th>Mã GV</th>
                <th>Họ và tên</th>
                <th>Bộ môn giảng dạy</th>
                <th>Chủ nhiệm</th>
                <th>Trình độ</th>
                <th>Liên hệ</th>
                ${isAdmin ? '<th class="text-right">Thao tác</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${db.teachers.map(t => `
                <tr>
                  <td class="font-mono text-xs font-bold text-sky-700">${esc(t.id)}</td>
                  <td class="font-bold text-slate-800">${esc(t.fullName)}</td>
                  <td><span class="badge bg-sky-100 text-sky-800">${esc(getSubjectName(t.subjectId))}</span></td>
                  <td>${t.homeroomClass ? `<span class="badge bg-blue-100 text-blue-700">Lớp ${esc(t.homeroomClass)}</span>` : '<span class="text-xs text-slate-400">—</span>'}</td>
                  <td class="text-xs text-slate-600">${esc(t.degree || 'Cử nhân')}</td>
                  <td class="text-xs">
                    <div>${esc(t.email)}</div>
                    <div class="text-slate-400">${esc(t.phone)}</div>
                  </td>
                  ${isAdmin ? `<td class="text-right"><button type="button" data-del-teacher="${esc(t.id)}" class="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button></td>` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('btn-add-teacher')?.addEventListener('click', openTeacherModal);
    body.querySelectorAll('[data-del-teacher]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-teacher');
        confirmDialog('Xóa giáo viên', `Xác nhận xóa giáo viên mã ${id}?`, async () => {
          await apiService.remove('teachers', id);
          showToast('Đã xóa giáo viên.', 'info');
          renderAcademic();
        });
      });
    });
  } else {
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="edu-card p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-slate-800">Danh mục Môn học</h3>
            ${isAdmin ? `<button type="button" id="btn-add-subject" class="btn-primary text-xs"><i data-lucide="plus" class="w-4 h-4"></i> Thêm môn</button>` : ''}
          </div>
          <div class="edu-table-wrap">
            <table class="edu-table">
              <thead><tr><th>Mã</th><th>Tên môn học</th><th>Tổ chuyên môn</th><th>Số tiết/tuần</th></tr></thead>
              <tbody>
                ${db.subjects.map(s => `
                  <tr>
                    <td class="font-mono text-xs font-bold">${esc(s.id)}</td>
                    <td class="font-bold text-slate-800">${esc(s.name)}</td>
                    <td class="text-xs text-slate-600">${esc(s.department)}</td>
                    <td><span class="badge bg-blue-50 text-blue-700">${s.periodsPerWeek} tiết</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="edu-card p-5 space-y-3">
          <h3 class="text-sm font-extrabold text-slate-800">Phòng học & Phòng bộ môn</h3>
          <div class="edu-table-wrap">
            <table class="edu-table">
              <thead><tr><th>Mã phòng</th><th>Tên phòng</th><th>Loại</th><th>Vị trí</th><th>Sức chứa</th></tr></thead>
              <tbody>
                ${db.rooms.map(r => `
                  <tr>
                    <td class="font-mono text-xs font-bold">${esc(r.id)}</td>
                    <td class="font-bold text-slate-800">${esc(r.name)}</td>
                    <td><span class="badge bg-slate-100 text-slate-700">${esc(r.type)}</span></td>
                    <td class="text-xs text-slate-600">${esc(r.building)}</td>
                    <td class="text-xs font-semibold">${r.capacity} chỗ</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-add-subject')?.addEventListener('click', openSubjectModal);
  }
}

function openStudentModal(student) {
  const db = apiService.getDB();
  const isEdit = Boolean(student);
  openModal({
    title: isEdit ? `Cập nhật Học sinh: ${student.fullName}` : 'Thêm Học sinh mới',
    bodyHtml: `
      <form id="form-student" class="space-y-3.5">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Mã học sinh *</label>
            <input name="id" required ${isEdit ? 'readonly' : ''} value="${esc(student?.id || `HS2026${String(db.students.length + 1).padStart(3, '0')}`)}" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Lớp *</label>
            <select name="classId" class="edu-select">
              ${db.classes.map(c => `<option value="${esc(c.id)}" ${student?.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Họ và tên học sinh *</label>
          <input name="fullName" required value="${esc(student?.fullName || '')}" placeholder="Nguyễn Văn A" class="edu-input" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Giới tính</label>
            <select name="gender" class="edu-select">
              <option value="Nam" ${student?.gender === 'Nam' ? 'selected' : ''}>Nam</option>
              <option value="Nữ" ${student?.gender === 'Nữ' ? 'selected' : ''}>Nữ</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Ngày sinh</label>
            <input name="dob" type="date" value="${esc(student?.dob || '2011-01-01')}" class="edu-input" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Họ tên Phụ huynh</label>
            <input name="parentName" value="${esc(student?.parentName || '')}" placeholder="Ông/Bà..." class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">SĐT Phụ huynh</label>
            <input name="parentPhone" value="${esc(student?.parentPhone || '')}" placeholder="090..." class="edu-input" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-student-modal" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Lưu hồ sơ học sinh</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-student-modal')?.addEventListener('click', closeModal);
  document.getElementById('form-student')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      id: fd.get('id').trim(),
      fullName: fd.get('fullName').trim(),
      classId: fd.get('classId'),
      gender: fd.get('gender'),
      dob: fd.get('dob'),
      parentName: fd.get('parentName').trim() || 'Chưa cập nhật',
      parentPhone: fd.get('parentPhone').trim() || 'Chưa cập nhật',
      status: 'Đang học'
    };
    await apiService.upsert('students', payload);
    closeModal();
    showToast(isEdit ? 'Đã cập nhật hồ sơ học sinh!' : 'Đã thêm học sinh mới!', 'success');
    renderAcademic();
  });
}

function openClassModal(cls = null) {
  const db = apiService.getDB();
  const isEdit = Boolean(cls);
  const selectedGrade = Number(cls?.gradeLevel || (viewState.classGradeFilter !== 'ALL' ? viewState.classGradeFilter : 6));
  openModal({
    title: isEdit ? `Cập nhật Lớp ${cls.name}` : 'Tạo Lớp học mới (Khối 6 - 12)',
    bodyHtml: `
      <form id="form-class" class="space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Tên lớp *</label>
            <input name="name" id="cls-name-inp" required ${isEdit ? 'readonly' : ''} value="${esc(cls?.name || '')}" placeholder="VD: 6A1, 9A2, 10A1" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Khối</label>
            <select name="gradeLevel" id="cls-grade-sel" class="edu-select">
              ${GRADE_LEVELS.map(g => `<option value="${g}" ${selectedGrade === g ? 'selected' : ''}>Khối ${g}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Sĩ số tối đa</label>
            <input name="capacity" type="number" min="10" max="60" value="${Number(cls?.capacity || 40)}" class="edu-input" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">GV Chủ nhiệm</label>
            <select name="homeroomTeacherId" class="edu-select">
              ${db.teachers.map(t => `<option value="${esc(t.id)}" ${cls?.homeroomTeacherId === t.id ? 'selected' : ''}>${esc(t.fullName)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Phòng học</label>
            <select name="roomId" class="edu-select">
              ${db.rooms.map(r => `<option value="${esc(r.id)}" ${cls?.roomId === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Ghi chú lớp</label>
          <input name="note" value="${esc(cls?.note || '')}" placeholder="VD: Lớp mũi nhọn / Lớp chọn..." class="edu-input" />
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-cls" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">${isEdit ? 'Lưu thay đổi' : 'Tạo lớp'}</button>
        </div>
      </form>
    `
  });

  // Tự động chọn Khối tương ứng khi gõ tên lớp (VD: "6A1" -> Khối 6, "9B" -> Khối 9, "11A2" -> Khối 11)
  if (!isEdit) {
    document.getElementById('cls-name-inp')?.addEventListener('input', e => {
      const m = e.target.value.trim().match(/^(1[0-2]|[6-9])/);
      if (m) {
        const sel = document.getElementById('cls-grade-sel');
        if (sel) sel.value = m[1];
      }
    });
  }

  document.getElementById('cancel-cls')?.addEventListener('click', closeModal);
  document.getElementById('form-class')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = fd.get('name').trim().toUpperCase();
    await apiService.upsert('classes', {
      id: isEdit ? cls.id : name,
      name,
      gradeLevel: Number(fd.get('gradeLevel')),
      homeroomTeacherId: fd.get('homeroomTeacherId'),
      roomId: fd.get('roomId'),
      capacity: Number(fd.get('capacity') || 40),
      note: fd.get('note').trim()
    });
    closeModal();
    showToast(isEdit ? `Đã cập nhật lớp ${name}!` : `Đã tạo lớp ${name} (Khối ${fd.get('gradeLevel')})!`, 'success');
    renderAcademic();
  });
}

function openTeacherModal() {
  const db = apiService.getDB();
  openModal({
    title: 'Thêm Giáo viên mới',
    bodyHtml: `
      <form id="form-teacher" class="space-y-3">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Mã GV *</label>
            <input name="id" required value="GV0${db.teachers.length + 1}" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Bộ môn</label>
            <select name="subjectId" class="edu-select">
              ${db.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Họ và tên *</label>
          <input name="fullName" required placeholder="Nguyễn Thị B" class="edu-input" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Email</label>
            <input name="email" type="email" placeholder="gv@educore.edu.vn" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Số điện thoại</label>
            <input name="phone" placeholder="0912..." class="edu-input" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-tea" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Lưu giáo viên</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-tea')?.addEventListener('click', closeModal);
  document.getElementById('form-teacher')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('teachers', {
      id: fd.get('id').trim().toUpperCase(),
      fullName: fd.get('fullName').trim(),
      subjectId: fd.get('subjectId'),
      email: fd.get('email').trim(),
      phone: fd.get('phone').trim(),
      homeroomClass: '',
      degree: 'Cử nhân'
    });
    closeModal();
    showToast('Đã thêm giáo viên mới!', 'success');
    renderAcademic();
  });
}

function openSubjectModal() {
  openModal({
    title: 'Thêm Môn học mới',
    maxWidth: 'max-w-md',
    bodyHtml: `
      <form id="form-subject" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Mã môn *</label>
          <input name="id" required placeholder="VD: SINH" class="edu-input" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tên môn học *</label>
          <input name="name" required placeholder="Sinh học" class="edu-input" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Tổ chuyên môn</label>
            <input name="department" value="Tự nhiên" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Số tiết/tuần</label>
            <input name="periodsPerWeek" type="number" min="1" max="10" value="2" class="edu-input" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-sub" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Thêm môn</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-sub')?.addEventListener('click', closeModal);
  document.getElementById('form-subject')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('subjects', {
      id: fd.get('id').trim().toUpperCase(),
      name: fd.get('name').trim(),
      department: fd.get('department').trim(),
      periodsPerWeek: Number(fd.get('periodsPerWeek') || 2),
      color: '#2563eb'
    });
    closeModal();
    showToast('Đã thêm môn học mới!', 'success');
    renderAcademic();
  });
}

// ============================================================================
// MODULE 3: THỜI KHÓA BIỂU THÔNG MINH & SỔ ĐẦU BÀI ĐIỆN TỬ
// ============================================================================
function detectTimetableConflicts(allSlots, candidate, ignoreId = null) {
  const conflicts = [];
  allSlots.forEach(s => {
    if (ignoreId && s.id === ignoreId) return;
    if (Number(s.day) !== Number(candidate.day) || Number(s.period) !== Number(candidate.period)) return;
    if (s.classId === candidate.classId) {
      conflicts.push(`Trùng tiết lớp ${s.classId} (đang học môn ${getSubjectName(s.subjectId)}).`);
    }
    if (s.teacherId === candidate.teacherId) {
      conflicts.push(`Trùng lịch Giáo viên ${getTeacherName(s.teacherId)} (đang dạy lớp ${s.classId} tại ${getRoomName(s.roomId)}).`);
    }
    if (s.roomId === candidate.roomId) {
      conflicts.push(`Trùng phòng học ${getRoomName(s.roomId)} (đang được lớp ${s.classId} sử dụng).`);
    }
  });
  return conflicts;
}

function ensureValidClassSelection(db) {
  const classes = db.classes || [];
  if (!classes.length) return;
  const ids = new Set(classes.map(c => c.id));
  if (!ids.has(viewState.timetableClassId)) viewState.timetableClassId = classes[0].id;
  if (!ids.has(viewState.attClassId)) viewState.attClassId = classes[0].id;
  if (!ids.has(viewState.gradeClassId)) viewState.gradeClassId = classes[0].id;
}

function renderTimetable() {
  const db = apiService.getDB();
  ensureValidClassSelection(db);
  const cfg = getAppConfig();
  const main = document.getElementById('main-content');
  const isAdmin = currentUser.role === 'admin';
  const isStaff = isAdmin || currentUser.role === 'teacher';

  main.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 tab-bar">
        <div class="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
          <button class="tab-btn ${viewState.timetableTab === 'grid' ? 'active' : ''}" data-tt-tab="grid">Thời khóa biểu thông minh</button>
          ${isStaff ? `<button class="tab-btn ${viewState.timetableTab === 'logs' ? 'active' : ''}" data-tt-tab="logs">Sổ đầu bài điện tử (${db.teachingLogs.length})</button>` : ''}
        </div>
      </div>

      <div id="timetable-body"></div>
    </div>
  `;

  main.querySelectorAll('[data-tt-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      viewState.timetableTab = btn.getAttribute('data-tt-tab');
      renderTimetable();
      if (window.lucide) window.lucide.createIcons();
    });
  });

  const body = document.getElementById('timetable-body');

  if (viewState.timetableTab === 'grid') {
    const filteredSlots = db.timetable.filter(t => {
      if (viewState.timetableViewBy === 'teacher' && isStaff) {
        return t.teacherId === viewState.timetableTeacherId;
      }
      return t.classId === viewState.timetableClassId;
    });

    // Kiểm tra toàn bộ xung đột hiện hữu (nếu có)
    const conflictIds = new Set();
    db.timetable.forEach(s => {
      if (detectTimetableConflicts(db.timetable, s, s.id).length > 0) {
        conflictIds.add(s.id);
      }
    });

    const titleSuffix = viewState.timetableViewBy === 'teacher' && isStaff
      ? getTeacherName(viewState.timetableTeacherId)
      : `Lop_${viewState.timetableClassId}`;

    body.innerHTML = `
      <div class="edu-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 no-print">
          <div class="flex flex-wrap items-center gap-2.5">
            ${isStaff ? `
              <select id="tt-view-by" class="edu-select w-40">
                <option value="class" ${viewState.timetableViewBy === 'class' ? 'selected' : ''}>Xem theo Lớp</option>
                <option value="teacher" ${viewState.timetableViewBy === 'teacher' ? 'selected' : ''}>Xem theo Giáo viên</option>
              </select>
            ` : ''}
            ${viewState.timetableViewBy === 'teacher' && isStaff ? `
              <select id="tt-teacher-select" class="edu-select w-52">
                ${db.teachers.map(t => `<option value="${esc(t.id)}" ${viewState.timetableTeacherId === t.id ? 'selected' : ''}>${esc(t.fullName)} (${esc(getSubjectName(t.subjectId))})</option>`).join('')}
              </select>
            ` : `
              <select id="tt-class-select" class="edu-select w-36" ${!isStaff ? 'disabled' : ''}>
                ${db.classes.map(c => `<option value="${esc(c.id)}" ${viewState.timetableClassId === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
              </select>
            `}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="btn-export-tt" class="btn-success text-xs">
              <i data-lucide="download" class="w-4 h-4"></i> Xuất Excel
            </button>
            <button type="button" onclick="window.print()" class="btn-secondary text-xs">
              <i data-lucide="printer" class="w-4 h-4"></i> In TKB
            </button>
            ${isAdmin ? `
              <button type="button" id="btn-add-tt" class="btn-primary text-xs">
                <i data-lucide="plus" class="w-4 h-4"></i> Xếp tiết học mới
              </button>
            ` : ''}
          </div>
        </div>

        ${conflictIds.size > 0 ? `
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <i data-lucide="alert-triangle" class="w-4 h-4 shrink-0"></i>
            Phát hiện ${conflictIds.size} tiết học bị xung đột (trùng giáo viên hoặc trùng phòng học). Vui lòng kiểm tra các ô viền đỏ!
          </div>
        ` : `
          <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 no-print">
            <i data-lucide="shield-check" class="w-4 h-4 shrink-0"></i>
            Hệ thống kiểm tra tự động: Thời khóa biểu hiện tại không có xung đột giáo viên hay phòng bộ môn.
          </div>
        `}

        <div class="edu-table-wrap">
          <table class="edu-table">
            <thead>
              <tr>
                <th class="w-32">Tiết / Giờ học</th>
                ${cfg.DAYS_OF_WEEK.map(d => `<th class="text-center">${esc(d.label)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${cfg.PERIODS.map(p => `
                <tr>
                  <td class="bg-slate-50 font-semibold text-xs border border-slate-200">
                    <div class="font-bold text-slate-800">${esc(p.label)} <span class="text-[10px] text-slate-400">(${esc(p.session)})</span></div>
                    <div class="text-[11px] text-slate-500">${esc(p.time)}</div>
                  </td>
                  ${cfg.DAYS_OF_WEEK.map(d => {
                    const slots = filteredSlots.filter(s => Number(s.day) === d.id && Number(s.period) === p.id);
                    return `
                      <td class="timetable-cell">
                        ${slots.map(s => {
                          const isConf = conflictIds.has(s.id);
                          return `
                            <div class="timetable-slot ${isConf ? 'conflict' : ''} mb-1 relative group">
                              <div class="flex items-start justify-between gap-1">
                                <div class="text-xs font-extrabold ${isConf ? 'text-rose-800' : 'text-blue-900'}">${esc(getSubjectName(s.subjectId))}</div>
                                ${isAdmin ? `<button type="button" data-del-tt="${esc(s.id)}" class="opacity-0 group-hover:opacity-100 text-rose-500 hover:text-rose-700 no-print" title="Xóa tiết"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>` : ''}
                              </div>
                              <div class="text-[11px] text-slate-600 mt-0.5">${viewState.timetableViewBy === 'teacher' ? `Lớp ${esc(s.classId)}` : esc(getTeacherName(s.teacherId))}</div>
                              <div class="text-[10px] font-semibold text-slate-500 mt-0.5 flex items-center gap-1">
                                <i data-lucide="map-pin" class="w-3 h-3"></i> ${esc(getRoomName(s.roomId))}
                              </div>
                            </div>
                          `;
                        }).join('') || '<div class="text-center text-slate-300 text-xs py-3">—</div>'}
                      </td>
                    `;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('tt-view-by')?.addEventListener('change', e => {
      viewState.timetableViewBy = e.target.value;
      renderTimetable();
    });
    document.getElementById('tt-class-select')?.addEventListener('change', e => {
      viewState.timetableClassId = e.target.value;
      renderTimetable();
    });
    document.getElementById('tt-teacher-select')?.addEventListener('change', e => {
      viewState.timetableTeacherId = e.target.value;
      renderTimetable();
    });
    document.getElementById('btn-export-tt')?.addEventListener('click', () => {
      exportTimetableToExcel({
        timetable: filteredSlots,
        subjects: db.subjects,
        teachers: db.teachers,
        rooms: db.rooms,
        periods: cfg.PERIODS,
        days: cfg.DAYS_OF_WEEK,
        titleSuffix
      });
      showToast('Đã xuất Thời khóa biểu ra file Excel!', 'success');
    });
    document.getElementById('btn-add-tt')?.addEventListener('click', openTimetableSlotModal);
    body.querySelectorAll('[data-del-tt]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await apiService.remove('timetable', btn.getAttribute('data-del-tt'));
        showToast('Đã xóa tiết học khỏi Thời khóa biểu.', 'info');
        renderTimetable();
      });
    });
  } else {
    // SỔ ĐẦU BÀI ĐIỆN TỬ
    const logs = [...db.teachingLogs]
      .filter(l => viewState.logClassFilter === 'ALL' || l.classId === viewState.logClassFilter)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || Number(b.period) - Number(a.period));

    body.innerHTML = `
      <div class="edu-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <select id="log-class-filter" class="edu-select w-40">
              <option value="ALL">Tất cả các lớp</option>
              ${db.classes.map(c => `<option value="${esc(c.id)}" ${viewState.logClassFilter === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <button type="button" id="btn-add-log" class="btn-primary text-xs">
            <i data-lucide="book-plus" class="w-4 h-4"></i> Ghi Sổ đầu bài mới
          </button>
        </div>

        <div class="edu-table-wrap">
          <table class="edu-table">
            <thead>
              <tr>
                <th>Ngày / Tiết</th>
                <th>Lớp & Môn</th>
                <th>Nội dung bài dạy</th>
                <th>Sĩ số</th>
                <th>Đánh giá tiết</th>
                <th>Giáo viên ghi sổ</th>
                <th class="text-right no-print">Xóa</th>
              </tr>
            </thead>
            <tbody>
              ${logs.map(l => `
                <tr>
                  <td class="text-xs whitespace-nowrap">
                    <div class="font-bold text-slate-800">${esc(l.date)}</div>
                    <div class="text-slate-500">Tiết ${l.period}</div>
                  </td>
                  <td>
                    <span class="badge bg-blue-100 text-blue-700 mb-1">${esc(l.classId)}</span>
                    <div class="text-xs font-bold text-slate-700">${esc(getSubjectName(l.subjectId))}</div>
                  </td>
                  <td class="max-w-xs">
                    <div class="text-sm font-bold text-slate-800">${esc(l.lessonTitle)}</div>
                    <div class="text-xs text-slate-500 mt-0.5">${esc(l.comment || '')}</div>
                  </td>
                  <td class="text-xs font-semibold text-slate-700">${esc(l.attendanceSummary)}</td>
                  <td><span class="badge ${String(l.rating).startsWith('A') ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${esc(l.rating)}</span></td>
                  <td class="text-xs font-medium text-slate-700">${esc(getTeacherName(l.teacherId))}</td>
                  <td class="text-right no-print">
                    <button type="button" data-del-log="${esc(l.id)}" class="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                  </td>
                </tr>
              `).join('') || `<tr><td colspan="7" class="text-center py-8 text-slate-400">Chưa có ghi nhận sổ đầu bài nào.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('log-class-filter')?.addEventListener('change', e => {
      viewState.logClassFilter = e.target.value;
      renderTimetable();
    });
    document.getElementById('btn-add-log')?.addEventListener('click', openTeachingLogModal);
    body.querySelectorAll('[data-del-log]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await apiService.remove('teachingLogs', btn.getAttribute('data-del-log'));
        showToast('Đã xóa dòng Sổ đầu bài.', 'info');
        renderTimetable();
      });
    });
  }
}

function openTimetableSlotModal() {
  const db = apiService.getDB();
  const cfg = getAppConfig();
  openModal({
    title: 'Xếp tiết học mới (Tự động kiểm tra trùng lịch)',
    bodyHtml: `
      <form id="form-tt-slot" class="space-y-3.5">
        <div id="tt-conflict-alert" class="hidden p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold space-y-1"></div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Lớp học</label>
            <select name="classId" class="edu-select">
              ${db.classes.map(c => `<option value="${esc(c.id)}" ${viewState.timetableClassId === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Môn học</label>
            <select name="subjectId" class="edu-select">
              ${db.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Thứ trong tuần</label>
            <select name="day" class="edu-select">
              ${cfg.DAYS_OF_WEEK.map(d => `<option value="${d.id}">${esc(d.label)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Tiết học</label>
            <select name="period" class="edu-select">
              ${cfg.PERIODS.map(p => `<option value="${p.id}">${esc(p.label)} (${esc(p.time)})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Giáo viên giảng dạy</label>
            <select name="teacherId" class="edu-select">
              ${db.teachers.map(t => `<option value="${esc(t.id)}">${esc(t.fullName)} (${esc(getSubjectName(t.subjectId))})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Phòng học / Phòng bộ môn</label>
            <select name="roomId" class="edu-select">
              ${db.rooms.map(r => `<option value="${esc(r.id)}">${esc(r.name)} (${esc(r.type)})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-tt" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" id="submit-tt-btn" class="btn-primary text-xs">Lưu vào Thời khóa biểu</button>
        </div>
      </form>
    `
  });

  const form = document.getElementById('form-tt-slot');
  const alertBox = document.getElementById('tt-conflict-alert');
  const submitBtn = document.getElementById('submit-tt-btn');

  const checkLive = () => {
    const fd = new FormData(form);
    const candidate = {
      classId: fd.get('classId'),
      day: Number(fd.get('day')),
      period: Number(fd.get('period')),
      subjectId: fd.get('subjectId'),
      teacherId: fd.get('teacherId'),
      roomId: fd.get('roomId')
    };
    const conflicts = detectTimetableConflicts(db.timetable, candidate);
    if (conflicts.length > 0) {
      alertBox.innerHTML = `<div class="font-bold">⚠️ Cảnh báo trùng lịch tự động:</div>` + conflicts.map(c => `<div>• ${esc(c)}</div>`).join('');
      alertBox.classList.remove('hidden');
      submitBtn.disabled = true;
    } else {
      alertBox.classList.add('hidden');
      submitBtn.disabled = false;
    }
    return { candidate, conflicts };
  };

  form.addEventListener('change', checkLive);
  checkLive();
  document.getElementById('cancel-tt')?.addEventListener('click', closeModal);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const { candidate, conflicts } = checkLive();
    if (conflicts.length > 0) {
      showToast('Không thể lưu do đang bị trùng lịch giáo viên hoặc phòng học!', 'error');
      return;
    }
    await apiService.upsert('timetable', { id: genId('TT'), ...candidate });
    closeModal();
    showToast('Đã xếp tiết học vào Thời khóa biểu thành công!', 'success');
    renderTimetable();
  });
}

function openTeachingLogModal() {
  const db = apiService.getDB();
  const cfg = getAppConfig();
  openModal({
    title: 'Ghi Sổ đầu bài điện tử',
    bodyHtml: `
      <form id="form-log" class="space-y-3">
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Ngày dạy</label>
            <input name="date" type="date" required value="${new Date().toISOString().split('T')[0]}" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Lớp</label>
            <select name="classId" class="edu-select">
              ${db.classes.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Tiết</label>
            <select name="period" class="edu-select">
              ${cfg.PERIODS.map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Môn học</label>
            <select name="subjectId" class="edu-select">
              ${db.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Giáo viên</label>
            <select name="teacherId" class="edu-select">
              ${db.teachers.map(t => `<option value="${esc(t.id)}" ${currentUser.teacherId === t.id ? 'selected' : ''}>${esc(t.fullName)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tên bài dạy / Nội dung giảng dạy *</label>
          <input name="lessonTitle" required placeholder="VD: Chương III - Bài 2: Phương trình đường thẳng" class="edu-input" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Sĩ số / Vắng</label>
            <input name="attendanceSummary" required value="Đủ sĩ số" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Xếp loại tiết học</label>
            <select name="rating" class="edu-select">
              <option value="A (Tốt)">A (Tốt)</option>
              <option value="B (Khá)">B (Khá)</option>
              <option value="C (Trung bình)">C (Trung bình)</option>
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nhận xét tiết học</label>
          <textarea name="comment" rows="2" placeholder="Ghi nhận tinh thần học tập, học sinh tiêu biểu hoặc nhắc nhở..." class="edu-textarea"></textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-log" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Ký & Lưu Sổ đầu bài</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-log')?.addEventListener('click', closeModal);
  document.getElementById('form-log')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('teachingLogs', {
      id: genId('LOG'),
      date: fd.get('date'),
      classId: fd.get('classId'),
      period: Number(fd.get('period')),
      subjectId: fd.get('subjectId'),
      teacherId: fd.get('teacherId'),
      lessonTitle: fd.get('lessonTitle').trim(),
      attendanceSummary: fd.get('attendanceSummary').trim(),
      rating: fd.get('rating'),
      comment: fd.get('comment').trim()
    });
    closeModal();
    showToast('Đã lưu Sổ đầu bài điện tử!', 'success');
    renderTimetable();
  });
}

// ============================================================================
// MODULE 4: ĐIỂM DANH & QUẢN LÝ NỀ NẾP - THI ĐUA
// ============================================================================
function renderAttendance() {
  const db = apiService.getDB();
  ensureValidClassSelection(db);
  const main = document.getElementById('main-content');
  const isStaff = currentUser.role === 'admin' || currentUser.role === 'teacher';

  main.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 tab-bar">
        <div class="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
          <button class="tab-btn ${viewState.attendanceTab === 'checkin' ? 'active' : ''}" data-att-tab="checkin">
            ${isStaff ? 'Điểm danh nhanh theo buổi' : 'Lịch sử Chuyên cần'}
          </button>
          <button class="tab-btn ${viewState.attendanceTab === 'discipline' ? 'active' : ''}" data-att-tab="discipline">
            Nề nếp & Bảng xếp hạng Thi đua
          </button>
        </div>
      </div>
      <div id="attendance-body"></div>
    </div>
  `;

  main.querySelectorAll('[data-att-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      viewState.attendanceTab = btn.getAttribute('data-att-tab');
      renderAttendance();
      if (window.lucide) window.lucide.createIcons();
    });
  });

  const body = document.getElementById('attendance-body');

  if (viewState.attendanceTab === 'checkin') {
    if (!isStaff) {
      // Học sinh / Phụ huynh xem lịch sử điểm danh của cá nhân
      const student = getStudentById(currentUser.studentId) || db.students[0];
      const records = db.attendance
        .filter(a => a.studentId === student.id)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const statusLabels = {
        present: ['Có mặt', 'bg-emerald-100 text-emerald-700'],
        excused: ['Vắng có phép', 'bg-amber-100 text-amber-700'],
        unexcused: ['Vắng không phép', 'bg-rose-100 text-rose-700'],
        late: ['Đi muộn', 'bg-sky-100 text-sky-700']
      };
      body.innerHTML = `
        <div class="edu-card p-5 space-y-4">
          <h3 class="text-sm font-extrabold text-slate-800">Nhật ký Chuyên cần — ${esc(student.fullName)} (Lớp ${esc(student.classId)})</h3>
          <div class="edu-table-wrap">
            <table class="edu-table">
              <thead><tr><th>Ngày</th><th>Buổi</th><th>Trạng thái</th><th>Ghi chú của GV</th></tr></thead>
              <tbody>
                ${records.map(r => {
                  const [lbl, cls] = statusLabels[r.status] || ['—', 'bg-slate-100 text-slate-600'];
                  return `<tr>
                    <td class="font-bold text-slate-800">${esc(r.date)}</td>
                    <td>${esc(r.session)}</td>
                    <td><span class="badge ${cls}">${lbl}</span></td>
                    <td class="text-xs text-slate-600">${esc(r.note || '—')}</td>
                  </tr>`;
                }).join('') || `<tr><td colspan="4" class="text-center py-8 text-slate-400">Chưa có dữ liệu điểm danh.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    // Giao diện điểm danh nhanh cho Giáo viên & Admin
    const classStudents = db.students.filter(s => s.classId === viewState.attClassId);
    const existingForDay = db.attendance.filter(
      a => a.classId === viewState.attClassId && a.date === viewState.attDate && a.session === viewState.attSession
    );
    const attMap = Object.fromEntries(existingForDay.map(a => [a.studentId, a]));

    body.innerHTML = `
      <div class="edu-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <select id="att-class-sel" class="edu-select w-36">
              ${db.classes.map(c => `<option value="${esc(c.id)}" ${viewState.attClassId === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
            </select>
            <input id="att-date-inp" type="date" value="${esc(viewState.attDate)}" class="edu-input w-44" />
            <select id="att-session-sel" class="edu-select w-32">
              <option value="Sáng" ${viewState.attSession === 'Sáng' ? 'selected' : ''}>Buổi Sáng</option>
              <option value="Chiều" ${viewState.attSession === 'Chiều' ? 'selected' : ''}>Buổi Chiều</option>
            </select>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="btn-all-present" class="btn-secondary text-xs">
              <i data-lucide="check-check" class="w-4 h-4 text-emerald-600"></i> Có mặt tất cả
            </button>
            <button type="button" id="btn-export-att" class="btn-success text-xs">
              <i data-lucide="download" class="w-4 h-4"></i> Xuất Excel
            </button>
            <button type="button" id="btn-save-att" class="btn-primary text-xs">
              <i data-lucide="save" class="w-4 h-4"></i> Lưu điểm danh
            </button>
          </div>
        </div>

        <div class="edu-table-wrap">
          <table class="edu-table">
            <thead>
              <tr>
                <th class="w-12">STT</th>
                <th>Mã HS</th>
                <th>Họ và tên</th>
                <th>Trạng thái chuyên cần</th>
                <th>Ghi chú (lý do vắng / đi muộn)</th>
              </tr>
            </thead>
            <tbody>
              ${classStudents.map((s, idx) => {
                const curStatus = attMap[s.id]?.status || 'present';
                const curNote = attMap[s.id]?.note || '';
                return `
                  <tr data-att-row="${esc(s.id)}" data-status="${esc(curStatus)}">
                    <td class="text-xs text-slate-500 font-bold">${idx + 1}</td>
                    <td class="font-mono text-xs font-bold text-blue-700">${esc(s.id)}</td>
                    <td class="font-bold text-slate-800">${esc(s.fullName)}</td>
                    <td>
                      <div class="flex flex-wrap gap-1.5">
                        <button type="button" data-pick-status="present" class="att-pill ${curStatus === 'present' ? 'active-present' : ''}">Có mặt</button>
                        <button type="button" data-pick-status="excused" class="att-pill ${curStatus === 'excused' ? 'active-excused' : ''}">Vắng CP</button>
                        <button type="button" data-pick-status="unexcused" class="att-pill ${curStatus === 'unexcused' ? 'active-unexcused' : ''}">Vắng KP</button>
                        <button type="button" data-pick-status="late" class="att-pill ${curStatus === 'late' ? 'active-late' : ''}">Đi muộn</button>
                      </div>
                    </td>
                    <td>
                      <input type="text" data-att-note value="${esc(curNote)}" placeholder="Ghi chú nếu có..." class="edu-input py-1.5 text-xs" />
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('att-class-sel')?.addEventListener('change', e => { viewState.attClassId = e.target.value; renderAttendance(); });
    document.getElementById('att-date-inp')?.addEventListener('change', e => { viewState.attDate = e.target.value; renderAttendance(); });
    document.getElementById('att-session-sel')?.addEventListener('change', e => { viewState.attSession = e.target.value; renderAttendance(); });

    const setRowStatus = (row, status) => {
      row.setAttribute('data-status', status);
      row.querySelectorAll('[data-pick-status]').forEach(p => {
        const st = p.getAttribute('data-pick-status');
        p.className = `att-pill ${st === status ? `active-${st}` : ''}`;
      });
    };

    body.querySelectorAll('[data-att-row]').forEach(row => {
      row.querySelectorAll('[data-pick-status]').forEach(pill => {
        pill.addEventListener('click', () => setRowStatus(row, pill.getAttribute('data-pick-status')));
      });
    });

    document.getElementById('btn-all-present')?.addEventListener('click', () => {
      body.querySelectorAll('[data-att-row]').forEach(row => setRowStatus(row, 'present'));
      showToast('Đã đánh dấu Có mặt cho toàn bộ học sinh trong lớp.', 'info');
    });

    document.getElementById('btn-save-att')?.addEventListener('click', async () => {
      const kept = db.attendance.filter(
        a => !(a.classId === viewState.attClassId && a.date === viewState.attDate && a.session === viewState.attSession)
      );
      body.querySelectorAll('[data-att-row]').forEach(row => {
        const studentId = row.getAttribute('data-att-row');
        const status = row.getAttribute('data-status');
        const note = row.querySelector('[data-att-note]').value.trim();
        kept.push({
          id: `ATT_${viewState.attDate}_${viewState.attSession}_${studentId}`,
          date: viewState.attDate,
          classId: viewState.attClassId,
          session: viewState.attSession,
          studentId,
          status,
          note
        });
      });
      await apiService.saveCollection('attendance', kept);
      showToast(`Đã lưu điểm danh lớp ${viewState.attClassId} ngày ${viewState.attDate} (${viewState.attSession})!`, 'success');
    });

    document.getElementById('btn-export-att')?.addEventListener('click', () => {
      const currentRecs = [];
      body.querySelectorAll('[data-att-row]').forEach(row => {
        currentRecs.push({
          studentId: row.getAttribute('data-att-row'),
          status: row.getAttribute('data-status'),
          note: row.querySelector('[data-att-note]').value.trim()
        });
      });
      exportAttendanceToExcel({
        students: classStudents,
        attendanceRecords: currentRecs,
        date: viewState.attDate,
        className: viewState.attClassId
      });
      showToast('Đã xuất báo cáo điểm danh ra Excel!', 'success');
    });
  } else {
    // NỀ NẾP & BẢNG XẾP HẠNG THI ĐUA
    const leaderboard = db.classes.map(c => {
      const logs = db.discipline.filter(d => d.classId === c.id);
      const bonus = logs.filter(d => d.points > 0).reduce((a, d) => a + Number(d.points), 0);
      const penalty = logs.filter(d => d.points < 0).reduce((a, d) => a + Number(d.points), 0);
      return { classId: c.id, homeroom: getTeacherName(c.homeroomTeacherId), bonus, penalty, total: 100 + bonus + penalty };
    }).sort((a, b) => b.total - a.total);

    const logs = [...db.discipline]
      .filter(d => {
        if (!isStaff) return d.studentId === currentUser.studentId || d.classId === currentUser.classId;
        return viewState.disciplineClassFilter === 'ALL' || d.classId === viewState.disciplineClassFilter;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Bảng xếp hạng thi đua -->
        <div class="edu-card p-5 lg:col-span-5 space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <i data-lucide="trophy" class="w-4 h-4 text-amber-500"></i> Xếp hạng Thi đua theo Lớp
            </h3>
            <span class="badge bg-blue-50 text-blue-700">Điểm chuẩn: 100</span>
          </div>
          <div class="space-y-2.5">
            ${leaderboard.map((item, idx) => `
              <div class="p-3 rounded-xl border ${idx === 0 ? 'bg-amber-50/70 border-amber-200' : 'bg-slate-50 border-slate-100'} flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-lg ${idx === 0 ? 'bg-amber-400 text-white' : idx === 1 ? 'bg-slate-400 text-white' : 'bg-slate-200 text-slate-700'} font-extrabold text-xs flex items-center justify-center">
                    #${idx + 1}
                  </div>
                  <div>
                    <div class="text-sm font-extrabold text-slate-800">Lớp ${esc(item.classId)}</div>
                    <div class="text-[11px] text-slate-500">GVCN: ${esc(item.homeroom)} • <span class="text-emerald-600">+${item.bonus}</span> / <span class="text-rose-600">${item.penalty}</span></div>
                  </div>
                </div>
                <div class="text-lg font-extrabold text-blue-700">${item.total}đ</div>
              </div>
            `).join('')}
          </div>
          <div class="h-48 pt-2"><canvas id="chart-discipline-rank"></canvas></div>
        </div>

        <!-- Nhật ký nề nếp -->
        <div class="edu-card p-5 lg:col-span-7 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-sm font-extrabold text-slate-800">Nhật ký Cộng điểm & Vi phạm Nề nếp</h3>
            <div class="flex items-center gap-2">
              ${isStaff ? `
                <select id="disc-class-filter" class="edu-select w-36">
                  <option value="ALL">Tất cả lớp</option>
                  ${db.classes.map(c => `<option value="${esc(c.id)}" ${viewState.disciplineClassFilter === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
                </select>
                <button type="button" id="btn-add-disc" class="btn-primary text-xs">
                  <i data-lucide="plus" class="w-4 h-4"></i> Ghi nhận Nề nếp
                </button>
              ` : ''}
            </div>
          </div>

          <div class="edu-table-wrap">
            <table class="edu-table">
              <thead>
                <tr><th>Ngày</th><th>Học sinh / Lớp</th><th>Điểm</th><th>Nội dung ghi nhận</th><th>Người ghi</th>${isStaff ? '<th></th>' : ''}</tr>
              </thead>
              <tbody>
                ${logs.map(d => {
                  const st = getStudentById(d.studentId);
                  return `
                    <tr>
                      <td class="text-xs text-slate-500 whitespace-nowrap">${esc(d.date)}</td>
                      <td>
                        <div class="text-xs font-bold text-slate-800">${esc(st?.fullName || d.studentId)}</div>
                        <span class="badge bg-slate-100 text-slate-600 text-[10px]">Lớp ${esc(d.classId)}</span>
                      </td>
                      <td>
                        <span class="badge ${d.points >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">
                          ${d.points >= 0 ? `+${d.points}` : d.points}
                        </span>
                      </td>
                      <td class="text-xs text-slate-700">${esc(d.reason)}</td>
                      <td class="text-xs text-slate-500">${esc(d.recordedBy)}</td>
                      ${isStaff ? `<td class="text-right"><button type="button" data-del-disc="${esc(d.id)}" class="text-rose-500 hover:text-rose-700 p-1"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button></td>` : ''}
                    </tr>
                  `;
                }).join('') || `<tr><td colspan="6" class="text-center py-8 text-slate-400">Chưa có ghi nhận nề nếp nào.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    createChart('chart-discipline-rank', {
      type: 'bar',
      data: {
        labels: leaderboard.map(l => `Lớp ${l.classId}`),
        datasets: [{ label: 'Tổng điểm thi đua', data: leaderboard.map(l => l.total), backgroundColor: '#0284c7', borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { suggestedMin: 85 } } }
    });

    document.getElementById('disc-class-filter')?.addEventListener('change', e => {
      viewState.disciplineClassFilter = e.target.value;
      renderAttendance();
    });
    document.getElementById('btn-add-disc')?.addEventListener('click', openDisciplineModal);
    body.querySelectorAll('[data-del-disc]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await apiService.remove('discipline', btn.getAttribute('data-del-disc'));
        showToast('Đã xóa ghi nhận nề nếp.', 'info');
        renderAttendance();
      });
    });
  }
}

function openDisciplineModal() {
  const db = apiService.getDB();
  openModal({
    title: 'Ghi nhận Nề nếp / Thi đua Học sinh',
    bodyHtml: `
      <form id="form-disc" class="space-y-3.5">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Học sinh</label>
            <select name="studentId" class="edu-select">
              ${db.students.map(s => `<option value="${esc(s.id)}">${esc(s.fullName)} (${esc(s.classId)})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Ngày ghi nhận</label>
            <input name="date" type="date" value="${new Date().toISOString().split('T')[0]}" class="edu-input" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Loại ghi nhận</label>
            <select name="type" id="disc-type-sel" class="edu-select">
              <option value="bonus">Điểm cộng (Tích cực / Khen thưởng)</option>
              <option value="penalty">Điểm trừ (Vi phạm nội quy)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Số điểm (+/-)</label>
            <input name="points" id="disc-points-inp" type="number" min="1" max="50" value="5" required class="edu-input" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Gợi ý nhanh</label>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-disc-preset="bonus|5|Tích cực phát biểu xây dựng bài" class="badge bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer">+5 Phát biểu tốt</button>
            <button type="button" data-disc-preset="bonus|10|Đạt giải phong trào / học sinh giỏi" class="badge bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer">+10 Đạt giải</button>
            <button type="button" data-disc-preset="penalty|2|Đi học muộn" class="badge bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer">-2 Đi muộn</button>
            <button type="button" data-disc-preset="penalty|3|Không mặc đúng đồng phục / Thiếu bài tập" class="badge bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer">-3 Đồng phục/Bài tập</button>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Lý do chi tiết *</label>
          <input name="reason" id="disc-reason-inp" required placeholder="Nhập nội dung ghi nhận..." class="edu-input" />
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-disc" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Lưu ghi nhận</button>
        </div>
      </form>
    `
  });

  document.querySelectorAll('[data-disc-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [type, pts, reason] = btn.getAttribute('data-disc-preset').split('|');
      document.getElementById('disc-type-sel').value = type;
      document.getElementById('disc-points-inp').value = pts;
      document.getElementById('disc-reason-inp').value = reason;
    });
  });

  document.getElementById('cancel-disc')?.addEventListener('click', closeModal);
  document.getElementById('form-disc')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const st = getStudentById(fd.get('studentId'));
    const type = fd.get('type');
    const rawPts = Math.abs(Number(fd.get('points') || 1));
    await apiService.upsert('discipline', {
      id: genId('DIS'),
      date: fd.get('date'),
      classId: st?.classId || '10A1',
      studentId: fd.get('studentId'),
      type,
      points: type === 'bonus' ? rawPts : -rawPts,
      reason: fd.get('reason').trim(),
      recordedBy: currentUser.fullName
    });
    closeModal();
    showToast('Đã ghi nhận nề nếp & cập nhật bảng xếp hạng thi đua!', 'success');
    renderAttendance();
  });
}

// ============================================================================
// MODULE 5: SỔ ĐIỂM ĐIỆN TỬ, KHÓA SỔ ĐIỂM & PHÂN TÍCH PHỔ ĐIỂM
// ============================================================================
function getGradeLockKey(classId, subjectId, semester) {
  return `${classId}_${subjectId}_${semester}`;
}

function renderGradebook() {
  const db = apiService.getDB();
  ensureValidClassSelection(db);
  const main = document.getElementById('main-content');
  const isAdmin = currentUser.role === 'admin';
  const isStaff = isAdmin || currentUser.role === 'teacher';

  if (!isStaff) {
    // HỌC BẠ / BẢNG ĐIỂM CÁ NHÂN CHO HỌC SINH & PHỤ HUYNH
    const student = getStudentById(currentUser.studentId) || db.students[0];
    const rows = db.subjects.map(sub => {
      const g = db.grades.find(
        x => x.studentId === student.id && x.subjectId === sub.id && x.semester === viewState.gradeSemester
      ) || {};
      const calc = calculateSubjectAverage(g);
      return { sub, g, calc };
    });

    const validAvgs = rows.filter(r => r.calc.avg !== null).map(r => r.calc.avg);
    const overallGPA = validAvgs.length ? (validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length).toFixed(2) : '—';

    main.innerHTML = `
      <div class="space-y-5">
        <div class="edu-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-base font-extrabold text-slate-900">Phiếu Điểm Cá Nhân — ${esc(student.fullName)} (Lớp ${esc(student.classId)})</h3>
              <p class="text-xs text-slate-500">Điểm TB Chung: <strong class="text-blue-700">${overallGPA}</strong> • Công thức chuẩn Thông tư 22 (TX×1 + GK×2 + CK×3)</p>
            </div>
            <div class="flex items-center gap-2 no-print">
              <select id="stu-grade-sem" class="edu-select w-32">
                <option value="HK1" ${viewState.gradeSemester === 'HK1' ? 'selected' : ''}>Học kỳ 1</option>
                <option value="HK2" ${viewState.gradeSemester === 'HK2' ? 'selected' : ''}>Học kỳ 2</option>
              </select>
              <button type="button" onclick="window.print()" class="btn-secondary text-xs"><i data-lucide="printer" class="w-4 h-4"></i> In bảng điểm</button>
            </div>
          </div>

          <div class="edu-table-wrap">
            <table class="edu-table">
              <thead>
                <tr>
                  <th>Môn học</th>
                  <th class="text-center">ĐĐGtx 1</th>
                  <th class="text-center">ĐĐGtx 2</th>
                  <th class="text-center">ĐĐGtx 3</th>
                  <th class="text-center">Giữa kỳ (×2)</th>
                  <th class="text-center">Cuối kỳ (×3)</th>
                  <th class="text-center">ĐTB Môn</th>
                  <th class="text-center">Xếp loại</th>
                  <th>Nhận xét GV</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(({ sub, g, calc }) => `
                  <tr>
                    <td class="font-bold text-slate-800">${esc(sub.name)}</td>
                    <td class="text-center font-semibold">${g.tx1 ?? '—'}</td>
                    <td class="text-center font-semibold">${g.tx2 ?? '—'}</td>
                    <td class="text-center font-semibold">${g.tx3 ?? '—'}</td>
                    <td class="text-center font-bold text-blue-700">${g.gk ?? '—'}</td>
                    <td class="text-center font-bold text-indigo-700">${g.ck ?? '—'}</td>
                    <td class="text-center text-base font-extrabold text-slate-900">${calc.avg ?? '—'}</td>
                    <td class="text-center"><span class="badge ${calc.badgeClass}">${esc(calc.rank)}</span></td>
                    <td class="text-xs text-slate-600">${esc(g.comment || '—')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="edu-card p-5">
          <h3 class="text-sm font-extrabold text-slate-800 mb-4">Biểu đồ Tiến độ Điểm các môn (${esc(viewState.gradeSemester)})</h3>
          <div class="h-64"><canvas id="chart-personal-grades"></canvas></div>
        </div>
      </div>
    `;

    document.getElementById('stu-grade-sem')?.addEventListener('change', e => {
      viewState.gradeSemester = e.target.value;
      renderGradebook();
    });

    createChart('chart-personal-grades', {
      type: 'bar',
      data: {
        labels: rows.map(r => r.sub.name),
        datasets: [{
          label: 'Điểm TB Môn',
          data: rows.map(r => r.calc.avg || 0),
          backgroundColor: '#2563eb',
          borderRadius: 8
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 10 } } }
    });
    return;
  }

  // SỔ ĐIỂM ĐIỆN TỬ DÀNH CHO BAN GIÁM HIỆU & GIÁO VIÊN
  const lockKey = getGradeLockKey(viewState.gradeClassId, viewState.gradeSubjectId, viewState.gradeSemester);
  const lockInfo = (db.gradeLocks || {})[lockKey];
  const isLocked = Boolean(lockInfo?.locked);

  const classStudents = db.students.filter(s => s.classId === viewState.gradeClassId);
  const gradesMap = {};
  db.grades
    .filter(g => g.classId === viewState.gradeClassId && g.subjectId === viewState.gradeSubjectId && g.semester === viewState.gradeSemester)
    .forEach(g => { gradesMap[g.studentId] = g; });

  const subjectName = getSubjectName(viewState.gradeSubjectId);

  // Thống kê phổ điểm lớp đang chọn
  const dist = { 'Tốt': 0, 'Khá': 0, 'Đạt': 0, 'Chưa đạt': 0 };
  const stuLabels = [];
  const stuAvgs = [];
  classStudents.forEach(s => {
    const calc = calculateSubjectAverage(gradesMap[s.id]);
    if (calc.avg !== null) {
      dist[calc.rank]++;
      stuLabels.push(s.fullName.split(' ').slice(-2).join(' '));
      stuAvgs.push(calc.avg);
    }
  });

  main.innerHTML = `
    <div class="space-y-5">
      <div class="edu-card p-5 space-y-4">
        <!-- Filter & Action Toolbar -->
        <div class="flex flex-wrap items-center justify-between gap-3 no-print">
          <div class="flex flex-wrap items-center gap-2.5">
            <select id="gb-class" class="edu-select w-36">
              ${db.classes.map(c => `<option value="${esc(c.id)}" ${viewState.gradeClassId === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
            </select>
            <select id="gb-subject" class="edu-select w-44">
              ${db.subjects.map(s => `<option value="${esc(s.id)}" ${viewState.gradeSubjectId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
            </select>
            <select id="gb-semester" class="edu-select w-32">
              <option value="HK1" ${viewState.gradeSemester === 'HK1' ? 'selected' : ''}>Học kỳ 1</option>
              <option value="HK2" ${viewState.gradeSemester === 'HK2' ? 'selected' : ''}>Học kỳ 2</option>
            </select>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            ${isAdmin ? `
              <button type="button" id="btn-toggle-lock" class="${isLocked ? 'btn-secondary text-amber-700 border-amber-300' : 'btn-danger'} text-xs">
                <i data-lucide="${isLocked ? 'unlock' : 'lock'}" class="w-4 h-4"></i>
                ${isLocked ? 'Mở khóa sổ điểm' : 'Khóa sổ điểm'}
              </button>
            ` : ''}
            <button type="button" id="btn-export-gb" class="btn-success text-xs">
              <i data-lucide="download" class="w-4 h-4"></i> Xuất Excel
            </button>
            <button type="button" onclick="window.print()" class="btn-secondary text-xs">
              <i data-lucide="printer" class="w-4 h-4"></i> In Sổ điểm
            </button>
            <button type="button" id="btn-save-gb" class="btn-primary text-xs" ${isLocked ? 'disabled' : ''}>
              <i data-lucide="save" class="w-4 h-4"></i> Lưu Bảng điểm
            </button>
          </div>
        </div>

        <!-- Lock Status Alert -->
        ${isLocked ? `
          <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2.5">
            <i data-lucide="shield-alert" class="w-5 h-5 text-rose-600 shrink-0"></i>
            <div>
              <strong>SỔ ĐIỂM ĐÃ KHÓA:</strong> Bảng điểm môn <strong>${esc(subjectName)}</strong> lớp <strong>${esc(viewState.gradeClassId)} (${esc(viewState.gradeSemester)})</strong> đã được Ban Giám Hiệu (${esc(lockInfo.lockedBy)}) khóa vào ngày ${esc(lockInfo.lockedAt)}. Mọi thao tác chỉnh sửa đều bị vô hiệu hóa để chống sửa điểm trái phép.
            </div>
          </div>
        ` : `
          <div class="p-3 rounded-xl bg-blue-50 border border-blue-100 text-blue-800 text-xs font-medium flex items-center justify-between gap-2 no-print">
            <span><strong>Đang mở nhập điểm:</strong> Nhập điểm thang 10 (VD: 8.5). Hệ thống tự động tính ĐTBm = (Tổng TX + 2×GK + 3×CK) / Tổng hệ số.</span>
            <span class="badge bg-emerald-100 text-emerald-700">Đang mở</span>
          </div>
        `}

        <!-- Gradebook Table -->
        <div class="edu-table-wrap">
          <table class="edu-table">
            <thead>
              <tr>
                <th class="w-10">STT</th>
                <th>Mã HS</th>
                <th>Họ và tên</th>
                <th class="text-center">TX 1</th>
                <th class="text-center">TX 2</th>
                <th class="text-center">TX 3</th>
                <th class="text-center">Giữa kỳ (×2)</th>
                <th class="text-center">Cuối kỳ (×3)</th>
                <th class="text-center">ĐTB Môn</th>
                <th class="text-center">Xếp loại</th>
                <th>Nhận xét GV</th>
              </tr>
            </thead>
            <tbody>
              ${classStudents.map((s, idx) => {
                const g = gradesMap[s.id] || {};
                const calc = calculateSubjectAverage(g);
                const disAttr = isLocked ? 'disabled' : '';
                return `
                  <tr data-grade-row="${esc(s.id)}">
                    <td class="text-xs text-slate-500 font-bold">${idx + 1}</td>
                    <td class="font-mono text-xs font-bold text-blue-700">${esc(s.id)}</td>
                    <td class="font-bold text-slate-800 whitespace-nowrap">${esc(s.fullName)}</td>
                    <td class="text-center"><input type="number" step="0.1" min="0" max="10" data-field="tx1" value="${g.tx1 ?? ''}" ${disAttr} class="grade-input" /></td>
                    <td class="text-center"><input type="number" step="0.1" min="0" max="10" data-field="tx2" value="${g.tx2 ?? ''}" ${disAttr} class="grade-input" /></td>
                    <td class="text-center"><input type="number" step="0.1" min="0" max="10" data-field="tx3" value="${g.tx3 ?? ''}" ${disAttr} class="grade-input" /></td>
                    <td class="text-center"><input type="number" step="0.1" min="0" max="10" data-field="gk" value="${g.gk ?? ''}" ${disAttr} class="grade-input border-blue-300" /></td>
                    <td class="text-center"><input type="number" step="0.1" min="0" max="10" data-field="ck" value="${g.ck ?? ''}" ${disAttr} class="grade-input border-indigo-300" /></td>
                    <td class="text-center font-extrabold text-slate-900 text-sm" data-cell-avg>${calc.avg ?? '—'}</td>
                    <td class="text-center" data-cell-rank><span class="badge ${calc.badgeClass}">${esc(calc.rank)}</span></td>
                    <td><input type="text" data-field="comment" value="${esc(g.comment || '')}" ${disAttr} placeholder="Nhận xét..." class="edu-input py-1 text-xs min-w-[160px]" /></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Gradebook Analytics Charts -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
        <div class="edu-card p-5 lg:col-span-5">
          <h3 class="text-sm font-extrabold text-slate-800 mb-3">Phổ Xếp loại — Lớp ${esc(viewState.gradeClassId)} (${esc(subjectName)})</h3>
          <div class="h-60"><canvas id="chart-gb-dist"></canvas></div>
        </div>
        <div class="edu-card p-5 lg:col-span-7">
          <h3 class="text-sm font-extrabold text-slate-800 mb-3">So sánh Điểm TB Môn của Học sinh trong lớp</h3>
          <div class="h-60"><canvas id="chart-gb-students"></canvas></div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('gb-class')?.addEventListener('change', e => { viewState.gradeClassId = e.target.value; renderGradebook(); });
  document.getElementById('gb-subject')?.addEventListener('change', e => { viewState.gradeSubjectId = e.target.value; renderGradebook(); });
  document.getElementById('gb-semester')?.addEventListener('change', e => { viewState.gradeSemester = e.target.value; renderGradebook(); });

  // Live recalc when typing scores
  main.querySelectorAll('[data-grade-row]').forEach(row => {
    const recalc = () => {
      const rec = {};
      ['tx1', 'tx2', 'tx3', 'gk', 'ck'].forEach(f => {
        const val = row.querySelector(`[data-field="${f}"]`).value;
        rec[f] = val === '' ? '' : Number(val);
      });
      const calc = calculateSubjectAverage(rec);
      row.querySelector('[data-cell-avg]').textContent = calc.avg ?? '—';
      row.querySelector('[data-cell-rank]').innerHTML = `<span class="badge ${calc.badgeClass}">${esc(calc.rank)}</span>`;
    };
    row.querySelectorAll('input[type="number"]').forEach(inp => inp.addEventListener('input', recalc));
  });

  // Save gradebook
  document.getElementById('btn-save-gb')?.addEventListener('click', async () => {
    if (isLocked) {
      showToast('Sổ điểm đã bị khóa! Không thể chỉnh sửa.', 'error');
      return;
    }
    const allGrades = [...db.grades];
    let invalid = false;

    main.querySelectorAll('[data-grade-row]').forEach(row => {
      const studentId = row.getAttribute('data-grade-row');
      const id = `G_${studentId}_${viewState.gradeSubjectId}_${viewState.gradeSemester}`;
      const parseScore = f => {
        const raw = row.querySelector(`[data-field="${f}"]`).value.trim();
        if (raw === '') return '';
        const n = Number(raw);
        if (Number.isNaN(n) || n < 0 || n > 10) {
          invalid = true;
          return '';
        }
        return Math.round(n * 10) / 10;
      };
      const record = {
        id,
        studentId,
        classId: viewState.gradeClassId,
        subjectId: viewState.gradeSubjectId,
        semester: viewState.gradeSemester,
        tx1: parseScore('tx1'),
        tx2: parseScore('tx2'),
        tx3: parseScore('tx3'),
        gk: parseScore('gk'),
        ck: parseScore('ck'),
        comment: row.querySelector('[data-field="comment"]').value.trim()
      };
      const idx = allGrades.findIndex(g => g.id === id);
      if (idx >= 0) allGrades[idx] = record;
      else allGrades.push(record);
    });

    if (invalid) {
      showToast('Có điểm nhập không hợp lệ (phải nằm trong khoảng 0 đến 10).', 'error');
      return;
    }
    await apiService.saveCollection('grades', allGrades);
    showToast(`Đã lưu Sổ điểm môn ${subjectName} lớp ${viewState.gradeClassId}!`, 'success');
    renderGradebook();
  });

  // Admin Lock / Unlock Gradebook
  document.getElementById('btn-toggle-lock')?.addEventListener('click', () => {
    confirmDialog(
      isLocked ? 'Mở khóa Sổ điểm' : 'Khóa Sổ điểm điện tử',
      isLocked
        ? `Xác nhận MỞ KHÓA sổ điểm môn ${subjectName} lớp ${viewState.gradeClassId} (${viewState.gradeSemester}) để giáo viên cập nhật lại?`
        : `Sau khi KHÓA sổ điểm môn ${subjectName} lớp ${viewState.gradeClassId} (${viewState.gradeSemester}), giáo viên sẽ không thể chỉnh sửa điểm số nữa. Bạn chắc chắn?`,
      async () => {
        const locks = { ...(db.gradeLocks || {}) };
        if (isLocked) {
          delete locks[lockKey];
          showToast('Ban Giám Hiệu đã MỞ KHÓA sổ điểm.', 'info');
        } else {
          locks[lockKey] = {
            locked: true,
            lockedBy: currentUser.fullName,
            lockedAt: new Date().toISOString().split('T')[0]
          };
          showToast('Ban Giám Hiệu đã KHÓA sổ điểm thành công!', 'success');
        }
        await apiService.saveCollection('gradeLocks', locks);
        renderGradebook();
      },
      !isLocked
    );
  });

  // Export Gradebook Excel
  document.getElementById('btn-export-gb')?.addEventListener('click', () => {
    exportGradebookToExcel({
      students: classStudents,
      gradesMap,
      className: viewState.gradeClassId,
      subjectName,
      semester: viewState.gradeSemester
    });
    showToast('Đã xuất Sổ điểm điện tử ra file Excel!', 'success');
  });

  createChart('chart-gb-dist', {
    type: 'doughnut',
    data: {
      labels: ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'],
      datasets: [{ data: [dist['Tốt'], dist['Khá'], dist['Đạt'], dist['Chưa đạt']], backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444'], borderWidth: 0 }]
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom' } } }
  });

  createChart('chart-gb-students', {
    type: 'bar',
    data: {
      labels: stuLabels,
      datasets: [{ label: 'ĐTB Môn', data: stuAvgs, backgroundColor: '#2563eb', borderRadius: 6 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, max: 10 } } }
  });
}

// ============================================================================
// MODULE 6: LMS, BÀI TẬP, TRỢ LÝ AI SOẠN ĐỀ & PHÒNG THI TRỰC TUYẾN
// ============================================================================
function renderLMS() {
  const db = apiService.getDB();
  const main = document.getElementById('main-content');
  const isStaff = currentUser.role === 'admin' || currentUser.role === 'teacher';

  if (!isStaff && viewState.lmsTab === 'ai') viewState.lmsTab = 'exams';

  main.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 tab-bar">
        <div class="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl overflow-x-auto">
          <button class="tab-btn ${viewState.lmsTab === 'materials' ? 'active' : ''}" data-lms-tab="materials">Kho học liệu & Bài tập</button>
          ${isStaff ? `<button class="tab-btn ${viewState.lmsTab === 'ai' ? 'active' : ''}" data-lms-tab="ai">✨ Trợ lý AI Soạn Đề</button>` : ''}
          <button class="tab-btn ${viewState.lmsTab === 'exams' ? 'active' : ''}" data-lms-tab="exams">Phòng thi trực tuyến (${db.quizzes.length})</button>
        </div>
      </div>

      <div id="lms-body"></div>
    </div>
  `;

  main.querySelectorAll('[data-lms-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      viewState.lmsTab = btn.getAttribute('data-lms-tab');
      renderLMS();
      if (window.lucide) window.lucide.createIcons();
    });
  });

  const body = document.getElementById('lms-body');

  if (viewState.lmsTab === 'materials') {
    renderLMSMaterialsAndAssignments(body, isStaff);
  } else if (viewState.lmsTab === 'ai') {
    renderAIQuizStudio(body);
  } else {
    renderOnlineExamHub(body, isStaff);
  }
}

function renderLMSMaterialsAndAssignments(body, isStaff) {
  const db = apiService.getDB();
  const materials = db.materials.filter(m =>
    (viewState.lmsSubjectFilter === 'ALL' || m.subjectId === viewState.lmsSubjectFilter) &&
    (isStaff || m.classId === 'ALL' || m.classId === currentUser.classId)
  );
  const assignments = db.assignments.filter(a =>
    (viewState.lmsSubjectFilter === 'ALL' || a.subjectId === viewState.lmsSubjectFilter) &&
    (isStaff || a.classId === 'ALL' || a.classId === currentUser.classId)
  );

  body.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <select id="lms-sub-filter" class="edu-select w-48">
          <option value="ALL">Tất cả môn học</option>
          ${db.subjects.map(s => `<option value="${esc(s.id)}" ${viewState.lmsSubjectFilter === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
        </select>
        ${isStaff ? `
          <div class="flex flex-wrap gap-2">
            <button type="button" id="btn-add-material" class="btn-secondary text-xs"><i data-lucide="file-plus" class="w-4 h-4"></i> Đăng tài liệu</button>
            <button type="button" id="btn-add-assignment" class="btn-primary text-xs"><i data-lucide="clipboard-plus" class="w-4 h-4"></i> Giao bài tập mới</button>
          </div>
        ` : ''}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Kho học liệu -->
        <div class="edu-card p-5 space-y-3.5">
          <h3 class="text-sm font-extrabold text-slate-800 flex items-center gap-2">
            <i data-lucide="folder-open" class="w-4 h-4 text-blue-600"></i> Kho Học liệu điện tử (${materials.length})
          </h3>
          <div class="space-y-3">
            ${materials.map(m => `
              <div class="p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 transition bg-slate-50/50">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5 mb-1">
                    <span class="badge bg-blue-100 text-blue-700">${esc(getSubjectName(m.subjectId))}</span>
                    <span class="badge bg-slate-200 text-slate-700">${esc(m.type)}</span>
                    <span class="badge bg-sky-50 text-sky-700">Lớp ${esc(m.classId)}</span>
                  </div>
                  ${isStaff ? `<button type="button" data-del-mat="${esc(m.id)}" class="text-rose-500 hover:text-rose-700"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
                </div>
                <div class="text-sm font-bold text-slate-800">${esc(m.title)}</div>
                <p class="text-xs text-slate-500 mt-1">${esc(m.description || '')}</p>
                <div class="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-200/70 text-xs">
                  <span class="text-slate-400">${esc(m.teacherName)} • ${esc(m.createdAt)}</span>
                  <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer" class="font-bold text-blue-600 hover:underline flex items-center gap-1">
                    Mở tài liệu <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                  </a>
                </div>
              </div>
            `).join('') || '<p class="text-xs text-slate-400 py-6 text-center">Chưa có học liệu nào.</p>'}
          </div>
        </div>

        <!-- Bài tập về nhà & Nộp bài -->
        <div class="edu-card p-5 space-y-3.5">
          <h3 class="text-sm font-extrabold text-slate-800 flex items-center gap-2">
            <i data-lucide="file-check-2" class="w-4 h-4 text-emerald-600"></i> Bài tập & Nộp bài trực tuyến (${assignments.length})
          </h3>
          <div class="space-y-3">
            ${assignments.map(a => {
              const subs = db.submissions.filter(s => s.assignmentId === a.id);
              const mySub = subs.find(s => s.studentId === currentUser.studentId);
              return `
                <div class="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="badge bg-indigo-100 text-indigo-700">${esc(getSubjectName(a.subjectId))} • Lớp ${esc(a.classId)}</span>
                    <span class="badge bg-amber-100 text-amber-800">Hạn nộp: ${esc(a.dueDate)}</span>
                  </div>
                  <div class="text-sm font-extrabold text-slate-900">${esc(a.title)}</div>
                  <p class="text-xs text-slate-600">${esc(a.description)}</p>
                  <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                    <span class="text-xs text-slate-500">GV: ${esc(a.teacherName)}</span>
                    ${isStaff ? `
                      <button type="button" data-view-subs="${esc(a.id)}" class="btn-secondary text-xs py-1.5">
                        Xem & Chấm bài (${subs.length} bài nộp)
                      </button>
                    ` : mySub ? `
                      <div class="flex items-center gap-2">
                        <span class="badge bg-emerald-100 text-emerald-700">Đã nộp ${mySub.score !== undefined && mySub.score !== '' ? `• ${mySub.score}/${a.maxScore}đ` : '• Chờ chấm'}</span>
                        <button type="button" data-submit-asm="${esc(a.id)}" class="text-xs font-bold text-blue-600 hover:underline">Xem / Nộp lại</button>
                      </div>
                    ` : `
                      <button type="button" data-submit-asm="${esc(a.id)}" class="btn-primary text-xs py-1.5">Nộp bài ngay</button>
                    `}
                  </div>
                  ${!isStaff && mySub?.feedback ? `
                    <div class="p-2.5 rounded-lg bg-emerald-50 border border-emerald-100 text-xs text-emerald-800">
                      <strong>Nhận xét GV:</strong> ${esc(mySub.feedback)}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('') || '<p class="text-xs text-slate-400 py-6 text-center">Chưa có bài tập nào được giao.</p>'}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('lms-sub-filter')?.addEventListener('change', e => {
    viewState.lmsSubjectFilter = e.target.value;
    renderLMS();
  });
  document.getElementById('btn-add-material')?.addEventListener('click', openAddMaterialModal);
  document.getElementById('btn-add-assignment')?.addEventListener('click', openAddAssignmentModal);

  body.querySelectorAll('[data-del-mat]').forEach(btn => {
    btn.addEventListener('click', async () => {
      await apiService.remove('materials', btn.getAttribute('data-del-mat'));
      showToast('Đã xóa học liệu.', 'info');
      renderLMS();
    });
  });

  body.querySelectorAll('[data-submit-asm]').forEach(btn => {
    btn.addEventListener('click', () => openStudentSubmitModal(btn.getAttribute('data-submit-asm')));
  });

  body.querySelectorAll('[data-view-subs]').forEach(btn => {
    btn.addEventListener('click', () => openGradeSubmissionsModal(btn.getAttribute('data-view-subs')));
  });
}

function openAddMaterialModal() {
  const db = apiService.getDB();
  openModal({
    title: 'Đăng Học liệu mới lên Kho tài nguyên',
    bodyHtml: `
      <form id="form-material" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tiêu đề tài liệu *</label>
          <input name="title" required placeholder="VD: Đề cương ôn tập Học kỳ 1 môn Toán" class="edu-input" />
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Môn học</label>
            <select name="subjectId" class="edu-select">${db.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Lớp áp dụng</label>
            <select name="classId" class="edu-select">
              <option value="ALL">Toàn trường</option>
              ${db.classes.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Loại</label>
            <select name="type" class="edu-select"><option>PDF</option><option>Video</option><option>Slide</option><option>Google Drive</option></select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Đường dẫn (Link Drive / PDF / YouTube) *</label>
          <input name="url" type="url" required placeholder="https://drive.google.com/..." class="edu-input" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Mô tả ngắn</label>
          <textarea name="description" rows="2" class="edu-textarea"></textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-mat" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Đăng tài liệu</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-mat')?.addEventListener('click', closeModal);
  document.getElementById('form-material')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('materials', {
      id: genId('MAT'),
      title: fd.get('title').trim(),
      subjectId: fd.get('subjectId'),
      classId: fd.get('classId'),
      type: fd.get('type'),
      url: fd.get('url').trim(),
      description: fd.get('description').trim(),
      teacherName: currentUser.fullName,
      createdAt: new Date().toISOString().split('T')[0]
    });
    closeModal();
    showToast('Đã đăng học liệu thành công!', 'success');
    renderLMS();
  });
}

function openAddAssignmentModal() {
  const db = apiService.getDB();
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
  openModal({
    title: 'Giao Bài tập mới cho Học sinh',
    bodyHtml: `
      <form id="form-asm" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tiêu đề bài tập *</label>
          <input name="title" required placeholder="VD: Bài tập tuần 15 - Giải hệ phương trình" class="edu-input" />
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Môn học</label>
            <select name="subjectId" class="edu-select">${db.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Lớp</label>
            <select name="classId" class="edu-select">${db.classes.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Hạn nộp</label>
            <input name="dueDate" type="date" required value="${nextWeek}" class="edu-input" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Yêu cầu bài tập *</label>
          <textarea name="description" rows="3" required placeholder="Mô tả chi tiết đề bài và cách thức nộp bài..." class="edu-textarea"></textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-asm" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Giao bài tập</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-asm')?.addEventListener('click', closeModal);
  document.getElementById('form-asm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('assignments', {
      id: genId('ASM'),
      title: fd.get('title').trim(),
      subjectId: fd.get('subjectId'),
      classId: fd.get('classId'),
      dueDate: fd.get('dueDate'),
      description: fd.get('description').trim(),
      maxScore: 10,
      teacherId: currentUser.teacherId || currentUser.id,
      teacherName: currentUser.fullName
    });
    closeModal();
    showToast('Đã giao bài tập cho lớp!', 'success');
    renderLMS();
  });
}

function openStudentSubmitModal(assignmentId) {
  const db = apiService.getDB();
  const asm = db.assignments.find(a => a.id === assignmentId);
  const existing = db.submissions.find(s => s.assignmentId === assignmentId && s.studentId === currentUser.studentId);
  openModal({
    title: `Nộp bài: ${asm?.title || ''}`,
    bodyHtml: `
      <form id="form-sub" class="space-y-3">
        <div class="p-3 rounded-xl bg-slate-50 text-xs text-slate-600">${esc(asm?.description || '')}</div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nội dung bài làm / Trả lời *</label>
          <textarea name="content" rows="4" required placeholder="Nhập lời giải hoặc ghi chú gửi giáo viên..." class="edu-textarea">${esc(existing?.content || '')}</textarea>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Link đính kèm (Google Drive / Ảnh bài làm)</label>
          <input name="attachmentUrl" type="url" value="${esc(existing?.attachmentUrl || '')}" placeholder="https://drive.google.com/..." class="edu-input" />
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-sub" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Gửi bài nộp</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-sub')?.addEventListener('click', closeModal);
  document.getElementById('form-sub')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('submissions', {
      id: existing?.id || genId('SUB'),
      assignmentId,
      studentId: currentUser.studentId,
      studentName: currentUser.fullName,
      submittedAt: new Date().toISOString().split('T')[0],
      content: fd.get('content').trim(),
      attachmentUrl: fd.get('attachmentUrl').trim(),
      score: existing?.score ?? '',
      feedback: existing?.feedback ?? ''
    });
    closeModal();
    showToast('Đã nộp bài tập thành công!', 'success');
    renderLMS();
  });
}

function openGradeSubmissionsModal(assignmentId) {
  const db = apiService.getDB();
  const asm = db.assignments.find(a => a.id === assignmentId);
  const subs = db.submissions.filter(s => s.assignmentId === assignmentId);
  openModal({
    title: `Chấm bài nộp — ${asm?.title || ''}`,
    maxWidth: 'max-w-2xl',
    bodyHtml: subs.length ? `
      <div class="space-y-3">
        ${subs.map(s => `
          <div class="p-4 rounded-xl border border-slate-200 space-y-2" data-sub-card="${esc(s.id)}">
            <div class="flex items-center justify-between">
              <div class="font-bold text-sm text-slate-800">${esc(s.studentName)} <span class="text-xs font-mono text-slate-400">(${esc(s.studentId)})</span></div>
              <span class="text-xs text-slate-400">Nộp ngày ${esc(s.submittedAt)}</span>
            </div>
            <p class="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg">${esc(s.content)}</p>
            ${s.attachmentUrl ? `<a href="${esc(s.attachmentUrl)}" target="_blank" class="text-xs font-bold text-blue-600 hover:underline inline-block">📎 Mở link bài đính kèm</a>` : ''}
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
              <div class="sm:col-span-3">
                <input type="number" step="0.5" min="0" max="10" data-sub-score value="${s.score ?? ''}" placeholder="Điểm /10" class="edu-input text-xs" />
              </div>
              <div class="sm:col-span-7">
                <input type="text" data-sub-fb value="${esc(s.feedback || '')}" placeholder="Nhận xét gửi học sinh..." class="edu-input text-xs" />
              </div>
              <div class="sm:col-span-2">
                <button type="button" data-save-sub="${esc(s.id)}" class="btn-primary text-xs w-full py-2">Lưu</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    ` : `<p class="text-sm text-slate-500 text-center py-6">Chưa có học sinh nào nộp bài tập này.</p>`
  });

  document.querySelectorAll('[data-save-sub]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-save-sub');
      const card = document.querySelector(`[data-sub-card="${id}"]`);
      const score = card.querySelector('[data-sub-score]').value;
      const feedback = card.querySelector('[data-sub-fb]').value.trim();
      const target = subs.find(x => x.id === id);
      if (!target) return;
      await apiService.upsert('submissions', { ...target, score: score === '' ? '' : Number(score), feedback });
      showToast(`Đã lưu điểm & nhận xét cho ${target.studentName}!`, 'success');
    });
  });
}

// ============================================================================
// TRỢ LÝ AI SOẠN ĐỀ (GOOGLE GEMINI / OPENAI API KEY)
// ============================================================================
function renderAIQuizStudio(body) {
  const db = apiService.getDB();
  const aiCfg = getAIConfig();
  const meta = viewState.aiDraftMeta;
  const draft = viewState.aiDraftQuestions;

  body.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <!-- Cấu hình AI & Form tạo đề -->
      <div class="lg:col-span-5 space-y-4">
        <!-- AI Key Security Card -->
        <div class="edu-card p-5 space-y-3 border-blue-200 bg-gradient-to-b from-blue-50/70 to-white">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-blue-900 flex items-center gap-2">
              <i data-lucide="key-round" class="w-4 h-4 text-blue-600"></i> Cài đặt API Key Cá nhân (Bảo mật trình duyệt)
            </h3>
            <span class="badge ${aiCfg.apiKey ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">
              ${aiCfg.apiKey ? 'Đã cấu hình Key' : 'Chưa nhập Key'}
            </span>
          </div>
          <p class="text-[11px] text-slate-600 leading-relaxed">
            API Key chỉ được lưu cục bộ tại <code>localStorage</code> trên trình duyệt của bạn, tuyệt đối không gửi về máy chủ trung gian hay lộ lên GitHub.
          </p>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Nhà cung cấp AI</label>
              <select id="ai-provider" class="edu-select text-xs">
                <option value="gemini" ${aiCfg.provider === 'gemini' ? 'selected' : ''}>Google Gemini API</option>
                <option value="openai" ${aiCfg.provider === 'openai' ? 'selected' : ''}>OpenAI (GPT-4o mini)</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Model</label>
              <input id="ai-model" type="text" value="${esc(aiCfg.provider === 'openai' ? aiCfg.openaiModel : aiCfg.geminiModel)}" class="edu-input text-xs" />
            </div>
          </div>
          <div class="flex gap-2">
            <input id="ai-apikey" type="password" value="${esc(aiCfg.apiKey)}" placeholder="Dán Gemini API Key (AIza...) hoặc OpenAI Key (sk-...)" class="edu-input text-xs flex-1" />
            <button type="button" id="btn-save-ai-key" class="btn-secondary text-xs shrink-0">Lưu Key</button>
          </div>
        </div>

        <!-- Quiz Generation Form -->
        <div class="edu-card p-5 space-y-3.5">
          <h3 class="text-sm font-extrabold text-slate-800 flex items-center gap-2">
            <i data-lucide="sparkles" class="w-4 h-4 text-indigo-600"></i> Tham số Soạn đề Trắc nghiệm
          </h3>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Tên bài kiểm tra *</label>
            <input id="ai-title" value="${esc(meta.title)}" placeholder="VD: Kiểm tra 15 phút Chương Hàm số bậc hai" class="edu-input" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Môn học</label>
              <select id="ai-subject" class="edu-select">
                ${db.subjects.map(s => `<option value="${esc(s.id)}" ${meta.subjectId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Lớp áp dụng</label>
              <select id="ai-class" class="edu-select">
                <option value="ALL" ${meta.classId === 'ALL' ? 'selected' : ''}>Toàn khối</option>
                ${db.classes.map(c => `<option value="${esc(c.id)}" ${meta.classId === c.id ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Chủ đề bài học *</label>
            <input id="ai-topic" value="${esc(meta.topic)}" placeholder="VD: Định luật bảo toàn cơ năng / Mệnh đề tập hợp..." class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Dán nội dung bài giảng / Tài liệu tham khảo (Tùy chọn)</label>
            <textarea id="ai-source" rows="4" placeholder="Dán tóm tắt lý thuyết SGK hoặc nội dung bài giảng để AI tạo câu hỏi bám sát..." class="edu-textarea">${esc(meta.sourceContent)}</textarea>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Số câu</label>
              <input id="ai-count" type="number" min="2" max="20" value="${meta.questionCount}" class="edu-input text-xs" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Thời gian (phút)</label>
              <input id="ai-duration" type="number" min="3" max="90" value="${meta.durationMinutes}" class="edu-input text-xs" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Tối đa rời tab</label>
              <input id="ai-maxv" type="number" min="1" max="10" value="${meta.maxViolations}" class="edu-input text-xs" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Đẩy vào cột điểm</label>
              <select id="ai-target" class="edu-select text-xs">
                <option value="tx1" ${meta.gradeTarget === 'tx1' ? 'selected' : ''}>ĐĐGtx 1</option>
                <option value="tx2" ${meta.gradeTarget === 'tx2' ? 'selected' : ''}>ĐĐGtx 2</option>
                <option value="tx3" ${meta.gradeTarget === 'tx3' ? 'selected' : ''}>ĐĐGtx 3</option>
                <option value="gk" ${meta.gradeTarget === 'gk' ? 'selected' : ''}>Giữa kỳ</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Mức độ nhận thức</label>
            <select id="ai-diff" class="edu-select">
              <option ${meta.difficulty === 'Nhận biết - Thông hiểu' ? 'selected' : ''}>Nhận biết - Thông hiểu</option>
              <option ${meta.difficulty === 'Thông hiểu' ? 'selected' : ''}>Thông hiểu</option>
              <option ${meta.difficulty === 'Vận dụng - Vận dụng cao' ? 'selected' : ''}>Vận dụng - Vận dụng cao</option>
            </select>
          </div>
          <div class="flex flex-col sm:flex-row gap-2 pt-2">
            <button type="button" id="btn-gen-ai" class="btn-primary flex-1 text-xs py-2.5">
              <i data-lucide="sparkles" class="w-4 h-4"></i> Sinh đề bằng AI (API Key)
            </button>
            <button type="button" id="btn-gen-offline" class="btn-secondary flex-1 text-xs py-2.5">
              <i data-lucide="zap" class="w-4 h-4 text-amber-500"></i> Tạo đề mẫu Offline
            </button>
          </div>
        </div>
      </div>

      <!-- Bản xem trước & Xuất bản đề thi -->
      <div class="lg:col-span-7 edu-card p-5 flex flex-col">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
          <div>
            <h3 class="text-sm font-extrabold text-slate-800">Bản xem trước Bộ câu hỏi (${draft.length} câu)</h3>
            <p class="text-xs text-slate-500">Giáo viên có thể rà soát, xóa câu chưa ưng ý trước khi xuất bản lên Phòng thi.</p>
          </div>
          <button type="button" id="btn-publish-quiz" class="btn-success text-xs" ${draft.length === 0 ? 'disabled' : ''}>
            <i data-lucide="send" class="w-4 h-4"></i> Xuất bản lên Phòng thi
          </button>
        </div>

        <div class="space-y-3 overflow-y-auto max-h-[680px] pr-1">
          ${draft.length ? draft.map((q, idx) => `
            <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="text-sm font-bold text-slate-900">Câu ${idx + 1}: ${esc(q.question)}</div>
                <button type="button" data-del-draft="${idx}" class="text-rose-500 hover:text-rose-700 p-1 shrink-0" title="Xóa câu này"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                ${q.options.map((opt, oi) => `
                  <div class="px-3 py-2 rounded-lg border ${oi === q.correctIndex ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold' : 'bg-white border-slate-200 text-slate-700'}">
                    <strong>${String.fromCharCode(65 + oi)}.</strong> ${esc(opt)} ${oi === q.correctIndex ? '✓' : ''}
                  </div>
                `).join('')}
              </div>
              <div class="text-[11px] text-blue-800 bg-blue-50/80 px-3 py-1.5 rounded-lg">
                <strong>Giải thích:</strong> ${esc(q.explanation)}
              </div>
            </div>
          `).join('') : `
            <div class="py-20 text-center space-y-3">
              <div class="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <i data-lucide="wand-2" class="w-7 h-7"></i>
              </div>
              <div class="text-sm font-bold text-slate-700">Chưa có câu hỏi nháp nào</div>
              <p class="text-xs text-slate-500 max-w-sm mx-auto">
                Nhập chủ đề bài học hoặc dán nội dung bài giảng ở cột bên trái, sau đó bấm <strong>Sinh đề bằng AI</strong> (hoặc <strong>Tạo đề mẫu Offline</strong> để trải nghiệm ngay).
              </p>
            </div>
          `}
        </div>
      </div>
    </div>
  `;

  const syncMetaFromDOM = () => {
    viewState.aiDraftMeta = {
      title: document.getElementById('ai-title').value.trim(),
      subjectId: document.getElementById('ai-subject').value,
      classId: document.getElementById('ai-class').value,
      topic: document.getElementById('ai-topic').value.trim(),
      sourceContent: document.getElementById('ai-source').value.trim(),
      questionCount: Number(document.getElementById('ai-count').value || 5),
      difficulty: document.getElementById('ai-diff').value,
      durationMinutes: Number(document.getElementById('ai-duration').value || 15),
      maxViolations: Number(document.getElementById('ai-maxv').value || 3),
      gradeTarget: document.getElementById('ai-target').value
    };
    return viewState.aiDraftMeta;
  };

  document.getElementById('ai-provider')?.addEventListener('change', e => {
    const prov = e.target.value;
    const cur = getAIConfig();
    document.getElementById('ai-model').value = prov === 'openai' ? cur.openaiModel : cur.geminiModel;
  });

  document.getElementById('btn-save-ai-key')?.addEventListener('click', () => {
    const provider = document.getElementById('ai-provider').value;
    const model = document.getElementById('ai-model').value.trim();
    const apiKey = document.getElementById('ai-apikey').value.trim();
    saveAIConfig({
      provider,
      apiKey,
      ...(provider === 'openai' ? { openaiModel: model || 'gpt-4o-mini' } : { geminiModel: model || 'gemini-3.8-flash' })
    });
    showToast('Đã lưu API Key an toàn vào trình duyệt của bạn!', 'success');
    renderLMS();
  });

  document.getElementById('btn-gen-ai')?.addEventListener('click', async e => {
    const btn = e.currentTarget;
    const m = syncMetaFromDOM();
    if (!m.topic && !m.sourceContent) {
      showToast('Vui lòng nhập Chủ đề bài học hoặc dán Nội dung bài giảng trước.', 'warning');
      return;
    }
    btn.disabled = true;
    btn.innerHTML = `<span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span> Đang gọi AI soạn đề...`;
    try {
      const questions = await generateQuizWithAI({
        topic: m.topic || m.title,
        sourceContent: m.sourceContent,
        subjectName: getSubjectName(m.subjectId),
        questionCount: m.questionCount,
        difficulty: m.difficulty
      });
      viewState.aiDraftQuestions = questions;
      if (!viewState.aiDraftMeta.title) {
        viewState.aiDraftMeta.title = `Kiểm tra: ${m.topic || getSubjectName(m.subjectId)}`;
      }
      showToast(`AI đã soạn thành công ${questions.length} câu hỏi trắc nghiệm!`, 'success');
      renderLMS();
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="sparkles" class="w-4 h-4"></i> Sinh đề bằng AI (API Key)`;
      if (window.lucide) window.lucide.createIcons();
    }
  });

  document.getElementById('btn-gen-offline')?.addEventListener('click', () => {
    const m = syncMetaFromDOM();
    const topic = m.topic || 'Kiến thức trọng tâm chương hiện tại';
    viewState.aiDraftQuestions = generateOfflineSampleQuiz({
      topic,
      sourceContent: m.sourceContent,
      subjectName: getSubjectName(m.subjectId),
      questionCount: m.questionCount,
      difficulty: m.difficulty
    });
    if (!viewState.aiDraftMeta.title) {
      viewState.aiDraftMeta.title = `Kiểm tra nhanh: ${topic}`;
    }
    showToast(`Đã tạo ${viewState.aiDraftQuestions.length} câu hỏi mẫu Offline để kiểm thử ngay!`, 'success');
    renderLMS();
  });

  body.querySelectorAll('[data-del-draft]').forEach(btn => {
    btn.addEventListener('click', () => {
      syncMetaFromDOM();
      viewState.aiDraftQuestions.splice(Number(btn.getAttribute('data-del-draft')), 1);
      renderLMS();
    });
  });

  document.getElementById('btn-publish-quiz')?.addEventListener('click', async () => {
    const m = syncMetaFromDOM();
    if (!viewState.aiDraftQuestions.length) return;
    const quiz = {
      id: genId('QUIZ'),
      title: m.title || `Bài kiểm tra ${getSubjectName(m.subjectId)} (${m.topic || 'Tổng hợp'})`,
      subjectId: m.subjectId,
      classId: m.classId,
      teacherName: currentUser.fullName,
      durationMinutes: m.durationMinutes,
      maxViolations: m.maxViolations,
      gradeTarget: m.gradeTarget,
      createdAt: new Date().toISOString().split('T')[0],
      createdByAI: true,
      questions: viewState.aiDraftQuestions
    };
    await apiService.upsert('quizzes', quiz);
    viewState.aiDraftQuestions = [];
    viewState.lmsTab = 'exams';
    showToast('Đã xuất bản đề thi lên Phòng thi trực tuyến!', 'success');
    renderLMS();
  });
}

// ============================================================================
// PHÒNG THI TRỰC TUYẾN CHỐNG GIAN LẬN (PROCTORED EXAM ENGINE)
// ============================================================================
function renderOnlineExamHub(body, isStaff) {
  const db = apiService.getDB();
  const quizzes = db.quizzes.filter(q => isStaff || q.classId === 'ALL' || q.classId === currentUser.classId);
  const results = [...db.quizResults]
    .filter(r => isStaff || r.studentId === currentUser.studentId)
    .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));

  body.innerHTML = `
    <div class="space-y-5">
      <div class="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <i data-lucide="shield-check" class="w-5 h-5 text-indigo-600 shrink-0"></i>
          <div>
            <strong>Chế độ Phòng thi Chống gian lận kích hoạt:</strong>
            Tự động đảo thứ tự câu hỏi & 4 phương án trả lời, đếm ngược thời gian, phát hiện thoát tab / chuyển cửa sổ và tự động đẩy điểm vào Sổ điểm điện tử.
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        ${quizzes.map(qz => `
          <div class="edu-card edu-card-hover p-5 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="badge bg-blue-100 text-blue-700">${esc(getSubjectName(qz.subjectId))} • Lớp ${esc(qz.classId)}</span>
                ${qz.createdByAI ? `<span class="badge bg-indigo-100 text-indigo-700">✨ AI Generated</span>` : ''}
              </div>
              <h4 class="text-base font-extrabold text-slate-900 leading-snug">${esc(qz.title)}</h4>
              <div class="grid grid-cols-2 gap-2 text-xs text-slate-600 pt-1">
                <div class="flex items-center gap-1.5"><i data-lucide="clock" class="w-3.5 h-3.5 text-blue-600"></i> ${qz.durationMinutes} phút</div>
                <div class="flex items-center gap-1.5"><i data-lucide="help-circle" class="w-3.5 h-3.5 text-sky-600"></i> ${qz.questions.length} câu hỏi</div>
                <div class="flex items-center gap-1.5"><i data-lucide="shield-alert" class="w-3.5 h-3.5 text-rose-500"></i> Tối đa ${qz.maxViolations} lần rời tab</div>
                <div class="flex items-center gap-1.5"><i data-lucide="database" class="w-3.5 h-3.5 text-emerald-600"></i> Đẩy cột ${esc((qz.gradeTarget || 'tx3').toUpperCase())}</div>
              </div>
            </div>
            <div class="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <span class="text-[11px] text-slate-400">GV: ${esc(qz.teacherName)}</span>
              <div class="flex items-center gap-1.5">
                ${isStaff ? `<button type="button" data-del-quiz="${esc(qz.id)}" class="p-2 rounded-lg text-rose-500 hover:bg-rose-50" title="Xóa đề"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
                <button type="button" data-start-quiz="${esc(qz.id)}" class="btn-primary text-xs">
                  <i data-lucide="play" class="w-3.5 h-3.5"></i> ${isStaff ? 'Thi thử đề' : 'Bắt đầu làm bài'}
                </button>
              </div>
            </div>
          </div>
        `).join('') || `<div class="col-span-full text-center py-10 text-slate-400 text-sm">Chưa có đề thi trực tuyến nào.</div>`}
      </div>

      <!-- Lịch sử kết quả thi -->
      <div class="edu-card p-5 space-y-3">
        <h3 class="text-sm font-extrabold text-slate-800">Kết quả Thi trực tuyến & Đồng bộ Sổ điểm</h3>
        <div class="edu-table-wrap">
          <table class="edu-table">
            <thead>
              <tr><th>Đề thi</th><th>Học sinh</th><th>Môn</th><th>Số câu đúng</th><th>Điểm số</th><th>Vi phạm tab</th><th>Sổ điểm</th><th>Ngày nộp</th></tr>
            </thead>
            <tbody>
              ${results.map(r => `
                <tr>
                  <td class="font-bold text-slate-800 text-xs">${esc(r.quizTitle)}</td>
                  <td class="text-xs font-semibold">${esc(r.studentName)} <span class="text-slate-400">(${esc(r.classId)})</span></td>
                  <td class="text-xs">${esc(getSubjectName(r.subjectId))}</td>
                  <td class="text-xs font-bold">${r.correctCount}/${r.totalQuestions}</td>
                  <td><span class="badge ${r.score >= 8 ? 'bg-emerald-100 text-emerald-700' : r.score >= 5 ? 'bg-blue-100 text-blue-700' : 'bg-rose-100 text-rose-700'} text-sm">${r.score}</span></td>
                  <td><span class="badge ${r.violations > 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}">${r.violations} lần</span></td>
                  <td>${r.pushedToGradebook ? '<span class="badge bg-emerald-100 text-emerald-700">✓ Đã đẩy</span>' : '<span class="badge bg-slate-100 text-slate-500">Thi thử / Đã khóa</span>'}</td>
                  <td class="text-xs text-slate-500">${esc(r.submittedAt)}</td>
                </tr>
              `).join('') || `<tr><td colspan="8" class="text-center py-6 text-slate-400">Chưa có lượt làm bài nào.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  body.querySelectorAll('[data-start-quiz]').forEach(btn => {
    btn.addEventListener('click', () => {
      const qz = db.quizzes.find(x => x.id === btn.getAttribute('data-start-quiz'));
      if (qz) launchProctoredExam(qz);
    });
  });

  body.querySelectorAll('[data-del-quiz]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-quiz');
      confirmDialog('Xóa đề thi', 'Bạn chắc chắn muốn xóa đề thi này khỏi Phòng thi trực tuyến?', async () => {
        await apiService.remove('quizzes', id);
        showToast('Đã xóa đề thi.', 'info');
        renderLMS();
      });
    });
  });
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function launchProctoredExam(quiz) {
  const root = document.getElementById('exam-proctor-root');
  if (!root) return;

  // Đảo ngẫu nhiên câu hỏi VÀ đảo ngẫu nhiên 4 đáp án từng câu
  const preparedQuestions = shuffleArray(quiz.questions).map((q, qIdx) => {
    const taggedOptions = q.options.map((text, origIdx) => ({ text, isCorrect: origIdx === q.correctIndex }));
    const shuffledOptions = shuffleArray(taggedOptions);
    const correctIdx = shuffledOptions.findIndex(o => o.isCorrect);
    return {
      index: qIdx,
      question: q.question,
      options: shuffledOptions.map(o => o.text),
      correctIndex: correctIdx,
      explanation: q.explanation
    };
  });

  const answers = new Array(preparedQuestions.length).fill(null);
  let remainingSeconds = Math.max(60, Number(quiz.durationMinutes || 15) * 60);
  const startTimestamp = Date.now();
  let violations = 0;
  const maxViolations = Number(quiz.maxViolations || 3);
  let finished = false;
  let timerId = null;

  const formatTime = sec => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const cleanupListeners = () => {
    if (timerId) clearInterval(timerId);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('blur', onWindowBlur);
  };

  const recordViolation = reason => {
    if (finished) return;
    violations++;
    const vBadge = document.getElementById('exam-violation-badge');
    const vWarn = document.getElementById('exam-warning-banner');
    if (vBadge) vBadge.textContent = `Vi phạm rời tab: ${violations} / ${maxViolations}`;
    if (vWarn) {
      vWarn.classList.remove('hidden');
      vWarn.textContent = `⚠️ CẢNH BÁO GIAN LẬN (${violations}/${maxViolations}): Phát hiện ${reason}! Nếu vượt quá ${maxViolations} lần, bài thi sẽ tự động nộp ngay lập tức.`;
    }
    showToast(`Cảnh báo rời phòng thi (${violations}/${maxViolations})!`, 'warning');
    if (violations >= maxViolations) {
      finishExam('Tự động nộp bài do vượt quá số lần rời tab cho phép!');
    }
  };

  let lastViolationTs = 0;
  const throttledViolation = reason => {
    const now = Date.now();
    if (now - lastViolationTs < 1200) return;
    lastViolationTs = now;
    recordViolation(reason);
  };

  const onVisibilityChange = () => {
    if (document.hidden) throttledViolation('chuyển sang tab hoặc ứng dụng khác');
  };
  const onWindowBlur = () => {
    throttledViolation('rời khỏi cửa sổ phòng thi');
  };

  const finishExam = async (reason = '') => {
    if (finished) return;
    finished = true;
    cleanupListeners();

    let correctCount = 0;
    preparedQuestions.forEach((q, idx) => {
      if (answers[idx] === q.correctIndex) correctCount++;
    });
    const score = Math.round(((correctCount / preparedQuestions.length) * 10) * 10) / 10;
    const timeSpentSeconds = Math.round((Date.now() - startTimestamp) / 1000);

    // Tự động đẩy điểm vào Sổ điểm nếu là Học sinh & sổ điểm chưa khóa
    let pushedToGradebook = false;
    const cfg = getAppConfig();
    if (currentUser.role === 'student' && currentUser.studentId) {
      const db = apiService.getDB();
      const targetCol = quiz.gradeTarget || 'tx3';
      const sem = cfg.currentSemester || 'HK1';
      const lockKey = getGradeLockKey(currentUser.classId, quiz.subjectId, sem);
      const isLocked = Boolean(db.gradeLocks?.[lockKey]?.locked);

      if (!isLocked) {
        const gradeId = `G_${currentUser.studentId}_${quiz.subjectId}_${sem}`;
        const existing = db.grades.find(g => g.id === gradeId) || {
          id: gradeId,
          studentId: currentUser.studentId,
          classId: currentUser.classId,
          subjectId: quiz.subjectId,
          semester: sem,
          tx1: '', tx2: '', tx3: '', gk: '', ck: '', comment: ''
        };
        await apiService.upsert('grades', { ...existing, [targetCol]: score });
        pushedToGradebook = true;
      }
    }

    await apiService.upsert('quizResults', {
      id: genId('QR'),
      quizId: quiz.id,
      quizTitle: quiz.title,
      studentId: currentUser.studentId || currentUser.id,
      studentName: currentUser.fullName,
      classId: currentUser.classId || quiz.classId,
      subjectId: quiz.subjectId,
      score,
      correctCount,
      totalQuestions: preparedQuestions.length,
      violations,
      timeSpentSeconds,
      submittedAt: new Date().toISOString().split('T')[0],
      pushedToGradebook
    });

    // Hiển thị màn hình kết quả & đáp án chi tiết
    root.innerHTML = `
      <div class="exam-overlay p-4 sm:p-8">
        <div class="max-w-3xl mx-auto space-y-5">
          <div class="edu-card p-6 text-center space-y-3">
            ${reason ? `<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">${esc(reason)}</div>` : ''}
            <div class="text-xs font-bold uppercase tracking-wider text-blue-600">Kết quả Bài kiểm tra trực tuyến</div>
            <h2 class="text-xl font-extrabold text-slate-900">${esc(quiz.title)}</h2>
            <div class="text-5xl font-extrabold ${score >= 8 ? 'text-emerald-600' : score >= 5 ? 'text-blue-600' : 'text-rose-600'} py-2">
              ${score} <span class="text-lg text-slate-400 font-semibold">/ 10</span>
            </div>
            <div class="flex flex-wrap justify-center gap-3 text-xs font-semibold">
              <span class="badge bg-emerald-100 text-emerald-800">Đúng ${correctCount}/${preparedQuestions.length} câu</span>
              <span class="badge bg-slate-100 text-slate-700">Thời gian: ${formatTime(timeSpentSeconds)}</span>
              <span class="badge ${violations > 0 ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'}">Vi phạm rời tab: ${violations}</span>
              ${pushedToGradebook ? `<span class="badge bg-emerald-100 text-emerald-700">✓ Đã tự động cập nhật vào Sổ điểm (${esc((quiz.gradeTarget || 'tx3').toUpperCase())})</span>` : ''}
            </div>
            <div class="pt-3">
              <button type="button" id="btn-close-exam-result" class="btn-primary text-xs px-6 py-2.5">Quay về Phòng thi</button>
            </div>
          </div>

          <!-- Xem lại chi tiết từng câu hỏi & Lời giải -->
          <div class="space-y-3">
            ${preparedQuestions.map((q, idx) => {
              const userAns = answers[idx];
              const isRight = userAns === q.correctIndex;
              return `
                <div class="edu-card p-4 border-l-4 ${isRight ? 'border-l-emerald-500' : 'border-l-rose-500'} space-y-2">
                  <div class="flex items-start justify-between gap-2">
                    <div class="text-sm font-bold text-slate-900">Câu ${idx + 1}: ${esc(q.question)}</div>
                    <span class="badge ${isRight ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${isRight ? 'Đúng' : 'Sai'}</span>
                  </div>
                  <div class="space-y-1 text-xs">
                    ${q.options.map((opt, oi) => {
                      let cls = 'bg-slate-50 border-slate-200 text-slate-600';
                      if (oi === q.correctIndex) cls = 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold';
                      else if (oi === userAns) cls = 'bg-rose-50 border-rose-300 text-rose-800 font-bold';
                      return `<div class="px-3 py-2 rounded-lg border ${cls}">
                        <strong>${String.fromCharCode(65 + oi)}.</strong> ${esc(opt)}
                        ${oi === q.correctIndex ? ' (Đáp án đúng)' : oi === userAns ? ' (Bạn chọn)' : ''}
                      </div>`;
                    }).join('')}
                  </div>
                  <div class="text-xs text-blue-800 bg-blue-50 px-3 py-2 rounded-lg">
                    <strong>Lời giải:</strong> ${esc(q.explanation)}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-close-exam-result')?.addEventListener('click', () => {
      root.innerHTML = '';
      renderLMS();
    });
  };

  // Render giao diện làm bài thi
  root.innerHTML = `
    <div class="exam-overlay">
      <!-- Sticky Exam Topbar -->
      <div class="sticky top-0 z-20 bg-slate-900 text-white px-4 sm:px-8 py-3.5 shadow-lg">
        <div class="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-[11px] uppercase tracking-wider text-sky-300 font-bold">Phòng thi trực tuyến chống gian lận</div>
            <h2 class="text-sm sm:text-base font-extrabold">${esc(quiz.title)}</h2>
          </div>
          <div class="flex items-center gap-3">
            <span id="exam-violation-badge" class="badge bg-rose-500/20 text-rose-200 border border-rose-400/30">
              Vi phạm rời tab: 0 / ${maxViolations}
            </span>
            <div id="exam-timer" class="px-3.5 py-1.5 rounded-xl bg-blue-600 font-mono text-base font-extrabold">
              ${formatTime(remainingSeconds)}
            </div>
            <button type="button" id="btn-submit-exam" class="btn-success text-xs">Nộp bài</button>
          </div>
        </div>
      </div>

      <div class="max-w-4xl mx-auto p-4 sm:p-6 space-y-4">
        <div id="exam-warning-banner" class="hidden p-3.5 rounded-xl bg-rose-600 text-white text-xs font-bold shadow-md"></div>

        <div class="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs">
          <strong>Lưu ý:</strong> Đề thi đã được đảo ngẫu nhiên câu hỏi và đáp án. Không chuyển tab hoặc mở cửa sổ khác trong khi làm bài.
        </div>

        <div class="space-y-4">
          ${preparedQuestions.map((q, idx) => `
            <div class="edu-card p-5 space-y-3">
              <div class="text-sm sm:text-base font-bold text-slate-900">
                <span class="text-blue-700">Câu ${idx + 1}.</span> ${esc(q.question)}
              </div>
              <div class="grid grid-cols-1 gap-2">
                ${q.options.map((opt, oi) => `
                  <label class="exam-option" data-q-opt="${idx}-${oi}">
                    <input type="radio" name="exam_q_${idx}" value="${oi}" class="mt-0.5 accent-blue-600" />
                    <span class="text-sm text-slate-800"><strong>${String.fromCharCode(65 + oi)}.</strong> ${esc(opt)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>

        <div class="flex items-center justify-between pt-4 pb-10">
          <button type="button" id="btn-exit-exam" class="btn-secondary text-xs">Hủy & Thoát (Không lưu)</button>
          <button type="button" id="btn-submit-exam-bottom" class="btn-primary text-sm px-8 py-2.5">Hoàn thành & Nộp bài thi</button>
        </div>
      </div>
    </div>
  `;

  // Bind answer choices
  root.querySelectorAll('input[type="radio"]').forEach(radio => {
    radio.addEventListener('change', e => {
      const qIdx = Number(e.target.name.replace('exam_q_', ''));
      const optIdx = Number(e.target.value);
      answers[qIdx] = optIdx;
      root.querySelectorAll(`[data-q-opt^="${qIdx}-"]`).forEach(el => el.classList.remove('selected'));
      root.querySelector(`[data-q-opt="${qIdx}-${optIdx}"]`)?.classList.add('selected');
    });
  });

  const askSubmit = () => {
    const unanswered = answers.filter(a => a === null).length;
    confirmDialog(
      'Xác nhận nộp bài thi',
      unanswered > 0
        ? `Bạn còn ${unanswered} câu chưa chọn đáp án. Bạn có chắc muốn nộp bài ngay bây giờ?`
        : 'Bạn đã hoàn thành tất cả các câu hỏi. Xác nhận nộp bài để chấm điểm tự động?',
      () => finishExam(),
      false
    );
  };

  document.getElementById('btn-submit-exam')?.addEventListener('click', askSubmit);
  document.getElementById('btn-submit-exam-bottom')?.addEventListener('click', askSubmit);
  document.getElementById('btn-exit-exam')?.addEventListener('click', () => {
    confirmDialog('Thoát phòng thi', 'Kết quả hiện tại sẽ không được lưu. Bạn muốn thoát?', () => {
      finished = true;
      cleanupListeners();
      root.innerHTML = '';
    });
  });

  // Start Countdown & Anti-cheat Listeners
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('blur', onWindowBlur);
  timerId = setInterval(() => {
    remainingSeconds--;
    const tEl = document.getElementById('exam-timer');
    if (tEl) {
      tEl.textContent = formatTime(Math.max(0, remainingSeconds));
      if (remainingSeconds <= 60) tEl.classList.replace('bg-blue-600', 'bg-rose-600');
    }
    if (remainingSeconds <= 0) {
      finishExam('Hết thời gian làm bài — Hệ thống đã tự động nộp bài!');
    }
  }, 1000);
}

// ============================================================================
// MODULE 7: CỔNG THÔNG TIN & QUẢN LÝ THIẾT BỊ TRƯỜNG HỌC
// ============================================================================
function renderPortal() {
  const db = apiService.getDB();
  const main = document.getElementById('main-content');
  const isAdmin = currentUser.role === 'admin';
  const isStaff = isAdmin || currentUser.role === 'teacher';

  main.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 tab-bar">
        <div class="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
          <button class="tab-btn ${viewState.portalTab === 'announcements' ? 'active' : ''}" data-portal-tab="announcements">Bảng tin toàn trường (${db.announcements.length})</button>
          ${isStaff ? `<button class="tab-btn ${viewState.portalTab === 'assets' ? 'active' : ''}" data-portal-tab="assets">Thiết bị & Phòng bộ môn (${db.assets.length})</button>` : ''}
        </div>
      </div>
      <div id="portal-body"></div>
    </div>
  `;

  main.querySelectorAll('[data-portal-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      viewState.portalTab = btn.getAttribute('data-portal-tab');
      renderPortal();
      if (window.lucide) window.lucide.createIcons();
    });
  });

  const body = document.getElementById('portal-body');

  if (viewState.portalTab === 'announcements' || !isStaff) {
    const list = [...db.announcements]
      .filter(a => viewState.annCategoryFilter === 'ALL' || a.category === viewState.annCategoryFilter)
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.date || '').localeCompare(a.date || ''));

    body.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <select id="ann-cat-filter" class="edu-select w-48">
            <option value="ALL">Tất cả danh mục</option>
            <option value="Lịch thi" ${viewState.annCategoryFilter === 'Lịch thi' ? 'selected' : ''}>Lịch thi</option>
            <option value="Ngoại khóa" ${viewState.annCategoryFilter === 'Ngoại khóa' ? 'selected' : ''}>Ngoại khóa</option>
            <option value="Kế hoạch tuần" ${viewState.annCategoryFilter === 'Kế hoạch tuần' ? 'selected' : ''}>Kế hoạch tuần</option>
            <option value="Học vụ" ${viewState.annCategoryFilter === 'Học vụ' ? 'selected' : ''}>Học vụ</option>
          </select>
          ${isStaff ? `<button type="button" id="btn-add-ann" class="btn-primary text-xs"><i data-lucide="plus" class="w-4 h-4"></i> Đăng thông báo mới</button>` : ''}
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${list.map(a => `
            <div class="edu-card p-5 space-y-2.5 ${a.pinned ? 'border-blue-300 bg-blue-50/20' : ''}">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <span class="badge ${a.category === 'Lịch thi' ? 'bg-rose-100 text-rose-700' : a.category === 'Ngoại khóa' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}">
                    ${a.pinned ? '📌 ' : ''}${esc(a.category)}
                  </span>
                  <span class="text-xs text-slate-400">${esc(a.date)}</span>
                </div>
                ${isStaff ? `<button type="button" data-del-ann="${esc(a.id)}" class="text-rose-500 hover:text-rose-700 p-1"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
              </div>
              <h4 class="text-base font-extrabold text-slate-900">${esc(a.title)}</h4>
              <p class="text-sm text-slate-600 leading-relaxed">${esc(a.content)}</p>
              <div class="text-xs text-slate-400 pt-2 border-t border-slate-100">Đăng bởi: <strong class="text-slate-600">${esc(a.author)}</strong></div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    document.getElementById('ann-cat-filter')?.addEventListener('change', e => {
      viewState.annCategoryFilter = e.target.value;
      renderPortal();
    });
    document.getElementById('btn-add-ann')?.addEventListener('click', openAddAnnouncementModal);
    body.querySelectorAll('[data-del-ann]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await apiService.remove('announcements', btn.getAttribute('data-del-ann'));
        showToast('Đã xóa thông báo.', 'info');
        renderPortal();
      });
    });
  } else {
    // QUẢN LÝ THIẾT BỊ & ĐĂNG KÝ PHÒNG BỘ MÔN
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="edu-card p-5 lg:col-span-5 space-y-3.5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-slate-800">Danh mục Phòng bộ môn & Thiết bị</h3>
            ${isAdmin ? `<button type="button" id="btn-add-asset" class="btn-secondary text-xs"><i data-lucide="plus" class="w-3.5 h-3.5"></i> Thêm thiết bị</button>` : ''}
          </div>
          <div class="space-y-2.5">
            ${db.assets.map(a => `
              <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3">
                <div>
                  <div class="text-sm font-bold text-slate-800">${esc(a.name)}</div>
                  <div class="text-xs text-slate-500">${esc(a.category)} • ${esc(a.location)} • SL: ${a.quantity}</div>
                </div>
                <span class="badge ${a.status === 'Sẵn sàng' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">${esc(a.status)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="edu-card p-5 lg:col-span-7 space-y-3.5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-slate-800">Lịch Mượn / Sử dụng Phòng & Thiết bị</h3>
            <button type="button" id="btn-book-asset" class="btn-primary text-xs"><i data-lucide="calendar-plus" class="w-4 h-4"></i> Đăng ký mượn</button>
          </div>
          <div class="edu-table-wrap">
            <table class="edu-table">
              <thead>
                <tr><th>Thiết bị / Phòng</th><th>Giáo viên & Lớp</th><th>Thời gian</th><th>Mục đích</th><th>Trạng thái</th>${isAdmin ? '<th class="text-right">Duyệt</th>' : ''}</tr>
              </thead>
              <tbody>
                ${db.assetBookings.map(b => `
                  <tr>
                    <td class="text-xs font-bold text-slate-800">${esc(b.assetName)}</td>
                    <td class="text-xs">
                      <div class="font-semibold">${esc(b.teacherName)}</div>
                      <div class="text-slate-400">Lớp ${esc(b.classId)}</div>
                    </td>
                    <td class="text-xs whitespace-nowrap">
                      <div class="font-bold">${esc(b.date)}</div>
                      <div class="text-slate-500">${esc(b.period)}</div>
                    </td>
                    <td class="text-xs text-slate-600">${esc(b.purpose)}</td>
                    <td><span class="badge ${b.status === 'Đã duyệt' ? 'bg-emerald-100 text-emerald-700' : b.status === 'Đã trả' ? 'bg-slate-100 text-slate-600' : 'bg-amber-100 text-amber-800'}">${esc(b.status)}</span></td>
                    ${isAdmin ? `
                      <td class="text-right whitespace-nowrap">
                        ${b.status === 'Chờ duyệt' ? `<button type="button" data-bk-status="${esc(b.id)}|Đã duyệt" class="text-xs font-bold text-emerald-600 hover:underline mr-2">Duyệt</button>` : ''}
                        ${b.status === 'Đã duyệt' ? `<button type="button" data-bk-status="${esc(b.id)}|Đã trả" class="text-xs font-bold text-blue-600 hover:underline mr-2">Đã trả</button>` : ''}
                        <button type="button" data-del-bk="${esc(b.id)}" class="text-rose-500 hover:text-rose-700"><i data-lucide="trash-2" class="w-3.5 h-3.5 inline"></i></button>
                      </td>
                    ` : ''}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-add-asset')?.addEventListener('click', openAddAssetModal);
    document.getElementById('btn-book-asset')?.addEventListener('click', openBookAssetModal);
    body.querySelectorAll('[data-bk-status]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const [id, status] = btn.getAttribute('data-bk-status').split('|');
        const target = db.assetBookings.find(x => x.id === id);
        if (target) {
          await apiService.upsert('assetBookings', { ...target, status });
          showToast(`Đã cập nhật trạng thái phiếu mượn thành "${status}".`, 'success');
          renderPortal();
        }
      });
    });
    body.querySelectorAll('[data-del-bk]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await apiService.remove('assetBookings', btn.getAttribute('data-del-bk'));
        showToast('Đã xóa lịch đăng ký thiết bị.', 'info');
        renderPortal();
      });
    });
  }
}

function openAddAnnouncementModal() {
  openModal({
    title: 'Đăng Thông báo mới lên Cổng thông tin',
    bodyHtml: `
      <form id="form-ann" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tiêu đề thông báo *</label>
          <input name="title" required placeholder="VD: Thông báo nghỉ lễ / Lịch họp phụ huynh..." class="edu-input" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Danh mục</label>
            <select name="category" class="edu-select"><option>Lịch thi</option><option>Ngoại khóa</option><option>Kế hoạch tuần</option><option>Học vụ</option></select>
          </div>
          <div class="flex items-end pb-2">
            <label class="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input name="pinned" type="checkbox" class="accent-blue-600 w-4 h-4" /> Ghim lên đầu trang
            </label>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Nội dung chi tiết *</label>
          <textarea name="content" rows="4" required class="edu-textarea"></textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-ann" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Đăng thông báo</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-ann')?.addEventListener('click', closeModal);
  document.getElementById('form-ann')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('announcements', {
      id: genId('ANN'),
      title: fd.get('title').trim(),
      category: fd.get('category'),
      pinned: fd.get('pinned') === 'on',
      date: new Date().toISOString().split('T')[0],
      author: currentUser.fullName,
      content: fd.get('content').trim()
    });
    closeModal();
    showToast('Đã đăng thông báo toàn trường!', 'success');
    renderPortal();
  });
}

function openAddAssetModal() {
  openModal({
    title: 'Thêm Thiết bị / Phòng bộ môn',
    maxWidth: 'max-w-md',
    bodyHtml: `
      <form id="form-asset" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Tên thiết bị / phòng *</label>
          <input name="name" required placeholder="VD: Phòng Lab Hóa Học" class="edu-input" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Phân loại</label>
            <select name="category" class="edu-select"><option>Phòng bộ môn</option><option>Thiết bị dạy học</option><option>Thiết bị thực hành</option><option>Âm thanh</option></select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Số lượng</label>
            <input name="quantity" type="number" min="1" value="1" class="edu-input" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Vị trí</label>
          <input name="location" value="Khu B" class="edu-input" />
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-ast" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Thêm thiết bị</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-ast')?.addEventListener('click', closeModal);
  document.getElementById('form-asset')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiService.upsert('assets', {
      id: genId('AST'),
      name: fd.get('name').trim(),
      category: fd.get('category'),
      location: fd.get('location').trim(),
      quantity: Number(fd.get('quantity') || 1),
      status: 'Sẵn sàng'
    });
    closeModal();
    showToast('Đã thêm thiết bị vào kho!', 'success');
    renderPortal();
  });
}

function openBookAssetModal() {
  const db = apiService.getDB();
  openModal({
    title: 'Đăng ký Mượn Thiết bị / Phòng bộ môn',
    bodyHtml: `
      <form id="form-book" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Chọn thiết bị / phòng</label>
          <select name="assetId" class="edu-select">
            ${db.assets.map(a => `<option value="${esc(a.id)}">${esc(a.name)} (${esc(a.location)})</option>`).join('')}
          </select>
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Ngày sử dụng</label>
            <input name="date" type="date" required value="${new Date().toISOString().split('T')[0]}" class="edu-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Khung tiết</label>
            <select name="period" class="edu-select">
              <option>Tiết 1 - Tiết 2 (Sáng)</option>
              <option>Tiết 2 - Tiết 3 (Sáng)</option>
              <option>Tiết 4 - Tiết 5 (Sáng)</option>
              <option>Tiết 6 - Tiết 7 (Chiều)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Lớp học</label>
            <select name="classId" class="edu-select">${db.classes.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Mục đích sử dụng *</label>
          <input name="purpose" required placeholder="VD: Thực hành Tin học / Thí nghiệm Quang học..." class="edu-input" />
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" id="cancel-bk" class="btn-secondary text-xs">Hủy</button>
          <button type="submit" class="btn-primary text-xs">Gửi đăng ký</button>
        </div>
      </form>
    `
  });
  document.getElementById('cancel-bk')?.addEventListener('click', closeModal);
  document.getElementById('form-book')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const assetId = fd.get('assetId');
    const date = fd.get('date');
    const period = fd.get('period');
    const asset = db.assets.find(a => a.id === assetId);

    // Kiểm tra trùng lịch mượn phòng/thiết bị
    const dup = db.assetBookings.find(b => b.assetId === assetId && b.date === date && b.period === period && b.status !== 'Đã trả');
    if (dup) {
      showToast(`Phòng/Thiết bị này đã được ${dup.teacherName} đăng ký vào ${date} (${period})!`, 'error');
      return;
    }

    await apiService.upsert('assetBookings', {
      id: genId('BK'),
      assetId,
      assetName: asset?.name || assetId,
      teacherId: currentUser.teacherId || currentUser.id,
      teacherName: currentUser.fullName,
      classId: fd.get('classId'),
      date,
      period,
      purpose: fd.get('purpose').trim(),
      status: currentUser.role === 'admin' ? 'Đã duyệt' : 'Chờ duyệt'
    });
    closeModal();
    showToast('Đã đăng ký lịch sử dụng thiết bị thành công!', 'success');
    renderPortal();
  });
}

// ============================================================================
// MODULE 8: CÀI ĐẶT HỆ THỐNG, GOOGLE SHEETS API & SAO LƯU
// ============================================================================
function renderSettings() {
  const cfg = getAppConfig();
  const aiCfg = getAIConfig();
  const main = document.getElementById('main-content');
  const isAdmin = currentUser.role === 'admin';

  main.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Kết nối Google Apps Script Backend -->
      <div class="edu-card p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <i data-lucide="cloud" class="w-5 h-5 text-blue-600"></i> Kết nối Backend Serverless (Google Sheets)
          </h3>
          <span class="badge ${apiService.getModeInfo().badgeClass}">${esc(apiService.getModeInfo().label)}</span>
        </div>
        <p class="text-xs text-slate-600 leading-relaxed">
          Triển khai file <code>backend-google-script/Code.gs</code> thành Web App trên Google Apps Script rồi dán URL vào đây. Để trống để chạy <strong>Chế độ Demo (LocalStorage)</strong>.
        </p>
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Google Apps Script Web App URL</label>
            <input id="cfg-gas-url" type="url" value="${esc(cfg.GOOGLE_APPS_SCRIPT_URL)}" placeholder="https://script.google.com/macros/s/.../exec" class="edu-input" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Tên trường học</label>
              <input id="cfg-school-name" value="${esc(cfg.schoolName)}" ${!isAdmin ? 'disabled' : ''} class="edu-input" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Năm học / Học kỳ</label>
              <div class="flex gap-2">
                <input id="cfg-year" value="${esc(cfg.academicYear)}" ${!isAdmin ? 'disabled' : ''} class="edu-input" />
                <select id="cfg-sem" ${!isAdmin ? 'disabled' : ''} class="edu-select w-24">
                  <option value="HK1" ${cfg.currentSemester === 'HK1' ? 'selected' : ''}>HK1</option>
                  <option value="HK2" ${cfg.currentSemester === 'HK2' ? 'selected' : ''}>HK2</option>
                </select>
              </div>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 pt-2">
            <button type="button" id="btn-save-cfg" class="btn-primary text-xs">Lưu cấu hình</button>
            <button type="button" id="btn-test-gas" class="btn-secondary text-xs">Kiểm tra kết nối</button>
            <button type="button" id="btn-push-gas" class="btn-success text-xs">Đẩy dữ liệu lên Sheets</button>
            <button type="button" id="btn-pull-gas" class="btn-secondary text-xs">Tải từ Sheets về</button>
          </div>
        </div>
      </div>

      <!-- AI Key & Backup/Restore -->
      <div class="space-y-5">
        <div class="edu-card p-6 space-y-3">
          <h3 class="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <i data-lucide="sparkles" class="w-5 h-5 text-indigo-600"></i> API Key Trợ lý AI Soạn đề (Cá nhân)
          </h3>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Nhà cung cấp</label>
              <select id="set-ai-provider" class="edu-select">
                <option value="gemini" ${aiCfg.provider === 'gemini' ? 'selected' : ''}>Google Gemini</option>
                <option value="openai" ${aiCfg.provider === 'openai' ? 'selected' : ''}>OpenAI</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">API Key</label>
              <input id="set-ai-key" type="password" value="${esc(aiCfg.apiKey)}" placeholder="AIza... hoặc sk-..." class="edu-input" />
            </div>
          </div>
          <button type="button" id="btn-save-set-ai" class="btn-primary text-xs">Lưu API Key trên trình duyệt</button>
        </div>

        <div class="edu-card p-6 space-y-3">
          <h3 class="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <i data-lucide="hard-drive" class="w-5 h-5 text-emerald-600"></i> Sao lưu & Khôi phục Dữ liệu (JSON)
          </h3>
          <p class="text-xs text-slate-500">Xuất toàn bộ dữ liệu trường học thành file JSON để lưu trữ hoặc khôi phục lại bất kỳ lúc nào.</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="btn-export-json" class="btn-secondary text-xs"><i data-lucide="download" class="w-4 h-4"></i> Tải file Sao lưu (.json)</button>
            <label class="btn-secondary text-xs cursor-pointer">
              <i data-lucide="upload" class="w-4 h-4"></i> Khôi phục từ JSON
              <input type="file" id="input-import-json" accept=".json" class="hidden" />
            </label>
            <button type="button" id="btn-reset-demo" class="btn-danger text-xs"><i data-lucide="rotate-ccw" class="w-4 h-4"></i> Khôi phục dữ liệu mẫu gốc</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-save-cfg')?.addEventListener('click', () => {
    saveAppConfig({
      GOOGLE_APPS_SCRIPT_URL: document.getElementById('cfg-gas-url').value.trim(),
      schoolName: document.getElementById('cfg-school-name').value.trim(),
      academicYear: document.getElementById('cfg-year').value.trim(),
      currentSemester: document.getElementById('cfg-sem').value
    });
    hydrateChrome();
    showToast('Đã lưu cấu hình hệ thống!', 'success');
    renderSettings();
  });

  document.getElementById('btn-test-gas')?.addEventListener('click', async () => {
    const url = document.getElementById('cfg-gas-url').value.trim();
    try {
      const res = await apiService.testConnection(url);
      showToast(`Kết nối thành công tới Google Sheets! (${res.spreadsheetName || 'OK'})`, 'success');
    } catch (err) {
      showToast(`Lỗi kết nối: ${err.message}`, 'error');
    }
  });

  document.getElementById('btn-push-gas')?.addEventListener('click', async () => {
    try {
      await apiService.pushAllToRemote();
      hydrateChrome();
      showToast('Đã đồng bộ toàn bộ dữ liệu lên Google Sheets thành công!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-pull-gas')?.addEventListener('click', async () => {
    try {
      await apiService.pullAllFromRemote();
      hydrateChrome();
      showToast('Đã tải dữ liệu mới nhất từ Google Sheets!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-save-set-ai')?.addEventListener('click', () => {
    saveAIConfig({
      provider: document.getElementById('set-ai-provider').value,
      apiKey: document.getElementById('set-ai-key').value.trim()
    });
    showToast('Đã lưu API Key AI cá nhân!', 'success');
  });

  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    const blob = new Blob([apiService.exportJSONBackup()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `EduCore_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    showToast('Đã tải xuống file sao lưu JSON!', 'success');
  });

  document.getElementById('input-import-json')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        apiService.importJSONBackup(ev.target.result);
        showToast('Khôi phục dữ liệu từ file JSON thành công!', 'success');
        navigate('overview');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-reset-demo')?.addEventListener('click', () => {
    confirmDialog('Khôi phục dữ liệu mẫu gốc', 'Toàn bộ thay đổi cục bộ hiện tại sẽ được đặt lại về dữ liệu mẫu ban đầu. Bạn chắc chắn?', () => {
      apiService.resetDemoData();
      showToast('Đã khôi phục dữ liệu mẫu ban đầu!', 'info');
      navigate('overview');
    });
  });
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
