#!/usr/bin/env bash
# Installs or updates the static hihol.ru on this Ubuntu server. Run by the owner:
#   node scripts/build-static-host.mjs && sudo bash deploy/install-static-host.sh
# Repeat the same command to publish a new version. Back to the previous one:
#   sudo bash deploy/install-static-host.sh --rollback
# A failed run puts the working version and its config back.
set -euo pipefail

REPO=$(cd "$(dirname "$0")/.." && pwd)
ROOT=${HIHOL_TEST_ROOT:-} # tests only: a folder that stands in for /
SITE=$ROOT/srv/hihol-landing
CONFIG=$ROOT/etc/caddy/Caddyfile
LIMITS=$ROOT/etc/systemd/system/caddy.service.d/hihol-landing.conf
OWNER=$ROOT/etc/caddy/.hihol-landing # this Caddy was installed for hihol.ru, not for another site
ADDRESS=82.23.250.23
LOCAL=http://127.0.0.1:8480

fail() { echo "СТОП: $*" >&2; exit 1; }

works() { # the published pages, read by Caddy itself, equal the files on disk
  local _ page
  page=$(mktemp)
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if curl -fsS -m 3 "$LOCAL/" -o "$page" 2>/dev/null && cmp -s "$page" "$SITE/index.html" \
      && curl -fsS -m 3 "$LOCAL/ai" -o "$page" 2>/dev/null && cmp -s "$page" "$SITE/ai.html" \
      && curl -fsS -m 3 http://127.0.0.1/ 2>/dev/null | grep -q 'server is reachable'; then
      rm -f "$page"
      return 0
    fi
    sleep 1
  done
  rm -f "$page"
  return 1
}

[ "$(id -u)" = 0 ] || fail "запустите через sudo"
if command -v caddy >/dev/null && [ ! -e "$OWNER" ]; then
  fail "на сервере уже есть Caddy, поставленный не для hihol.ru: его настройки не трогаю"
fi
busy=$(ss -ltnpH '( sport = :80 or sport = :443 or sport = :8480 )' | grep -v '"caddy"' || true)
[ -z "$busy" ] || fail "порты 80, 443 или 8480 заняты другой программой: $busy"

if [ "${1:-}" = --rollback ]; then
  [ -s "$SITE.previous/index.html" ] || fail "предыдущей версии нет, сайт не изменён"
  mv "$SITE" "$SITE.swap"
  mv "$SITE.previous" "$SITE"
  mv "$SITE.swap" "$SITE.previous"
  works || fail "после отката сайт не отвечает: journalctl -u caddy -n 50"
  echo "ГОТОВО: возвращена предыдущая версия. Повторный --rollback вернёт новую."
  exit 0
fi

[ -s "$REPO/out/index.html" ] && [ -s "$REPO/out/ai.html" ] || fail "нет сборки: сначала node scripts/build-static-host.mjs"
[ -z "$(find "$REPO/out" ! -type f ! -type d -print -quit)" ] || fail "в сборке есть ссылка или особый файл, публикую только обычные файлы"
if grep -rqi --include='*.html' '<form' "$REPO/out"; then fail "в сборке есть форма: соберите через scripts/build-static-host.mjs"; fi

if ! command -v caddy >/dev/null; then
  echo "== Ставлю Caddy из официального репозитория"
  apt-get update -q
  apt-get install -y -q curl gnupg debian-keyring debian-archive-keyring apt-transport-https
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --batch --yes --dearmor -o "$ROOT/usr/share/keyrings/caddy-stable-archive-keyring.gpg"
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o "$ROOT/etc/apt/sources.list.d/caddy-stable.list"
  chmod 644 "$ROOT/usr/share/keyrings/caddy-stable-archive-keyring.gpg" "$ROOT/etc/apt/sources.list.d/caddy-stable.list"
  apt-get update -q
  mkdir -p "$(dirname "$OWNER")"
  touch "$OWNER"
  apt-get install -y -q caddy
fi
caddy validate --adapter caddyfile --config "$REPO/deploy/static-host.Caddyfile" >/dev/null 2>&1 || fail "настройки Caddy с ошибкой, сайт не изменён"

echo "== Готовлю файлы"
rm -rf "$SITE.new"
mkdir -p "$(dirname "$SITE")" "$(dirname "$LIMITS")"
cp -r "$REPO/out" "$SITE.new"
chown -R root:root "$SITE.new"
chmod -R u=rwX,go=rX "$SITE.new"

restore() {
  trap - ERR
  echo "Публикация не удалась, возвращаю прежнее состояние" >&2
  journalctl -u caddy -n 20 --no-pager >&2 || true
  if [ -e "$SITE.working" ]; then
    rm -rf "$SITE.new"
    [ ! -e "$SITE" ] || mv "$SITE" "$SITE.new"
    mv "$SITE.working" "$SITE"
  fi
  [ ! -e "$CONFIG.working" ] || mv "$CONFIG.working" "$CONFIG"
  systemctl restart caddy || true
  exit 1
}
trap restore ERR

echo "== Публикую"
[ ! -e "$CONFIG" ] || cp -p "$CONFIG" "$CONFIG.working"
rm -rf "$SITE.working"
[ ! -e "$SITE" ] || mv "$SITE" "$SITE.working"
mv "$SITE.new" "$SITE"
install -m 644 "$REPO/deploy/static-host.Caddyfile" "$CONFIG"
# The machine also runs agent sessions with other projects' keys: the web server sees neither home folders nor much memory.
printf '[Service]\nProtectHome=yes\nNoNewPrivileges=yes\nMemoryMax=512M\n' > "$LIMITS"
systemctl daemon-reload
systemctl enable -q caddy
systemctl restart caddy
works
trap - ERR
rm -f "$CONFIG.working"
if [ -e "$SITE.working" ]; then
  rm -rf "$SITE.previous"
  mv "$SITE.working" "$SITE.previous"
fi

if ufw status | grep -q '^Status: active'; then
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
fi

echo "ГОТОВО. Откройте с телефона http://$ADDRESS/ : должна быть надпись «server is reachable»."
echo "Затем в DNS направьте hihol.ru и www.hihol.ru на $ADDRESS. Сертификат Caddy получит сам."
