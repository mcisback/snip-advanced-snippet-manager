import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";

export type Kind = "snippet" | "otp" | "secret" | "password";
export type Entry = { id: string; name: string; relative: string; kind: Kind; encrypted: boolean };
export type Vault = { root: string; home: string; gpg: string };
export type Settings = { snipPath?: string; gpgPath?: string; snippetsPath?: string; homePath?: string };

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

async function absoluteDirectory(value: string, label: string) {
  const expanded = expand(value.trim());
  if (!path.isAbsolute(expanded)) throw new Error(label + " must be an absolute path.");
  try {
    const result = await fs.realpath(expanded);
    if (!(await fs.stat(result)).isDirectory()) throw new Error();
    return result;
  } catch {
    throw new Error(label + " was not found. Run Snip first or check extension preferences.");
  }
}

export async function connect(settings: Settings): Promise<Vault> {
  const snip = safeCommand(settings.snipPath || "snip");
  const gpg = safeCommand(settings.gpgPath || "gpg");
  const config = async (field: string, override?: string) =>
    override?.trim() || (await execute(snip, ["config", field], undefined, "Snip")).toString("utf8").trim();
  const root = await absoluteDirectory(await config("snippets", settings.snippetsPath), "Snip snippets directory");
  const snipHome = await absoluteDirectory(await config("home", settings.homePath), "Snip home directory");
  return { root, home: snipHome, gpg };
}

function classify(relative: string): Kind {
  const top = relative.split("/")[0].toLowerCase();
  if (relative.includes("/")) {
    if (top === "otp") return "otp";
    if (top === "passwords") return "password";
    if (["secrets", "api", "apis", "api-keys"].includes(top)) return "secret";
  }
  return "snippet";
}

export async function listEntries(vault: Vault): Promise<Entry[]> {
  const result: Entry[] = [];
  async function walk(dir: string, prefix: string) {
    for (const child of await fs.readdir(dir, { withFileTypes: true })) {
      if (child.name.startsWith(".") || /[\x00-\x1f\x7f]/.test(child.name)) continue;
      const relative = prefix + child.name;
      if (child.isDirectory()) await walk(path.join(dir, child.name), relative + "/");
      else if (child.isFile()) {
        const encrypted = relative.endsWith(".gpg");
        const logical = encrypted ? relative.slice(0, -4) : relative;
        const kind = classify(logical);
        const name = kind === "snippet" ? logical : logical.slice(logical.indexOf("/") + 1);
        result.push({ id: relative, relative, name, kind, encrypted });
      }
    }
  }
  await walk(vault.root, "");
  return result.sort((a, b) => a.name.localeCompare(b.name) || a.relative.localeCompare(b.relative));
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

async function checkedFile(root: string, relative: string) {
  if (relative.split("/").some(part => !part || part === "." || part === "..") || path.isAbsolute(relative)) {
    throw new Error("Invalid entry path.");
  }
  const file = path.join(root, relative);
  const real = await fs.realpath(file);
  if (real !== file || !real.startsWith(root + path.sep)) throw new Error("Symlink entries are not supported.");
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error("Entry is not a supported file or is too large.");
  return file;
}

export async function readEntry(vault: Vault, entry: Entry) {
  const file = await checkedFile(vault.root, entry.relative);
  const bytes = entry.encrypted
    ? await execute(vault.gpg, ["--batch", "--no-tty", "--decrypt", file], undefined, "GPG decryption")
    : await fs.readFile(file);
  return bytes.toString("utf8");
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

async function exists(file: string) {
  try { await fs.lstat(file); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return false; throw error; }
}

export async function createEntry(vault: Vault, kind: Kind, name: string, content: string, encrypt: boolean) {
  validateName(name);
  if (!content.length) throw new Error("Enter content.");
  if (Buffer.byteLength(content) > MAX_BYTES / 2) throw new Error("Entry is too large.");
  const folder = { snippet: "", otp: "otp/", secret: "secrets/", password: "passwords/" }[kind];
  const relative = folder + name;
  if (kind === "snippet" && classify(relative) !== "snippet") throw new Error("Use the appropriate Add OTP, Add Password or Add API Secret command.");
  const parts = relative.split("/");
  let dir = vault.root;
  for (const part of parts.slice(0, -1)) {
    dir = path.join(dir, part);
    try { await fs.mkdir(dir, { mode: 0o700 }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    if (!(await fs.lstat(dir)).isDirectory() || await fs.realpath(dir) !== dir) throw new Error("Unsafe destination directory.");
  }
  const file = path.join(dir, parts.at(-1)!);
  const encrypted = encrypt || kind !== "snippet";
  const target = file + (encrypted ? ".gpg" : "");
  if (await exists(file) || await exists(file + ".gpg")) throw new Error("An entry with this name already exists. Nothing was overwritten.");
  let data: Buffer;
  if (encrypted) {
    let recipient: string;
    try { recipient = (await fs.readFile(path.join(vault.home, ".gpgid"), "utf8")).trim(); }
    catch { throw new Error("No Snip GPG key configured. Run snip gpg_id YOUR_KEY_ID first."); }
    if (!recipient || /[\r\n]/.test(recipient)) throw new Error("Invalid Snip GPG recipient configuration.");
    data = await execute(vault.gpg, ["--batch", "--no-tty", "--encrypt", "--recipient", recipient], content, "GPG encryption");
    if (!data.length) throw new Error("GPG returned no encrypted data.");
  } else data = Buffer.from(content, "utf8");
  // Exclusive file creation using a same-directory temporary file and atomic hard link.
  // For encrypted entries only ciphertext ever touches disk.
  const temp = path.join(dir, ".snip-raycast-" + randomUUID());
  try {
    await fs.writeFile(temp, data, { mode: 0o600, flag: "wx" });
    if (await exists(file) || await exists(file + ".gpg")) throw new Error("An entry with this name already exists.");
    await fs.link(temp, target);
  } finally { await fs.unlink(temp).catch(() => undefined); }
  return target;
}
