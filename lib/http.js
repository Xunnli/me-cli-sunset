// Minimal drop-in replacement for Python's requests library.
// Wraps global fetch (undici) and mirrors the response attributes used in the
// codebase: response.text, response.status_code / .status, response.json(),
// response.raise_for_status().
import { requireEnv } from "./env.js";

function buildUrl(url, params) {
  if (!params) return url;
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    usp.append(k, String(v));
  }
  const qs = usp.toString();
  if (!qs) return url;
  return url + (url.includes("?") ? "&" : "?") + qs;
}

function hasHeader(headers, name) {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((k) => k.toLowerCase() === lower);
}

/**
 * Perform an HTTP request.
 *   method  – "GET" | "POST" | ...
 *   url     – full URL
 *   opts    – { headers, params, body, json, timeout }
 * `body` is sent as-is (use when you already have a serialized string).
 * `json` is JSON.stringify'd and sets a JSON content-type.
 * Returns { status, statusCode, ok, text, json(), raiseForStatus() }.
 */
export async function request(method, url, opts = {}) {
  const { headers = {}, params, body, json, timeout = 30 } = opts;
  const finalUrl = buildUrl(url, params);

  let requestBody = body;
  const finalHeaders = { ...headers };
  if (json !== undefined) {
    requestBody = JSON.stringify(json);
    if (!hasHeader(finalHeaders, "content-type")) {
      finalHeaders["Content-Type"] = "application/json";
    }
  }

  const controller = new AbortController();
  const timer = timeout ? setTimeout(() => controller.abort(), timeout * 1000) : null;

  let resp;
  try {
    resp = await fetch(finalUrl, {
      method,
      headers: finalHeaders,
      body: requestBody,
      signal: controller.signal,
    });
  } catch (e) {
    if (timer) clearTimeout(timer);
    // Node's fetch only says "fetch failed"; the real reason lives in e.cause.
    // Surface it so DNS/TLS/timeout problems are diagnosable from the CLI.
    const cause = e?.cause;
    const detail =
      cause?.code && cause?.message
        ? `${cause.code}: ${cause.message}`
        : cause?.message ?? e?.message ?? String(e);
    const err = new Error(`${method} ${finalUrl} failed - ${detail}`);
    err.cause = e;
    err.status = null;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }

  const text = await resp.text();

  return {
    status: resp.status,
    statusCode: resp.status,
    ok: resp.ok,
    text,
    json() {
      return JSON.parse(text);
    },
    raiseForStatus() {
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}: ${text}`);
      }
    },
  };
}

export function get(url, opts = {}) {
  return request("GET", url, opts);
}

export function post(url, opts = {}) {
  return request("POST", url, opts);
}

export { requireEnv };
