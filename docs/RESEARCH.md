# Nhật ký điều tra & Reverse-Engineering: MKESPN K808

Tài liệu này ghi lại toàn bộ quá trình điều tra phần cứng, giao thức USB HID và cấu trúc EEPROM của macro pad **MKESPN K808** trên Linux, nhằm mục tiêu xây dựng công cụ keymap riêng (CLI / WebHID) thay thế phần mềm Windows của hãng.

---

## Step 1: Nhận diện phần cứng qua USB & Linux HID

- **Thiết bị phát hiện tại**: `/sys/bus/usb/devices/1-7`
- **VID:PID**: `30fa:2350` (`bcdDevice: 0100`)
- **Manufacturer / Product**: `INSTANT` / `USB Keyboard` (Wuxi Instant Microelectronics)
- **Các USB Interface**:
  - `1-7:1.0` (`bInterfaceClass=03, SubClass=01, Protocol=01`, EP `0x81`, maxPacket 8B) → `/dev/hidraw9` (Boot Keyboard chuẩn, report descriptor 65 byte)
  - `1-7:1.1` (`bInterfaceClass=03, SubClass=00, Protocol=02`, EP `0x82`, maxPacket 8B) → `/dev/hidraw10` (report descriptor 297 byte), bao gồm:
    - Report ID `0x01`: Consumer Control (Media keys)
    - Report ID `0x02`: System Control
    - Report ID `0x03..0x05`, `0x08`: NKRO / Keyboard
    - Report ID `0x09`: Mouse
    - Report ID `0x06`: Vendor Input (`Usage Page 0xFF00`, Usage `0x01`, 2 bytes)
    - Report ID `0x07`: **Vendor Feature Report** (`Usage Page 0xFF01`, Usage `0x01`, 7 bytes payload + 1 byte Report ID = **8 bytes**) — kênh cấu hình thiết bị.

### Kết luận về MCU & khả năng hỗ trợ QMK/VIA
- Họ sản phẩm `30fa:2350` (MKESPN K808, K810, Adventurer K812) sử dụng MCU **Wuxi Instant IST83025B / K201** (kiến trúc nhân **8051**, bootloader HID-ISP `30fa:2330`) kết hợp EEPROM ngoài **AT24C64N** (8,192 bytes).
- **Không thể nạp QMK / VIA / VIAL** vì QMK không hỗ trợ nhân 8051 và firmware/datasheet nội bộ chip là đóng.
- **Hướng đi chọn**: Đọc/ghi trực tiếp vào EEPROM cấu hình qua kênh HID Feature Report `0x07` trên interface `0xFF01`, xây dựng công cụ keymap riêng chạy trên Linux / trình duyệt (WebHID).

---

## Step 2: Nghiên cứu giao thức HID tham khảo

Đối chiếu từ 2 dự án mã nguồn mở cùng nền tảng `30fa:2350` (Instant K201 / IST83025B):
1. `skrtk98/MKESPN-K810-keyboard`: Giải mã đầy đủ giao thức đọc/ghi EEPROM, bảng phím, núm xoay, macro, LED RGB từ bộ cài Windows `Gaming Keyboard.exe` của MKESPN K810, kèm Python CLI và WebHID.
2. `CharlesMod/adventurer-k812-ist83025b`: Tài liệu về chip IST83025B, cấu trúc file cấu hình `KBconfig.ini` và các hành vi đặc thù (Game Mode, macro).

### Tóm tắt giao thức HID Report `0x07` (8 bytes)
| Offset | Ý nghĩa |
|---:|---|
| `0` | `0x07` (Report ID) |
| `1` | `0x18` (command family; ngoài ra `0x09` mở ghi, `0x20` thoát chế độ cấu hình) |
| `2` | Operation (`0x03`: stage, `0x00`: commit read/end, `0x05`: fetch byte, `0x09`: commit write, `0x01`: end block, `0x11`: finalize apply) |
| `3` | Byte index trong block (0..7) |
| `4..5` | Địa chỉ EEPROM (little-endian, 0x0000..0x1FFF) |
| `6` | Giá trị byte cần stage (khi ghi) |
| `7` | `length - 1` |

