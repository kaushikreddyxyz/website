#!/bin/sh
set -eu

# Workers Builds uses a minimal Ubuntu image. Download Chromium's missing
# libraries into the temporary build directory without a system install.
if [ "${WORKERS_CI:-}" = 1 ]; then
  . /etc/os-release
  tmp=$(mktemp -d)
  mkdir -p "$tmp/lists/partial" "$tmp/archives/partial" "$tmp/libs"
  for suite in "$VERSION_CODENAME" "$VERSION_CODENAME-updates" "$VERSION_CODENAME-security"; do
    echo "deb https://archive.ubuntu.com/ubuntu $suite main"
  done > "$tmp/ubuntu.list"

  build_apt() {
    apt-get -q -o Dir::State::lists="$tmp/lists" -o Dir::Cache="$tmp" \
      -o Dir::Etc::sourcelist="$tmp/ubuntu.list" -o Dir::Etc::sourceparts=- \
      -o Acquire::Languages=none -o Acquire::Retries=2 "$@"
  }
  build_apt update
  build_apt -o Debug::NoLocking=1 install --download-only --no-install-recommends --no-upgrade -y \
    fonts-liberation fonts-dejavu-core \
    libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 \
    libcairo2 libcups2t64 libdbus-1-3 libdrm2 libgbm1 libglib2.0-0t64 \
    libnspr4 libnss3 libpango-1.0-0 libx11-6 libxcb1 libxcomposite1 \
    libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2
  for deb in "$tmp"/archives/*.deb; do
    [ -f "$deb" ] && dpkg-deb -x "$deb" "$tmp/libs"
  done
  # Make the CSS local() fallbacks and extra glyphs available to Chromium.
  export FONTCONFIG_FILE="$tmp/fonts.conf"
  cat > "$FONTCONFIG_FILE" <<EOF
<fontconfig>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <dir>/usr/share/fonts</dir>
  <dir>$tmp/libs/usr/share/fonts</dir>
  <cachedir>$tmp/font-cache</cachedir>
</fontconfig>
EOF
  export LD_LIBRARY_PATH="$tmp/libs/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi

exec npm run build
