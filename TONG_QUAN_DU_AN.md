# TỔNG QUAN HỆ THỐNG QUẢN LÝ KHO — KHO ALL TIME

Tài liệu này tổng hợp đầy đủ **kiến trúc, các chức năng hiện có, luồng hoạt động thực tế** và **đánh giá mức độ sẵn sàng vận hành** của hệ thống **KHO ALL TIME** (phiên bản triển khai cho chi nhánh Út Tịch).

---

## 1. Kiến trúc & Hạ tầng kỹ thuật

| Thành phần | Công nghệ / Cấu hình | Vai trò |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS 4 | Giao diện web responsive (Desktop, Tablet, Mobile), code-splitting (`React.lazy`), nén ảnh trước khi upload |
| **Backend** | Java 21, Spring Boot 4.2.0, Spring Security (JWT), Spring Data JPA | API REST, xử lý nghiệp vụ kho, khóa ghi `PESSIMISTIC_WRITE`, cache danh mục, nén Gzip |
| **Cơ sở dữ liệu** | MySQL 8.0 (`kho_quan_ca_phe`) | Lưu trữ nguyên liệu, tồn kho tổng & quầy, phiếu xuất/nhập/kiểm kê/hủy/mượn-trả, công thức món, sản lượng bán, audit log |
| **Web Server & Triển khai** | Nginx + Systemd (`kho-alltime-be.service`) trên VPS Ubuntu (`129.221.206.48`) | Nginx phục vụ Frontend tĩnh (`/var/www/kho-alltime`) và proxy `/api/`, `/uploads/` sang Backend cổng `8080` |
| **Bot Cảnh báo** | Discord Webhook / Bot riêng trên VPS `129.221.246.118` | Gửi thông báo tự động hằng ngày các nguyên liệu **Hết hàng** và **Sắp hết** |

---

## 2. Tổng quan các chức năng & Phân quyền

Hệ thống chia làm 2 nhóm quyền: **STAFF (Nhân viên)** và **ADMIN (Chủ quán)**.

### Các chức năng STAFF & ADMIN đều dùng được
1. **Đăng nhập / Đăng ký (`/login`):**
   - Đăng nhập bằng tên đăng nhập / email và mật khẩu (mã hóa BCrypt, JWT stateless).
   - Bảo vệ chống brute-force đăng nhập sai quá 5 lần (khóa tạm 15 phút) và giới hạn spam đăng ký theo IP.
2. **Kho Tổng (`/`):**
   - Xem tổng quan 4 thẻ KPI: Tổng mặt hàng, Đang còn hàng, Sắp hết hàng, Hết hàng.
   - Tìm theo mã (`AT01`...) hoặc tên nguyên liệu, lọc theo trạng thái.
   - Xem **Thẻ kho** chi tiết biến động từng lần nhập/xuất của mỗi nguyên liệu.
3. **Tạo Phiếu (`/transactions`):**
   - Hỗ trợ 4 loại phiếu:
     - **Xuất kho (`STOCK_OUT`):** Chuyển nguyên liệu từ Kho tổng ra Kho pha chế (yêu cầu chọn Ca làm việc + tối thiểu 1 ảnh minh chứng).
     - **Nhập kho (`STOCK_IN`):** Nhập hàng mới vào Kho tổng.
     - **Kiểm kê (`STOCKTAKE`):** Điều chỉnh tồn thực tế Kho tổng *(chỉ ADMIN tạo được)*.
     - **Xuất hủy (`WASTE_OUT`):** Khai báo nguyên liệu hỏng/hết hạn ở quầy (nhập theo đơn vị pha chế `ml`/`Gram` hoặc đơn vị kho, tự trừ vào Kho pha chế).
   - Tự động nén & resize ảnh chứng từ trên trình duyệt trước khi upload, hỗ trợ nhiều ảnh không giới hạn 6 ảnh, bấm vào để phóng to.
   - Danh sách phiếu đã lập bên dưới phân trang **10 phiếu/trang**, xem chi tiết đầy đủ và xóa/hủy phiếu *(chỉ ADMIN)*.
4. **Mượn – Trả (`/loans`):**
   - Theo dõi công nợ mượn – trả hàng giữa chi nhánh mặc định (**Út Tịch**) và chi nhánh khác (**Ba Văn**):
     - Khi **Ba Văn mượn hàng** → trừ Kho tổng Út Tịch, tăng nợ của Ba Văn.
     - Khi **Ba Văn trả hàng** → cộng lại Kho tổng Út Tịch, giảm nợ của Ba Văn.
     - Khi **Út Tịch mượn của Ba Văn** → cộng Kho tổng Út Tịch, ghi nhận Út Tịch đang nợ Ba Văn; khi **Út Tịch trả lại** → trừ Kho tổng Út Tịch.
   - Tạo phiếu mượn/trả hỗ trợ chọn nhiều nguyên liệu cùng lúc, ghi tên nhân viên thực hiện và bắt buộc có ảnh chứng từ.
   - Bảng phiếu mượn – trả gần đây có modal **Chi tiết phiếu** (ảnh chứng từ, lịch sử tồn trước/sau) giống Tạo Phiếu; ADMIN có quyền sửa số lượng hoặc xóa phiếu.

