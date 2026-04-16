#!/bin/bash
echo "=== Installing yt-dlp ==="
curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
chmod a+rx /usr/local/bin/yt-dlp
yt-dlp --version && echo "yt-dlp installed OK"

echo "=== Checking ffmpeg ==="
if ! command -v ffmpeg &> /dev/null; then
  echo "ffmpeg not found — install it with your package manager:"
  echo "  Ubuntu/Debian: apt-get install -y ffmpeg"
  echo "  Alpine:        apk add ffmpeg"
  echo "  macOS:         brew install ffmpeg"
else
  ffmpeg -version | head -1 && echo "ffmpeg OK"
fi

echo "=== Installing Node deps ==="
npm install
echo "=== Done! Run: npm start ==="
