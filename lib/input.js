// Minimal blocking stdin reader for the interactive CLI.
// Python's input() blocks; Node's stdin is async, so we queue questions and
// read answers line-by-line from a shared readline interface.
import readline from "node:readline";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});

const lineQueue = [];
const waiting = [];
let closed = false;

/** Equivalent of Python's EOFError, raised when stdin reaches end-of-file. */
export class EOFError extends Error {
  constructor(message = "EOF when reading a line") {
    super(message);
    this.name = "EOFError";
  }
}

rl.on("line", (line) => {
  if (waiting.length > 0) {
    const resolve = waiting.shift();
    resolve(line);
  } else {
    lineQueue.push(line);
  }
});

rl.on("close", () => {
  closed = true;
  while (waiting.length > 0) {
    const resolve = waiting.shift();
    resolve(null);
  }
});

/**
 * Equivalent of Python's input(prompt).
 * Writes the prompt to stdout, then resolves with the next line read.
 * Rejects with EOFError once stdin is closed (Ctrl-D / piped EOF), matching
 * Python's behavior so callers do not have to guard every prompt.
 */
export function ask(prompt = "") {
  if (prompt) process.stdout.write(prompt);
  if (lineQueue.length > 0) {
    return Promise.resolve(lineQueue.shift());
  }
  if (closed) {
    process.stdout.write("\n");
    return Promise.reject(new EOFError());
  }
  return new Promise((resolve) => {
    waiting.push((line) => {
      if (line === null) {
        resolve(Promise.reject(new EOFError()));
      } else {
        resolve(line);
      }
    });
  });
}

/**
 * Non-blocking check for a pending line already buffered (used by sentry mode).
 * Returns null when no line is available.
 */
export function tryReadLine() {
  if (lineQueue.length > 0) return lineQueue.shift();
  return null;
}

/**
 * Register a listener that fires whenever a raw line arrives.
 */
export function onLine(callback) {
  rl.on("line", callback);
}

export function closeInput() {
  rl.close();
}