### Các chức năng chỉ dành riêng cho ADMIN
5. **Kho Pha Chế (`/bar-stock`):**
   - Theo dõi tồn nguyên liệu đang có tại quầy theo từng tháng với công thức cộng dồn:
     $$\text{Tồn cuối tháng} = \text{Tồn đầu tháng} + \text{Nhập từ Kho tổng} - \text{Tiêu thụ theo món bán} - \text{Xuất hủy}$$
   - Số tồn cuối tháng tự động chuyển thành **Tồn đầu tháng** của tháng kế tiếp.
   - Hỗ trợ nút **Sửa tồn** (theo đơn vị pha chế `ml`/`Gram` hoặc đơn vị kho) để ADMIN chốt lại tồn thực tế khi cần.
6. **Báo Cáo & Thẻ Kho (`/reports`):**
   - Tra cứu nhật ký phiếu theo khoảng ngày, loại phiếu, ca làm việc; xem lịch sử chỉnh sửa/hủy (Audit Log).
7. **Danh Mục Hàng (`/products`):**
   - Thêm, sửa, xóa, bật/tắt kinh doanh nguyên liệu; cấu hình ĐVT kho (`Chai`, `Gói`, `Lon`...), ĐVT pha chế (`ml`, `Gram`), tỷ lệ quy đổi (`1 Chai = 700 ml`), tồn tối thiểu và ngưỡng hao hụt cho phép (`%`).
8. **Món & Công Thức (`/recipes`):**
   - Khai báo danh sách món bán (mã món, tên món, nhóm món) và định lượng nguyên liệu tiêu chuẩn cho 1 ly/cái.
   - Hỗ trợ nhân bản công thức nhanh cho các size M/L.
9. **Đối Chiếu Hao Hụt (`/variance`):**
   - Lọc linh hoạt theo **Theo Ngày** (mặc định là ngày hiện tại), **Khoảng ngày** (`Từ ngày → Đến ngày`), hoặc **Theo Tháng**, kèm lọc theo Ca làm việc.
   - **Import Excel** trực tiếp từ file báo cáo bán hàng POS (`.xlsx`):
     - Tự nhận diện ngày hoặc khoảng ngày từ dòng tiêu đề đầu file (`Báo cáo mặt hàng từ ... đến ...`), khớp theo **Mã món / Tên món** với **Món & Công thức**, phân biệt đơn vị `cái` (bánh/đồ ăn) và `ly` (đồ uống), liệt kê món chưa có công thức để dễ bổ sung.
     - Cảnh báo đỏ nếu ngày đang lưu đã có dữ liệu để tránh ghi đè nhầm.
     - Sau khi lưu, tự động chuyển bộ lọc trang sang đúng **Ngày** hoặc **Khoảng ngày** của file vừa import.
   - Cho phép xem/tìm kiếm sản lượng đã bán, sửa/xóa từng món, **Xóa tất cả** khi import nhầm, hoặc dùng **Tạo mới** để xóa trắng dữ liệu bán hàng test (không hoàn kho).
10. **Phân Quyền (`/admin`):**
    - Tạo/sửa tài khoản nhân viên, phân quyền `ADMIN` / `STAFF`, khóa/mở tài khoản, quản lý danh sách Ca làm việc và Chi nhánh.
11. **Biểu Đồ & Tổng Quan (`/dashboard` — đang tạm ẩn):**
    - Đã xây dựng sẵn trang biểu đồ (xu hướng Nhập/Xuất/Hủy, tỷ lệ tồn kho, Top hao hụt âm, Top món bán chạy, công nợ chi nhánh) và tạm ẩn khỏi menu theo yêu cầu để bật lại sau khi vận hành ổn định.

---

## 3. Luồng hoạt động thực tế hằng ngày

