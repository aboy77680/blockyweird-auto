#!/usr/bin/env bash
# In-This-Town 3D — requirements check / installer. Safe to run repeatedly.
#   bash scripts/setup.sh            check only (prints a summary; exit code 1 if something required is missing)
#   bash scripts/setup.sh --install  try to install whatever is missing (Homebrew / apt / winget / pip / npx)
# Required: Node.js 18+ (22+ preferred), ffmpeg, Python 3 + numpy, Chrome or Chromium (headless WebGL rendering).
# Recommended: faster-whisper (word-exact voice-over sync; without it timing falls back to a less exact method).
set -u
MODE="${1:-check}"; HERE="$(cd "$(dirname "$0")" && pwd)"; MISSING=(); OPTIONAL=()
ok() { printf '  \033[32m✓\033[0m %s\n' "$1"; }; bad() { printf '  \033[31m✗\033[0m %s\n' "$1"; }; warn() { printf '  \033[33m!\033[0m %s\n' "$1"; }; info() { printf '      %s\n' "$1"; }
OS="$(uname -s 2>/dev/null || echo unknown)"; case "$OS" in Darwin) PLAT=mac;; Linux) PLAT=linux;; MINGW*|MSYS*|CYGWIN*) PLAT=windows;; *) PLAT=other;; esac
PY="$(command -v python3 || command -v python || true)"
pipi() { "$PY" -m pip install --quiet "$@" 2>/dev/null || "$PY" -m pip install --quiet --user "$@" 2>/dev/null || "$PY" -m pip install --quiet --break-system-packages "$@" 2>/dev/null; }
sysi() { # system package install: sysi <brew-name> <apt-name> <winget-id>
  case "$PLAT" in
    mac) command -v brew >/dev/null && brew install "$1" >/dev/null 2>&1 ;;
    linux) (sudo -n apt-get install -y "$2" >/dev/null 2>&1 || apt-get install -y "$2" >/dev/null 2>&1 || (command -v dnf >/dev/null && sudo -n dnf install -y "$2" >/dev/null 2>&1)) ;;
    windows) command -v winget >/dev/null && winget install -e --id "$3" --accept-source-agreements --accept-package-agreements >/dev/null 2>&1 ;;
  esac
}
echo "In-This-Town 3D — requirements ($PLAT)"

# --- Node.js
if command -v node >/dev/null; then V=$(node -e 'console.log(process.versions.node.split(".")[0])'); if [ "$V" -ge 18 ]; then ok "Node.js $(node -v)"; [ "$V" -lt 22 ] && info "Node < 22: if rendering complains about WebSocket, run: npm i ws  (in $HERE)"; else bad "Node.js $(node -v) is too old (need 18+)"; MISSING+=(node); fi
else bad "Node.js missing"; MISSING+=(node); fi
if [ "$MODE" = "--install" ] && [[ " ${MISSING[*]} " == *" node "* ]]; then sysi node nodejs OpenJS.NodeJS.LTS && command -v node >/dev/null && ok "Node.js installed" && MISSING=("${MISSING[@]/node}"); fi

# --- ffmpeg
if command -v ffmpeg >/dev/null; then ok "ffmpeg"; else bad "ffmpeg missing"; MISSING+=(ffmpeg); [ "$MODE" = "--install" ] && sysi ffmpeg ffmpeg Gyan.FFmpeg && command -v ffmpeg >/dev/null && ok "ffmpeg installed" && MISSING=("${MISSING[@]/ffmpeg}"); fi

