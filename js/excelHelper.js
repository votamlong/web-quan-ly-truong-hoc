/**
 * EduCore Portal - Excel Import / Export Helper (SheetJS / XLSX)
 * Hỗ trợ tải file mẫu, nhập hàng loạt danh sách học sinh từ .xlsx/.csv,
 * và xuất Báo cáo Học sinh, Sổ điểm điện tử, Điểm danh, Thời khóa biểu ra Excel (.xlsx).
 */

import { calculateSubjectAverage } from './config.js';

function ensureXLSX() {
  if (typeof window.XLSX === 'undefined') {
    throw new Error('Thư viện SheetJS (XLSX) chưa sẵn sàng. Vui lòng kiểm tra kết nối mạng.');
  }
  return window.XLSX;
}

function autoFitColumns(rows) {
  if (!rows || rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map(k => {
    const maxLen = Math.max(
      k.length,
      ...rows.map(r => String(r[k] ?? '').length)
    );
    return { wch: Math.min(42, Math.max(12, maxLen + 3)) };
  });
}

function downloadWorkbook(sheetName, rows, fileName) {
  const XLSX = ensureXLSX();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = autoFitColumns(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, fileName);
}

/**
 * Tải file Excel mẫu để nhập danh sách học sinh
 */
export function downloadStudentImportTemplate() {
  const sampleRows = [
    {
      'Mã HS': 'HS2026101',
      'Họ và tên': 'Nguyễn Minh Anh',
      'Lớp': '10A1',
      'Giới tính': 'Nữ',
      'Ngày sinh (YYYY-MM-DD)': '2011-04-12',
      'Họ tên Phụ huynh': 'Nguyễn Văn Hùng',
      'SĐT Phụ huynh': '0912000111'
    },
    {
      'Mã HS': 'HS2026102',
      'Họ và tên': 'Trần Gia Bảo',
      'Lớp': '10A2',
      'Giới tính': 'Nam',
      'Ngày sinh (YYYY-MM-DD)': '2011-09-20',
      'Họ tên Phụ huynh': 'Trần Thị Lan',
      'SĐT Phụ huynh': '0912000222'
    }
  ];
  downloadWorkbook('Mau_Nhap_Hoc_Sinh', sampleRows, 'EduCore_Mau_Nhap_Hoc_Sinh.xlsx');
}

/**
 * Đọc file Excel (.xlsx / .xls / .csv) và chuyển thành danh sách học sinh chuẩn
 */
export function importStudentsFromExcel(file) {
  return new Promise((resolve, reject) => {
    try {
      const XLSX = ensureXLSX();
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

          if (!rawRows.length) {
            return reject(new Error('File Excel không có dòng dữ liệu nào.'));
          }

          const students = rawRows
            .map((row, idx) => {
              const id = String(row['Mã HS'] || row['MaHS'] || row['id'] || `HS${Date.now().toString().slice(-4)}${idx + 1}`).trim();
              const fullName = String(row['Họ và tên'] || row['HoTen'] || row['fullName'] || row['Tên'] || '').trim();
              const classId = String(row['Lớp'] || row['Lop'] || row['classId'] || '10A1').trim().toUpperCase();
              const gender = String(row['Giới tính'] || row['GioiTinh'] || row['gender'] || 'Nam').trim();
              const dob = String(row['Ngày sinh (YYYY-MM-DD)'] || row['Ngày sinh'] || row['dob'] || '2011-01-01').trim();
              const parentName = String(row['Họ tên Phụ huynh'] || row['Phụ huynh'] || row['parentName'] || '').trim();
              const parentPhone = String(row['SĐT Phụ huynh'] || row['SĐT'] || row['parentPhone'] || '').trim();

              if (!fullName) return null;
              return {
                id,
                fullName,
                classId,
                gender: gender.toLowerCase().includes('nữ') || gender.toLowerCase().includes('nu') ? 'Nữ' : 'Nam',
                dob,
                parentName: parentName || 'Chưa cập nhật',
                parentPhone: parentPhone || 'Chưa cập nhật',
                status: 'Đang học'
              };
            })
            .filter(Boolean);

          if (!students.length) {
            return reject(new Error('Không tìm thấy cột "Họ và tên" hợp lệ trong file Excel.'));
          }
          resolve(students);
        } catch (parseErr) {
          reject(new Error(`Lỗi đọc định dạng Excel: ${parseErr.message}`));
        }
      };
      reader.onerror = () => reject(new Error('Không thể đọc file tải lên.'));
      reader.readAsArrayBuffer(file);
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Xuất danh sách học sinh ra Excel
 */
export function exportStudentsToExcel(students, classFilter = 'ALL') {
  const rows = students.map((s, idx) => ({
    'STT': idx + 1,
    'Mã HS': s.id,
    'Họ và tên': s.fullName,
    'Lớp': s.classId,
    'Giới tính': s.gender,
    'Ngày sinh': s.dob,
    'Phụ huynh': s.parentName,
    'SĐT Phụ huynh': s.parentPhone,
    'Trạng thái': s.status || 'Đang học'
  }));
  const suffix = classFilter === 'ALL' ? 'ToanTruong' : classFilter;
  downloadWorkbook('Danh_Sach_HS', rows, `EduCore_DanhSachHocSinh_${suffix}.xlsx`);
}

/**
 * Xuất Sổ điểm điện tử theo Lớp & Môn học ra Excel
 */
export function exportGradebookToExcel({ students, gradesMap, className, subjectName, semester }) {
  const rows = students.map((s, idx) => {
    const g = gradesMap[s.id] || {};
    const { avg, rank } = calculateSubjectAverage(g);
    return {
      'STT': idx + 1,
      'Mã HS': s.id,
      'Họ và tên': s.fullName,
      'Lớp': className,
      'Môn học': subjectName,
      'Học kỳ': semester,
      'ĐĐGtx 1': g.tx1 ?? '',
      'ĐĐGtx 2': g.tx2 ?? '',
      'ĐĐGtx 3': g.tx3 ?? '',
      'ĐĐGgk (HS2)': g.gk ?? '',
      'ĐĐGck (HS3)': g.ck ?? '',
      'ĐTB Môn': avg ?? '',
      'Xếp loại': rank,
      'Nhận xét GV': g.comment || ''
    };
  });
  downloadWorkbook(`Diem_${className}`, rows, `EduCore_SoDiem_${className}_${subjectName}_${semester}.xlsx`);
}

/**
 * Xuất Thời khóa biểu ra Excel
 */
export function exportTimetableToExcel({ timetable, subjects, teachers, rooms, periods, days, titleSuffix }) {
  const subMap = Object.fromEntries(subjects.map(s => [s.id, s.name]));
  const teaMap = Object.fromEntries(teachers.map(t => [t.id, t.fullName]));
  const roomMap = Object.fromEntries(rooms.map(r => [r.id, r.name]));

  const rows = periods.map(p => {
    const row = { 'Tiết': `${p.label} (${p.time})` };
    days.forEach(d => {
      const slots = timetable.filter(t => t.day === d.id && t.period === p.id);
      row[d.label] = slots.length
        ? slots.map(s => `${subMap[s.subjectId] || s.subjectId} (${s.classId} - ${teaMap[s.teacherId] || s.teacherId} - ${roomMap[s.roomId] || s.roomId})`).join(' | ')
        : '';
    });
    return row;
  });
  downloadWorkbook('Thoi_Khoa_Bieu', rows, `EduCore_ThoiKhoaBieu_${titleSuffix}.xlsx`);
}

/**
 * Xuất báo cáo Chuyên cần / Điểm danh ra Excel
 */
export function exportAttendanceToExcel({ students, attendanceRecords, date, className }) {
  const statusLabels = {
    present: 'Có mặt',
    excused: 'Vắng có phép',
    unexcused: 'Vắng không phép',
    late: 'Đi muộn'
  };
  const attMap = Object.fromEntries(attendanceRecords.map(a => [a.studentId, a]));
  const rows = students.map((s, idx) => {
    const rec = attMap[s.id];
    return {
      'STT': idx + 1,
      'Ngày': date,
      'Lớp': className,
      'Mã HS': s.id,
      'Họ và tên': s.fullName,
      'Trạng thái': rec ? (statusLabels[rec.status] || rec.status) : 'Chưa điểm danh',
      'Ghi chú': rec?.note || ''
    };
  });
  downloadWorkbook('Diem_Danh', rows, `EduCore_DiemDanh_${className}_${date}.xlsx`);
}