- **Metadata**: `GET_FEATURE(report=7, len=16)` trả về 16 byte; 2 byte cuối `[14:16]` (little-endian) là địa chỉ nền cấu hình (`base`).
- **Đọc EEPROM**: Thực hiện theo từng chunk **tối đa 8 byte** (buffer nội bộ chip lặp lại nếu đọc >8 byte trong 1 block).
- **Kết thúc phiên đọc/ghi**: Phải gửi chuỗi finalize (`07 18 11 ...` → 10ms → `07 18 00 ...` → `07 20 00 ...` → 10ms) để bàn phím khôi phục nhận phím vật lý mà không cần rút cắm USB.

---

## Step 3: Cấp quyền Linux `hidraw` & Đọc kiểm chứng EEPROM của K808

### Vấn đề udev rule đã gặp & cách khắc phục
- Ban đầu đặt rule ở `/etc/udev/rules.d/99-mkespn-k808.rules` với `TAG+="uaccess"`, file `/dev/hidraw10` đổi mode sang `0660` nhưng không gắn ACL cho user thường vì `73-seat-late.rules` của systemd-udev chạy ở số thứ tự `73` (trước `99`).
- **Khắc phục**: Đổi tên thành `/etc/udev/rules.d/70-mkespn-k808.rules`:
  ```udev
  KERNEL=="hidraw*", ATTRS{idVendor}=="30fa", ATTRS{idProduct}=="2350", MODE="0660", TAG+="uaccess"
  ```
  Sau khi reload & trigger udev, user thường truy cập đọc/ghi `/dev/hidraw10` thành công.

### Kết quả đọc thực tế trên MKESPN K808 (Read-only)
Thực hiện bằng `probe_k808.py --save`, bản backup lưu tại `backup_initial.json`:

- **Metadata (16B)**: `07 00 c0 c0 ca 01 02 0b 01 02 64 02 28 01 e0 00`
- **Header EEPROM (`0x00D0..0x00DF`)**: `e1 1e e0 00 f0 0f 00 00 ff ff ff ff ff ff ff ff`
  - Magic `0x1EE1` + `base = 0x00E0` — **khớp hoàn toàn** với giao thức K201 / K810.
- **Vùng cấu hình (`0x00E0`, 248 bytes = `0xF8`)**:
  - Control block (`+0x00..0x07`): `c0 f0 bf 0f 1f ff 00 f0`
  - Macro table pointer (`+0x1E..+0x1F`): `0x01D8` (`base + 0xF8`)
  - Wheel byte (`+0x20`): `0x01` → Xoay lên = `0` (`volume-up`), Xoay xuống = `1` (`volume-down`).
- **Ma trận phím (`+0x48..+0xE7`, 20 cột × 8 hàng, column-major)**:
  Phát hiện **14 cột** có dữ liệu khác `0xFF` (tất cả ở `row 0`):

| Cột | Offset | Mã hex | Chức năng hiện tại |
|---:|---|---|---|
| `col 0` | `+0x48` | `0xA5` | Macro #0 (`0x0240`, mode=2 while-held): `LCtrl + LShift + T` |
| `col 1` | `+0x50` | `0x52` | `Up` |
| `col 2` | `+0x58` | `0xEB` | `led-brightness-down` |
| `col 3` | `+0x60` | `0xEA` | `led-brightness-up` |
| `col 4` | `+0x68` | `0xA6` | Macro #1 (`0x0250`, mode=0 repeat): `RGui + LShift + X` |
| `col 5` | `+0x70` | `0xF1` | `Mouse Left Click` |
| `col 6` | `+0x78` | `0xA7` | Macro #2 (`0x0260`, mode=0 repeat): `RGui + LShift + M` |
| `col 7` | `+0x80` | `0x4F` | `Right` |
| `col 8` | `+0x88` | `0x51` | `Down` |
| `col 9` | `+0x90` | `0x50` | `Left` |
| `col 10` | `+0x98` | `0xC9` | `play-pause` |
| `col 11` | `+0xA0` | `0xD6` | `mute` |
| `col 12` | `+0xA8` | `0xF4` | `KBD Mode` (nút nhấn núm xoay) |
| `col 13` | `+0xB0` | `0xE9` | `led-mode` |

