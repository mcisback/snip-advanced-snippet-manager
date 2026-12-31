import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import path from "node:path";
import os from "node:os";

export type Kind = "snippet" | "prompt" | "otp" | "secret" | "password";
export type Entry = { id: string; name: string; relative: string; kind: Kind; encrypted: boolean };
export type Vault = { snip: string };
export type Settings = { snipPath?: string };

const MAX_BYTES = 16 * 1024 * 1024;
const home = os.homedir();
const env = {
  ...process.env,
  PATH: ["/opt/homebrew/bin", "/opt/homebrew/sbin", "/usr/local/bin", path.join(home, ".local/bin"), path.join(home, "bin"), process.env.PATH || "/usr/bin:/bin"].join(":"),
};

function expand(value: string) {
  return value === "~" ? home : value.startsWith("~/") ? path.join(home, value.slice(2)) : value;
}

function safeCommand(command: string) {
  const resolved = expand(command.trim());
  if (!resolved || (resolved.includes("/") && !path.isAbsolute(resolved))) throw new Error("Set an absolute executable path in extension preferences.");
  return resolved;
}

// No shell, no secrets in argv, and no captured stderr in the UI or logs.
function execute(bin: string, args: string[], input?: Buffer | string, label = "Command"): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { env, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const finish = (error?: Error, value?: Buffer) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      error ? reject(error) : resolve(value!);
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(new Error(label + " timed out. Check your executable and GPG pinentry configuration."));
    }, 60_000);
    child.on("error", () => finish(new Error(label + " could not start. Check extension preferences.")));
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BYTES) {
        child.kill("SIGKILL");
        finish(new Error(label + " output is too large."));
      } else chunks.push(chunk);
    });
    child.stdin.on("error", () => { /* Exit status handles a closed pipe. */ });
    child.on("close", (code) => {
      if (code === 0) finish(undefined, Buffer.concat(chunks));
      else finish(new Error(label + " failed. Check your Snip/GPG configuration and unlock your key if needed."));
    });
    child.stdin.end(input);
  });
}

export function connect(settings: Settings): Vault {
  return { snip: safeCommand(settings.snipPath || "snip") };
}

function classify(relative: string): Kind {
  const top = relative.split("/")[0].toLowerCase();
  if (relative.includes("/")) {
    if (top === "otp") return "otp";
    if (top === "passwords") return "password";
    if (top === "prompts") return "prompt";
    // New keys go to api/ (the `snip api` folder); the other folders stay readable.
    if (["secrets", "api", "apis", "api-keys"].includes(top)) return "secret";
  }
  return "snippet";
}