# --- Python + numpy
if [ -z "$PY" ]; then bad "Python 3 missing"; MISSING+=(python); [ "$MODE" = "--install" ] && sysi python python3 Python.Python.3.12; PY="$(command -v python3 || command -v python || true)"; fi
if [ -n "$PY" ]; then
  if "$PY" -c 'import numpy' 2>/dev/null; then ok "Python $("$PY" -c 'import sys;print(sys.version.split()[0])') + numpy"
  else bad "numpy missing"; MISSING+=(numpy); [ "$MODE" = "--install" ] && pipi numpy && "$PY" -c 'import numpy' 2>/dev/null && ok "numpy installed" && MISSING=("${MISSING[@]/numpy}"); fi
  if "$PY" -c 'import faster_whisper' 2>/dev/null || "$PY" -c 'import whisper' 2>/dev/null; then ok "faster-whisper (exact voice-over sync)"
  else warn "faster-whisper not installed (recommended for word-exact caption/visual sync)"; OPTIONAL+=(faster-whisper)
    if [ "$MODE" = "--install" ]; then pipi faster-whisper && "$PY" -c 'import faster_whisper' 2>/dev/null && ok "faster-whisper installed" && OPTIONAL=("${OPTIONAL[@]/faster-whisper}"); fi; fi
  if [ "$MODE" = "--install" ] && "$PY" -c 'import faster_whisper' 2>/dev/null; then info "downloading the speech model once (~140 MB)…"; "$PY" -c "from faster_whisper import WhisperModel; WhisperModel('base.en', device='cpu', compute_type='int8')" >/dev/null 2>&1 && ok "speech model ready"; fi
fi

# --- Chrome / Chromium
find_chrome() { [ -n "${CHROME_PATH:-}" ] && [ -x "$CHROME_PATH" ] && { echo "$CHROME_PATH"; return; }
  for n in google-chrome google-chrome-stable chromium chromium-browser chrome chrome-headless-shell headless_shell; do command -v $n >/dev/null && { command -v $n; return; }; done
  for p in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/Applications/Chromium.app/Contents/MacOS/Chromium" "/c/Program Files/Google/Chrome/Application/chrome.exe" "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" "$LOCALAPPDATA/Google/Chrome/Application/chrome.exe"; do [ -x "$p" ] && { echo "$p"; return; }; done
  for b in "$HOME/.cache/puppeteer" "$HOME/.cache/ms-playwright" "$HOME/Library/Caches/ms-playwright"; do [ -d "$b" ] && find "$b" -maxdepth 6 -type f \( -name chrome -o -name chrome-headless-shell -o -name headless_shell -o -name Chromium \) 2>/dev/null | head -1 | grep . && return; done; }
CH="$(find_chrome)"
if [ -n "$CH" ]; then ok "browser: $CH"
else bad "Chrome/Chromium missing (needed to render the 3D frames)"; MISSING+=(chrome)
  if [ "$MODE" = "--install" ]; then info "installing a headless Chrome into ~/.cache/puppeteer …"; (npx -y @puppeteer/browsers install chrome-headless-shell@stable --path "$HOME/.cache/puppeteer" >/dev/null 2>&1) || true
    CH="$(find_chrome)"; [ -z "$CH" ] && [ -n "$PY" ] && pipi playwright && "$PY" -m playwright install chromium >/dev/null 2>&1; CH="$(find_chrome)"
    [ -n "$CH" ] && ok "browser installed: $CH" && MISSING=("${MISSING[@]/chrome}"); fi; fi

# --- bundled assets
[ -d "$HERE/../assets/sfx" ] && [ "$(ls "$HERE/../assets/sfx" | wc -l)" -ge 30 ] && ok "sound pack: $(ls "$HERE/../assets/sfx" | wc -l | tr -d ' ') effects" || { [ -n "$PY" ] && "$PY" "$HERE/studio.py" sfx-pack >/dev/null 2>&1 && ok "sound pack generated"; }

REQ=$(printf '%s ' "${MISSING[@]}" | xargs); OPT=$(printf '%s ' "${OPTIONAL[@]}" | xargs)
echo; if [ -z "$REQ" ]; then echo "READY${OPT:+ (optional missing: $OPT)}"; exit 0; fi
echo "MISSING: $REQ${OPT:+   (optional: $OPT)}"
echo "Manual install:"
case "$PLAT" in
  mac) echo "  brew install node ffmpeg python && python3 -m pip install numpy faster-whisper   (+ Google Chrome from google.com/chrome)";;
  linux) echo "  sudo apt install nodejs ffmpeg python3-pip chromium && python3 -m pip install numpy faster-whisper";;
  windows) echo "  winget install OpenJS.NodeJS.LTS Gyan.FFmpeg Python.Python.3.12 Google.Chrome  then: python -m pip install numpy faster-whisper";;
  *) echo "  install Node.js 18+, ffmpeg, Python 3 with numpy (+ faster-whisper), and Google Chrome";;
esac
exit 1
