/**
 * EduCore Portal - System Configuration
 * Cấu hình trung tâm cho API Google Apps Script, Adapter Supabase/LocalStorage và Quy chuẩn điểm số.
 */

export const STORAGE_KEYS = {
  DB: 'educore_portal_db_v2',
  SESSION: 'educore_portal_session_v2',
  SETTINGS: 'educore_portal_settings_v2',
  AI_CONFIG: 'educore_portal_ai_config_v2'
};

export const DEFAULT_CONFIG = {
  schoolName: 'Trường THPT Chuyên EduCore',
  schoolCode: 'THPT-EC-01',
  department: 'Sở Giáo dục và Đào tạo TP. Hồ Chí Minh',
  academicYear: '2026 - 2027',
  currentSemester: 'HK1',

  /**
   * Dán URL Web App sau khi deploy file backend-google-script/Code.gs lên Google Apps Script.
   * Để trống ('') để hệ thống tự chạy ở Chế độ Demo / LocalStorage Fallback ngay lập tức.
   * Người dùng cũng có thể dán trực tiếp trong mục Cài đặt trên giao diện web.
   */
  GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycb.../exec',

  /**
   * Tùy chọn Adapter Supabase (tùy chọn nâng cao nếu trường muốn chuyển sang Supabase)
   */
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',

  /**
   * Chế độ dữ liệu: 'auto' | 'local' | 'gas' | 'supabase'
   * 'auto': Tự dùng Google Apps Script nếu có GOOGLE_APPS_SCRIPT_URL, ngược lại dùng LocalStorage.
   */
  DATA_ADAPTER_MODE: 'auto',

  // Cấu hình phòng thi chống gian lận mặc định
  DEFAULT_EXAM_MAX_VIOLATIONS: 3,

  // Quy chuẩn tính điểm theo Thông tư 22/2021/TT-BGDĐT
  GRADING: {
    WEIGHT_TX: 1, // Đánh giá thường xuyên (hệ số 1)
    WEIGHT_GK: 2, // Đánh giá giữa kỳ (hệ số 2)
    WEIGHT_CK: 3, // Đánh giá cuối kỳ (hệ số 3)
    LEVELS: [
      { min: 8.0, label: 'Tốt', badgeClass: 'bg-emerald-100 text-emerald-700' },
      { min: 6.5, label: 'Khá', badgeClass: 'bg-blue-100 text-blue-700' },
      { min: 5.0, label: 'Đạt', badgeClass: 'bg-amber-100 text-amber-700' },
      { min: 0.0, label: 'Chưa đạt', badgeClass: 'bg-rose-100 text-rose-700' }
    ]
  },

  // Khung tiết học
  PERIODS: [
    { id: 1, label: 'Tiết 1', time: '07:00 - 07:45', session: 'Sáng' },
    { id: 2, label: 'Tiết 2', time: '07:50 - 08:35', session: 'Sáng' },
    { id: 3, label: 'Tiết 3', time: '08:50 - 09:35', session: 'Sáng' },
    { id: 4, label: 'Tiết 4', time: '09:40 - 10:25', session: 'Sáng' },
    { id: 5, label: 'Tiết 5', time: '10:30 - 11:15', session: 'Sáng' },
    { id: 6, label: 'Tiết 6', time: '13:30 - 14:15', session: 'Chiều' },
    { id: 7, label: 'Tiết 7', time: '14:20 - 15:05', session: 'Chiều' },
    { id: 8, label: 'Tiết 8', time: '15:20 - 16:05', session: 'Chiều' }
  ],

  DAYS_OF_WEEK: [
    { id: 2, label: 'Thứ 2', short: 'T2' },
    { id: 3, label: 'Thứ 3', short: 'T3' },
    { id: 4, label: 'Thứ 4', short: 'T4' },
    { id: 5, label: 'Thứ 5', short: 'T5' },
    { id: 6, label: 'Thứ 6', short: 'T6' },
    { id: 7, label: 'Thứ 7', short: 'T7' }
  ]
};

