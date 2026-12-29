#!/bin/bash
# The upstream apk installer unpacks these architecture-independent ipks.
set -euo pipefail
assets=$(mktemp -d)
trap 'rm -rf "$assets"' EXIT
base=https://github.com/huladabang/luci-theme-maofan/releases/download/v1.3.5
cat > "$assets/checksums" <<'EOF'
ed1ad183df372e9a08e137e8bdc39a09380c7b165fe12144aa7b3bc90f14a8d7  luci-app-maofan_1.3.5-r1_all.ipk
73dfbc7c5249a85e34452df149c5d6ab5301b89281dbb1366e8eaa966a409441  luci-theme-maofan_1.3.5-r1_all.ipk
c087a9e6fca45415a27469bf7c47da07409337c197b426c0ff5e5ddbefdeee5d  maofan-data_1.3.5-r1_all.ipk
579c03912047c70a38f00509ea26bde78498da6013bc1e39d7375cec669fb3ae  maofan-stun-linux-amd64
EOF
(
  cd "$assets"
  while read -r checksum asset; do
    curl -fsSL --retry 3 "$base/$asset" -o "$asset"
  done < checksums
  sha256sum -c checksums
)
mkdir -p files/etc/maofan
for ipk in "$assets"/*.ipk; do
  tar -xzf "$ipk" -C "$assets"
  tar -xzf "$assets/data.tar.gz" -C files
  tar -tzf "$assets/data.tar.gz" | sed -n 's|^\./|/|p' | grep -v '/$' >> "$assets/paths"
done
sort -u "$assets/paths" > files/etc/maofan/installed-files.list
install -m 0755 "$assets/maofan-stun-linux-amd64" files/usr/libexec/maofan-stun
cat > files/etc/uci-defaults/99-theme.sh <<'EOF'
#!/bin/sh
uci set luci.main.mediaurlbase='/luci-static/maofan'
uci commit luci
/etc/init.d/maofan-collector enable
EOF
chmod +x files/etc/uci-defaults/99-theme.sh
