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
