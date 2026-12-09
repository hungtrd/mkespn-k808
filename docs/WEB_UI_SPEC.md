# Đặc tả Tính năng & Thành phần UI/UX — MKESPN K808 WebHID Configurator

Tài liệu này mô tả đầy đủ tính năng, bố cục phần cứng, các thành phần giao diện, luồng tương tác và giới hạn kỹ thuật của ứng dụng web cấu hình bàn phím macro **MKESPN K808**, dùng làm đầu vào thiết kế UI/UX (ví dụ cho Claude Design).

---

## 1. Tổng quan sản phẩm

- **Tên ứng dụng**: MKESPN K808 Configurator
- **Nền tảng**: Web app tĩnh (**100% static HTML/CSS/JS**, không có backend), giao tiếp trực tiếp với bàn phím qua **WebHID API** (Chrome, Chromium, Brave, Edge).
- **Thiết bị mục tiêu**: Bàn phím macro cơ **MKESPN K808** (`VID 0x30FA`, `PID 0x2350`) gồm **12 phím cơ + 1 núm xoay (có nhấn)**.
- **Mục tiêu UX**: Nhanh, rõ ràng, hiện đại, cảm giác tin cậy như **VIA / Vial / Keychron Launcher**. Người dùng phổ thông (không rành phần cứng) có thể kết nối, bấm chọn phím, đổi chức năng hoặc gán tổ hợp phím rồi lưu xuống bàn phím trong vài giây.

---

## 2. Mô hình phần cứng & Bố cục vật lý (Bắt buộc giữ đúng hình học)

Bàn phím có vỏ hình chữ nhật bo góc, lưới phím **5 cột × 3 hàng**:

```text
Hàng 1: [  1  ] [  2  ] [  3  ] [  4  ] [  5  ]
Hàng 2: [  6  ] [  7  ] [  8  ] [  9  ] [     ]
                                        [ENTER]  (phím 2u dọc)
Hàng 3: (KNOB ) [      0 (2u ngang)   ] [  .  ]
```

- **Tổng cộng 13 nút bấm có thể gán phím/macro**:
  - 12 phím cơ: `1, 2, 3, 4, 5, 6, 7, 8, 9, 0 (2u ngang), . (1u), ENTER (2u dọc)`.
  - 1 nút nhấn trên núm xoay: `KNOB` (hình tròn kim loại, nằm ở góc dưới bên trái).
- **Màu keycap đặc trưng của sản phẩm thật** (có thể giữ làm điểm nhấn thị giác tinh tế):
  - Phím `1`, `.`, `ENTER`: xanh lá pastel (`#79c38c`)
  - Phím `0`: vàng cam (`#f6b81d`)
  - Các phím `2–9`: trắng/xám sáng (`#f2f3f7`)
  - Núm xoay `KNOB`: tròn kim loại bạc.
- **Thông tin hiển thị trên mỗi phím**:
  1. Nhãn vị trí vật lý (nhỏ, góc trên): `1`, `2`, ..., `ENTER`, `KNOB`.
  2. Chức năng hiện tại (chính, dễ đọc): ví dụ `Ctrl+Shift+T`, `Play/Pause`, `Up`, `F13`, `Mute`.
  3. Trạng thái chọn (`selected` highlight) và trạng thái đã chỉnh sửa chưa lưu (`dirty` dot/badge).
  4. *(Tùy chọn ẩn vào tooltip hoặc hiển thị tinh tế)*: chỉ số cột & mã hex (`c0 · 0xA5`) để đỡ rối mắt người dùng phổ thông.

---

## 3. Các thành phần giao diện & Tính năng

### 3.1. Thanh tiêu đề (Topbar)
- **Trái**: Tên sản phẩm + chỉ báo trạng thái kết nối dạng badge có chấm màu (`Chưa kết nối` / `Đã kết nối · K808`).
- **Phải — Nhóm hành động chính**:
  - `Kết nối K808` / `Ngắt kết nối` (Primary CTA khi chưa kết nối).
  - `Lưu xuống K808` (chỉ bật và nổi bật khi có thay đổi chưa lưu; nên hiển thị số lượng thay đổi, ví dụ `Lưu thay đổi (3)`).
  - `Hủy thay đổi` (chỉ bật khi có thay đổi chưa lưu).
