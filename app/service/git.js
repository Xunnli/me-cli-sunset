// Port of app/service/git.py
import { execSync } from "node:child_process";
import { get } from "../../lib/http.js";

const OWNER = "purplemashu";
const REPO = "me-cli-sunset";
const BRANCH = "main";

export function getLocalCommit() {
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch (e) {
    return null;
  }
}

export async function getLatestCommitAtom() {
  const url = `https://github.com/${OWNER}/${REPO}/commits/${BRANCH}.atom`;
  const r = await get(url, { timeout: 5 });
  r.raiseForStatus();
  const text = r.text;

  // Parse the first <entry>...<id>...</id> from the Atom feed without a dependency.
  const entryMatch = text.match(/<entry\b[\s\S]*?<\/entry>/);
  if (!entryMatch) {
    return null;
  }
  const idMatch = entryMatch[0].match(/<id>([\s\S]*?)<\/id>/);
  if (!idMatch || !idMatch[1]) {
    return null;
  }
  const idText = idMatch[1].trim();
  const parts = idText.split("/");
  return parts[parts.length - 1];
}

export async function checkForUpdates() {
  const local = getLocalCommit();
  let remote = null;
  try {
    remote = await getLatestCommitAtom();
  } catch (e) {
    remote = null;
  }

  if (!remote) {
    return false;
  }

  if (!local) {
    return false;
  }

  if (local !== remote) {
    return false;
  } else {
    return false;
  }
}