- **Kiểm tra bộ cài Windows của hãng** (`K808 drive 201.zip`, không commit vào repo):
  - Bên trong chứa `MKESPN-K808带旋钮.[20250610].exe` (6,300,691 bytes), định dạng `Inno Setup Setup Data (5.5.7) (u)` — cùng ngày build `20250610` với bộ cài K810.

---

## Step 4: Giải nén tĩnh bộ cài K808 & Xác định chính xác ma trận phím

Bằng Python chuẩn (`zipfile` + `lzma` RAW LZMA1 tại offset `zlb\x1a` = `0x33400`), đã giải nén tĩnh payload (10,464,569 bytes) của `MKESPN-K808带旋钮.[20250610].exe` mà không cần chạy file `.exe` hay cài `innoextract`.

### Thông tin từ `[Init]`
```ini
KBCOMPANY_NAME=SHI XING SHENG
KB_NAME=IST83025B-K210
WindowName=MKESPN-K808
RGB=1
```

### Bảng ánh xạ vật lý chính xác từ `[KBconfig]`
Phát hiện quan trọng: **hàng 2 của ma trận đi ngược từ phải sang trái** (`ENTER` → `9` → `8` → `7` → `6`). Đối chiếu với EEPROM thực tế trên máy (cụm mũi tên chữ T ngược `Up=2`, `Left=6`, `Down=7`, `Right=8`) khớp 100%.

Layout vật lý của **MKESPN K808** (12 phím + 1 núm xoay):
```text
Row 1: [ 1 (c0) ] [ 2 (c1) ] [ 3 (c2) ] [ 4 (c3) ] [ 5 (c4) ]
Row 2: [ 6 (c9) ] [ 7 (c8) ] [ 8 (c7) ] [ 9 (c6) ] [ ENTER  ]
Row 3: (  Knob  ) [     0 (c10)       ] [ . (c11)] [  (c5)  ]
```