- **Phải — Nhóm tiện ích phụ** (nên gom gọn vào nút menu `⋯` hoặc nhóm secondary để thanh trên cùng thoáng):
  - `Đọc lại từ thiết bị`
  - `Khôi phục mặc định K808` (nạp keymap gốc `1–9, 0, ., Enter, Knob=KBD Mode` vào bản nháp)
  - `Tải Backup (.json)`
  - `Nạp từ Backup (.json)`

### 3.2. Khu vực Bàn phím tương tác (Interactive Macropad Canvas)
- Trung tâm thị giác của màn hình.
- Click vào bất kỳ phím nào (hoặc click vào `KNOB`) để mở cấu hình tương ứng ở panel chỉnh sửa.
- Khi có thay đổi chưa lưu, hiển thị rõ phím nào đang được sửa (và có thể hiện thanh nhắc ngắn gọn ở gần bàn phím hoặc topbar).
- Khi chưa kết nối: vẫn hiển thị hình bàn phím K808 ở trạng thái preview gọn gàng kèm lời mời kết nối (thay vì màn hình trống).

### 3.3. Panel Chỉnh sửa phím (Key Editor / Inspector)
Hiển thị ngữ cảnh của phím đang chọn (ví dụ: *"Đang chọn: Phím 1 — Hiện tại: Ctrl+Shift+T"*), chia thành **2 tab chính**:

#### Tab 1: Phím đơn / Media / LED / Chuột
- **Ô tìm kiếm nhanh** (lọc theo tên phím, ví dụ gõ `f13`, `mute`, `enter`, `vol`, `led`).
- **Bộ lọc nhóm phím** (dạng pill/tab con giúp không phải cuộn danh sách quá dài):
  - **Tất cả / Chữ & Số**: `A–Z`, `0–9`
  - **Chức năng (F-keys)**: `F1–F24`
  - **Điều hướng & Soạn thảo**: `Enter`, `Esc`, `Backspace`, `Tab`, `Space`, `Insert`, `Home`, `PageUp`, `Delete`, `End`, `PageDown`, `Up/Down/Left/Right`, `CapsLock`, `PrintScreen`, `ScrollLock`, `Pause`
  - **Ký tự**: `- = [ ] \ ; ' \` , . /`
  - **Numpad**: `NumLock`, `KP / * - + Enter`, `KP 0–9`, `KP .`
  - **Phím bổ trợ (Modifiers)**: `L/R Ctrl`, `L/R Shift`, `L/R Alt`, `L/R Super`
  - **Media & Ứng dụng**: `Play/Pause`, `Vol Up/Down`, `Mute`, `Next/Prev Track`, `Stop`, `Media Player`, `Mail`, `Calculator`, `My Computer`, `Browser Back/Fwd/Refresh/Stop/Search/Favorites/Home`
  - **Chuột & Đặc biệt**: `Mouse Left`, `Mouse Middle`, `Mouse Right`, `KBD Mode` (chuyển chế độ bàn phím — mặc định của nút nhấn núm xoay), `Disabled (None)`
  - **Điều khiển đèn LED**: `LED Color`, `LED Mode`, `LED Bright+`, `LED Bright-`, `LED Speed+`, `LED Speed-`, `LED Toggle`
- Phím đang được gán cho nút hiện tại phải được highlight rõ ràng trong bảng chọn.

#### Tab 2: Tổ hợp phím (Shortcut / Macro)
- **Tạo tổ hợp phím nhanh**:
  - Chọn 1 hoặc nhiều phím bổ trợ dạng toggle chips: `L-Ctrl`, `L-Shift`, `L-Alt`, `L-Super`, `R-Super`.
  - Chọn phím chính từ danh sách (hoặc hỗ trợ nút **"Ghi tổ hợp từ bàn phím"** để người dùng nhấn trực tiếp trên bàn phím máy tính).
  - Chọn **Chế độ lặp**:
    1. `1 lần (Repeat x1)`
    2. `Lặp khi giữ (While held)`
    3. `Lặp đến khi bấm lại (Until click)`
  - Xem trước tổ hợp bằng các badge dạng phím bấm (ví dụ `[Ctrl] + [Shift] + [T]`).
  - Nút `Áp dụng tổ hợp cho phím này` (đưa vào bản nháp).
- **Lưu ý giới hạn phần cứng**: Thiết bị hỗ trợ tối đa **20 macro slots** trong EEPROM 8 KB; khi lưu có thay đổi macro, ứng dụng cần đọc toàn bộ 8 KB EEPROM (mất khoảng 3–5 giây) nên cần thanh tiến trình rõ ràng.

