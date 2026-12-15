#!/usr/bin/env python3
"""Thêm dòng `include snippets/vitoan.conf;` vào server block HTTPS (listen 443) của zchess.edu.vn.
Không đụng phần còn lại của file nginx (đã tuỳ chỉnh HTTPS bằng tay). Chạy lại nhiều lần vẫn an toàn."""
import sys

CONF = sys.argv[1] if len(sys.argv) > 1 else "/etc/nginx/sites-available/zchess"
LINE = "include snippets/vitoan.conf;"

src = open(CONF, encoding="utf8").read()
if LINE in src:
    print("Da co include /vitoan — bo qua")
    sys.exit(0)

# Tìm các server block cấp ngoài cùng
blocks, depth, start = [], 0, None
i = 0
while i < len(src):
    if src.startswith("server", i) and depth == 0 and (i == 0 or not src[i - 1].isalnum()):
        j = src.find("{", i)
        if j != -1 and src[i + 6:j].strip() == "":
            start, depth, i = j, 1, j + 1
            continue
    c = src[i]
    if depth:
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                blocks.append((start, i))
    i += 1

target = None
for a, b in blocks:
    body = src[a:b]
    if "443" in body and "zchess.edu.vn" in body and "return 301" not in body.split("location")[0]:
        target = (a, b)
        break
if not target:
    print("KHONG tim thay server block HTTPS cua zchess.edu.vn — hay them tay dong:", LINE)
    sys.exit(2)

a, _ = target
out = src[: a + 1] + "\n    " + LINE + "  # Z Chess /vitoan\n" + src[a + 1 :]
open(CONF, "w", encoding="utf8").write(out)
print("Da them include /vitoan vao", CONF)
