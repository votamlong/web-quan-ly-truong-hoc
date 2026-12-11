/**
 * ============================================================================
 * EduCore School LMS & Management Portal — Google Apps Script Backend (Code.gs)
 * ============================================================================
 * Kiến trúc Serverless 100% miễn phí dùng Google Sheets làm Cơ sở dữ liệu trung tâm.
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH:
 * 1. Tạo một Google Sheet mới (VD: "EduCore_School_Database").
 * 2. Vào menu: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa mã mặc định và dán toàn bộ nội dung file Code.gs này vào.
 * 4. Bấm nút Lưu (Ctrl+S), chọn hàm "setupDatabase" ở thanh công cụ và bấm Chạy (Run) lần đầu để cấp quyền & tự tạo toàn bộ các Sheet.
 * 5. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment):
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 6. Sao chép URL Web App (dạng https://script.google.com/macros/s/.../exec) và dán vào:
 *    - Mục "Cài đặt & Kết nối" trên giao diện EduCore Portal, HOẶC
 *    - Hằng số GOOGLE_APPS_SCRIPT_URL trong file js/config.js.
 */

var SHEET_SCHEMAS = {
  users: ['id', 'username', 'password', 'role', 'fullName', 'title', 'email', 'phone', 'teacherId', 'studentId', 'classId', 'avatarColor'],
  classes: ['id', 'name', 'gradeLevel', 'homeroomTeacherId', 'roomId', 'capacity', 'note'],
  subjects: ['id', 'name', 'department', 'periodsPerWeek', 'color'],
  rooms: ['id', 'name', 'type', 'capacity', 'building'],
  teachers: ['id', 'fullName', 'subjectId', 'email', 'phone', 'homeroomClass', 'degree'],
  students: ['id', 'fullName', 'classId', 'gender', 'dob', 'parentName', 'parentPhone', 'status'],
  timetable: ['id', 'classId', 'day', 'period', 'subjectId', 'teacherId', 'roomId'],
  teachingLogs: ['id', 'date', 'classId', 'period', 'subjectId', 'teacherId', 'lessonTitle', 'attendanceSummary', 'rating', 'comment'],
  attendance: ['id', 'date', 'classId', 'session', 'studentId', 'status', 'note'],
  discipline: ['id', 'date', 'classId', 'studentId', 'type', 'points', 'reason', 'recordedBy'],
  grades: ['id', 'studentId', 'classId', 'subjectId', 'semester', 'tx1', 'tx2', 'tx3', 'gk', 'ck', 'comment'],
  gradeLocks: ['lockKey', 'locked', 'lockedBy', 'lockedAt'],
  materials: ['id', 'title', 'subjectId', 'classId', 'type', 'url', 'teacherName', 'createdAt', 'description'],
  assignments: ['id', 'title', 'subjectId', 'classId', 'teacherId', 'teacherName', 'dueDate', 'maxScore', 'description'],
  submissions: ['id', 'assignmentId', 'studentId', 'studentName', 'submittedAt', 'content', 'attachmentUrl', 'score', 'feedback'],
  quizzes: ['id', 'title', 'subjectId', 'classId', 'teacherName', 'durationMinutes', 'maxViolations', 'gradeTarget', 'createdAt', 'createdByAI', 'questions'],
  quizResults: ['id', 'quizId', 'quizTitle', 'studentId', 'studentName', 'classId', 'subjectId', 'score', 'correctCount', 'totalQuestions', 'violations', 'timeSpentSeconds', 'submittedAt', 'pushedToGradebook'],
  announcements: ['id', 'title', 'category', 'pinned', 'date', 'author', 'content'],
  assets: ['id', 'name', 'category', 'location', 'quantity', 'status'],
  assetBookings: ['id', 'assetId', 'assetName', 'teacherId', 'teacherName', 'classId', 'date', 'period', 'purpose', 'status'],
  meta: ['key', 'value']
};

// Các trường chứa mảng/đối tượng JSON phức tạp cần tự động stringify/parse
var JSON_COLUMNS = {
  questions: true
};

