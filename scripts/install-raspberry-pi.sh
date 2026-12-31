#!/usr/bin/env bash
# Install the portable release as a system service on Raspberry Pi OS / Debian.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
umask 022

fail() { echo "Fehler: $*" >&2; exit 1; }
if [[ ${1:-} == --help || ${1:-} == -h ]]; then
  echo 'sudo bash install-raspberry-pi.sh [CrazyWords2Go.zip]'
  echo 'Ohne lokale ZIP lädt die Erstinstallation das aktuelle GitHub-Release.'
  exit 0
fi
(( $# <= 1 )) || fail 'Erwartet wird höchstens eine lokale ZIP-Datei.'
(( EUID == 0 )) || fail 'Bitte mit sudo bash install-raspberry-pi.sh starten.'
[[ -d /run/systemd/system ]] || fail 'Dieses System muss mit systemd gestartet sein.'
[[ $# == 0 || -f $1 ]] || fail "ZIP-Datei fehlt: ${1:-}"
if (( $# )); then zip=$(realpath -- "$1"); fi

name=crazywords2go
home=/var/lib/$name
game=$home/CrazyWords2Go
config=/etc/default/$name
unit=/etc/systemd/system/$name.service
repo=dermuedejones/crazywords2go
if [[ -e $unit ]] && ! grep -Fxq "WorkingDirectory=$game" "$unit"; then
  fail "Unter $unit existiert schon ein anderer Dienst."
fi
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"

missing=()
for cmd in curl unzip tar xz runuser useradd; do
  command -v "$cmd" >/dev/null || missing+=("$cmd")
done
if (( ${#missing[@]} )) || [[ ! -s /etc/ssl/certs/ca-certificates.crt ]]; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-remove --no-install-recommends \
    ca-certificates curl unzip tar xz-utils util-linux passwd
fi

download() {
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 3 --connect-timeout 15 --max-time 300 -o "$2" "$1"
}

# Login-shell version managers are unavailable at boot. Prefer a system Node.
install_node() {
  local arch major=24 base archive sha
  case "$(dpkg --print-architecture)" in
    arm64) arch=arm64 ;;
    armhf)
      [[ $(uname -m) != armv6* ]] || fail 'Für den Node.js-Download ist mindestens ARMv7 nötig.'
      arch=armv7l
      major=22 ;;
    amd64) arch=x64 ;;
    *) fail 'Bitte zuerst Node.js ab Version 22 systemweit installieren.' ;;
  esac
  echo "Lade Node.js $major für $arch …"
  base=https://nodejs.org/dist
  download "$base/latest-v$major.x/SHASUMS256.txt" SHASUMS256.txt
  read -r sha archive < <(awk -v suffix="-linux-$arch.tar.xz" 'index($2, suffix) {print $1, $2; exit}' SHASUMS256.txt) ||
    fail 'Kein Download für diese Architektur vorhanden.'
  [[ $sha =~ ^[0-9a-f]{64}$ && $archive =~ ^node-(v$major\.[0-9]+\.[0-9]+)-linux-$arch\.tar\.xz$ ]] ||
    fail 'Kein passendes Node.js-Paket gefunden.'
  download "$base/${BASH_REMATCH[1]}/$archive" node.tar.xz
  echo "$sha  node.tar.xz" | sha256sum --check -
  tar -xJOf node.tar.xz "${archive%.tar.xz}/bin/node" > node
  install -Dm755 ./node "$node.new"
  node_supported "$node.new" || fail 'Node.js kann auf diesem System nicht ausgeführt werden.'
  mv -f "$node.new" "$node"
}

node_supported() {
  [[ -x $1 ]] && "$1" -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)'
}
node=$(command -v node || true)
if ! node_supported "$node"; then
  node=/opt/$name/bin/node
  node_supported "$node" || install_node
fi
"$node" --version

if ! id "$name" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir "$home" --no-create-home --shell /usr/sbin/nologin "$name"
fi
[[ $(id -u "$name") != 0 && $(getent passwd "$name" | cut -d: -f6,7) == "$home:/usr/sbin/nologin" ]] ||
  fail "Das vorhandene Konto $name gehört nicht zum Spieldienst."
install -d -m 750 -o "$name" -g "$name" "$home"

if [[ ! -e $game ]]; then
  if (( $# )); then
    cp -- "$zip" CrazyWords2Go.zip
  else
    echo 'Lade das aktuelle Spiel von GitHub …'
    download "https://api.github.com/repos/$repo/releases/latest" release.json
    read -r tag sha < <("$node" -e '
      const { tag_name, assets } = require("./release.json");
      const zip = assets.find(a => a.name === "CrazyWords2Go.zip");
      console.log(tag_name, zip?.digest);
    ')
    [[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ && $sha =~ ^sha256:[0-9a-f]{64}$ ]] ||
      fail 'Keine stabile Version mit ZIP-Prüfsumme gefunden.'
    download "https://github.com/$repo/releases/download/$tag/CrazyWords2Go.zip" CrazyWords2Go.zip
    echo "${sha#sha256:}  CrazyWords2Go.zip" | sha256sum --check -
  fi

  # Never unpack or run the game as root. Stage on the same filesystem for rename.
  chmod 711 "$tmp"
  chmod 644 CrazyWords2Go.zip
  runuser -u "$name" -- bash -eu -s -- "$home" "$tmp/CrazyWords2Go.zip" "$node" <<'STAGE'
cd "$1"
stage=$(mktemp -d .install.XXXXXX)
trap 'rm -rf -- "$stage"' EXIT
unzip -q "$2" -d "$stage"
dir=$stage/CrazyWords2Go
test -f "$dir/portable.json"
test -f "$dir/app/public/index.html"
"$3" "$dir/server.js" --version
mv -T "$dir" CrazyWords2Go
STAGE
elif [[ ! -f $game/portable.json || ! -f $game/server.js ]]; then
  fail "Unbekannte Installation in $game. Bitte Ordner prüfen."
fi

if [[ ! -e $config ]]; then
  cat > "$config" <<'EOF'
PORT=3000
OPTIONS="--auto-update"
EOF
fi
cat > "$unit" <<EOF
[Unit]
Description=Crazy Words 2 Go
Wants=network-online.target
After=network-online.target

[Service]
Type=exec
User=$name
Group=$name
WorkingDirectory=$game
EnvironmentFile=$config
ExecStart=$node $game/server.js \$OPTIONS
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
PrivateTmp=yes
ProtectHome=yes
ProtectSystem=strict
ReadWritePaths=$home

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now "$name.service"
echo "Einstellungen: $config"
echo "Start und Netzwerkadressen anzeigen: sudo journalctl -u $name -n 20 --no-pager"

# Never source the administrator's environment file as shell code.
port=$(sed -nE 's/^PORT=([0-9]{1,5})$/\1/p' "$config" | tail -1)
if [[ -n $port ]]; then
  echo 'Warte auf den Spielserver …'
  for ((i=0; i<90; i++)); do
    systemctl is-active --quiet "$name.service" || fail 'Dienst nicht aktiv. Bitte das Journal prüfen.'
    if curl --noproxy '*' --max-time 2 -fs "http://127.0.0.1:$port/" | grep -F '<title>Crazy Words 2 Go</title>' >/dev/null; then
      echo "Spielserver bereit auf Port $port."
      if ! grep -q -- '--local' "$config"; then
        for ip in $(hostname -I); do
          if [[ $ip == *.* ]]; then echo "Im Netzwerk: http://$ip:$port"; fi
        done
      fi
      exit 0
    fi
    sleep 1
  done
  fail "Keine Antwort auf Port $port. Bitte das Journal prüfen."
fi
