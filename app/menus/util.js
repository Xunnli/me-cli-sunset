// Port of app/menus/util.py
import { execSync } from "node:child_process";
import { ask } from "../../lib/input.js";

export function clearScreen() {
  console.log("Clearing screen...");
  // Mirror Python's os.system('cls' if os.name == 'nt' else 'clear'). Inheriting
  // stdio keeps the clear output ordered with our own writes on a real terminal.
  if (process.stdout.isTTY) {
    try {
      execSync(process.platform === "win32" ? "cls" : "clear", { stdio: "inherit" });
      return;
    } catch (e) {
      // Fall through to the ANSI sequence (missing terminfo, etc.).
    }
  }
  // home + clear screen + clear scrollback, same as `clear`.
  process.stdout.write("\x1b[H\x1b[2J\x1b[3J");
}

export async function pause() {
  await ask("\nPress enter to continue...");
}

// Minimal HTML-to-text converter mirroring the Python HTMLParser subclass.
class HTMLToText {
  constructor(width = 80) {
    this.width = width;
    this.result = [];
    this.inLi = false;
  }

  feed(html) {
    let idx = 0;
    const len = html.length;

    while (idx < len) {
      const lt = html.indexOf("<", idx);
      if (lt === -1) {
        this.handleData(html.slice(idx));
        break;
      }
      if (lt > idx) {
        this.handleData(html.slice(idx, lt));
      }

      const gt = html.indexOf(">", lt);
      if (gt === -1) {
        this.handleData(html.slice(lt));
        break;
      }

      let tagContent = html.slice(lt + 1, gt).trim();
      const isEnd = tagContent.startsWith("/");
      if (isEnd) tagContent = tagContent.slice(1);
      let tagName = tagContent.split(/[\s/]/)[0].toLowerCase();

      if (tagName === "!doctype" || tagName.startsWith("!")) {
        // skip declarations/comments
      } else if (isEnd) {
        this.handleEndTag(tagName);
      } else {
        this.handleStartTag(tagName, tagContent);
      }

      idx = gt + 1;
    }
  }

  handleStartTag(tag) {
    if (tag === "li") {
      this.inLi = true;
    } else if (tag === "br") {
      this.result.push("\n");
    }
  }

  handleEndTag(tag) {
    if (tag === "li") {
      this.inLi = false;
      this.result.push("\n");
    }
  }

  handleData(data) {
    const text = decodeEntities(data).trim();
    if (text) {
      if (this.inLi) {
        this.result.push(`- ${text}`);
      } else {
        this.result.push(text);
      }
    }
  }

  getText() {
    let text = this.result.join("");
    text = text.replace(/\n\s*\n\s*\n+/g, "\n\n");
    return wrapText(text, this.width);
  }
}

function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function wrapText(text, width) {
  const lines = text.split("\n");
  const out = [];
  for (const line of lines) {
    if (line.trim() === "") {
      out.push("");
      continue;
    }
    let current = "";
    for (const word of line.split(/\s+/)) {
      if (current === "") {
        current = word;
      } else if (current.length + 1 + word.length <= width) {
        current += ` ${word}`;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current !== "") out.push(current);
  }
  return out.join("\n");
}

export function displayHtml(htmlText, width = 80) {
  const parser = new HTMLToText(width);
  parser.feed(htmlText);
  return parser.getText();
}

// Alias matching the Python snake_case name used across call sites.
export const display_html = displayHtml;

export function formatQuotaByte(quotaByte) {
  const GB = 1024 ** 3;
  const MB = 1024 ** 2;
  const KB = 1024;

  if (quotaByte >= GB) {
    return `${(quotaByte / GB).toFixed(2)} GB`;
  } else if (quotaByte >= MB) {
    return `${(quotaByte / MB).toFixed(2)} MB`;
  } else if (quotaByte >= KB) {
    return `${(quotaByte / KB).toFixed(2)} KB`;
  } else {
    return `${quotaByte} B`;
  }
}