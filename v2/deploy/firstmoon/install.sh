#!/bin/sh
set -eu

export DEBIAN_FRONTEND=noninteractive
export PATH=/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
node_version=v24.19.0
node_archive="node-${node_version}-linux-x64.tar.xz"
node_base="https://nodejs.org/dist/${node_version}"

apt-get update
apt-get install -y --no-install-recommends build-essential ca-certificates curl nftables unzip xz-utils
curl --fail --silent --show-error --location --output "/tmp/${node_archive}" "${node_base}/${node_archive}"
curl --fail --silent --show-error --location --output /tmp/SHASUMS256.txt "${node_base}/SHASUMS256.txt"
(cd /tmp && grep "  ${node_archive}$" SHASUMS256.txt | sha256sum --check --strict)
tar -xJf "/tmp/${node_archive}" -C /usr/local --strip-components=1 --no-same-owner

install -d -m 0755 /opt/chess-ultimate
unzip -oq /tmp/chess-ultimate-server.zip -d /opt/chess-ultimate || test -f /opt/chess-ultimate/server.cjs
(cd /opt/chess-ultimate && npm ci --omit=dev --no-audit --no-fund)
apt-get purge -y build-essential g++ make
apt-get autoremove -y

id chess-ultimate >/dev/null 2>&1 || useradd --system --home-dir /var/lib/chess-ultimate --shell /usr/sbin/nologin chess-ultimate
install -d -o chess-ultimate -g chess-ultimate -m 0750 /var/lib/chess-ultimate
chown -R root:root /opt/chess-ultimate
chmod 0640 /etc/chess-ultimate.env

systemctl disable --now postfix.service >/dev/null 2>&1 || true
systemctl mask postfix.service >/dev/null 2>&1 || true
systemctl daemon-reload
systemctl enable nftables.service chess-ultimate.service
nft --check --file /etc/nftables.conf
systemctl restart nftables.service
systemctl start chess-ultimate.service

rm -f "/tmp/${node_archive}" /tmp/SHASUMS256.txt /tmp/chess-ultimate-server.zip
