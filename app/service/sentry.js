// Port of app/service/sentry.py
import fs from "node:fs";
import path from "node:path";
import { sendApiRequest } from "../client/engsel.js";
import { clearScreen, pause } from "../menus/util.js";
import { AuthInstance } from "./auth.js";
import { onLine, closeInput } from "../../lib/input.js";

function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return {
    datetime: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
    file: `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`,
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function enterSentryMode() {
  const apiKey = AuthInstance.apiKey;
  const activeUser = await AuthInstance.getActiveUser();
  if (activeUser === null) {
    console.log("No active user. Please login first.");
    await pause();
    return;
  }

  const tokens = activeUser.tokens;

  clearScreen();
  console.log("Entering Sentry Mode...");
  console.log("Press Ctrl+C or type 'q' + Enter to exit.");

  if (!fs.existsSync("sentry")) {
    fs.mkdirSync("sentry", { recursive: true });
  }

  const { file: fileStamp } = nowStamp();
  const fileName = path.join("sentry", `sentry_log_${fileStamp}.jsonl`);

  const stopFlag = { stop: false };

  const removeListener = onLine((line) => {
    if (line.trim().toLowerCase() === "q") {
      stopFlag.stop = true;
    }
  });

  const idToken = tokens.id_token;

  const apiPath = "api/v8/packages/quota-details";

  const payload = {
    is_enterprise: false,
    lang: "en",
    family_member_id: "",
  };

  try {
    const f = fs.openSync(fileName, "a");
    try {
      while (!stopFlag.stop) {
        await sleep(1000);
        const { datetime: timestamp } = nowStamp();

        try {
          process.stdout.write(`Fetching data at ${timestamp}...\r`);

          const res = await sendApiRequest(apiKey, apiPath, payload, idToken, "POST");
          if (res.status !== "SUCCESS") {
            console.log("Failed to fetch packages");
            console.log("Response:", res);
            await pause();
            return null;
          }

          const quotas = res.data.quotas;

          const dataPoint = {
            time: timestamp,
            quotas,
          };

          fs.writeSync(f, JSON.stringify(dataPoint) + "\n");
        } catch (e) {
          console.log(`Error during fetch at ${timestamp}: ${e.message ?? e}`);
          continue;
        }
      }
    } finally {
      fs.closeSync(f);
    }
  } catch (e) {
    console.log(`\nKeyboard interrupt received. Exiting Sentry Mode...`);
  } finally {
    removeListener();
    console.log(`\nSentry Mode exited. Data saved to ${fileName}.`);
    await pause();
  }
}