#!/usr/bin/env bash
# Run as the SSH user from an extracted git archive on the game VPS.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/node24/bin:$PATH"
npm ci --include=dev
npm test
npm run build
npm prune --omit=dev

sudo caddy validate --config "$PWD/deploy/Caddyfile" --adapter caddyfile
sudo install -d /opt/mafia/releases
release="/opt/mafia/releases/$(date -u +%Y%m%dT%H%M%SZ)"
sudo mkdir "$release"
sudo cp -R dist server package.json package-lock.json node_modules "$release/"
sudo chmod -R a+rX "$release"
sudo install -m 644 deploy/mafia.service /etc/systemd/system/mafia.service
sudo install -m 644 deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl daemon-reload
sudo systemctl enable mafia caddy
sudo ln -s "$release" "$release.link"
sudo mv -Tf "$release.link" /opt/mafia/current
sudo systemctl restart mafia
sudo systemctl reload-or-restart caddy
curl --fail --silent --show-error --retry 5 --retry-connrefused http://127.0.0.1:3000/health
echo " - deployed $release"
