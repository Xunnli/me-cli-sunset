// Port of app/service/crypto_helper.py
import {
  sha256Hex,
  hmacHex,
  hmacDigest,
  aesCbcEncrypt,
  aesCbcDecrypt,
  b64std,
  b64url,
  b64urlDecode,
  b64stdDecode,
  randomHex,
} from "../../lib/crypto.js";
import { env } from "../../lib/env.js";

function key(name, encoding = "utf8") {
  const value = env[name] ?? process.env[name];
  if (!value) throw new Error(`${name} environment variable not set`);
  return Buffer.from(value, encoding);
}

// sha256-hex(xtime), first 16 chars, used as an ASCII IV.
export function deriveIv(xtimeMs) {
  const sha = sha256Hex(String(xtimeMs));
  return Buffer.from(sha.slice(0, 16), "utf8");
}

export function encryptXdata(plaintext, xtimeMs) {
  const iv = deriveIv(xtimeMs);
  const keyBytes = key("XDATA_KEY");
  const ct = aesCbcEncrypt(keyBytes, iv, Buffer.from(plaintext, "utf8"));
  return b64url(ct);
}

export function decryptXdata(xdata, xtimeMs) {
  const iv = deriveIv(xtimeMs);
  const keyBytes = key("XDATA_KEY");
  const ct = b64urlDecode(xdata);
  return aesCbcDecrypt(keyBytes, iv, ct).toString("utf8");
}

export function makeXSignature(idToken, method, path, sigTimeSec) {
  const keyStr = `${env.X_API_BASE_SECRET};${idToken};${method};${path};${sigTimeSec}`;
  const msg = `${idToken};${sigTimeSec};`;
  return hmacHex("sha512", Buffer.from(keyStr, "utf8"), Buffer.from(msg, "utf8"));
}

export function makeXSignaturePayment(
  accessToken,
  sigTimeSec,
  packageCode,
  tokenPayment,
  paymentMethod,
  paymentFor,
  path,
) {
  const keyStr = `${env.X_API_BASE_SECRET};${sigTimeSec}#ae-hei_9Tee6he+Ik3Gais5=;POST;${path};${sigTimeSec}`;
  const msg = `${accessToken};${tokenPayment};${sigTimeSec};${paymentFor};${paymentMethod};${packageCode};`;
  return hmacHex("sha512", Buffer.from(keyStr, "utf8"), Buffer.from(msg, "utf8"));
}

export function makeAxApiSignature(tsForSign, contact, code, contactType) {
  const keyBytes = key("AX_API_SIG_KEY", "ascii");
  const preimage = `${tsForSign}password${contactType}${contact}${code}openid`;
  const digest = hmacDigest("sha256", keyBytes, Buffer.from(preimage, "utf8"));
  return b64std(digest);
}

export function makeXSignatureBounty(accessToken, sigTimeSec, packageCode, tokenPayment) {
  const path = "api/v8/personalization/bounties-exchange";
  const keyStr = `${env.X_API_BASE_SECRET};${accessToken};${sigTimeSec}#ae-hei_9Tee6he+Ik3Gais5=;POST;${path};${sigTimeSec}`;
  const msg = `${accessToken};${tokenPayment};${sigTimeSec};${packageCode};`;
  return hmacHex("sha512", Buffer.from(keyStr, "utf8"), Buffer.from(msg, "utf8"));
}

export function makeXSignatureLoyalty(sigTimeSec, packageCode, tokenConfirmation, path) {
  const keyStr = `${env.X_API_BASE_SECRET};${sigTimeSec}#ae-hei_9Tee6he+Ik3Gais5=;POST;${path};${sigTimeSec}`;
  const msg = `${tokenConfirmation};${sigTimeSec};${packageCode};`;
  return hmacHex("sha512", Buffer.from(keyStr, "utf8"), Buffer.from(msg, "utf8"));
}

export function decryptCircleMsisdn(encryptedMsisdnB64) {
  const ivAscii = encryptedMsisdnB64.slice(-16);
  let b64Part = encryptedMsisdnB64.slice(0, -16);
  const keyBytes = key("ENCRYPTED_FIELD_KEY", "ascii");
  const iv = Buffer.from(ivAscii, "ascii");

  try {
    const ct = b64urlDecode(b64Part);
    const pt = aesCbcDecrypt(keyBytes, iv, ct);
    return pt.toString("utf-8");
  } catch {
    return "";
  }
}

export function encryptCircleMsisdn(msisdn) {
  const keyBytes = key("ENCRYPTED_FIELD_KEY", "ascii");
  const ivAscii = randomHex(8); // 16 hex chars
  const iv = Buffer.from(ivAscii, "ascii");

  const ct = aesCbcEncrypt(keyBytes, iv, Buffer.from(msisdn, "utf-8"));
  const ctB64 = b64url(ct);
  return ctB64 + ivAscii;
}

export function makeXSignatureBountyAllotment(
  sigTimeSec,
  packageCode,
  tokenConfirmation,
  path,
  destinationMsisdn,
) {
  const keyStr = `${env.X_API_BASE_SECRET};${sigTimeSec}#ae-hei_9Tee6he+Ik3Gais5=;${destinationMsisdn};POST;${path};${sigTimeSec}`;
  const msg = `${tokenConfirmation};${sigTimeSec};${destinationMsisdn};${packageCode};`;
  return hmacHex("sha512", Buffer.from(keyStr, "utf8"), Buffer.from(msg, "utf8"));
}

export function makeXSignatureBasic(method, path, sigTimeSec) {
  const keyStr = `${env.X_API_BASE_SECRET};${method};${path};${sigTimeSec}`;
  const msg = `${sigTimeSec};en;`;
  return hmacHex("sha512", Buffer.from(keyStr, "utf8"), Buffer.from(msg, "utf8"));
}

// Re-export for callers that need base64 helpers.
export { b64std, b64url, b64urlDecode, b64stdDecode };