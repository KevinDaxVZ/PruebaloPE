#!/usr/bin/env bash
# Primera preparación de un VPS Ubuntu 24.04 (correr como root, una sola vez):
#   scp infra/setup-server.sh root@IP:  &&  ssh root@IP 'bash setup-server.sh deploy "ssh-ed25519 AAAA… tu@laptop"'
# Crea el usuario <usuario> con tu llave SSH, desactiva root y contraseñas, firewall (22/80/443),
# fail2ban, actualizaciones de seguridad automáticas, swap de 2 GB y Docker.
set -euo pipefail
USER_NAME=${1:?uso: setup-server.sh <usuario> "<llave pública ssh>"}
PUBKEY=${2:?falta la llave pública ssh}

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -y upgrade
apt-get -y install ufw fail2ban unattended-upgrades gnupg rclone git ca-certificates curl

# Usuario de despliegue con la llave del dueño
id "$USER_NAME" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$USER_NAME"
usermod -aG sudo "$USER_NAME"
install -d -m 700 -o "$USER_NAME" -g "$USER_NAME" "/home/$USER_NAME/.ssh"
grep -qxF "$PUBKEY" "/home/$USER_NAME/.ssh/authorized_keys" 2>/dev/null ||
  echo "$PUBKEY" >> "/home/$USER_NAME/.ssh/authorized_keys"
chown "$USER_NAME:$USER_NAME" "/home/$USER_NAME/.ssh/authorized_keys"
chmod 600 "/home/$USER_NAME/.ssh/authorized_keys"
echo "$USER_NAME ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$USER_NAME"

# SSH solo con llave y sin root (la llave ya está puesta arriba, así no te quedas fuera)
cat > /etc/ssh/sshd_config.d/90-pruebatelope.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
EOF
sshd -t && systemctl reload ssh

# Firewall: SSH + web. Postgres, la API y Next.js nunca quedan expuestos.
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

systemctl enable --now fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades

# Swap: el build de Next.js y rembg pueden pasar los 8 GB en picos
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Docker (repositorio oficial)
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
usermod -aG docker "$USER_NAME"

echo "Listo. Entra con: ssh $USER_NAME@$(hostname -I | awk '{print $1}')"
