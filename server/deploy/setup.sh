#!/usr/bin/env bash
# Sets up a fresh Ubuntu 24.04 server for the Obscure Detritus API (World Eater, Soul Moulder). Run as root:  bash setup.sh
# Safe to run again (that is also how you update the API code).
#
# What it does, in order (no SSH key yet? password login stays on, guarded by fail2ban):
#   1. installs updates, and turns on automatic security updates
#   2. SSH: key login only (passwords off), but only if a key is already installed, so you can't get locked out
#   3. firewall: closes every port except 22 (SSH), 80 and 443 (web)
#   4. runs the API as its own locked-down user, listening only inside the server (127.0.0.1:8787)
#   5. Caddy in front of it: the only public web server, with an automatic HTTPS certificate
#
# Editing is open to everyone (rate-limited). To require a passphrase instead, put OD_KEY=... in
# /etc/obscuredetritus.env (readable by root only) and restart, or run this with OD_KEY='...' set.
# Backups of the world and souls go to /var/backups/obscuredetritus every 12 hours (kept 14 days).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive
say() { printf '\n== %s\n' "$*"; }

# ---------------------------------------------------------------- 1. updates
say "1/5 updates"
apt-get update -qq
apt-get upgrade -y -qq
apt-get install -y -qq python3 caddy ufw unattended-upgrades curl
dpkg-reconfigure -f noninteractive unattended-upgrades   # security fixes install themselves daily

# ---------------------------------------------------------------- 2. ssh
say "2/5 ssh"
if [ -s /root/.ssh/authorized_keys ]; then
  cat > /etc/ssh/sshd_config.d/10-hardening.conf <<'CONF'
# keys only: no password guessing possible
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
CONF
  sshd -t && systemctl reload ssh
  echo "password login disabled; key login only"
else
  # no key yet: passwords must keep working, so ban addresses that keep guessing (5 misses = 1 hour)
  apt-get install -y -qq fail2ban
  cat > /etc/fail2ban/jail.d/sshd.local <<'CONF'
[sshd]
enabled = true
maxretry = 5
bantime = 1h
CONF
  systemctl enable fail2ban >/dev/null 2>&1; systemctl restart fail2ban
  echo "No SSH key installed: password login stays ON, guarded by fail2ban. Use a long root password."
fi

# ---------------------------------------------------------------- 3. firewall
say "3/5 firewall"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow 22/tcp >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable
ufw status | sed -n '1,12p'

# ---------------------------------------------------------------- 4. the API
say "4/5 Obscure Detritus API"
if [ -z "${OD_KEY+x}" ]; then   # not given: keep whatever the server already has (empty = open editing)
  OD_KEY="$(grep -s '^OD_KEY=' /etc/obscuredetritus.env | cut -d= -f2- || true)"
fi
id obscuredetritus >/dev/null 2>&1 || useradd --system --home /opt/obscuredetritus --shell /usr/sbin/nologin obscuredetritus
install -d -o root -g root -m 755 /opt/obscuredetritus
install -d -o obscuredetritus -g obscuredetritus -m 700 /opt/obscuredetritus/world /opt/obscuredetritus/souls /opt/obscuredetritus/maps /opt/obscuredetritus/stage_directions
install -o root -g root -m 644 "$here/../od_api.py" /opt/obscuredetritus/od_api.py   # the app can't rewrite its own code
( umask 077; cat > /etc/obscuredetritus.env <<ENV
OD_KEY=$OD_KEY
OD_DATA=/opt/obscuredetritus
OD_ORIGINS=https://toolkit.obscuredetritus.online
ENV
)
install -m 644 "$here/obscuredetritus.service" /etc/systemd/system/obscuredetritus.service
install -m 755 "$here/od-backup" /usr/local/sbin/od-backup
install -m 644 "$here/od-backup.cron" /etc/cron.d/od-backup
rm -f /etc/cron.hourly/od-backup   # older installs ran it every hour
systemctl daemon-reload
systemctl enable obscuredetritus >/dev/null 2>&1
systemctl restart obscuredetritus

# ---------------------------------------------------------------- 5. caddy
say "5/5 Caddy (HTTPS)"
if ! grep -q 'api.obscuredetritus.online' /etc/caddy/Caddyfile 2>/dev/null; then
  if grep -q '/usr/share/caddy' /etc/caddy/Caddyfile 2>/dev/null || [ ! -s /etc/caddy/Caddyfile ]; then
    install -m 644 "$here/Caddyfile" /etc/caddy/Caddyfile        # replace the stock welcome page
  else
    cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak                # keep other sites, add ours
    printf '\n' >> /etc/caddy/Caddyfile; cat "$here/Caddyfile" >> /etc/caddy/Caddyfile
  fi
fi
systemctl enable caddy >/dev/null 2>&1
systemctl restart caddy

sleep 2
say "check"
curl -fsS http://127.0.0.1:8787/health && echo
echo "Public address: https://api.obscuredetritus.online/health  (HTTPS works once the api DNS record points here)"
echo "Editing: $( [ -n "$OD_KEY" ] && echo 'needs the passphrase in /etc/obscuredetritus.env' || echo 'open to everyone, rate-limited')"
