# 🎓 EduCore Portal — Hệ thống Quản lý Học tập & Điều hành Trường học Toàn diện

**EduCore Portal** là nền tảng **School LMS & Management Portal** thiết kế theo kiến trúc **Static Frontend (HTML5 + Tailwind CSS + ES6 Modules) + Serverless Backend (Google Apps Script & Google Sheets)**, tối ưu 100% để đẩy trực tiếp lên **GitHub Pages** hoặc **Vercel** hoàn toàn miễn phí — không cần thuê VPS hay máy chủ cơ sở dữ liệu.

Hệ thống tích hợp sẵn **Chế độ Demo / LocalStorage Fallback**: ngay sau khi đẩy lên GitHub Pages, toàn bộ tính năng hoạt động tức thì với bộ dữ liệu mẫu thực tế mà chưa cần cấu hình Backend.

---

## ✨ Tính năng nổi bật

### 1. Phân quyền 4 vai trò rõ ràng (RBAC)
| Vai trò | Tài khoản Demo | Mật khẩu | Quyền hạn chính |
| :--- | :--- | :--- | :--- |
| **Ban Giám Hiệu (Admin)** | `admin` | `123456` | Quản trị toàn trường, phân công TKB, **Khóa / Mở khóa sổ điểm**, duyệt mượn thiết bị, thống kê toàn trường, cấu hình Backend |
| **Giáo viên (Teacher)** | `gv.lan` (hoặc `gv.hung`) | `123456` | Quản lý lớp dạy, ghi Sổ đầu bài điện tử, điểm danh & nề nếp, nhập điểm, đăng học liệu/bài tập, **Trợ lý AI soạn đề** |
| **Học sinh (Student)** | `hs.an` | `123456` | Xem thời khóa biểu, xem phiếu điểm & biểu đồ cá nhân, tải học liệu, nộp bài tập, **làm bài thi trực tuyến chống gian lận** |
| **Phụ huynh (Parent)** | `ph.an` | `123456` | Tra cứu bảng điểm chi tiết, chuyên cần, nhận xét hàng tuần và điểm nề nếp của con em |

### 2. Các phân hệ chức năng toàn diện
- **Học vụ & Danh mục**: Quản lý Khối, Lớp, Học sinh, Giáo viên, Môn học, Phòng học. Hỗ trợ tải file mẫu `.xlsx`, **Nhập hàng loạt từ Excel** và **Xuất báo cáo Excel** bằng SheetJS.
- **Thời khóa biểu thông minh & Sổ đầu bài điện tử**: Hiển thị theo Lớp hoặc Giáo viên; **tự động cảnh báo & chặn trùng tiết giáo viên / trùng phòng bộ môn**; in ấn chuẩn ngang; Sổ đầu bài điện tử theo từng buổi.
- **Điểm danh & Nề nếp / Thi đua**: Điểm danh nhanh 4 trạng thái (`Có mặt`, `Vắng CP`, `Vắng KP`, `Đi muộn`); ghi nhận điểm cộng/trừ thi đua và tự động tổng hợp **Bảng xếp hạng thi đua giữa các lớp**.
- **Sổ điểm điện tử & Phân tích phổ điểm**: Tự động tính Điểm trung bình môn & Xếp loại theo **Thông tư 22/2021/TT-BGDĐT** (`TX×1 + GK×2 + CK×3`), cơ chế **Khóa sổ điểm** chống sửa điểm trái phép, xuất Excel, in bảng điểm và biểu đồ Chart.js trực quan.
- **LMS, Trợ lý AI Soạn đề & Phòng thi chống gian lận**:
  - Đăng kho học liệu (PDF/Drive/Video), giao bài tập có hạn nộp, học sinh nộp bài và giáo viên chấm điểm/nhận xét.
  - **Trợ lý AI Soạn đề**: Giáo viên nhập **Google Gemini API Key** hoặc **OpenAI API Key** cá nhân (chỉ lưu an toàn trên `localStorage` của trình duyệt, không lộ lên GitHub) để tự động sinh câu hỏi trắc nghiệm 4 đáp án + lời giải thích từ chủ đề hoặc nội dung bài giảng. Có sẵn nút **Tạo đề mẫu Offline** để thử nghiệm ngay.
  - **Phòng thi trực tuyến**: Tự động đảo câu hỏi & đảo 4 phương án, đồng hồ đếm ngược, phát hiện thoát tab / rời cửa sổ và tự động nộp bài nếu vượt ngưỡng vi phạm, tự động chấm điểm và đẩy điểm trực tiếp vào Sổ điểm.
- **Cổng thông tin & Quản lý Thiết bị**: Bảng tin toàn trường (ghim tin, lọc theo Lịch thi/Ngoại khóa/Kế hoạch tuần) và đăng ký mượn/trả Phòng bộ môn, Thiết bị dạy học có kiểm tra trùng lịch.

---

## 📁 Cấu trúc thư mục chuẩn GitHub