/**
 * Tự động khởi tạo toàn bộ các bảng (Sheets) cần thiết nếu chưa tồn tại.
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetNames = Object.keys(SHEET_SCHEMAS);

  sheetNames.forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    var headers = SHEET_SCHEMAS[name];
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setBackground('#1e3a8a');
      headerRange.setFontColor('#ffffff');
      headerRange.setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });

  // Cập nhật metadata khởi tạo
  writeKeyValueSheet(ss.getSheetByName('meta'), {
    version: '2.0.0',
    initializedAt: new Date().toISOString()
  });

  return {
    ok: true,
    spreadsheetName: ss.getName(),
    sheets: sheetNames
  };
}

/**
 * Xử lý HTTP GET:
 * - ?action=ping
 * - ?action=getAll
 * - ?action=getSheet&sheet=students
 */
function doGet(e) {
  try {
    ensureInitialized();
    var params = (e && e.parameter) || {};
    var action = params.action || 'ping';

    if (action === 'ping') {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      return jsonResponse({
        ok: true,
        service: 'EduCore School Portal API',
        spreadsheetName: ss.getName(),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'getAll') {
      return jsonResponse({
        ok: true,
        data: readAllCollections()
      });
    }

    if (action === 'getSheet' && params.sheet) {
      if (!SHEET_SCHEMAS[params.sheet]) {
        return jsonResponse({ ok: false, error: 'Bảng không hợp lệ: ' + params.sheet });
      }
      return jsonResponse({
        ok: true,
        sheet: params.sheet,
        data: readCollection(params.sheet)
      });
    }

    return jsonResponse({ ok: false, error: 'Hành động GET không được hỗ trợ: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

/**
 * Xử lý HTTP POST (Content-Type: text/plain hoặc application/json):
 * - { action: "saveSheet", sheet: "students", data: [...] }
 * - { action: "syncAll", data: { students: [...], ... } }
 * - { action: "upsert", sheet: "students", item: {...} }
 * - { action: "delete", sheet: "students", id: "HS2026001" }
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    ensureInitialized();

    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);
    var action = payload.action || '';

    if (action === 'saveSheet') {
      var sheetName = payload.sheet;
      if (!SHEET_SCHEMAS[sheetName]) {
        return jsonResponse({ ok: false, error: 'Tên bảng không hợp lệ: ' + sheetName });
      }
      if (sheetName === 'gradeLocks') {
        writeGradeLocks(payload.data || {});
      } else if (sheetName === 'meta') {
        writeKeyValueSheet(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('meta'), payload.data || {});
      } else {
        // Bảo vệ phía máy chủ: không cho phép ghi đè điểm của các sổ điểm đã bị khóa
        var dataToWrite = payload.data || [];
        if (sheetName === 'grades') {
          dataToWrite = enforceGradeLocksOnSave(dataToWrite);
        }
        writeTableSheet(sheetName, dataToWrite);
      }
      return jsonResponse({ ok: true, sheet: sheetName, updatedAt: new Date().toISOString() });
    }

    if (action === 'syncAll') {
      var db = payload.data || {};
      Object.keys(SHEET_SCHEMAS).forEach(function (name) {
        if (db[name] === undefined) return;
        if (name === 'gradeLocks') {
          writeGradeLocks(db[name] || {});
        } else if (name === 'meta') {
          writeKeyValueSheet(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('meta'), db[name] || {});
        } else {
          writeTableSheet(name, db[name] || []);
        }
      });
      return jsonResponse({ ok: true, syncedAt: new Date().toISOString() });
    }

    if (action === 'upsert') {
      var targetSheet = payload.sheet;
      var item = payload.item;
      if (!SHEET_SCHEMAS[targetSheet] || !item) {
        return jsonResponse({ ok: false, error: 'Thiếu thông tin sheet hoặc item.' });
      }
      var list = readCollection(targetSheet);
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (String(list[i].id) === String(item.id)) {
          idx = i;
          break;
        }
      }
      if (idx >= 0) list[idx] = item;
      else list.push(item);

      if (targetSheet === 'grades') list = enforceGradeLocksOnSave(list);
      writeTableSheet(targetSheet, list);
      return jsonResponse({ ok: true, item: item });
    }

    if (action === 'delete') {
      var delSheet = payload.sheet;
      var delId = String(payload.id || '');
      if (!SHEET_SCHEMAS[delSheet] || !delId) {
        return jsonResponse({ ok: false, error: 'Thiếu sheet hoặc id cần xóa.' });
      }
      var remaining = readCollection(delSheet).filter(function (row) {
        return String(row.id) !== delId;
      });
      writeTableSheet(delSheet, remaining);
      return jsonResponse({ ok: true, deletedId: delId });
    }

    return jsonResponse({ ok: false, error: 'Hành động POST không hợp lệ: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function ensureInitialized() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName('students') || !ss.getSheetByName('grades')) {
    setupDatabase();
  }
}

function readAllCollections() {
  var result = {};
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    if (name === 'gradeLocks') {
      result[name] = readGradeLocks();
    } else if (name === 'meta') {
      result[name] = readKeyValueSheet('meta');
    } else {
      result[name] = readCollection(name);
    }
  });
  return result;
}

function readCollection(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var headers = SHEET_SCHEMAS[sheetName];
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  var rows = [];

  values.forEach(function (row) {
    // Bỏ qua dòng hoàn toàn rỗng
    var hasAny = row.some(function (cell) { return cell !== '' && cell !== null && cell !== undefined; });
    if (!hasAny) return;

    var obj = {};
    headers.forEach(function (h, colIdx) {
      var val = row[colIdx];
      if (JSON_COLUMNS[h] && typeof val === 'string' && val.trim() !== '') {
        try {
          val = JSON.parse(val);
        } catch (e) {
          val = [];
        }
      } else if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[h] = val;
    });
    rows.push(obj);
  });

  return rows;
}

function writeTableSheet(sheetName, items) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(sheetName);
  }

  // Xóa dữ liệu cũ giữ nguyên dòng tiêu đề
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).clearContent();
  }

  if (!items || !items.length) return;

  var matrix = items.map(function (item) {
    return headers.map(function (h) {
      var val = item[h];
      if (val === undefined || val === null) return '';
      if (JSON_COLUMNS[h] || typeof val === 'object') {
        return JSON.stringify(val);
      }
      return val;
    });
  });

  sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
}

function readGradeLocks() {
  var rows = readCollection('gradeLocks');
  var map = {};
  rows.forEach(function (r) {
    if (r.lockKey && (r.locked === true || String(r.locked).toLowerCase() === 'true')) {
      map[r.lockKey] = {
        locked: true,
        lockedBy: r.lockedBy || 'Ban Giám Hiệu',
        lockedAt: r.lockedAt || ''
      };
    }
  });
  return map;
}

function writeGradeLocks(lockMap) {
  var list = Object.keys(lockMap || {}).map(function (key) {
    var info = lockMap[key] || {};
    return {
      lockKey: key,
      locked: Boolean(info.locked),
      lockedBy: info.lockedBy || '',
      lockedAt: info.lockedAt || ''
    };
  });
  writeTableSheet('gradeLocks', list);
}

function enforceGradeLocksOnSave(incomingGrades) {
  var locks = readGradeLocks();
  if (Object.keys(locks).length === 0) return incomingGrades;

  var existingGrades = readCollection('grades');
  var existingById = {};
  existingGrades.forEach(function (g) { existingById[g.id] = g; });

  return incomingGrades.map(function (g) {
    var key = g.classId + '_' + g.subjectId + '_' + g.semester;
    if (locks[key] && locks[key].locked && existingById[g.id]) {
      // Giữ nguyên bản ghi đã khóa trên Google Sheets
      return existingById[g.id];
    }
    return g;
  });
}

function readKeyValueSheet(sheetName) {
  var rows = readCollection(sheetName);
  var obj = {};
  rows.forEach(function (r) {
    if (r.key) obj[r.key] = r.value;
  });
  return obj;
}

function writeKeyValueSheet(sheet, obj) {
  if (!sheet) return;
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }
  var keys = Object.keys(obj || {});
  if (!keys.length) return;
  var rows = keys.map(function (k) { return [k, String(obj[k])]; });
  sheet.getRange(2, 1, rows.length, 2).setValues(rows);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