// `snip list "" --raw` prints "[ENC] path" or "[---] path" for each entry.
export async function listEntries(vault: Vault): Promise<Entry[]> {
  const output = (await execute(vault.snip, ["list", "", "--raw"], undefined, "Snip list")).toString("utf8");
  const lines = output.split("\n").filter(line => line && !line.startsWith("[i] "));
  const found = new Map<string, Entry>();
  let recognized = 0;
  for (const line of lines) {
    const match = /^\[(ENC|---)\] \/*(.+)$/.exec(line);
    if (!match) continue;
    recognized++;
    const encrypted = match[1] === "ENC";
    const relative = match[2];
    if (relative.split("/").some(part => part.startsWith("."))) continue;
    // If both versions exist, Snip opens the encrypted one.
    if (!encrypted && found.has(relative)) continue;
    const kind = classify(relative);
    const name = kind === "snippet" ? relative : relative.slice(relative.indexOf("/") + 1);
    found.set(relative, { id: relative, relative, name, kind, encrypted });
  }
  if (lines.length && !recognized) throw new Error("This Snip version is not supported. Update Snip and try again.");
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name) || a.relative.localeCompare(b.relative));
}

function validateName(name: string) {
  const pieces = name.split("/");
  if (!name || name !== name.trim() || name.endsWith(".gpg") ||
      pieces.some((piece) => !piece || piece.startsWith(".") || piece !== piece.trim() ||
        /[\\\x00-\x1f\x7f]/.test(piece))) {
    throw new Error("Enter a relative name such as github/personal. Do not use hidden folders, traversal, or a .gpg suffix.");
  }
  return pieces;
}

export async function readEntry(vault: Vault, entry: Entry) {
  const output = (await execute(vault.snip, ["show", entry.relative, "--raw"], undefined, "Snip show")).toString("utf8");
  return output.replace(/\n$/, ""); // Added by Snip when printing.
}

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function normalizeSeed(input: string): string {
  let seed = input.trim();
  if (/^otpauth:/i.test(seed)) {
    let uri: URL;
    try { uri = new URL(seed); } catch { throw new Error("Invalid otpauth URI."); }
    if (uri.protocol !== "otpauth:" || uri.hostname !== "totp") throw new Error("Only TOTP (not HOTP) is supported.");
    if ((uri.searchParams.get("algorithm") || "SHA1").toUpperCase() !== "SHA1" ||
        (uri.searchParams.get("digits") || "6") !== "6" ||
        (uri.searchParams.get("period") || "30") !== "30") {
      throw new Error("Snip-compatible TOTP uses SHA1, six digits and a 30-second period.");
    }
    seed = uri.searchParams.get("secret") || "";
  }
  seed = seed.replace(/\s/g, "").toUpperCase().replace(/=+$/, "");
  if (!seed || !/^[A-Z2-7]+$/.test(seed) || ![0, 2, 4, 5, 7].includes(seed.length % 8)) throw new Error("Enter a valid Base32 TOTP secret or otpauth URI.");
  decodeBase32(seed);
  return seed;
}

function decodeBase32(seed: string): Buffer {
  const bytes: number[] = [];
  let bits = 0;
  let acc = 0;
  for (const character of seed) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw new Error("Invalid Base32 character.");
    acc = (acc << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >>> bits) & 255);
      acc &= (1 << bits) - 1;
    }
  }
  if (acc || bytes.length === 0) throw new Error("Invalid Base32 padding.");
  return Buffer.from(bytes);
}

export function otpCode(input: string, now = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const digest = createHmac("sha1", decodeBase32(normalizeSeed(input))).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export type PasswordFields = { username: string; password: string; url: string; notes: string };
export function parsePassword(raw: string): PasswordFields {
  const fields: PasswordFields = { username: "", password: "", url: "", notes: "" };
  const seen = new Set<string>();
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const match = /^(username|password|url|notes):(.*)$/.exec(lines[i]);
    if (!match) continue;
    const field = match[1] as keyof PasswordFields;
    if (seen.has(field)) throw new Error("Ambiguous password format.");
    seen.add(field);
    if (field === "notes") {
      fields.notes = [match[2], ...lines.slice(i + 1)].join("\n").replace(/\n$/, "");
      break;
    }
    fields[field] = match[2];
  }
  if (!seen.has("password")) throw new Error("Unsupported password file format. Check this entry in Snip.");
  return fields;
}

export function serializePassword(fields: PasswordFields) {
  if ([fields.username, fields.password, fields.url].some(v => /[\r\n]/.test(v))) throw new Error("Username, password and URL must be single-line values.");
  if (!fields.password) throw new Error("Enter a password.");
  return "username:" + fields.username + "\npassword:" + fields.password + "\nurl:" + fields.url + "\nnotes:" + fields.notes + "\n";
}

export type Variable = { expression: string; name: string; defaultValue: string };
const placeholder = /@\{([^}\n]+)\}/g;

// Same syntax as Snip: @{name}, @{name defaults to value}. Placeholders with a
// |transformation are left out because the extension never executes shell commands.
export function parseVariables(content: string): { variables: Variable[]; skipped: string[] } {
  const expressions = [...new Set([...content.matchAll(placeholder)].map(match => match[1]))];
  const delimiter = " defaults to ";
  return {
    variables: expressions.filter(expression => !expression.includes("|")).map(expression => {
      const first = expression.indexOf(delimiter);
      if (first < 0) return { expression, name: expression, defaultValue: "" };
      return { expression, name: expression.slice(0, first), defaultValue: expression.slice(expression.lastIndexOf(delimiter) + delimiter.length) };
    }),
    skipped: expressions.filter(expression => expression.includes("|")),
  };
}

export function fillVariables(content: string, values: ReadonlyMap<string, string>) {
  return content.replace(placeholder, (original, expression: string) => values.get(expression) ?? original);
}

export async function createEntry(vault: Vault, kind: Kind, name: string, content: string, encrypt: boolean) {
  validateName(name);
  if (!content.length) throw new Error("Enter content.");
  if (Buffer.byteLength(content) > MAX_BYTES / 2) throw new Error("Entry is too large.");
  const folder = { snippet: "", prompt: "prompts/", otp: "otp/", secret: "api/", password: "passwords/" }[kind];
  const relative = folder + name;
  if (kind === "snippet" && classify(relative) !== "snippet") throw new Error("Use the appropriate Add Prompt, Add OTP, Add Password or Add API Secret command.");
  const encrypted = encrypt || (kind !== "snippet" && kind !== "prompt");
  const find = async () => (await listEntries(vault)).find(entry => entry.relative === relative);
  if (await find()) throw new Error("An entry with this name already exists. Nothing was overwritten.");
  // Content goes through stdin, so it never appears in the process list.
  await execute(vault.snip, ["put", relative, ...(encrypted ? ["--encrypt"] : [])], content, "Snip put");
  // Older Snip versions ignore unknown commands and still exit successfully.
  if ((await find())?.encrypted !== encrypted) throw new Error("Snip did not save the entry. Update Snip and try again.");
  return relative;
}