```text
school-management-portal/
├── index.html                  # Trang Đăng nhập & Cổng thông tin công khai
├── dashboard.html              # Giao diện làm việc chính (SPA theo 4 vai trò)
├── README.md                   # Tài liệu hướng dẫn triển khai GitHub Pages & Google Sheets
├── .gitignore                  # Loại trừ file tạm & file cấu hình nhạy cảm
├── css/
│   └── styles.css              # Giao diện Modern EdTech Responsive & tối ưu in ấn (@media print)
├── js/
│   ├── config.js               # Cấu hình hệ thống, Google Apps Script URL & quy chuẩn tính điểm
│   ├── mockData.js             # Bộ dữ liệu mẫu đầy đủ để chạy Demo ngay lập tức
│   ├── apiService.js           # Lớp Adapter dữ liệu (LocalStorage / Google Sheets / Supabase)
│   ├── auth.js                 # Đăng nhập, phiên làm việc & phân quyền 4 vai trò
│   ├── aiQuizGenerator.js      # Kết nối Google Gemini / OpenAI API sinh đề trắc nghiệm tự động
│   ├── excelHelper.js          # Nhập danh sách học sinh & Xuất bảng điểm/TKB/điểm danh (.xlsx)
│   └── app.js                  # Logic điều khiển toàn bộ 8 phân hệ & Phòng thi chống gian lận
└── backend-google-script/
    └── Code.gs                 # Mã nguồn Google Apps Script tự khởi tạo các Sheet & API CRUD
```

---

## 🚀 Hướng dẫn đẩy lên GitHub & Bật GitHub Pages (Miễn phí)

### Bước 1: Tạo Repository trên GitHub và đẩy mã nguồn
Mở Terminal / PowerShell trong thư mục dự án và chạy:

```bash
git init
git add .
git commit -m "Initial commit: EduCore School LMS & Management Portal"
git branch -M main
git remote add origin https://github.com/<ten-tai-khoan>/<ten-repo>.git
git push -u origin main
```

### Bước 2: Bật GitHub Pages
1. Truy cập Repository của bạn trên GitHub → chọn tab **Settings**.
2. Ở menu bên trái, chọn mục **Pages**.
3. Tại mục **Build and deployment → Source**, chọn **Deploy from a branch**.
4. Chọn Branch `main` và thư mục `/ (root)` → bấm **Save**.
5. Sau khoảng 1–2 phút, website sẽ hoạt động trực tuyến tại:
   `https://<ten-tai-khoan>.github.io/<ten-repo>/`

*(Hoặc deploy lên **Vercel**: đăng nhập [vercel.com](https://vercel.com), chọn **Add New Project** → Import Repo GitHub vừa tạo → bấm **Deploy** mà không cần cấu hình build.)*

---

## ☁️ Hướng dẫn kết nối Backend Google Sheets (Serverless Miễn phí)

Khi trường học muốn lưu trữ dữ liệu tập trung trực tuyến trên Google Sheets thay vì chỉ lưu trên trình duyệt:

1. Mở [Google Sheets](https://sheets.google.com) và tạo một bảng tính mới (ví dụ: `EduCore_Database`).
2. Trên thanh menu, chọn **Tiện ích mở rộng (Extensions)** → **Apps Script**.
3. Xóa toàn bộ mã mẫu trong `Code.gs`, sao chép toàn bộ nội dung file `backend-google-script/Code.gs` trong repo này và dán vào.
4. Bấm biểu tượng **Lưu (Ctrl + S)**.
5. Ở thanh công cụ phía trên, chọn hàm **`setupDatabase`** và bấm **Chạy (Run)** lần đầu để cấp quyền Google Script. Script sẽ **tự động tạo đầy đủ 21 Sheet** với tiêu đề chuẩn màu xanh giáo dục.
6. Bấm nút **Triển khai (Deploy)** → **Tùy chọn triển khai mới (New deployment)**:
   - Chọn loại: **Ứng dụng web (Web app)**.
   - **Thực thi với tư cách (Execute as)**: `Tôi (Me)`.
   - **Ai có quyền truy cập (Who has access)**: `Bất kỳ ai (Anyone)`.
7. Bấm **Triển khai**, sao chép **URL Ứng dụng web** (có dạng `https://script.google.com/macros/s/.../exec`).
8. Dán URL đó theo một trong hai cách:
   - **Cách nhanh**: Đăng nhập tài khoản `admin` trên web → vào mục **Cài đặt & Kết nối** → dán URL → bấm **Lưu cấu hình** → bấm **Đẩy dữ liệu lên Sheets**.
   - **Cố định cho toàn trường**: Mở `js/config.js`, dán URL vào `GOOGLE_APPS_SCRIPT_URL` rồi `git push` lên GitHub.

---

## 🤖 Hướng dẫn dùng Trợ lý AI Soạn Đề (Gemini / OpenAI)

1. Đăng nhập tài khoản **Giáo viên** (`gv.lan`) hoặc **Admin** (`admin`).
2. Vào phân hệ **Học tập & Trợ lý AI** → tab **✨ Trợ lý AI Soạn Đề**.
3. Chọn nhà cung cấp **Google Gemini API** (có thể lấy API Key miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey)) hoặc **OpenAI API**.
4. Dán API Key vào ô cấu hình và bấm **Lưu Key**. Key chỉ được lưu trong `localStorage` của trình duyệt giáo viên, không bao giờ bị đẩy lên GitHub.
5. Nhập chủ đề bài học hoặc dán đoạn nội dung bài giảng → bấm **Sinh đề bằng AI (API Key)** → rà soát câu hỏi → bấm **Xuất bản lên Phòng thi**.

---

## 💻 Chạy thử trên máy cá nhân (Local Development)

Vì ứng dụng dùng chuẩn ES6 Modules (`type="module"`), hãy mở qua một máy chủ tĩnh nhỏ thay vì nhấp đúp file `file://`:

```bash
# Cách 1: Dùng Python (có sẵn trên hầu hết máy)
python -m http.server 8080

# Cách 2: Dùng Node.js
npx serve . -l 8080
```

Sau đó mở trình duyệt tại `http://localhost:8080`.
