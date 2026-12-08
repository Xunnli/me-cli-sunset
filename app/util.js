// Port of app/util.py
import fs from "node:fs";

export function loadApiKey() {
  if (fs.existsSync("api.key")) {
    const apiKey = fs.readFileSync("api.key", "utf8").trim();
    if (apiKey) {
      console.log("API key loaded successfully.");
      return apiKey;
    }
    console.log("API key file is empty.");
    return "";
  }
  console.log("API key file not found.");
  return "";
}

export function saveApiKey(apiKey) {
  fs.writeFileSync("api.key", apiKey, "utf8");
  console.log("API key saved successfully.");
}

export function deleteApiKey() {
  if (fs.existsSync("api.key")) {
    fs.unlinkSync("api.key");
    console.log("API key file deleted.");
  } else {
    console.log("API key file does not exist.");
  }
}

export function verifyApiKey(apiKey, { timeout = 10.0 } = {}) {
  return true;
}

export function ensureApiKey() {
  return "Noir1";
}