/**
 * Đọc cấu hình runtime (kết hợp DEFAULT_CONFIG + cấu hình người dùng lưu tại trình duyệt)
 */
export function getAppConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
    return {
      ...DEFAULT_CONFIG,
      ...saved,
      GRADING: DEFAULT_CONFIG.GRADING,
      PERIODS: DEFAULT_CONFIG.PERIODS,
      DAYS_OF_WEEK: DEFAULT_CONFIG.DAYS_OF_WEEK
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveAppConfig(partial) {
  const current = getAppConfig();
  const next = {
    schoolName: partial.schoolName ?? current.schoolName,
    schoolCode: partial.schoolCode ?? current.schoolCode,
    department: partial.department ?? current.department,
    academicYear: partial.academicYear ?? current.academicYear,
    currentSemester: partial.currentSemester ?? current.currentSemester,
    GOOGLE_APPS_SCRIPT_URL: (partial.GOOGLE_APPS_SCRIPT_URL ?? current.GOOGLE_APPS_SCRIPT_URL).trim(),
    SUPABASE_URL: (partial.SUPABASE_URL ?? current.SUPABASE_URL).trim(),
    SUPABASE_ANON_KEY: (partial.SUPABASE_ANON_KEY ?? current.SUPABASE_ANON_KEY).trim(),
    DATA_ADAPTER_MODE: partial.DATA_ADAPTER_MODE ?? current.DATA_ADAPTER_MODE,
    DEFAULT_EXAM_MAX_VIOLATIONS: Number(partial.DEFAULT_EXAM_MAX_VIOLATIONS ?? current.DEFAULT_EXAM_MAX_VIOLATIONS)
  };
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
  return getAppConfig();
}

/**
 * Tính điểm trung bình môn (ĐTBm) và xếp loại theo TT22/2021
 */
export function calculateSubjectAverage(gradeRecord) {
  if (!gradeRecord) return { avg: null, rank: 'Chưa có', badgeClass: 'bg-slate-100 text-slate-500' };
  const txScores = [gradeRecord.tx1, gradeRecord.tx2, gradeRecord.tx3]
    .map(v => (v === '' || v === null || v === undefined ? NaN : Number(v)))
    .filter(v => !Number.isNaN(v) && v >= 0 && v <= 10);

  const gk = gradeRecord.gk === '' || gradeRecord.gk === null || gradeRecord.gk === undefined ? NaN : Number(gradeRecord.gk);
  const ck = gradeRecord.ck === '' || gradeRecord.ck === null || gradeRecord.ck === undefined ? NaN : Number(gradeRecord.ck);

  let totalWeighted = 0;
  let totalWeight = 0;

  txScores.forEach(s => {
    totalWeighted += s * DEFAULT_CONFIG.GRADING.WEIGHT_TX;
    totalWeight += DEFAULT_CONFIG.GRADING.WEIGHT_TX;
  });

  if (!Number.isNaN(gk) && gk >= 0 && gk <= 10) {
    totalWeighted += gk * DEFAULT_CONFIG.GRADING.WEIGHT_GK;
    totalWeight += DEFAULT_CONFIG.GRADING.WEIGHT_GK;
  }

  if (!Number.isNaN(ck) && ck >= 0 && ck <= 10) {
    totalWeighted += ck * DEFAULT_CONFIG.GRADING.WEIGHT_CK;
    totalWeight += DEFAULT_CONFIG.GRADING.WEIGHT_CK;
  }

  if (totalWeight === 0) {
    return { avg: null, rank: 'Chưa có', badgeClass: 'bg-slate-100 text-slate-500' };
  }

  const avg = Math.round((totalWeighted / totalWeight) * 10) / 10;
  const level = DEFAULT_CONFIG.GRADING.LEVELS.find(l => avg >= l.min) || DEFAULT_CONFIG.GRADING.LEVELS[3];
  return { avg, rank: level.label, badgeClass: level.badgeClass };
}
