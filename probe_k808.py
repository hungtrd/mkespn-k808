#!/usr/bin/env python3
"""Read-only probe for MKESPN K808 (30fa:2350, Instant K201 / IST83025B) via Linux hidraw."""

import argparse
import fcntl
import glob
import json
import os
import sys
import time


def _ioc(direction, typ, nr, size):
    return (direction << 30) | (size << 16) | (ord(typ) << 8) | nr


def hidiocsfeature(length):
    return _ioc(3, "H", 0x06, length)


def hidiocgfeature(length):
    return _ioc(3, "H", 0x07, length)


def find_k808_config_hidraw():
    for path in sorted(glob.glob("/sys/class/hidraw/hidraw*")):
        uevent_path = os.path.join(path, "device", "uevent")
        rd_path = os.path.join(path, "device", "report_descriptor")
        if not os.path.exists(uevent_path) or not os.path.exists(rd_path):
            continue
        uevent = open(uevent_path).read()
        if "000030FA:00002350" not in uevent.upper():
            continue
        rd = open(rd_path, "rb").read()
        # Usage Page 0xFF01 (06 01 ff) and Report ID 7 (85 07)
        if bytes.fromhex("06 01 ff") in rd and bytes.fromhex("85 07") in rd:
            return "/dev/" + os.path.basename(path)
    return None


def packet(command=0, index=0, address=0, value=0, last=0):
    return bytes((7, 0x18, command, index, address & 0xFF, address >> 8, value, last))


def send_feature(fd, data: bytes):
    buf = bytearray(data)
    fcntl.ioctl(fd, hidiocsfeature(len(buf)), buf, True)


def get_feature(fd, report_id: int, length: int) -> bytes:
    buf = bytearray(length)
    buf[0] = report_id
    fcntl.ioctl(fd, hidiocgfeature(length), buf, True)
    return bytes(buf)


def read_block(fd, address: int, length: int) -> bytes:
    for i in range(length):
        send_feature(fd, packet(3, i, address, 0, length - 1))
    time.sleep(0.001)
    send_feature(fd, packet(address=address))
    time.sleep(0.001)
    out = bytearray()
    try:
        for i in range(length):
            send_feature(fd, packet(5, i, address, 0, length - 1))
            time.sleep(0.001)
            resp = get_feature(fd, 7, 8)
            out.append(resp[1])
    finally:
        time.sleep(0.001)
        send_feature(fd, packet(1))
    return bytes(out)


def main():
    parser = argparse.ArgumentParser(description="Read-only EEPROM probe for MKESPN K808")
    parser.add_argument("device", nargs="?", help="Optional hidraw device path (e.g. /dev/hidraw10)")
    parser.add_argument("--save", action="store_true", help="Save initial backup to backup_initial.json")
    args = parser.parse_args()

    dev = args.device or find_k808_config_hidraw()
    if not dev:
        print("ERROR: Could not find 30fa:2350 FF01 hidraw device", file=sys.stderr)
        sys.exit(1)
    print(f"Device: {dev}")
    fd = os.open(dev, os.O_RDWR)
    try:
        meta = get_feature(fd, 7, 16)
        base = int.from_bytes(meta[14:16], "little")
        print(f"Metadata (16B): {meta.hex(' ')}")
        print(f"Config base:    0x{base:04x}")

        data = bytearray()
        for offset in range(0, 0xF8, 8):
            data.extend(read_block(fd, base + offset, 8))

        # Finalize read so physical keys/knob keep working without replug
        send_feature(fd, packet(0x11))
        time.sleep(0.010)
        send_feature(fd, packet())
        send_feature(fd, bytes.fromhex("07 20 00 00 00 00 00 00"))
        time.sleep(0.010)

        print(f"\nConfig region ({len(data)} bytes at 0x{base:04x}):")
        for off in range(0, len(data), 16):
            chunk = data[off : off + 16]
            print(f"  +0x{off:02x}: {chunk.hex(' ')}")

        print(f"\nControl block (+0x00..0x07): {data[0:8].hex(' ')}")
        print(
            f"Wheel byte (+0x20): 0x{data[0x20]:02x} "
            f"(up=0x{data[0x20] >> 4:x}, down=0x{data[0x20] & 0xF:x})"
        )

        print("\nKeymap matrix (+0x48..0xE7, 20 cols x 8 rows, non-FF entries):")
        for col in range(20):
            col_bytes = data[0x48 + col * 8 : 0x48 + (col + 1) * 8]
            non_ff = [(row, val) for row, val in enumerate(col_bytes) if val != 0xFF]
            if non_ff:
                items = ", ".join(f"row{r}=0x{v:02x}" for r, v in non_ff)
                print(
                    f"  col {col:2d} (+0x{0x48 + col * 8:02x}): "
                    f"{col_bytes.hex(' ')}  --> {items}"
                )

        if args.save:
            out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "backup_initial.json")
            with open(out_path, "w") as f:
                json.dump(
                    {
                        "device": dev,
                        "metadata_hex": meta.hex(),
                        "base": base,
                        "config_hex": data.hex(),
                    },
                    f,
                    indent=2,
                )
            print(f"\nSaved backup to {out_path}")
    finally:
        os.close(fd)


if __name__ == "__main__":
    main()
