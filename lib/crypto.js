// Low-level crypto + encoding helpers built on node:crypto.
// Replaces Python's hashlib / hmac / base64 / PyCryptodome usage.
import crypto from "node:crypto";

export function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function md5Hex(data) {
  return crypto.createHash("md5").update(data).digest("hex");
}

export function hmacHex(algo, key, msg) {
  return crypto.createHmac(algo, key).update(msg).digest("hex");
}

export function hmacDigest(algo, key, msg) {
  return crypto.createHmac(algo, key).update(msg).digest();
}

function aesAlgoFor(key) {
  if (key.length === 16) return "aes-128-cbc";
  if (key.length === 24) return "aes-192-cbc";
  if (key.length === 32) return "aes-256-cbc";
  throw new Error(`Unsupported AES key length: ${key.length}`);
}

export function pkcs7Pad(data, blockSize = 16) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const padLen = blockSize - (buf.length % blockSize);
  return Buffer.concat([buf, Buffer.alloc(padLen, padLen)]);
}

export function pkcs7Unpad(data, blockSize = 16) {
  if (data.length === 0) return data;
  const padLen = data[data.length - 1];
  if (padLen < 1 || padLen > blockSize) return data;
  return data.subarray(0, data.length - padLen);
}

// AES-CBC encrypt with PKCS#7 padding (auto-pads, matching Crypto.Util.Padding.pad).
export function aesCbcEncrypt(key, iv, plaintext) {
  const cipher = crypto.createCipheriv(aesAlgoFor(key), key, iv);
  cipher.setAutoPadding(false);
  const pt = pkcs7Pad(Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(plaintext), 16);
  return Buffer.concat([cipher.update(pt), cipher.final()]);
}

// AES-CBC decrypt with PKCS#7 unpadding.
export function aesCbcDecrypt(key, iv, ciphertext) {
  const decipher = crypto.createDecipheriv(aesAlgoFor(key), key, iv);
  decipher.setAutoPadding(false);
  const out = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return pkcs7Unpad(out, 16);
}

// Standard base64 (with padding).
export function b64std(data) {
  return Buffer.from(data).toString("base64");
}

// URL-safe base64 WITH padding (matches Python urlsafe_b64encode).
export function b64url(data) {
  return Buffer.from(data)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

// Decode url-safe base64, tolerating missing padding (matches urlsafe_b64decode usage).
export function b64urlDecode(str) {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = (4 - (s.length % 4)) % 4;
  if (pad) s += "=".repeat(pad);
  return Buffer.from(s, "base64");
}

// Decode standard base64 tolerating missing padding.
export function b64stdDecode(str) {
  let s = String(str);
  const pad = (4 - (s.length % 4)) % 4;
  if (pad) s += "=".repeat(pad);
  return Buffer.from(s, "base64");
}

export function randomHex(nBytes) {
  return crypto.randomBytes(nBytes).toString("hex");
}

export function randomUuid() {
  return crypto.randomUUID();
}

export const ZERO_IV = Buffer.alloc(16, 0);