### 3.4. Cấu hình Núm xoay (Encoder) & Đèn nền RGB
Đặt thành 2 thẻ gọn dưới bàn phím hoặc tab riêng trong khu vực cài đặt:

#### Thẻ Núm xoay (Encoder Rotation)
- **2 ô chọn độc lập**:
  - `Xoay phải / Lên (CW)`
  - `Xoay trái / Xuống (CCW)`
- **Giới hạn phần cứng quan trọng**: Firmware chỉ cho phép chọn 1 trong **8 hành động cố định** sau (không gán được phím chữ hay macro tùy ý cho thao tác xoay; chỉ thao tác *nhấn núm* mới gán phím/macro tùy ý được):
  1. `Volume Up`
  2. `Volume Down`
  3. `Scroll Up`
  4. `Scroll Down`
  5. `LED Speed Up`
  6. `LED Speed Down`
  7. `LED Brightness Up`
  8. `LED Brightness Down`

#### Thẻ Đèn nền RGB
- **Chế độ đèn** (13 chế độ cố định của firmware):
  `Backlight Off`, `Breathing`, `Constant`, `Response`, `Neon`, `Ambilight`, `Comet Tail`, `Single Water`, `Flow Water`, `Flashing`, `Monochromatic Wave`, `Partition`, `Combination`.
- **Độ sáng**: thanh trượt `0–6` (hiển thị số hiện tại).
- **Tốc độ hiệu ứng**: thanh trượt `0–6` (hiển thị số hiện tại).

### 3.5. Nhật ký hoạt động & Trợ giúp (Collapsible Log / Help)
- **Nhật ký kỹ thuật (Log)**: Mặc định **thu gọn** (collapsible drawer/panel ở dưới cùng) để giữ giao diện sạch; mở ra khi cần xem chi tiết giao tiếp EEPROM hoặc báo lỗi.
- **Trợ giúp nhanh (Help / Modal)**: Hướng dẫn 1 lần lệnh cấp quyền `udev` trên Linux (`70-mkespn-k808.rules`) nếu người dùng Linux gặp lỗi không mở được thiết bị.

---

## 4. Các trạng thái giao diện (UI States) cần thiết kế

| Trạng thái | Hành vi & Hiển thị mong muốn |
|---|---|
| **Trình duyệt không hỗ trợ** | Hiện banner thông báo rõ WebHID chỉ hoạt động trên Chrome / Chromium / Brave / Edge. |
| **Chưa kết nối** | Vẫn hiện mô hình bàn phím K808 (xem trước), nút `Kết nối K808` nổi bật, vô hiệu hóa các nút sửa/lưu. |
| **Đang đọc / ghi EEPROM** | Khóa tương tác tạm thời, hiển thị **Progress Bar** (% hoàn thành) + thông báo *"Đang đọc/ghi EEPROM, vui lòng không rút cáp USB"*. |
| **Đã kết nối — Chưa sửa** | Hiển thị toàn bộ keymap hiện tại (giải mã luôn tên tổ hợp phím của các macro đang lưu trong máy), nút Lưu ở trạng thái disabled. |
| **Có thay đổi chưa lưu (Dirty)** | Đánh dấu trực quan trên từng phím/thẻ đã sửa, nút `Lưu xuống K808` nổi bật kèm số lượng thay đổi, có nút `Hủy thay đổi`. |
| **Lưu thành công / Lỗi** | Toast/banner xác nhận *"Đã lưu & kiểm chứng thành công — bấm thử ngay trên K808"* hoặc thông báo lỗi rõ nguyên nhân + gợi ý khôi phục từ backup. |

---

## 5. Ràng buộc kỹ thuật cho bước cài đặt lại

- Giao tiếp phần cứng đã được đóng gói hoàn chỉnh trong `web/protocol.mjs` (không thay đổi giao thức HID).
- Ưu tiên **HTML + CSS + Vanilla ESM JS** (hoặc build ra static assets gọn nhẹ), không phụ thuộc backend, deploy trực tiếp lên **GitHub Pages** từ thư mục `web/`.
- Responsive tốt trên màn hình desktop (`>= 1280px`) và laptop (`1024px`), không bị tràn ngang hay che khuất bàn phím khi đang chọn phím ở panel bên cạnh.
