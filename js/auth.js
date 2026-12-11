/**
 * EduCore Portal - Authentication & Role-Based Access Control (RBAC)
 * Quản lý đăng nhập, phiên làm việc, phân quyền 4 vai trò (Admin, Teacher, Student, Parent)
 * và hiển thị Cổng thông tin chung trên trang index.html.
 */

import { STORAGE_KEYS, getAppConfig } from './config.js';
import { apiService } from './apiService.js';

export const ROLE_META = {
  admin: {
    label: 'Ban Giám Hiệu',
    shortLabel: 'Admin',
    badgeClass: 'bg-blue-100 text-blue-800',
    modules: ['overview', 'academic', 'timetable', 'attendance', 'gradebook', 'lms', 'portal', 'settings']
  },
  teacher: {
    label: 'Giáo viên',
    shortLabel: 'Giáo viên',
    badgeClass: 'bg-sky-100 text-sky-800',
    modules: ['overview', 'academic', 'timetable', 'attendance', 'gradebook', 'lms', 'portal', 'settings']
  },
  student: {
    label: 'Học sinh',
    shortLabel: 'Học sinh',
    badgeClass: 'bg-emerald-100 text-emerald-800',
    modules: ['overview', 'timetable', 'attendance', 'gradebook', 'lms', 'portal']
  },
  parent: {
    label: 'Phụ huynh',
    shortLabel: 'Phụ huynh',
    badgeClass: 'bg-purple-100 text-purple-800',
    modules: ['overview', 'timetable', 'attendance', 'gradebook', 'portal']
  }
};

export function getCurrentUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCurrentUser(user) {
  const safeUser = { ...user };
  delete safeUser.password;
  localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(safeUser));
  return safeUser;
}

export function logout() {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  window.location.href = './index.html';
}

export function requireAuth() {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = './index.html';
    return null;
  }
  return user;
}

export function canAccessModule(user, moduleId) {
  if (!user) return false;
  const meta = ROLE_META[user.role];
  return meta ? meta.modules.includes(moduleId) : false;
}

export function authenticate(username, password) {
  const db = apiService.getDB();
  const uname = String(username || '').trim().toLowerCase();
  const pwd = String(password || '').trim();
  const found = (db.users || []).find(
    u => u.username.toLowerCase() === uname && u.password === pwd
  );
  if (!found) return null;
  return setCurrentUser(found);
}

/**
 * Khởi chạy trang Đăng nhập & Cổng thông tin chung (index.html)
 */
async function initLoginPage() {
  const loginForm = document.getElementById('login-form');
  if (!loginForm) return; // Không phải trang index.html

  // Nếu đã đăng nhập sẵn và không có ?switch=1 -> cho phép bấm nút vào thẳng dashboard
  await apiService.init();
  const db = apiService.getDB();
  const cfg = getAppConfig();
  const modeInfo = apiService.getModeInfo();

  const schoolNameEls = document.querySelectorAll('[data-school-name]');
  schoolNameEls.forEach(el => (el.textContent = cfg.schoolName));

  const yearEl = document.getElementById('portal-academic-year');
  if (yearEl) yearEl.textContent = `Năm học ${cfg.academicYear} • ${cfg.currentSemester}`;

  const modeBadge = document.getElementById('login-mode-badge');
  if (modeBadge) {
    modeBadge.textContent = modeInfo.label;
    modeBadge.className = `badge ${modeInfo.badgeClass}`;
  }

  // Hiển thị nhanh thống kê trường học
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('stat-classes', (db.classes || []).length);
  setTxt('stat-students', (db.students || []).length);
  setTxt('stat-teachers', (db.teachers || []).length);
  setTxt('stat-quizzes', (db.quizzes || []).length);

  // Render Cổng thông tin công khai (Announcements)
  const annContainer = document.getElementById('public-announcements');
  if (annContainer) {
    const sorted = [...(db.announcements || [])]
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.date || '').localeCompare(a.date || ''))
      .slice(0, 3);

    const catColors = {
      'Lịch thi': 'bg-rose-500/20 text-rose-100 border-rose-400/30',
      'Ngoại khóa': 'bg-emerald-500/20 text-emerald-100 border-emerald-400/30',
      'Kế hoạch tuần': 'bg-sky-500/20 text-sky-100 border-sky-400/30'
    };

    annContainer.innerHTML = sorted
      .map(
        a => `
      <div class="p-3.5 rounded-xl bg-white/10 border border-white/15 backdrop-blur-sm hover:bg-white/15 transition">
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full border ${catColors[a.category] || 'bg-blue-500/20 text-blue-100 border-blue-400/30'}">
            ${a.pinned ? '📌 ' : ''}${escapeHtml(a.category || 'Thông báo')}
          </span>
          <span class="text-xs text-blue-200/80">${escapeHtml(a.date || '')}</span>
        </div>
        <h4 class="text-sm font-bold text-white leading-snug mb-1">${escapeHtml(a.title)}</h4>
        <p class="text-xs text-blue-100/80 line-clamp-2">${escapeHtml(a.content)}</p>
      </div>`
      )
      .join('');
  }

  // Nếu có phiên đăng nhập trước đó
  const existing = getCurrentUser();
  const resumeBanner = document.getElementById('resume-session-banner');
  if (existing && resumeBanner) {
    resumeBanner.classList.remove('hidden');
    const nameSpan = document.getElementById('resume-user-name');
    if (nameSpan) nameSpan.textContent = `${existing.fullName} (${ROLE_META[existing.role]?.label || existing.role})`;
  }

  // Toggle hiện/ẩn mật khẩu
  const togglePwdBtn = document.getElementById('toggle-password');
  const pwdInput = document.getElementById('password');
  if (togglePwdBtn && pwdInput) {
    togglePwdBtn.addEventListener('click', () => {
      const isPwd = pwdInput.type === 'password';
      pwdInput.type = isPwd ? 'text' : 'password';
      togglePwdBtn.setAttribute('aria-label', isPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    });
  }

  // Xử lý submit form đăng nhập
  const errorBox = document.getElementById('login-error');
  const submitLogin = (u, p) => {
    const user = authenticate(u, p);
    if (!user) {
      if (errorBox) {
        errorBox.textContent = 'Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng thử lại hoặc chọn tài khoản Demo bên dưới.';
        errorBox.classList.remove('hidden');
      }
      return;
    }
    window.location.href = './dashboard.html';
  };

  loginForm.addEventListener('submit', e => {
    e.preventDefault();
    if (errorBox) errorBox.classList.add('hidden');
    const u = document.getElementById('username').value;
    const p = document.getElementById('password').value;
    submitLogin(u, p);
  });

  // Các nút đăng nhập nhanh theo 4 vai trò
  document.querySelectorAll('[data-demo-login]').forEach(btn => {
    btn.addEventListener('click', () => {
      const u = btn.getAttribute('data-demo-user');
      const p = btn.getAttribute('data-demo-pass') || '123456';
      document.getElementById('username').value = u;
      document.getElementById('password').value = p;
      submitLogin(u, p);
    });
  });

  if (window.lucide) window.lucide.createIcons();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Tự động chạy nếu đang mở index.html
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLoginPage);
} else {
  initLoginPage();
}
