// Loads environment variables from .env (dotenv) and exposes them as a config object.
// Mirrors the implicit os.getenv() usage across the Python codebase.
import "dotenv/config";

export const env = {
  XDATA_KEY: process.env.XDATA_KEY,
  AX_API_SIG_KEY: process.env.AX_API_SIG_KEY,
  X_API_BASE_SECRET: process.env.X_API_BASE_SECRET,
  ENCRYPTED_FIELD_KEY: process.env.ENCRYPTED_FIELD_KEY,
  API_KEY: process.env.API_KEY,
  AES_KEY_ASCII: process.env.AES_KEY_ASCII,
  AX_FP_KEY: process.env.AX_FP_KEY,
  BASE_CIAM_URL: process.env.BASE_CIAM_URL,
  BASE_API_URL: process.env.BASE_API_URL,
  BASIC_AUTH: process.env.BASIC_AUTH,
  UA: process.env.UA,
  AX_FP: process.env.AX_FP,
};

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} environment variable not set`);
  }
  return value;
}