### Luồng A — Vận hành kho hằng ngày (Nhân viên + Chủ quán)
1. **Nhập hàng về kho tổng:** Nhân viên vào **Tạo Phiếu → Nhập kho**, chọn nguyên liệu + số lượng, chụp ảnh hóa đơn/hàng hóa → Lưu → `Kho Tổng` tăng lên.
2. **Xuất hàng ra quầy pha chế:** Khi quầy thiếu nguyên liệu, nhân viên vào **Tạo Phiếu → Xuất kho**, chọn Ca làm việc, chọn nguyên liệu, chụp ảnh → Lưu → `Kho Tổng` giảm, `Kho Pha Chế` tăng lên.
3. **Hủy hàng hỏng/hết hạn:** Vào **Tạo Phiếu → Xuất hủy**, nhập lượng hủy (`ml`/`Gram` hoặc đơn vị kho) + ảnh → Lưu → trừ vào `Kho Pha Chế` và ghi nhận vào cột `Xuất hủy khai báo` ở Đối chiếu.
4. **Mượn – Trả giữa Út Tịch & Ba Văn:** Vào **Mượn – Trả → Tạo phiếu mượn / trả** kèm ảnh minh chứng → tự động cập nhật `Kho Tổng` và bảng công nợ chi nhánh.

### Luồng B — Đối chiếu hao hụt (Chủ quán — cuối ngày hoặc bất kỳ khoảng ngày nào)
1. Xuất file Excel báo cáo mặt hàng từ máy bán hàng (1 ngày hoặc từ ngày → đến ngày).
2. Vào **Đối Chiếu Hao Hụt → Import Excel**, chọn file → kiểm tra danh sách món khớp và cảnh báo (nếu có) → bấm **Lưu & Đối chiếu**.
3. Hệ thống tự trừ nguyên liệu tương ứng khỏi `Kho Pha Chế` và tính ngay bảng đối chiếu:
   $$\text{Chênh lệch hao hụt} = \text{Kho pha chế thực tế} - \text{Tiêu thụ theo công thức} - \text{Xuất hủy khai báo}$$
4. Dựa vào 3 thẻ lọc nhanh (**Khớp / Trong định mức**, **Hao hụt cao**, **Thiếu phiếu xuất kho**) để kiểm tra các nguyên liệu bị âm bất thường hoặc quên lập phiếu xuất.

### Luồng C — Cảnh báo tự động (Discord Bot)
- Hằng ngày bot tự động kiểm tra tồn **Kho Tổng** và gửi thông báo về kênh Discord các mặt hàng **Hết hàng** và **Sắp hết hàng** để chủ quán chủ động nhập bổ sung.

---

## 4. Đánh giá thực tế sử dụng

### Điểm mạnh khi đưa vào vận hành thật
- **Đúng quy trình quán cà phê thực tế:** Tách bạch rõ **Kho Tổng** (đơn vị nguyên kiện: Chai/Gói/Lon) và **Kho Pha Chế** (đơn vị định lượng: ml/Gram), giải quyết đúng bài toán đối chiếu POS với tồn kho.
- **Giảm thao tác thủ công:** Import Excel tự nhận diện ngày/khoảng ngày, tự nén ảnh chụp từ điện thoại khi tạo phiếu, cảnh báo tồn kho tự động qua Discord.
- **Kiểm soát thất thoát chặt chẽ:** Bắt buộc có ảnh minh chứng khi xuất/nhập/hủy/mượn-trả; khóa `PESSIMISTIC_WRITE` chống sai lệch tồn kho khi nhiều người bấm lưu cùng lúc; lưu `StockAuditLog` truy vết mọi thay đổi.
- **Tối ưu tốc độ & tài nguyên VPS:** Dùng Spring Cache cho danh mục ít đổi, nén Gzip JSON, giao diện giữ cố định thanh điều hướng và cuộn riêng trong bảng giúp thao tác nhanh trên cả máy tính lẫn điện thoại.

### Các lưu ý & điểm cần hoàn thiện thêm trong giai đoạn tiếp theo
1. **Bảo mật đường truyền (HTTPS):** Hiện web đang chạy qua IP thuần (`http://129.221.206.48`). Khi chạy ổn định lâu dài nên gắn 1 tên miền và cài SSL miễn phí (Let's Encrypt) để mã hóa toàn bộ lưu lượng đăng nhập/JWT.
2. **Đa chi nhánh độc lập:** Hiện tại hệ thống phục vụ chính cho kho Út Tịch (và sổ mượn-trả với Ba Văn). Khi Út Tịch vận hành mượt 1–2 tháng có thể nâng cấp phân tách dữ liệu + tài khoản độc lập từng chi nhánh và tài khoản Admin tổng.
3. **Giá vốn (Food Cost) & Bàn giao ca:** Sau khi ổn định định mức hao hụt, có thể bổ sung thêm đơn giá nhập để quy đổi hao hụt ra tiền (VNĐ) và tính % cost từng món.
4. **Duy trì thói quen dữ liệu sạch:** Nhớ lập đủ phiếu **Xuất kho** khi lấy hàng từ kho tổng ra quầy, và chốt kiểm kê/sửa tồn **Kho Pha Chế** vào đầu tháng mới để số liệu cộng dồn luôn khớp thực tế.
