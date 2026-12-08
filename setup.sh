#!/usr/bin/env bash
# Setup untuk port Node.js (ESM) dari me-cli-sunset.
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js tidak ditemukan. Silakan install Node.js >= 18 terlebih dahulu." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "${NODE_MAJOR}" -lt 18 ]; then
  echo "Node.js >= 18 diperlukan (terdeteksi $(node -v))." >&2
  exit 1
fi

echo "Node $(node -v) terdeteksi."

echo "Menginstall dependencies..."
npm install

if [ ! -f .env ]; then
  echo "Membuat .env dari .env.example (isi nilainya sebelum menjalankan aplikasi)."
  cp .env.example .env
else
  echo ".env sudah ada, dilewati."
fi

mkdir -p hot_data

if [ ! -f hot_data/family_codes.json ]; then
  echo "[]" > hot_data/family_codes.json
fi

echo
echo "Setup selesai."
echo "Langkah berikutnya:"
echo "  1. Isi nilai variabel di .env"
echo "  2. Jalankan: npm start"
