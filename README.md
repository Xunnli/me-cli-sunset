# me-cli-sunset (Node.js ESM port)

Port Node.js (ES Modules) dari CLI **MyXL/XL** (Indonesia) versi Python.

> ⚠️ **Unofficial** — bukan aplikasi resmi XL Axiata. Gunakan dengan risiko sendiri.

## Persyaratan

- Node.js **>= 18** (disarankan >= 20, karena memakai global `fetch`)
- npm

## Instalasi

```bash
npm install
```

## Konfigurasi

Salin `.env.example` menjadi `.env` lalu isi nilainya:

```bash
cp .env.example .env
```

| Variabel | Keterangan |
|---|---|
| `XDATA_KEY` | Kunci dekripsi body `xdata` |
| `AX_API_SIG_KEY` | Kunci tanda tangan `x-signature` |
| `X_API_BASE_SECRET` | Secret dasar `x-api-key` |
| `ENCRYPTED_FIELD_KEY` | Kunci AES untuk field terenkripsi |
| `API_KEY` | Nilai `x-api-key` |
| `AES_KEY_ASCII` | Kunci AES (ASCII) |
| `AX_FP_KEY` | Kunci fingerprint |
| `BASE_CIAM_URL` | Base URL CIAM |
| `BASE_API_URL` | Base URL API |
| `BASIC_AUTH` | Basic auth CIAM |
| `UA` | User-Agent |
| `AX_FP` | Nilai fingerprint default |

## Menjalankan

```bash
npm start
# atau
node main.js
```

## Struktur

```
main.js                      # Entry point (menu utama)
lib/
  env.js                     # Pemuat env + requireEnv
  input.js                   # ask()/tryReadLine()/onLine() berbasis readline
  crypto.js                  # AES-CBC, HMAC, SHA, base64 helpers (node:crypto)
  http.js                    # Wrapper fetch → mirip requests.Response
app/
  type_dict.js               # PaymentItem / PackageToBuy
  util.js                    # API key helpers
  client/                    # Klien HTTP per-domain (engsel, ciam, circle, ...)
    purchase/                # balance, ewallet, qris, redeem, common
    store/                   # redeemables, search, segments
  service/                   # auth, bookmark, family_codes, decoy, git, sentry, crypto_helper
  menus/                     # Layar CLI (account, package, purchase, hot, circle, ...)
    store/                   # segments, search, redemables
hot_data/                    # hot.json, hot2.json, family_codes.json
decoy_data/                  # Data decoy
```

## Catatan porting

- `input()` Python → `await ask(prompt)` (semua pemanggil menjadi `async`/`await`).
- `time.sleep()` → `await new Promise(r => setTimeout(r, ms))`.
- `Crypto.Cipher.AES` / `Crypto.Util.Padding` → helper di `lib/crypto.js` (`node:crypto`).
- `requests` → `lib/http.js` (pembungkus `fetch`).
- `qr.print_ascii(invert=True)` → `QRCode.toString(data, { type: "terminal", small: true })`.
- Singleton via modul (`AuthInstance`, `BookmarkInstance`, `DecoyInstance`, `FamilyCodesInstance`).
- Berkas state (`refresh-tokens.json`, `active.number`, `bookmark.json`) dibuat relatif terhadap **current working directory**, jadi jalankan dari akar repositori ini.

## Berkas yang dihasilkan saat runtime

- `refresh-tokens.json` — daftar refresh token
- `active.number` — nomor pengguna aktif
- `bookmark.json` — bookmark paket
- `hot_data/family_codes.json` — family code tersimpan
