import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { connect, listEntries, createEntry, readEntry, normalizeSeed, otpCode, parsePassword, serializePassword, parseVariables, fillVariables } from "../src/lib/vault.ts";

const script = fileURLToPath(new URL("../../snip.sh", import.meta.url));

// Runs the real snip.sh against a temporary home, optionally with a mock gpg.
async function temporary(t, { gpg } = {}) {
  const home = await fs.realpath(await fs.mkdtemp(path.join(process.env.SNIP_TEST_TMPDIR || os.tmpdir(), "snip-test-")));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const root = path.join(home, ".snip", "snippets");
  const bin = path.join(home, "bin");
  await fs.mkdir(root, { recursive: true });
  await fs.mkdir(bin);
  await fs.writeFile(path.join(home, ".snip", ".env"), "EDITOR=true\n");
  if (gpg) await fs.writeFile(path.join(bin, "gpg"), gpg, { mode: 0o700 });
  const snip = path.join(bin, "snip");
  await fs.writeFile(snip, `#!/bin/sh\nexport HOME="${home}" PATH="${bin}:$PATH" GNUPGHOME="${path.join(home, "keyring")}"\nexec bash "${script}" "$@"\n`, { mode: 0o700 });
  return { home, root, gpgid: path.join(home, ".snip", ".gpgid"), vault: connect({ snipPath: snip }) };
}
const write = async (root, relative, content) => {
  await fs.mkdir(path.dirname(path.join(root, relative)), { recursive: true });
  await fs.writeFile(path.join(root, relative), content);
};

test("TOTP matches RFC 6238 SHA1 vectors truncated to six digits", () => {
  const seed = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  for (const [seconds, expected] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]]) {
    assert.equal(otpCode(seed, seconds * 1000), expected);
  }
  assert.equal(normalizeSeed("otpauth://totp/Test?secret=JBSWY3DPEHPK3PXP"), "JBSWY3DPEHPK3PXP");
  assert.equal(normalizeSeed(" jbsw y3dp ehpk 3pxp "), "JBSWY3DPEHPK3PXP");
  assert.throws(() => normalizeSeed("otpauth://hotp/Test?secret=JBSWY3DPEHPK3PXP"));
  assert.throws(() => normalizeSeed("otpauth://totp/Test?secret=JBSWY3DPEHPK3PXP&digits=8"));
  assert.throws(() => normalizeSeed("not a seed!"));
});

test("password format round-trips colon values and multiline notes", () => {
  const fields = { username: "test@example.com", password: "example:fake:123", url: "https://example.com", notes: "line one\npassword: note only\nline three" };
  assert.deepEqual(parsePassword(serializePassword(fields)), fields);
  assert.throws(() => serializePassword({ ...fields, password: "a\nb" }));
  assert.throws(() => parsePassword("invalid"));
});

test("lists entries reported by Snip with their type and encryption", async t => {
  const { root, vault } = await temporary(t);
  assert.deepEqual(await listEntries(vault), []);
  for (const file of ["otp/test.gpg", "passwords/test", "api/key.gpg", "secrets/key.gpg", "prompts/code/review", "with space", ".hidden", "both", "both.gpg"]) await write(root, file, "fake");
  const entries = await listEntries(vault);
  assert.deepEqual(new Set(entries.map(e => [e.relative, e.kind, e.encrypted].join("|"))), new Set([
    "otp/test|otp|true", "passwords/test|password|false", "api/key|secret|true", "secrets/key|secret|true",
    "prompts/code/review|prompt|false", "with space|snippet|false", "both|snippet|true",
  ]));
});

test("plain entries round-trip through Snip; overwrite and traversal are refused", async t => {
  const { root, vault } = await temporary(t);
  const content = "  hello\n\n@{foo|@shell`not executed`}";
  await createEntry(vault, "snippet", "nested/test", content, false);
  assert.equal(await fs.readFile(path.join(root, "nested/test"), "utf8"), content);
  assert.equal(await readEntry(vault, (await listEntries(vault))[0]), content);
  await assert.rejects(createEntry(vault, "snippet", "nested/test", "replace", false), /already exists/);
  await assert.rejects(createEntry(vault, "snippet", "../escape", "bad", false));
  await assert.rejects(createEntry(vault, "snippet", "prompts/unsafe", "bad", false), /Add Prompt/);
  await createEntry(vault, "prompt", "code/review", "Review @{language}", false);
  assert.equal(await fs.readFile(path.join(root, "prompts/code/review"), "utf8"), "Review @{language}");
  assert.equal(await fs.readFile(path.join(root, "nested/test"), "utf8"), content);
});

