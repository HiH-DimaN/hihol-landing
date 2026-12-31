#!/usr/bin/env bash
# Installs or updates the static hihol.ru on this Ubuntu server. Run by the owner:
#   node scripts/build-static-host.mjs && sudo bash deploy/install-static-host.sh
# Repeat the same command to publish a new version. The previous one stays in /srv/hihol-landing.previous.
set -euo pipefail

REPO=$(cd "$(dirname "$0")/.." && pwd)
SITE=/srv/hihol-landing
CONFIG=/etc/caddy/Caddyfile

fail() { echo "СТОП: $*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || fail "запустите через sudo"
[ -s "$REPO/out/index.html" ] || fail "нет сборки: сначала node scripts/build-static-host.mjs"
if grep -rqi --include='*.html' '<form' "$REPO/out"; then fail "в сборке есть форма: соберите через scripts/build-static-host.mjs"; fi
busy=$(ss -ltnpH '( sport = :80 or sport = :443 )' | grep -v '"caddy"' || true)
[ -z "$busy" ] || fail "порты 80/443 заняты другой программой: $busy"

if ! command -v caddy >/dev/null; then
  echo "== Ставлю Caddy из официального репозитория"
  apt-get update -q
  apt-get install -y -q curl gnupg debian-keyring debian-archive-keyring apt-transport-https
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
  chmod 644 /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy
fi

echo "== Копирую сайт"
rm -rf "$SITE.new"
cp -r "$REPO/out" "$SITE.new"
chown -R root:root "$SITE.new"
chmod -R u=rwX,go=rX "$SITE.new"
rm -rf "$SITE.previous"
[ ! -e "$SITE" ] || mv "$SITE" "$SITE.previous"
mv "$SITE.new" "$SITE"

echo "== Настраиваю Caddy"
caddy validate --adapter caddyfile --config "$REPO/deploy/static-host.Caddyfile" >/dev/null
if [ -e "$CONFIG" ] && ! cmp -s "$CONFIG" "$REPO/deploy/static-host.Caddyfile"; then
  cp -p "$CONFIG" "$CONFIG.before-$(date +%Y%m%d-%H%M%S)"
fi
install -m 644 "$REPO/deploy/static-host.Caddyfile" "$CONFIG"
# The machine also runs agent sessions with other projects' keys: the web server sees neither home folders nor much memory.
install -d /etc/systemd/system/caddy.service.d
cat > /etc/systemd/system/caddy.service.d/limits.conf <<'UNIT'
[Service]
ProtectHome=yes
NoNewPrivileges=yes
MemoryMax=512M
UNIT
systemctl daemon-reload
systemctl enable -q caddy
systemctl restart caddy

if ufw status | grep -q '^Status: active'; then
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
fi

for _ in $(seq 1 10); do
  if curl -fsS -m 3 http://127.0.0.1/ 2>/dev/null | grep -q 'server is reachable'; then
    address=$(curl -fsS -4 -m 5 https://ifconfig.me || hostname -I | awk '{print $1}')
    echo "ГОТОВО. Откройте с телефона http://$address/ : должна быть надпись «server is reachable»."
    echo "Затем в DNS направьте hihol.ru и www.hihol.ru на $address. Сертификат Caddy получит сам."
    exit 0
  fi
  sleep 1
done
journalctl -u caddy -n 20 --no-pager >&2
fail "Caddy не отвечает на порту 80"
