#!/usr/bin/env bash
# Chạy trên VPS (deploy-vitoan.ps1 tải lên /tmp/vitoan-deploy rồi gọi file này).
#   - backend: /root/vitoan-be  (pm2 "vitoan-be", cổng 9006)
#   - giao diện: /var/www/vitoan
#   - database: dùng MongoDB Atlas theo MONGO_URI trong .env (không nạp DB lên VPS)
set -e
APP=/root/vitoan-be
WEB=/var/www/vitoan
TMP=/tmp/vitoan-deploy
NGINX_CONF=/etc/nginx/sites-enabled/zchess

echo "== 1. Kiem tra VPS =="
free -m | head -2
node -e "const [a,b]=process.versions.node.split('.').map(Number); if(a<20||(a===20&&b<19)){console.error('!! Can Node >= 20.19. Hien tai: '+process.versions.node); process.exit(1)} console.log('Node', process.versions.node)"
if ss -ltn | grep -q ':9006 ' && ! pm2 describe vitoan-be >/dev/null 2>&1; then
  echo "!! Cong 9006 dang bi ung dung khac dung - dung lai"; exit 1
fi

echo "== 2. Backend =="
mkdir -p "$APP" "$APP/uploads" "$WEB"
tar -xzf "$TMP/be.tgz" -C "$APP"
if [ -f "$TMP/uploads.tgz" ]; then tar -xzf "$TMP/uploads.tgz" -C "$APP"; echo "Da chep anh tai len (uploads)"; fi
if [ ! -f "$APP/.env" ]; then
  mv "$TMP/env.production" "$APP/.env"; chmod 600 "$APP/.env"; echo "Tao .env moi cho VPS"
else
  rm -f "$TMP/env.production"; echo "Giu nguyen .env dang co tren VPS"
fi
cd "$APP" && npm ci --omit=dev --no-audit --no-fund

echo "== 3. Giao dien =="
find "$WEB" -mindepth 1 -maxdepth 1 ! -name assets -exec rm -rf {} +
tar -xzf "$TMP/fe.tgz" -C "$WEB"

echo "== 4. pm2 =="
if pm2 describe vitoan-be >/dev/null 2>&1; then
  pm2 restart vitoan-be --update-env
else
  pm2 start server.js --name vitoan-be --cwd "$APP"
fi
pm2 save

echo "== 5. nginx =="
cp "$TMP/nginx-vitoan.conf" /etc/nginx/snippets/vitoan.conf
BAK="/root/nginx-zchess-enabled.bak-vitoan-$(date +%Y%m%d%H%M%S)"
cp "$NGINX_CONF" "$BAK"
python3 "$TMP/add_include.py" "$NGINX_CONF"
if nginx -t; then
  systemctl reload nginx
else
  echo "!! Cau hinh nginx loi - hoan tac ve $BAK"
  cp "$BAK" "$NGINX_CONF"; nginx -t && systemctl reload nginx; exit 1
fi

echo "== 6. Kiem tra =="
set +e
for i in $(seq 1 25); do
  code=$(curl -s -m 3 -o /dev/null -w "%{http_code}" http://127.0.0.1:9006/api/grades)
  [ "$code" = "200" ] && break
  sleep 1
done
echo "API noi bo  : $code"
if [ "$code" != "200" ]; then echo "!! Backend chua chay - log loi:"; tail -n 25 /root/.pm2/logs/vitoan-be-error.log; exit 1; fi
curl -sk -o /dev/null -w "Web /vitoan : %{http_code}\n" https://zchess.edu.vn/vitoan/
curl -sk -o /dev/null -w "API /vitoan : %{http_code}\n" https://zchess.edu.vn/vitoan/api/grades
curl -sk -o /dev/null -w "Trang cu /  : %{http_code}\n" https://zchess.edu.vn/
curl -sk -o /dev/null -w "/study      : %{http_code}\n" https://zchess.edu.vn/study/
pm2 ls
rm -rf "$TMP"
echo "== XONG =="
