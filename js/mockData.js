/**
 * EduCore Portal - Rich Realistic Demo Dataset
 * Dữ liệu mẫu đầy đủ cho 4 vai trò (Admin, Giáo viên, Học sinh, Phụ huynh) và toàn bộ phân hệ.
 */

export function createInitialMockData() {
  const today = new Date();
  const formatDate = (offsetDays = 0) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().split('T')[0];
  };

  return {
    meta: {
      version: '2.0.0',
      lastUpdated: new Date().toISOString()
    },

    users: [
      {
        id: 'U_ADMIN',
        username: 'admin',
        password: '123456',
        role: 'admin',
        fullName: 'TS. Nguyễn Văn Minh',
        title: 'Hiệu trưởng',
        email: 'hieutruong@educore.edu.vn',
        phone: '0901234567',
        avatarColor: '#1d4ed8'
      },
      {
        id: 'U_GV1',
        username: 'gv.lan',
        password: '123456',
        role: 'teacher',
        teacherId: 'GV01',
        fullName: 'Cô Trần Thị Lan',
        title: 'GV Toán học - CN Lớp 10A1',
        email: 'lan.tran@educore.edu.vn',
        phone: '0912345678',
        avatarColor: '#0284c7'
      },
      {
        id: 'U_GV2',
        username: 'gv.hung',
        password: '123456',
        role: 'teacher',
        teacherId: 'GV02',
        fullName: 'Thầy Lê Quang Hùng',
        title: 'GV Vật Lý - Tổ trưởng Tự nhiên',
        email: 'hung.le@educore.edu.vn',
        phone: '0912345679',
        avatarColor: '#0369a1'
      },
      {
        id: 'U_HS1',
        username: 'hs.an',
        password: '123456',
        role: 'student',
        studentId: 'HS2026001',
        classId: '10A1',
        fullName: 'Nguyễn Hoàng An',
        title: 'Học sinh Lớp 10A1',
        email: 'an.nh@student.educore.edu.vn',
        phone: '0987654321',
        avatarColor: '#059669'
      },
      {
        id: 'U_PH1',
        username: 'ph.an',
        password: '123456',
        role: 'parent',
        studentId: 'HS2026001',
        classId: '10A1',
        fullName: 'Ông Nguyễn Văn Bình',
        title: 'Phụ huynh em Nguyễn Hoàng An (10A1)',
        email: 'binh.nguyen@gmail.com',
        phone: '0909888777',
        avatarColor: '#7c3aed'
      }
    ],

    classes: [
      { id: '10A1', name: '10A1', gradeLevel: 10, homeroomTeacherId: 'GV01', roomId: 'P101', capacity: 38, note: 'Lớp chuyên Toán - Tin' },
      { id: '10A2', name: '10A2', gradeLevel: 10, homeroomTeacherId: 'GV02', roomId: 'P102', capacity: 40, note: 'Lớp chuyên Lý - Anh' },
      { id: '11A1', name: '11A1', gradeLevel: 11, homeroomTeacherId: 'GV03', roomId: 'P201', capacity: 36, note: 'Lớp chất lượng cao' },
      { id: '12A1', name: '12A1', gradeLevel: 12, homeroomTeacherId: 'GV04', roomId: 'P301', capacity: 35, note: 'Lớp ôn thi THPT Quốc gia' }
    ],

    subjects: [
      { id: 'TOAN', name: 'Toán học', department: 'Tự nhiên', periodsPerWeek: 4, color: '#2563eb' },
      { id: 'VAN', name: 'Ngữ văn', department: 'Xã hội', periodsPerWeek: 3, color: '#db2777' },
      { id: 'ANH', name: 'Tiếng Anh', department: 'Ngoại ngữ', periodsPerWeek: 3, color: '#7c3aed' },
      { id: 'LY', name: 'Vật lý', department: 'Tự nhiên', periodsPerWeek: 3, color: '#0284c7' },
      { id: 'HOA', name: 'Hóa học', department: 'Tự nhiên', periodsPerWeek: 2, color: '#059669' },
      { id: 'TIN', name: 'Tin học', department: 'Công nghệ', periodsPerWeek: 2, color: '#0891b2' },
      { id: 'SU', name: 'Lịch sử', department: 'Xã hội', periodsPerWeek: 2, color: '#d97706' }
    ],

    rooms: [
      { id: 'P101', name: 'Phòng 101', type: 'Phòng học', capacity: 42, building: 'Khu A - Tầng 1' },
      { id: 'P102', name: 'Phòng 102', type: 'Phòng học', capacity: 42, building: 'Khu A - Tầng 1' },
      { id: 'P201', name: 'Phòng 201', type: 'Phòng học', capacity: 40, building: 'Khu A - Tầng 2' },
      { id: 'P301', name: 'Phòng 301', type: 'Phòng học', capacity: 40, building: 'Khu A - Tầng 3' },
      { id: 'LAB_LY', name: 'Phòng TN Vật Lý', type: 'Phòng bộ môn', capacity: 36, building: 'Khu B - Tầng 1' },
      { id: 'LAB_TIN', name: 'Phòng Máy tính 01', type: 'Phòng máy', capacity: 40, building: 'Khu B - Tầng 2' },
      { id: 'HOI_TRUONG', name: 'Hội trường lớn', type: 'Hội trường', capacity: 250, building: 'Khu C' }
    ],

    teachers: [
      { id: 'GV01', fullName: 'Trần Thị Lan', subjectId: 'TOAN', email: 'lan.tran@educore.edu.vn', phone: '0912345678', homeroomClass: '10A1', degree: 'Thạc sĩ' },
      { id: 'GV02', fullName: 'Lê Quang Hùng', subjectId: 'LY', email: 'hung.le@educore.edu.vn', phone: '0912345679', homeroomClass: '10A2', degree: 'Thạc sĩ' },
      { id: 'GV03', fullName: 'Phạm Thu Hà', subjectId: 'VAN', email: 'ha.pham@educore.edu.vn', phone: '0912345680', homeroomClass: '11A1', degree: 'Cử nhân' },
      { id: 'GV04', fullName: 'Nguyễn Minh Tuấn', subjectId: 'ANH', email: 'tuan.nguyen@educore.edu.vn', phone: '0912345681', homeroomClass: '12A1', degree: 'Thạc sĩ (IELTS 8.5)' },
      { id: 'GV05', fullName: 'Đỗ Hoàng Nam', subjectId: 'TIN', email: 'nam.do@educore.edu.vn', phone: '0912345682', homeroomClass: '', degree: 'Kỹ sư CNTT' },
      { id: 'GV06', fullName: 'Vũ Thị Mai', subjectId: 'HOA', email: 'mai.vu@educore.edu.vn', phone: '0912345683', homeroomClass: '', degree: 'Thạc sĩ' }
    ],

    students: [
      { id: 'HS2026001', fullName: 'Nguyễn Hoàng An', classId: '10A1', gender: 'Nam', dob: '2011-03-14', parentName: 'Nguyễn Văn Bình', parentPhone: '0909888777', status: 'Đang học' },
      { id: 'HS2026002', fullName: 'Trần Ngọc Bảo Châu', classId: '10A1', gender: 'Nữ', dob: '2011-07-22', parentName: 'Trần Văn Dũng', parentPhone: '0909888778', status: 'Đang học' },
      { id: 'HS2026003', fullName: 'Lê Đức Duy', classId: '10A1', gender: 'Nam', dob: '2011-01-09', parentName: 'Lê Thị Hoa', parentPhone: '0909888779', status: 'Đang học' },
      { id: 'HS2026004', fullName: 'Phạm Quỳnh Giang', classId: '10A1', gender: 'Nữ', dob: '2011-11-05', parentName: 'Phạm Quốc Khánh', parentPhone: '0909888780', status: 'Đang học' },
      { id: 'HS2026005', fullName: 'Võ Gia Huy', classId: '10A1', gender: 'Nam', dob: '2011-05-19', parentName: 'Võ Thanh Tùng', parentPhone: '0909888781', status: 'Đang học' },
      { id: 'HS2026006', fullName: 'Đặng Khánh Linh', classId: '10A1', gender: 'Nữ', dob: '2011-09-28', parentName: 'Đặng Thị Tuyết', parentPhone: '0909888782', status: 'Đang học' },

      { id: 'HS2026007', fullName: 'Bùi Minh Khôi', classId: '10A2', gender: 'Nam', dob: '2011-02-17', parentName: 'Bùi Xuân Trường', parentPhone: '0909888783', status: 'Đang học' },
      { id: 'HS2026008', fullName: 'Hoàng Thảo My', classId: '10A2', gender: 'Nữ', dob: '2011-06-30', parentName: 'Hoàng Văn Sơn', parentPhone: '0909888784', status: 'Đang học' },
      { id: 'HS2026009', fullName: 'Ngô Quốc Bảo', classId: '10A2', gender: 'Nam', dob: '2011-08-12', parentName: 'Ngô Thị Hạnh', parentPhone: '0909888785', status: 'Đang học' },
      { id: 'HS2026010', fullName: 'Lý Phương Nhi', classId: '10A2', gender: 'Nữ', dob: '2011-12-03', parentName: 'Lý Quang Vinh', parentPhone: '0909888786', status: 'Đang học' },

      { id: 'HS2026011', fullName: 'Đinh Tuấn Kiệt', classId: '11A1', gender: 'Nam', dob: '2010-04-21', parentName: 'Đinh Văn Hải', parentPhone: '0909888787', status: 'Đang học' },
      { id: 'HS2026012', fullName: 'Phan Thanh Trúc', classId: '11A1', gender: 'Nữ', dob: '2010-10-15', parentName: 'Phan Thị Thu', parentPhone: '0909888788', status: 'Đang học' },
      { id: 'HS2026013', fullName: 'Trịnh Nhật Minh', classId: '11A1', gender: 'Nam', dob: '2010-08-08', parentName: 'Trịnh Công Thành', parentPhone: '0909888789', status: 'Đang học' },

      { id: 'HS2026014', fullName: 'Huỳnh Tấn Phát', classId: '12A1', gender: 'Nam', dob: '2009-03-11', parentName: 'Huỳnh Văn Long', parentPhone: '0909888790', status: 'Đang học' },
      { id: 'HS2026015', fullName: 'Nguyễn Ngọc Minh Thư', classId: '12A1', gender: 'Nữ', dob: '2009-07-04', parentName: 'Nguyễn Minh Quân', parentPhone: '0909888791', status: 'Đang học' },
      { id: 'HS2026016', fullName: 'Dương Bảo Long', classId: '12A1', gender: 'Nam', dob: '2009-01-26', parentName: 'Dương Thị Nga', parentPhone: '0909888792', status: 'Đang học' }
    ],

    timetable: [
      // Thứ 2
      { id: 'TT01', classId: '10A1', day: 2, period: 1, subjectId: 'TOAN', teacherId: 'GV01', roomId: 'P101' },
      { id: 'TT02', classId: '10A1', day: 2, period: 2, subjectId: 'TOAN', teacherId: 'GV01', roomId: 'P101' },
      { id: 'TT03', classId: '10A1', day: 2, period: 3, subjectId: 'LY', teacherId: 'GV02', roomId: 'LAB_LY' },
      { id: 'TT04', classId: '10A1', day: 2, period: 4, subjectId: 'ANH', teacherId: 'GV04', roomId: 'P101' },
      { id: 'TT05', classId: '10A2', day: 2, period: 1, subjectId: 'LY', teacherId: 'GV02', roomId: 'P102' },
      { id: 'TT06', classId: '10A2', day: 2, period: 2, subjectId: 'VAN', teacherId: 'GV03', roomId: 'P102' },
      { id: 'TT07', classId: '10A2', day: 2, period: 3, subjectId: 'TOAN', teacherId: 'GV01', roomId: 'P102' },
      // Thứ 3
      { id: 'TT08', classId: '10A1', day: 3, period: 1, subjectId: 'VAN', teacherId: 'GV03', roomId: 'P101' },
      { id: 'TT09', classId: '10A1', day: 3, period: 2, subjectId: 'TIN', teacherId: 'GV05', roomId: 'LAB_TIN' },
      { id: 'TT10', classId: '10A1', day: 3, period: 3, subjectId: 'HOA', teacherId: 'GV06', roomId: 'P101' },
      { id: 'TT11', classId: '10A2', day: 3, period: 1, subjectId: 'TOAN', teacherId: 'GV01', roomId: 'P102' },
      { id: 'TT12', classId: '10A2', day: 3, period: 2, subjectId: 'ANH', teacherId: 'GV04', roomId: 'P102' },
      // Thứ 4
      { id: 'TT13', classId: '10A1', day: 4, period: 1, subjectId: 'TOAN', teacherId: 'GV01', roomId: 'P101' },
      { id: 'TT14', classId: '10A1', day: 4, period: 2, subjectId: 'ANH', teacherId: 'GV04', roomId: 'P101' },
      { id: 'TT15', classId: '10A1', day: 4, period: 3, subjectId: 'LY', teacherId: 'GV02', roomId: 'P101' },
      { id: 'TT16', classId: '11A1', day: 4, period: 1, subjectId: 'VAN', teacherId: 'GV03', roomId: 'P201' },
      // Thứ 5
      { id: 'TT17', classId: '10A1', day: 5, period: 1, subjectId: 'HOA', teacherId: 'GV06', roomId: 'P101' },
      { id: 'TT18', classId: '10A1', day: 5, period: 2, subjectId: 'VAN', teacherId: 'GV03', roomId: 'P101' },
      { id: 'TT19', classId: '10A1', day: 5, period: 6, subjectId: 'TIN', teacherId: 'GV05', roomId: 'LAB_TIN' },
      // Thứ 6
      { id: 'TT20', classId: '10A1', day: 6, period: 1, subjectId: 'TOAN', teacherId: 'GV01', roomId: 'P101' },
      { id: 'TT21', classId: '10A1', day: 6, period: 2, subjectId: 'LY', teacherId: 'GV02', roomId: 'LAB_LY' },
      { id: 'TT22', classId: '10A1', day: 6, period: 3, subjectId: 'ANH', teacherId: 'GV04', roomId: 'P101' },
      { id: 'TT23', classId: '12A1', day: 6, period: 1, subjectId: 'ANH', teacherId: 'GV04', roomId: 'P301' },
      // Thứ 7
      { id: 'TT24', classId: '10A1', day: 7, period: 1, subjectId: 'VAN', teacherId: 'GV03', roomId: 'P101' },
      { id: 'TT25', classId: '10A1', day: 7, period: 2, subjectId: 'TOAN', teacherId: 'GV01', roomId: 'P101' }
    ],

    teachingLogs: [
      {
        id: 'LOG01',
        date: formatDate(-2),
        classId: '10A1',
        period: 1,
        subjectId: 'TOAN',
        teacherId: 'GV01',
        lessonTitle: 'Bài 4: Hệ bất phương trình bậc nhất hai ẩn',
        attendanceSummary: '6/6 có mặt',
        rating: 'A (Tốt)',
        comment: 'Lớp học sôi nổi, tích cực phát biểu xây dựng bài. Em Hoàng An và Bảo Châu giải bài tập nâng cao tốt.'
      },
      {
        id: 'LOG02',
        date: formatDate(-1),
        classId: '10A1',
        period: 3,
        subjectId: 'LY',
        teacherId: 'GV02',
        lessonTitle: 'Thực hành đo gia tốc rơi tự do tại phòng Lab',
        attendanceSummary: '5/6 (Vắng 1 có phép)',
        rating: 'A (Tốt)',
        comment: 'Các nhóm thao tác đồng hồ đo thời gian hiện số chính xác, báo cáo thực hành gọn gàng.'
      },
      {
        id: 'LOG03',
        date: formatDate(0),
        classId: '10A2',
        period: 1,
        subjectId: 'TOAN',
        teacherId: 'GV01',
        lessonTitle: 'Ôn tập chương II: Bất phương trình & Ứng dụng thực tế',
        attendanceSummary: '4/4 có mặt',
        rating: 'A (Tốt)',
        comment: 'Hoàn thành đúng tiến độ chương trình.'
      }
    ],

    attendance: [
      { id: 'ATT01', date: formatDate(0), classId: '10A1', session: 'Sáng', studentId: 'HS2026001', status: 'present', note: '' },
      { id: 'ATT02', date: formatDate(0), classId: '10A1', session: 'Sáng', studentId: 'HS2026002', status: 'present', note: '' },
      { id: 'ATT03', date: formatDate(0), classId: '10A1', session: 'Sáng', studentId: 'HS2026003', status: 'late', note: 'Đi muộn 5 phút do mưa lớn' },
      { id: 'ATT04', date: formatDate(0), classId: '10A1', session: 'Sáng', studentId: 'HS2026004', status: 'present', note: '' },
      { id: 'ATT05', date: formatDate(0), classId: '10A1', session: 'Sáng', studentId: 'HS2026005', status: 'excused', note: 'Phụ huynh xin phép nghỉ khám răng' },
      { id: 'ATT06', date: formatDate(0), classId: '10A1', session: 'Sáng', studentId: 'HS2026006', status: 'present', note: '' },
      { id: 'ATT07', date: formatDate(-1), classId: '10A1', session: 'Sáng', studentId: 'HS2026001', status: 'present', note: '' },
      { id: 'ATT08', date: formatDate(-2), classId: '10A1', session: 'Sáng', studentId: 'HS2026001', status: 'present', note: '' },
      { id: 'ATT09', date: formatDate(-3), classId: '10A1', session: 'Sáng', studentId: 'HS2026001', status: 'present', note: '' }
    ],

    discipline: [
      { id: 'DIS01', date: formatDate(-3), classId: '10A1', studentId: 'HS2026001', type: 'bonus', points: 10, reason: 'Đạt giải Nhất cuộc thi Toán học trẻ cấp Trường', recordedBy: 'Cô Trần Thị Lan' },
      { id: 'DIS02', date: formatDate(-2), classId: '10A1', studentId: 'HS2026002', type: 'bonus', points: 5, reason: 'Phát biểu xây dựng bài xuất sắc môn Ngữ văn', recordedBy: 'Cô Phạm Thu Hà' },
      { id: 'DIS03', date: formatDate(-1), classId: '10A1', studentId: 'HS2026003', type: 'penalty', points: -2, reason: 'Đi học muộn không có lý do chính đáng', recordedBy: 'Cờ đỏ trường' },
      { id: 'DIS04', date: formatDate(-2), classId: '10A2', studentId: 'HS2026007', type: 'bonus', points: 8, reason: 'Hỗ trợ sắp xếp phòng thực hành Vật lý gọn gàng', recordedBy: 'Thầy Lê Quang Hùng' },
      { id: 'DIS05', date: formatDate(-1), classId: '10A2', studentId: 'HS2026009', type: 'penalty', points: -3, reason: 'Quên mang thẻ học sinh', recordedBy: 'Giám thị' },
      { id: 'DIS06', date: formatDate(-2), classId: '11A1', studentId: 'HS2026012', type: 'bonus', points: 12, reason: 'Đạt giải Nhì Hùng biện Tiếng Anh', recordedBy: 'Thầy Nguyễn Minh Tuấn' },
      { id: 'DIS07', date: formatDate(-1), classId: '12A1', studentId: 'HS2026014', type: 'bonus', points: 6, reason: 'Giữ gìn vệ sinh lớp học đạt chuẩn Xanh - Sạch - Đẹp', recordedBy: 'Ban Thi đua' },
      { id: 'DIS08', date: formatDate(0), classId: '10A1', studentId: 'HS2026001', type: 'bonus', points: 5, reason: 'Nhặt được của rơi trả lại người mất', recordedBy: 'Cô Trần Thị Lan' }
    ],

    grades: [
      // 10A1 - TOAN - HK1
      { id: 'G_HS2026001_TOAN_HK1', studentId: 'HS2026001', classId: '10A1', subjectId: 'TOAN', semester: 'HK1', tx1: 9.0, tx2: 9.5, tx3: 8.5, gk: 9.0, ck: 9.2, comment: 'Tư duy logic sắc bén, trình bày khoa học' },
      { id: 'G_HS2026002_TOAN_HK1', studentId: 'HS2026002', classId: '10A1', subjectId: 'TOAN', semester: 'HK1', tx1: 8.5, tx2: 9.0, tx3: 8.0, gk: 8.5, ck: 8.8, comment: 'Chăm chỉ, nắm vững kiến thức' },
      { id: 'G_HS2026003_TOAN_HK1', studentId: 'HS2026003', classId: '10A1', subjectId: 'TOAN', semester: 'HK1', tx1: 7.0, tx2: 7.5, tx3: 7.0, gk: 6.8, ck: 7.5, comment: 'Có tiến bộ cuối kỳ' },
      { id: 'G_HS2026004_TOAN_HK1', studentId: 'HS2026004', classId: '10A1', subjectId: 'TOAN', semester: 'HK1', tx1: 8.0, tx2: 8.5, tx3: 8.0, gk: 8.0, ck: 8.2, comment: 'Học đều và ổn định' },
      { id: 'G_HS2026005_TOAN_HK1', studentId: 'HS2026005', classId: '10A1', subjectId: 'TOAN', semester: 'HK1', tx1: 6.0, tx2: 5.5, tx3: 6.5, gk: 5.5, ck: 6.0, comment: 'Cần rèn luyện thêm bài tập vận dụng' },
      { id: 'G_HS2026006_TOAN_HK1', studentId: 'HS2026006', classId: '10A1', subjectId: 'TOAN', semester: 'HK1', tx1: 9.0, tx2: 8.5, tx3: 9.5, gk: 9.2, ck: 9.0, comment: 'Xuất sắc' },

      // 10A1 - Các môn khác của Nguyễn Hoàng An (HS2026001) để hiển thị Học bạ & Biểu đồ cá nhân đầy đủ
      { id: 'G_HS2026001_LY_HK1', studentId: 'HS2026001', classId: '10A1', subjectId: 'LY', semester: 'HK1', tx1: 8.5, tx2: 9.0, tx3: '', gk: 8.5, ck: 8.8, comment: 'Thực hành thí nghiệm rất tốt' },
      { id: 'G_HS2026001_VAN_HK1', studentId: 'HS2026001', classId: '10A1', subjectId: 'VAN', semester: 'HK1', tx1: 7.5, tx2: 8.0, tx3: 8.0, gk: 7.8, ck: 8.0, comment: 'Viết nghị luận mạch lạc' },
      { id: 'G_HS2026001_ANH_HK1', studentId: 'HS2026001', classId: '10A1', subjectId: 'ANH', semester: 'HK1', tx1: 9.0, tx2: 9.2, tx3: 9.0, gk: 9.0, ck: 9.5, comment: 'Kỹ năng Nghe - Nói nổi bật' },
      { id: 'G_HS2026001_HOA_HK1', studentId: 'HS2026001', classId: '10A1', subjectId: 'HOA', semester: 'HK1', tx1: 8.0, tx2: 8.2, tx3: '', gk: 8.0, ck: 8.5, comment: 'Nắm chắc phương trình phản ứng' },
      { id: 'G_HS2026001_TIN_HK1', studentId: 'HS2026001', classId: '10A1', subjectId: 'TIN', semester: 'HK1', tx1: 9.5, tx2: 10, tx3: 9.5, gk: 9.5, ck: 9.8, comment: 'Tư duy lập trình Python vượt trội' },

      // 10A1 - LY cho các bạn khác
      { id: 'G_HS2026002_LY_HK1', studentId: 'HS2026002', classId: '10A1', subjectId: 'LY', semester: 'HK1', tx1: 8.0, tx2: 8.5, tx3: '', gk: 8.2, ck: 8.4, comment: 'Tốt' },
      { id: 'G_HS2026003_LY_HK1', studentId: 'HS2026003', classId: '10A1', subjectId: 'LY', semester: 'HK1', tx1: 6.5, tx2: 7.0, tx3: '', gk: 6.5, ck: 7.0, comment: 'Đạt yêu cầu' },

      // 10A2 - TOAN
      { id: 'G_HS2026007_TOAN_HK1', studentId: 'HS2026007', classId: '10A2', subjectId: 'TOAN', semester: 'HK1', tx1: 8.0, tx2: 8.5, tx3: 8.0, gk: 8.2, ck: 8.5, comment: 'Chăm chỉ' },
      { id: 'G_HS2026008_TOAN_HK1', studentId: 'HS2026008', classId: '10A2', subjectId: 'TOAN', semester: 'HK1', tx1: 9.0, tx2: 9.0, tx3: 9.5, gk: 9.0, ck: 9.3, comment: 'Nổi bật trong lớp' }
    ],

    // Danh sách sổ điểm đã khóa bởi Ban Giám Hiệu (key: `${classId}_${subjectId}_${semester}`)
    gradeLocks: {
      '10A2_TOAN_HK1': { locked: true, lockedBy: 'TS. Nguyễn Văn Minh', lockedAt: formatDate(-1) }
    },

    materials: [
      {
        id: 'MAT01',
        title: 'Chuyên đề Hàm số bậc hai & Bài tập nâng cao (PDF)',
        subjectId: 'TOAN',
        classId: '10A1',
        type: 'PDF',
        url: 'https://drive.google.com/file/d/demo-toan-10a1',
        teacherName: 'Cô Trần Thị Lan',
        createdAt: formatDate(-4),
        description: 'Tổng hợp lý thuyết trọng tâm và 50 bài tập có lời giải chi tiết ôn thi giữa kỳ.'
      },
      {
        id: 'MAT02',
        title: 'Video Bài giảng: Định luật II Newton & Ứng dụng',
        subjectId: 'LY',
        classId: '10A1',
        type: 'Video',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        teacherName: 'Thầy Lê Quang Hùng',
        createdAt: formatDate(-2),
        description: 'Xem trước video 15 phút trước khi lên phòng Lab thực hành tuần tới.'
      },
      {
        id: 'MAT03',
        title: 'Slide tổng hợp Ngữ pháp Tiếng Anh 10 - Unit 4',
        subjectId: 'ANH',
        classId: 'ALL',
        type: 'Slide',
        url: 'https://docs.google.com/presentation/d/demo-english-u4',
        teacherName: 'Thầy Nguyễn Minh Tuấn',
        createdAt: formatDate(-1),
        description: 'Tài liệu chung cho học sinh toàn khối 10.'
      }
    ],

    assignments: [
      {
        id: 'ASM01',
        title: 'Bài tập về nhà tuần 12: Hệ bất phương trình bậc nhất',
        subjectId: 'TOAN',
        classId: '10A1',
        teacherId: 'GV01',
        teacherName: 'Cô Trần Thị Lan',
        dueDate: formatDate(3),
        maxScore: 10,
        description: 'Hoàn thành bài 1, 2, 4 trang 38 SGK và chụp ảnh bài làm hoặc gửi link Google Drive.'
      },
      {
        id: 'ASM02',
        title: 'Báo cáo Thực hành: Đo gia tốc rơi tự do',
        subjectId: 'LY',
        classId: '10A1',
        teacherId: 'GV02',
        teacherName: 'Thầy Lê Quang Hùng',
        dueDate: formatDate(5),
        maxScore: 10,
        description: 'Điền bảng số liệu đo 5 lần, tính sai số tuyệt đối và sai số tỉ đối.'
      }
    ],

    submissions: [
      {
        id: 'SUB01',
        assignmentId: 'ASM01',
        studentId: 'HS2026001',
        studentName: 'Nguyễn Hoàng An',
        submittedAt: formatDate(-1),
        content: 'Em đã hoàn thành đầy đủ 3 bài tập và biểu diễn miền nghiệm rõ ràng trên trục tọa độ.',
        attachmentUrl: 'https://drive.google.com/file/d/bai-lam-hoang-an',
        score: 9.5,
        feedback: 'Trình bày sạch đẹp, giải thích miền nghiệm rất chính xác!'
      }
    ],

    quizzes: [
      {
        id: 'QUIZ01',
        title: 'Kiểm tra 15 phút: Mệnh đề & Tập hợp (Toán 10)',
        subjectId: 'TOAN',
        classId: '10A1',
        teacherName: 'Cô Trần Thị Lan',
        durationMinutes: 15,
        maxViolations: 3,
        gradeTarget: 'tx3',
        createdAt: formatDate(-2),
        createdByAI: true,
        questions: [
          {
            question: 'Trong các câu sau đây, câu nào là một mệnh đề toán học?',
            options: [
              'Hôm nay trời đẹp quá!',
              'Số 17 là một số nguyên tố.',
              'Bạn đã làm bài tập Toán chưa?',
              'Hãy giữ trật tự trong lớp học!'
            ],
            correctIndex: 1,
            explanation: 'Mệnh đề là một câu khẳng định có tính đúng hoặc sai rõ ràng. "Số 17 là một số nguyên tố" là mệnh đề đúng.'
          },
          {
            question: 'Cho hai tập hợp A = {1, 2, 3, 4} và B = {3, 4, 5, 6}. Tập hợp A ∩ B là:',
            options: [
              '{1, 2, 3, 4, 5, 6}',
              '{1, 2}',
              '{3, 4}',
              '{5, 6}'
            ],
            correctIndex: 2,
            explanation: 'Giao của hai tập hợp A ∩ B gồm các phần tử thuộc cả A và B, nên A ∩ B = {3, 4}.'
          },
          {
            question: 'Mệnh đề phủ định của mệnh đề "∀x ∈ ℝ, x² + 1 > 0" là:',
            options: [
              '∃x ∈ ℝ, x² + 1 ≤ 0',
              '∃x ∈ ℝ, x² + 1 < 0',
              '∀x ∈ ℝ, x² + 1 ≤ 0',
              '∀x ∈ ℝ, x² + 1 < 0'
            ],
            correctIndex: 0,
            explanation: 'Phủ định của lượng từ ∀ là ∃, và phủ định của dấu > là ≤.'
          },
          {
            question: 'Tập hợp X = {x ∈ ℕ | x < 5} có bao nhiêu tập hợp con?',
            options: [
              '16',
              '25',
              '32',
              '10'
            ],
            correctIndex: 2,
            explanation: 'X = {0, 1, 2, 3, 4} có n = 5 phần tử, do đó số tập con là 2⁵ = 32.'
          },
          {
            question: 'Cho khoảng A = (-2; 5) và B = [1; 7]. Tập hợp A ∪ B là:',
            options: [
              '[1; 5)',
              '(-2; 7]',
              '(-2; 1)',
              '(5; 7]'
            ],
            correctIndex: 1,
            explanation: 'Hợp của (-2; 5) và [1; 7] trải dài từ -2 (không lấy) đến 7 (có lấy), tức (-2; 7].'
          }
        ]
      },
      {
        id: 'QUIZ02',
        title: 'Trắc nghiệm nhanh: Động học chất điểm (Vật Lý 10)',
        subjectId: 'LY',
        classId: '10A1',
        teacherName: 'Thầy Lê Quang Hùng',
        durationMinutes: 10,
        maxViolations: 2,
        gradeTarget: 'tx2',
        createdAt: formatDate(-1),
        createdByAI: false,
        questions: [
          {
            question: 'Đơn vị của gia tốc trong hệ đo lường quốc tế SI là:',
            options: ['m/s', 'm/s²', 'km/h', 'N/kg·s'],
            correctIndex: 1,
            explanation: 'Gia tốc a = Δv / Δt nên đơn vị SI là (m/s) / s = m/s².'
          },
          {
            question: 'Trong chuyển động thẳng biến đổi đều, đại lượng nào sau đây không đổi theo thời gian?',
            options: ['Vận tốc tức thời', 'Độ dịch chuyển', 'Gia tốc', 'Quãng đường đi được'],
            correctIndex: 2,
            explanation: 'Chuyển động thẳng biến đổi đều có vectơ gia tốc không đổi về cả hướng và độ lớn.'
          },
          {
            question: 'Một vật rơi tự do không vận tốc đầu từ độ cao h với g = 10 m/s². Sau 3 giây vật đạt vận tốc bao nhiêu?',
            options: ['15 m/s', '30 m/s', '45 m/s', '90 m/s'],
            correctIndex: 1,
            explanation: 'Ta có v = g·t = 10 × 3 = 30 m/s.'
          },
          {
            question: 'Đồ thị vận tốc - thời gian (v - t) của chuyển động thẳng đều là đường gì?',
            options: [
              'Đường thẳng song song với trục thời gian Ot',
              'Đường thẳng đi qua gốc tọa độ O',
              'Đường parabol',
              'Đường thẳng song song trục vận tốc Ov'
            ],
            correctIndex: 0,
            explanation: 'Vì vận tốc v = const không đổi theo thời gian nên đồ thị song song trục Ot.'
          }
        ]
      }
    ],

    quizResults: [
      {
        id: 'QR01',
        quizId: 'QUIZ01',
        quizTitle: 'Kiểm tra 15 phút: Mệnh đề & Tập hợp (Toán 10)',
        studentId: 'HS2026002',
        studentName: 'Trần Ngọc Bảo Châu',
        classId: '10A1',
        subjectId: 'TOAN',
        score: 8.0,
        correctCount: 4,
        totalQuestions: 5,
        violations: 0,
        timeSpentSeconds: 312,
        submittedAt: formatDate(-1),
        pushedToGradebook: true
      }
    ],

    announcements: [
      {
        id: 'ANN01',
        title: 'Kế hoạch Kiểm tra Cuối Học kỳ I Năm học 2026 - 2027',
        category: 'Lịch thi',
        pinned: true,
        date: formatDate(0),
        author: 'Ban Giám Hiệu',
        content: 'Nhà trường thông báo lịch kiểm tra tập trung Cuối HK1 bắt đầu từ ngày 22/12 đến hết ngày 28/12. Học sinh xem phòng thi và số báo danh trên cổng thông tin trước 3 ngày.'
      },
      {
        id: 'ANN02',
        title: 'Ngày hội STEM & Chuyển đổi số EduCore 2026',
        category: 'Ngoại khóa',
        pinned: true,
        date: formatDate(-1),
        author: 'Đoàn Trường',
        content: 'Mời toàn thể giáo viên, học sinh và quý phụ huynh tham dự triển lãm sản phẩm Robotics, AI Giáo dục và Khoa học kỹ thuật tại Hội trường lớn vào sáng Chủ nhật tuần này.'
      },
      {
        id: 'ANN03',
        title: 'Lịch công tác Tuần 15 & Thời hạn Khóa sổ điểm HK1',
        category: 'Kế hoạch tuần',
        pinned: false,
        date: formatDate(-2),
        author: 'Phòng Học vụ',
        content: 'Đề nghị quý Thầy Cô bộ môn hoàn tất nhập điểm ĐĐGtx và ĐĐGgk trước 17h00 Thứ Sáu để Ban Giám Hiệu tiến hành rà soát và khóa sổ điểm điện tử.'
      }
    ],

    assets: [
      { id: 'AST01', name: 'Phòng Máy tính 01 (40 PC Core i7)', category: 'Phòng bộ môn', location: 'Khu B - Tầng 2', quantity: 1, status: 'Sẵn sàng' },
      { id: 'AST02', name: 'Phòng Thí nghiệm Vật Lý & Quang học', category: 'Phòng bộ môn', location: 'Khu B - Tầng 1', quantity: 1, status: 'Sẵn sàng' },
      { id: 'AST03', name: 'Bộ Máy chiếu Epson 4K Di động', category: 'Thiết bị dạy học', location: 'Kho Thiết bị', quantity: 5, status: 'Sẵn sàng' },
      { id: 'AST04', name: 'Bộ Thí nghiệm Đo gia tốc hiện số', category: 'Thiết bị thực hành', location: 'Phòng Lab Lý', quantity: 8, status: 'Đang sử dụng' },
      { id: 'AST05', name: 'Hệ thống Âm thanh & Micro Hội trường', category: 'Âm thanh', location: 'Hội trường lớn', quantity: 2, status: 'Sẵn sàng' }
    ],

    assetBookings: [
      {
        id: 'BK01',
        assetId: 'AST01',
        assetName: 'Phòng Máy tính 01 (40 PC Core i7)',
        teacherId: 'GV05',
        teacherName: 'Thầy Đỗ Hoàng Nam',
        classId: '10A1',
        date: formatDate(1),
        period: 'Tiết 2 - Tiết 3 (Sáng)',
        purpose: 'Thực hành lập trình Python cơ bản',
        status: 'Đã duyệt'
      },
      {
        id: 'BK02',
        assetId: 'AST04',
        assetName: 'Bộ Thí nghiệm Đo gia tốc hiện số',
        teacherId: 'GV02',
        teacherName: 'Thầy Lê Quang Hùng',
        classId: '10A2',
        date: formatDate(2),
        period: 'Tiết 1 - Tiết 2 (Sáng)',
        purpose: 'Thực hành Vật Lý 10 - Bài đo gia tốc',
        status: 'Chờ duyệt'
      }
    ]
  };
}
