# MKESPN K808 (`30fa:2350`)

Nghiên cứu giao thức HID và xây dựng công cụ keymap cho macro pad **MKESPN K808** (chip Wuxi Instant K201 / IST83025B) trên Linux.

- Nhật ký điều tra & thông số kỹ thuật chi tiết: [docs/RESEARCH.md](docs/RESEARCH.md)

## 1. Cấp quyền hidraw trên Linux

```bash
echo 'KERNEL=="hidraw*", ATTRS{idVendor}=="30fa", ATTRS{idProduct}=="2350", MODE="0660", TAG+="uaccess"' | sudo tee /etc/udev/rules.d/70-mkespn-k808.rules
sudo udevadm control --reload-rules
sudo udevadm trigger --subsystem-match=hidraw
```

## 2. Đọc cấu hình EEPROM hiện tại (read-only)

```bash
python3 probe_k808.py --save
```

## 3. Chạy WebHID Configurator

WebHID yêu cầu chạy trên `http://localhost` (hoặc HTTPS) bằng trình duyệt nhân Chromium (Chrome / Chromium / Brave / Edge):

```bash
python3 -m http.server 8080 -d web
```

Sau đó mở trình duyệt tại `http://localhost:8080` và nhấn **Kết nối K808**.

### Deploy lên GitHub Pages

Workflow [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) tự động publish thư mục `web/` lên GitHub Pages khi push lên `main`/`master`:
1. Push repo lên GitHub.
2. Vào **Settings → Pages → Build and deployment → Source**, chọn **GitHub Actions**.
3. Workflow sẽ tự chạy (hoặc chạy thủ công qua tab **Actions → Run workflow**).
