// Port of app/client/encrypt.py
import fs from "node:fs";
import { randomInt } from "node:crypto";

import {
  aesCbcEncrypt,
  b64std,
  b64url,
  b64urlDecode,
  md5Hex,
  randomHex,
  ZERO_IV,
} from "../../lib/crypto.js";
import { env } from "../../lib/env.js";
import {
  encryptXdata,
  makeXSignature,
  makeXSignaturePayment,
  makeAxApiSignature,
  makeXSignatureBounty,
  makeXSignatureLoyalty,
  makeXSignatureBountyAllotment,
  decryptXdata as dec_xdata,
  encryptCircleMsisdn as encrypt_msisdn,
  decryptCircleMsisdn as decrypt_msisdn,
} from "../service/crypto_helper.js";

export const API_KEY = env.API_KEY;
export const AES_KEY_ASCII = env.AES_KEY_ASCII;
export const AX_FP_KEY = env.AX_FP_KEY;
export const ENCRYPTED_FIELD_KEY = env.ENCRYPTED_FIELD_KEY;

export function buildFingerprintPlain(dev) {
  // Python renders floats with a decimal point (`1.0`), JS renders `1`.
  // The server decrypts this exact byte string, so keep one decimal place.
  const fontScale = Number(dev.font_scale).toFixed(1);
  return (
    `${dev.manufacturer}|${dev.model}|${dev.lang}|${dev.resolution}|` +
    `${dev.tz_short}|${dev.ip}|${fontScale}|Android ${dev.android_release}|${dev.msisdn}`
  );
}

export function axFingerprint(dev, secretKey32hexAscii) {
  const key = Buffer.from(secretKey32hexAscii, "ascii");
  const pt = Buffer.from(buildFingerprintPlain(dev), "utf-8");
  const ct = aesCbcEncrypt(key, ZERO_IV, pt);
  return b64std(ct);
}

export function loadAxFp() {
  const fpPath = "ax.fp";
  if (fs.existsSync(fpPath)) {
    const content = fs.readFileSync(fpPath, "utf8").trim();
    if (content) return content;
  }

  const dev = {
    manufacturer: "samsung" + String(randomInt(1000, 10000)),
    model: "SM-N93" + String(randomInt(1000, 10000)),
    lang: "en",
    resolution: "720x1540",
    tz_short: "GMT07:00",
    ip: "192.169.69.69",
    font_scale: 1.0,
    android_release: "13",
    msisdn: "6281398370564",
  };

  const newFp = axFingerprint(dev, AX_FP_KEY);
  fs.writeFileSync(fpPath, newFp, "utf8");
  return newFp;
}

export function randomIvHex16() {
  return randomHex(8);
}

export function b64(data, urlsafe) {
  return urlsafe ? b64url(data) : b64std(data);
}

export function buildEncryptedField(ivHex16 = null, urlsafeB64 = false) {
  const key = Buffer.from(ENCRYPTED_FIELD_KEY, "ascii");
  const ivHex = ivHex16 || randomIvHex16();
  const iv = Buffer.from(ivHex, "ascii");

  // AES-CBC over the PKCS#7 padding of an empty buffer.
  const ct = aesCbcEncrypt(key, iv, Buffer.alloc(0));

  return b64(ct, urlsafeB64) + ivHex;
}

// Java-like timestamp: "YYYY-MM-DDTHH:MM:SS.mm+07:00" using local offset.
export function javaLikeTimestamp(now) {
  const ms2 = String(Math.floor(now.getMilliseconds() / 10)).padStart(2, "0");
  const offsetMin = -now.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  const tzColon = `${sign}${hh}:${mm}`;

  const p = (n, w = 2) => String(n).padStart(w, "0");
  return (
    `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}` +
    `T${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}.${ms2}${tzColon}`
  );
}

// Same as javaLikeTimestamp but pinned to GMT+7 wall clock with a 2-digit
// millisecond field, e.g. "2026-12-07T23:00:32.58+07:00".
// Mirrors Python's java_like_timestamp(datetime.now(timezone(timedelta(hours=7)))).
export function javaLikeTimestampGmt7(now = new Date()) {
  const d = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const ms2 = String(Math.floor(d.getUTCMilliseconds() / 10)).padStart(2, "0");
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}.${ms2}+07:00`
  );
}

// GMT+7 timestamp WITHOUT colon in offset: "YYYY-MM-DDTHH:MM:SS.mmm+0700".
export function tsGmt7WithoutColon(dt) {
  // Interpret the instant in GMT+7.
  const shifted = new Date(dt.getTime() + 7 * 60 * 60 * 1000);
  const millis = String(shifted.getUTCMilliseconds()).padStart(3, "0");
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return (
    `${shifted.getUTCFullYear()}-${p(shifted.getUTCMonth() + 1)}-${p(shifted.getUTCDate())}` +
    `T${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}:${p(shifted.getUTCSeconds())}.${millis}+0700`
  );
}

export function axApiSignature(apiKey, tsForSign, contact, code, contactType) {
  return makeAxApiSignature(tsForSign, contact, code, contactType);
}

export function encryptsignXdata(apiKey, method, path, idToken, payload) {
  const plainBody = JSON.stringify(payload);

  const xtime = Date.now();
  const xdata = encryptXdata(plainBody, xtime);

  const sigTimeSec = Math.floor(xtime / 1000);
  const xSig = makeXSignature(idToken, method, path, sigTimeSec);

  return { x_signature: xSig, encrypted_body: { xdata, xtime } };
}

export function decryptXdata(apiKey, encryptedPayload) {
  if (
    typeof encryptedPayload !== "object" ||
    encryptedPayload === null ||
    !("xdata" in encryptedPayload) ||
    !("xtime" in encryptedPayload)
  ) {
    throw new Error(
      "Invalid encrypted data format. Expected a dictionary with 'xdata' and 'xtime' keys.",
    );
  }

  const plaintext = dec_xdata(encryptedPayload.xdata, parseInt(encryptedPayload.xtime, 10));
  return JSON.parse(plaintext);
}

export function getXSignaturePayment(
  apiKey,
  accessToken,
  sigTimeSec,
  packageCode,
  tokenPayment,
  paymentMethod,
  paymentFor,
  path,
) {
  return makeXSignaturePayment(
    accessToken,
    sigTimeSec,
    packageCode,
    tokenPayment,
    paymentMethod,
    paymentFor,
    path,
  );
}

export function getXSignatureBounty(apiKey, accessToken, sigTimeSec, packageCode, tokenPayment) {
  return makeXSignatureBounty(accessToken, sigTimeSec, packageCode, tokenPayment);
}

export function getXSignatureBountyAllotment(
  apiKey,
  sigTimeSec,
  packageCode,
  tokenConfirmation,
  destinationMsisdn,
  path,
) {
  return makeXSignatureBountyAllotment(
    sigTimeSec,
    packageCode,
    tokenConfirmation,
    path,
    destinationMsisdn,
  );
}

export function axDeviceId() {
  const androidId = loadAxFp();
  return md5Hex(androidId);
}

export function getXSignatureLoyalty(apiKey, sigTimeSec, packageCode, tokenConfirmation, path) {
  return makeXSignatureLoyalty(sigTimeSec, packageCode, tokenConfirmation, path);
}

export function encryptCircleMsisdn(apiKey, msisdn) {
  return encrypt_msisdn(msisdn);
}

export function decryptCircleMsisdn(apiKey, encryptedMsisdnB64) {
  return decrypt_msisdn(encryptedMsisdnB64);
}

// Expose helpers used elsewhere.
export { b64urlDecode };
