// Port of app/client/ciam.py
import { requireEnv } from "../../lib/env.js";
import { get, post } from "../../lib/http.js";
import { randomUuid, b64std } from "../../lib/crypto.js";
import {
  javaLikeTimestamp,
  javaLikeTimestampGmt7,
  tsGmt7WithoutColon,
  axApiSignature,
  loadAxFp,
  axDeviceId,
} from "./encrypt.js";

export const BASE_CIAM_URL = requireEnv("BASE_CIAM_URL");
export const BASIC_AUTH = process.env.BASIC_AUTH;
export const AX_DEVICE_ID = axDeviceId();
export const AX_FP = loadAxFp();
export const UA = process.env.UA;

// Returns the current instant in GMT+7 as a Date whose getUTC* fields equal
// the wall-clock time in Asia/Jakarta.
function nowGmt7() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000);
}

// ax_request_at like "2023-10-20T12:34:56.789+0700" (GMT+7 wall clock).
function axRequestAtGmt7() {
  const d = nowGmt7();
  const millis = String(d.getUTCMilliseconds()).padStart(3, "0");
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}.${millis}+0700`
  );
}

export function validateContact(contact) {
  if (!contact.startsWith("628") || contact.length > 14) {
    console.log("Invalid number");
    return false;
  }
  return true;
}

export async function getOtp(contact) {
  if (!validateContact(contact)) return null;

  const url = BASE_CIAM_URL + "/realms/xl-ciam/auth/otp";
  const querystring = {
    contact,
    contactType: "SMS",
    alternateContact: "false",
  };

  const axRequestAt = javaLikeTimestampGmt7(new Date());
  const axRequestId = randomUuid();

  const headers = {
    "Accept-Encoding": "gzip, deflate, br",
    Authorization: `Basic ${BASIC_AUTH}`,
    "Ax-Device-Id": AX_DEVICE_ID,
    "Ax-Fingerprint": AX_FP,
    "Ax-Request-At": axRequestAt,
    "Ax-Request-Device": "samsung",
    "Ax-Request-Device-Model": "SM-N935F",
    "Ax-Request-Id": axRequestId,
    "Ax-Substype": "PREPAID",
    "Content-Type": "application/json",
    Host: BASE_CIAM_URL.replace("https://", ""),
    "User-Agent": UA,
  };

  console.log("Requesting OTP...");
  try {
    const response = await get(url, { headers, params: querystring, timeout: 30 });
    console.log("response body", response.text);
    const jsonBody = JSON.parse(response.text);

    if (!("subscriber_id" in jsonBody)) {
      console.log(jsonBody.error ?? "No error message in response");
      throw new Error("Subscriber ID not found in response");
    }

    return jsonBody.subscriber_id;
  } catch (e) {
    console.log(`Error requesting OTP: ${e.message ?? e}`);
    return null;
  }
}

export async function extendSession(subscriberId) {
  const b64SubscriberId = b64std(Buffer.from(subscriberId));
  const url = `${BASE_CIAM_URL}/realms/xl-ciam/auth/extend-session`;

  const querystring = { contact: b64SubscriberId, contactType: "DEVICEID" };

  const axRequestAt = javaLikeTimestampGmt7(new Date());
  const axRequestId = randomUuid();

  const headers = {
    "Accept-Encoding": "gzip, deflate, br",
    Authorization: `Basic ${BASIC_AUTH}`,
    "Ax-Device-Id": AX_DEVICE_ID,
    "Ax-Fingerprint": AX_FP,
    "Ax-Request-At": axRequestAt,
    "Ax-Request-Device": "samsung",
    "Ax-Request-Device-Model": "SM-N935F",
    "Ax-Request-Id": axRequestId,
    "Ax-Substype": "PREPAID",
    "Content-Type": "application/json",
    Host: BASE_CIAM_URL.replace("https://", ""),
    "User-Agent": UA,
  };

  console.log("Extending session...");
  try {
    const response = await get(url, { headers, params: querystring, timeout: 30 });
    if (response.status !== 200) {
      console.log(`Failed to extend session: ${response.status} - ${response.text}`);
      return null;
    }

    const data = response.json();
    const exchangeCode = data.data?.exchange_code;
    return exchangeCode;
  } catch (e) {
    console.log(`Error extending session: ${e.message ?? e}`);
    return null;
  }
}

export async function submitOtp(apiKey, contactType, contact, code) {
  let finalContact = "";
  let finalCode = "";

  if (contactType === "SMS") {
    if (!validateContact(contact)) {
      console.log("Invalid number");
      return null;
    }
    finalContact = contact;

    if (!code || code.length !== 6) {
      console.log("Invalid OTP code format");
      return null;
    }
    finalCode = code;
  } else if (contactType === "DEVICEID") {
    finalContact = b64std(Buffer.from(contact));
    finalCode = code;
  } else {
    console.log("Unsupported contact type");
    return null;
  }

  const url = BASE_CIAM_URL + "/realms/xl-ciam/protocol/openid-connect/token";

  const now = new Date();
  // Both timestamps MUST be derived from the same instant: the server rebuilds
  // the signature time from Ax-Request-At, so any drift breaks ax-api-signature.
  const tsForSign = tsGmt7WithoutColon(now);
  const tsHeader = tsGmt7WithoutColon(new Date(now.getTime() - 5 * 60 * 1000));
  const signature = axApiSignature(apiKey, tsForSign, finalContact, code, contactType);

  const payload = `contactType=${contactType}&code=${finalCode}&grant_type=password&contact=${finalContact}&scope=openid`;

  const headers = {
    "Accept-Encoding": "gzip, deflate, br",
    Authorization: `Basic ${BASIC_AUTH}`,
    "Ax-Api-Signature": signature,
    "Ax-Device-Id": AX_DEVICE_ID,
    "Ax-Fingerprint": AX_FP,
    "Ax-Request-At": tsHeader,
    "Ax-Request-Device": "samsung",
    "Ax-Request-Device-Model": "SM-N935F",
    "Ax-Request-Id": randomUuid(),
    "Ax-Substype": "PREPAID",
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": UA,
  };

  console.log("Submitting OTP...");
  try {
    const response = await post(url, { headers, body: payload, timeout: 30 });
    const jsonBody = JSON.parse(response.text);

    if ("error" in jsonBody) {
      console.log(`[Error submit_otp]: ${JSON.stringify(jsonBody)}`);
      return null;
    }

    console.log("Login successful.");
    return jsonBody;
  } catch (e) {
    console.log(`[Error submit_otp]: ${e.message ?? e}`);
    return null;
  }
}

export async function getNewToken(apiKey, refreshToken, subscriberId) {
  const url = BASE_CIAM_URL + "/realms/xl-ciam/protocol/openid-connect/token";

  const axRequestAt = axRequestAtGmt7();
  const axRequestId = randomUuid();

  const headers = {
    Host: BASE_CIAM_URL.replace("https://", ""),
    "ax-request-at": axRequestAt,
    "ax-device-id": AX_DEVICE_ID,
    "ax-request-id": axRequestId,
    "ax-request-device": "samsung",
    "ax-request-device-model": "SM-N935F",
    "ax-fingerprint": AX_FP,
    authorization: `Basic ${BASIC_AUTH}`,
    "user-agent": UA,
    "ax-substype": "PREPAID",
    "content-type": "application/x-www-form-urlencoded",
  };

  const data = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  }).toString();

  console.log("Refreshing token...");
  const resp = await post(url, { headers, body: data, timeout: 30 });
  if (resp.status === 400) {
    if (resp.json().error_description !== "Session not active") {
      console.log(`Failed to refresh token: ${resp.status} - ${resp.text}`);
      return null;
    }

    if (subscriberId === "") {
      throw new Error("Subscriber ID is missing");
    }

    const exchangeCode = await extendSession(subscriberId);
    if (exchangeCode === null) {
      throw new Error("Failed to get exchange code");
    }

    const extendResult = await submitOtp(apiKey, "DEVICEID", subscriberId, exchangeCode);

    if (extendResult === null) {
      if (resp.text.includes("Invalid refresh token")) {
        throw new Error("Refresh token is invalid or expired. Please login again.");
      }
      throw new Error("Failed to submit OTP after extending session");
    }

    return extendResult;
  }

  resp.raiseForStatus();

  const body = resp.json();

  if (!("id_token" in body)) {
    throw new Error("ID token not found in response");
  }
  if ("error" in body) {
    throw new Error(`Error in response: ${body.error} - ${body.error_description ?? ""}`);
  }

  return body;
}

export async function getAuthCode(tokens, pin, msisdn) {
  const url = BASE_CIAM_URL + "/ciam/auth/authorization-token/generate";

  let hostHeader;
  try {
    hostHeader = new URL(BASE_CIAM_URL).host || BASE_CIAM_URL.replace("https://", "");
  } catch {
    hostHeader = BASE_CIAM_URL.replace("https://", "");
  }

  const axRequestAt = axRequestAtGmt7();
  const axRequestId = randomUuid();

  const headers = {
    Host: hostHeader,
    "Ax-Request-At": axRequestAt,
    "Ax-Device-Id": AX_DEVICE_ID,
    "Ax-Request-Id": axRequestId,
    "Ax-Request-Device": "samsung",
    "Ax-Request-Device-Model": "SM-N935F",
    "Ax-Fingerprint": AX_FP,
    Authorization: `Bearer ${tokens.access_token}`,
    "User-Agent": UA,
    "Ax-Substype": "PREPAID",
    "Content-Type": "application/json",
  };

  const pinB64 = b64std(Buffer.from(pin, "utf-8"));

  const body = {
    pin: pinB64,
    transaction_type: "SHARE_BALANCE",
    receiver_msisdn: msisdn,
  };

  let resp;
  try {
    resp = await post(url, { headers, json: body, timeout: 30 });
  } catch (e) {
    console.log(`[get_auth_code] Request error: ${e.message ?? e}`);
    return null;
  }

  if (resp.status !== 200) {
    console.log(`Failed to get auth code: ${resp.status} - ${resp.text}`);
    return null;
  }

  let data;
  try {
    data = resp.json();
  } catch {
    console.log(`Invalid JSON response: ${resp.text}`);
    return null;
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    console.log(`Unexpected response format: ${JSON.stringify(data)}`);
    return null;
  }

  const status = data.status ?? "";
  if (status !== "Success") {
    console.log(`Error getting authorization code: ${status}`);
    return null;
  }

  const authorizationCode = data.data?.authorization_code;
  if (!authorizationCode) {
    console.log(`Authorization code not found in response: ${JSON.stringify(data)}`);
    return null;
  }

  return authorizationCode;
}