| Cột EEPROM | Offset (`base+`) | Vị trí vật lý | Mặc định nhà máy (`KBconfig.ini`) | Giá trị hiện tại trên máy |
|---:|---|---|---:|---|
| `col 0` | `+0x48` | Phím `1` (Hàng 1, cột 1) | `30` (`0x1E` = `1`) | `0xA5` (Macro #0: `LCtrl+LShift+T`) |
| `col 1` | `+0x50` | Phím `2` (Hàng 1, cột 2) | `31` (`0x1F` = `2`) | `0x52` (`Up`) |
| `col 2` | `+0x58` | Phím `3` (Hàng 1, cột 3) | `32` (`0x20` = `3`) | `0xEB` (`led-brightness-down`) |
| `col 3` | `+0x60` | Phím `4` (Hàng 1, cột 4) | `33` (`0x21` = `4`) | `0xEA` (`led-brightness-up`) |
| `col 4` | `+0x68` | Phím `5` (Hàng 1, cột 5) | `34` (`0x22` = `5`) | `0xA6` (Macro #1: `RGui+LShift+X`) |
| `col 5` | `+0x70` | Phím `ENTER` (2u dọc bên phải) | `40` (`0x28` = `Enter`) | `0xF1` (`Mouse Left Click`) |
| `col 6` | `+0x78` | Phím `9` (Hàng 2, cột 4) | `38` (`0x26` = `9`) | `0xA7` (Macro #2: `RGui+LShift+M`) |
| `col 7` | `+0x80` | Phím `8` (Hàng 2, cột 3) | `37` (`0x25` = `8`) | `0x4F` (`Right`) |
| `col 8` | `+0x88` | Phím `7` (Hàng 2, cột 2) | `36` (`0x24` = `7`) | `0x51` (`Down`) |
| `col 9` | `+0x90` | Phím `6` (Hàng 2, cột 1) | `35` (`0x23` = `6`) | `0x50` (`Left`) |
| `col 10` | `+0x98` | Phím `0` (Hàng 3, 2u ngang) | `39` (`0x27` = `0`) | `0xC9` (`play-pause`) |
| `col 11` | `+0xA0` | Phím `.` (Hàng 3, cột 4) | `53` (`0x35` = `` ` ``) | `0xD6` (`mute`) |
| `col 12` | `+0xA8` | Nhấn núm xoay (Hàng 3, góc trái) | `244` (`0xF4` = `KBD Mode`) | `0xF4` (`KBD Mode`) |
| `col 13` | `+0xB0` | Chân phụ / dự phòng | `233` (`0xE9` = `led-mode`) | `0xE9` (`led-mode`) |

---

## Step 5: Xây dựng WebHID Configurator cho MKESPN K808 (`web/`)

Đã xây dựng ứng dụng WebHID thuần HTML/CSS/ESM JavaScript (không cần build step) tại thư mục `web/`:
- `web/protocol.mjs`: Triển khai giao thức K201/K808 qua WebHID (`sendFeatureReport(7, 7B)` / `receiveFeatureReport(7)`), ánh xạ đúng 13 nút vật lý theo `KBconfig.ini`, hỗ trợ đọc/ghi keymap, núm xoay, đèn RGB, macro (tự động cấp phát slot & vùng trống trong EEPROM 8 KB), kiểm chứng sau ghi và gửi chuỗi finalize để bàn phím hoạt động ngay không cần rút cắm.
- `web/index.html`, `web/style.css`, `web/app.mjs`: Giao diện mô phỏng đúng layout vật lý K808 (hàng 1 `1–5`, hàng 2 `6–9` + `ENTER` 2u dọc, hàng 3 `Knob` + `0` 2u ngang + `.`), hỗ trợ tìm phím, tạo tổ hợp phím (macro), chỉnh núm xoay/RGB, Backup/Restore JSON và Reset mặc định K808.
- **Trạng thái**: Đã kiểm chứng hoạt động ổn định trên MKESPN K808 thật; đã bổ sung GitHub Actions workflow `.github/workflows/deploy-pages.yml` để publish static page `web/` trực tiếp lên GitHub Pages (không cần backend).
- **Nâng cấp UI/UX (Style A · "Studio sáng")**:
  - Viết lại toàn bộ `web/index.html`, `web/style.css`, `web/app.mjs` theo `design-handoff.md` (giữ nguyên 100% giao thức trong `web/protocol.mjs`).
  - Bổ sung đầy đủ: 10 nhóm lọc phím & tìm kiếm nhanh, ghi tổ hợp trực tiếp từ bàn phím máy tính (`Ghi từ bàn phím`), modal tiến trình ghi EEPROM 4 bước (chặn `beforeunload`), menu `⋯`, modal hướng dẫn udev Linux (`70-mkespn-k808.rules` có nút sao chép & tải file `.rules`), drawer nhật ký kỹ thuật thu gọn có lọc `Tất cả / Cảnh báo & lỗi`, xác nhận ngắt kết nối khi còn thay đổi chưa lưu, phát hiện mất cáp USB, và bố cục responsive ngang hàng ở 1024px.
  - Đã kiểm thử tự động trên Chromium headless qua CDP (`?demo=1`): 7/7 luồng tương tác & responsive 1024px đều pass với 0 lỗi JS/404.

### Các vấn đề gặp phải & lưu ý kỹ thuật quan trọng (dùng lại cho bản Rust + GPUI)
1. **udev rule đặt tên `99-` không kích hoạt `uaccess`**: `73-seat-late.rules` của systemd-udev chạy ở thứ tự `73`, nên rule cấp quyền `TAG+="uaccess"` phải đặt số nhỏ hơn `73` (đã dùng `70-mkespn-k808.rules`).
2. **Buffer đọc EEPROM của chip lặp lại sau mỗi 8 byte**: Khi thử đọc 16 byte liên tiếp bằng 1 lệnh `read_block(0xD0, 16)`, dữ liệu 8 byte đầu bị lặp lại 2 lần. Mọi thao tác đọc EEPROM phải chia theo từng chunk **tối đa 8 byte**.
3. **Bắt buộc ghi lại Control Block 8 byte đầu (`base + 0..7`) khi Apply**: Kể cả khi 8 byte này không đổi, vẫn phải gửi lại sau lệnh mở ghi `07 09 41` để firmware nhận cấu hình mới ngay lập tức.
4. **Bắt buộc gửi chuỗi finalize sau mỗi phiên đọc/ghi**: Thiếu chuỗi `07 18 11` → `07 18 00` → `07 20 00` sẽ khiến phím vật lý và núm xoay bị tạm dừng cho tới khi rút cắm USB.
5. **Khác biệt WebHID so với Linux `hidraw` `ioctl`**:
   - WebHID `sendFeatureReport(7, data)` truyền **7 byte** payload (không kèm Report ID ở byte 0), trong khi `receiveFeatureReport(7)` trả về **8 byte** (byte 0 là Report ID `0x07`, byte 1 là dữ liệu đọc được).
   - WebHID không cho đọc Feature Report dài 16 byte như `ioctl(HIDIOCGFEATURE)` (vì descriptor khai báo 8 byte), nên WebHID lấy `base` bằng cách đọc trực tiếp 8 byte header tại địa chỉ EEPROM `0x00D0`.
6. **Hàng 2 ma trận phím nối ngược từ phải sang trái**: `ENTER=col5, 9=col6, 8=col7, 7=col8, 6=col9` — đã xác nhận từ `KBconfig.ini` và EEPROM thực tế.
7. **CI/CD GitHub Pages báo `HttpError: Not Found`**: Cần bật **Settings → Pages → Source: GitHub Actions** (và repo phải là **Public** nếu dùng tài khoản GitHub Free).
8. **False-positive `Verification mismatch` khi bấm phím phần cứng trong lúc mở app**: Bấm phím cứng đổi độ sáng LED (`+0x18`), chế độ LED (`+0x19`) hoặc đổi Game/Normal Mode (`+0x00`) khiến firmware tự cập nhật byte tương ứng trong EEPROM. `applyConfig()` đã được sửa để đọc `liveCtrl` mới nhất trước khi replay và **chỉ verify đúng các block đã ghi** (kèm in rõ địa chỉ hex nếu thực sự lệch), sau đó đồng bộ lại trạng thái mới nhất từ thiết bị.

---

## Step 6: Điều tra vùng EEPROM đầu (`0x0000..0x00DF`) — Phát hiện bảng keymap Normal Mode

Đọc chỉ-đọc (read-only) 224 byte đầu tiên của EEPROM trên MKESPN K808:

- **`0x0000..0x001F` (32 bytes — Factory Header, TUYỆT ĐỐI KHÔNG GHI ĐÈ)**:
  - Chứa PID/VID (`50 23 fa 30` = `30FA:2350` tại `0x0003..0x0006`) và con trỏ nền Game/Custom Mode (`e0 00` = `0x00E0` tại `0x001C..0x001D`).
- **`0x0020..0x00BF` (160 bytes — Bảng keymap Normal Mode, 20 cột × 8 hàng)**:
  - Có **cùng cấu trúc column-major** như Game/Custom Mode (`0x0128..0x01C7`), hiện chứa layout Numpad gốc:
    - `col 0..4` (`0x0020..0x0040`): `0x59..0x5D` (`KP 1` .. `KP 5`)
    - `col 5` (`0x0048`): `0x58` (`KP Enter`)
    - `col 6..9` (`0x0050..0x0068`): `0x61, 0x60, 0x5F, 0x5E` (`KP 9, KP 8, KP 7, KP 6` — hàng 2 đi ngược)
    - `col 10` (`0x0070`): `0x62` (`KP 0`)
    - `col 11` (`0x0078`): `0x63` (`KP .`)
    - `col 12` (`0x0080`): `0xF4` (`KBD Mode` — nhấn núm xoay để chuyển đổi giữa **Normal Mode** và **Game/Custom Mode**)
    - `col 13` (`0x0088`): `0xE9` (`LED Mode`)
- **Ý nghĩa**: K808 thực chất lưu **2 bảng keymap độc lập trên EEPROM** (Normal Mode tại `0x0020` và Game/Custom Mode tại `0x0128`), chuyển nhanh bằng nút `KBD Mode` (`0xF4`). Theo tài liệu IST83025B, Normal Mode không chạy macro mà chỉ dùng phím đơn/media/LED/chuột.
- **Kết quả kiểm chứng thực tế trên K808**:
  - Đã thử ghi 1 block tại `0x0020` (`0x59` `KP 1` → `0x68` `F13`) theo đúng quy trình `07 09 41` → `write_block` → `07 18 11` → `07 18 00`, sau đó đọc kiểm chứng và hoàn nguyên về `0x59`.
  - **Xác nhận: Normal Mode (`0x0020..0x00BF`) GHI ĐƯỢC 100% qua HID Report `0x07`**, không bị write-protect!
  - **Lưu ý giao thức phát hiện thêm**: Không gửi lệnh thoát `07 20 00` trước khi đọc lại kiểm chứng (nếu gửi sớm, lần đọc ngay sau đó có thể trả `00 00`); chỉ gửi `07 20 00` ở cuối phiên sau khi đọc verify xong.
  - **Kết luận**: MKESPN K808 có **2 layer phần cứng hoàn chỉnh có thể sửa trực tiếp trên EEPROM** (Normal Mode tại `0x0020` cho phím đơn/media/LED/chuột; Game/Custom Mode tại `0x0128` cho cả phím đơn & macro), chuyển đổi tức thì bằng nút nhấn núm xoay `KBD Mode` (`0xF4`). Vùng `0x0000..0x001F` vẫn tuyệt đối cấm ghi.
- **Tích hợp vào WebHID (`web/`)**:
  - Cập nhật `web/protocol.mjs` để đọc/ghi và kiểm chứng song song Normal Mode (`0x0020..0x00BF`), kèm guard chặn cứng mọi thao tác ghi vào vùng header `0x0000..0x001F`.
  - Thêm bộ chuyển layer `Game Mode` ↔ `Normal Mode` (kèm chấm dirty từng layer), tự khóa tab Tổ hợp phím khi ở Normal Mode, lưu/khôi phục cả 2 layer trong Backup JSON, và kiểm thử tự động thành công trên Chromium (CDP).
  - Thêm cơ chế kiểm tra an toàn nút chuyển layer **`KBD Mode` (`0xF4`)**: thiếu `KBD Mode` ở bất kỳ layer nào sẽ hiện cảnh báo đỏ và **chặn hoàn toàn thao tác Lưu/Ghi EEPROM**; nếu cả 2 layer đều có `KBD Mode` nhưng khác vị trí phím sẽ hiện warning vàng nhẹ và vẫn cho lưu. Đã verify cả 3 trạng thái trên Chromium.

---

## Các bước tiếp theo (Pending)

- [x] **Step 4**: Xác định chính xác ánh xạ vật lý `col 0..13` ↔ vị trí phím trên mặt MKESPN K808.
- [x] **Step 5**: Kiểm chứng WebHID App trên K808 thật và thiết lập CI/CD GitHub Pages.
- [ ] **Step 6**: Xây dựng ứng dụng desktop bằng **Rust + GPUI** dùng chung đặc tả giao thức đã kiểm chứng.