test("nothing is saved when the key is missing or encryption fails", async t => {
  const { gpgid, vault } = await temporary(t, { gpg: "#!/bin/sh\nexit 1\n" });
  await assert.rejects(createEntry(vault, "secret", "sample", "fake-secret", false));
  await fs.writeFile(gpgid, "not-a-key");
  await assert.rejects(createEntry(vault, "otp", "sample", "JBSWY3DPEHPK3PXP", false));
  assert.deepEqual(await listEntries(vault), []);
});

test("a decryption failure is an error, not an empty value", async t => {
  const { root, gpgid, vault } = await temporary(t, { gpg: "#!/bin/sh\nexit 2\n" });
  await fs.writeFile(gpgid, "test");
  await write(root, "api/key.gpg", "broken");
  await assert.rejects(readEntry(vault, (await listEntries(vault))[0]), /Snip show failed/);
});

test("an older Snip is reported instead of appearing empty or saved", async t => {
  const { home } = await temporary(t);
  const old = path.join(home, "old-snip");
  await fs.writeFile(old, '#!/bin/sh\n[ "$1" = list ] && echo docker/ps\nexit 0\n', { mode: 0o700 });
  await assert.rejects(listEntries(connect({ snipPath: old })), /Update Snip/);
  await fs.writeFile(old, "#!/bin/sh\nexit 0\n", { mode: 0o700 });
  await assert.rejects(createEntry(connect({ snipPath: old }), "snippet", "a", "b", false), /did not save/);
});

test("actual GPG roundtrip in an isolated synthetic keyring", { skip: process.env.SNIP_TEST_SKIP_GPG === "1" ? "GPG agent socket is unavailable in this environment" : false }, async t => {
  const { home, root, gpgid, vault } = await temporary(t);
  const keyring = path.join(home, "keyring");
  await fs.mkdir(keyring, { mode: 0o700 });
  execFileSync("gpg", ["--homedir", keyring, "--batch", "--pinentry-mode", "loopback", "--passphrase", "", "--quick-generate-key", "Snip Test <snip-test@example.invalid>", "rsa2048", "encr", "1d"], { stdio: "ignore" });
  t.after(() => { try { execFileSync("gpgconf", ["--homedir", keyring, "--kill", "gpg-agent"], { stdio: "ignore" }); } catch {} });
  await fs.writeFile(gpgid, "snip-test@example.invalid\n");
  await createEntry(vault, "secret", "openai/key", "synthetic-secret", false);
  assert.deepEqual(await fs.readdir(path.join(root, "api/openai")), ["key.gpg"]);
  assert.ok(!(await fs.readFile(path.join(root, "api/openai/key.gpg"))).includes("synthetic-secret"));
  const [entry] = await listEntries(vault);
  assert.deepEqual([entry.relative, entry.kind, entry.encrypted], ["api/openai/key", "secret", true]);
  assert.equal(await readEntry(vault, entry), "synthetic-secret");
});

test("prompt variables support defaults, repeats and literal values without running shell", () => {
  const content = "@{a} @{a} @{b defaults to x y} @{c|@shell`tr a-z A-Z`}";
  const { variables, skipped } = parseVariables(content);
  assert.deepEqual(variables, [
    { expression: "a", name: "a", defaultValue: "" },
    { expression: "b defaults to x y", name: "b", defaultValue: "x y" },
  ]);
  assert.deepEqual(skipped, ["c|@shell`tr a-z A-Z`"]);
  assert.equal(fillVariables(content, new Map([["a", "$& @{b defaults to x y}"], ["b defaults to x y", ""]])),
    "$& @{b defaults to x y} $& @{b defaults to x y}  @{c|@shell`tr a-z A-Z`}");
});
