import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { connect, listEntries, createEntry, readEntry, normalizeSeed, otpCode, parsePassword, serializePassword } from "../src/lib/vault.ts";

async function temporary(t) {
  const home = await fs.mkdtemp(path.join(process.env.SNIP_TEST_TMPDIR || os.tmpdir(), "snip-test-"));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const root = path.join(home, "snippets");
  await fs.mkdir(root);
  return { home, root, gpg: "gpg" };
}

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

test("connect queries installed Snip config, and lists only metadata", async t => {
  const vault = await temporary(t);
  const binary = path.join(vault.home, "fake-snip");
  await fs.writeFile(binary, '#!/bin/sh\ncase "$2" in\n  snippets) printf "%s\\n" "' + vault.root + '";;\n  home) printf "%s\\n" "' + vault.home + '";;\n  *) exit 1;;\nesac\n', { mode: 0o700 });
  assert.equal((await connect({ snipPath: binary })).root, vault.root);
  await fs.mkdir(path.join(vault.root, "otp"));
  await fs.mkdir(path.join(vault.root, "passwords"));
  await fs.mkdir(path.join(vault.root, "secrets"));
  await fs.writeFile(path.join(vault.root, "otp", "test.gpg"), "fake");
  await fs.writeFile(path.join(vault.root, "passwords", "test"), "fake");
  await fs.writeFile(path.join(vault.root, "secrets", "token.gpg"), "fake");
  await fs.writeFile(path.join(vault.root, "snippet"), "hello");
  await fs.writeFile(path.join(vault.root, ".hidden"), "ignored");
  await fs.symlink(path.join(vault.root, "snippet"), path.join(vault.root, "link"));
  const entries = await listEntries(vault);
  assert.equal(entries.length, 4);
  assert.deepEqual(new Set(entries.map(e => e.kind)), new Set(["otp", "password", "secret", "snippet"]));
  assert.equal(entries.find(e => e.kind === "otp").encrypted, true);
  assert.equal(await readEntry(vault, entries.find(e => e.kind === "snippet")), "hello");
});

test("plain snippets preserve exact text; overwrite and traversal are refused", async t => {
  const vault = await temporary(t);
  const content = "  hello\n\n@{foo|@shell\x60not executed\x60}\n";
  await createEntry(vault, "snippet", "nested/test", content, false);
  assert.equal(await fs.readFile(path.join(vault.root, "nested/test"), "utf8"), content);
  await assert.rejects(createEntry(vault, "snippet", "nested/test", "replace", false), /already exists/);
  await assert.rejects(createEntry(vault, "snippet", "../escape", "bad", false));
  await assert.rejects(createEntry(vault, "snippet", "otp/unsafe", "bad", false));
  await fs.symlink(vault.home, path.join(vault.root, "link"));
  await assert.rejects(createEntry(vault, "snippet", "link/unsafe", "bad", false));
  assert.equal(await fs.readFile(path.join(vault.root, "nested/test"), "utf8"), content);
});

test("no plaintext is written on missing key or encryption failure", async t => {
  const vault = await temporary(t);
  await assert.rejects(createEntry(vault, "secret", "sample", "fake-secret", false), /No Snip GPG key/);
  await fs.writeFile(path.join(vault.home, ".gpgid"), "not-a-key");
  const brokenGpg = path.join(vault.home, "broken-gpg");
  await fs.writeFile(brokenGpg, "#!/bin/sh\nexit 1\n", { mode: 0o700 });
  await assert.rejects(createEntry({ ...vault, gpg: brokenGpg }, "otp", "sample", "JBSWY3DPEHPK3PXP", false));
  assert.deepEqual(await listEntries(vault), []);
});

test("actual GPG roundtrip in an isolated synthetic keyring", { skip: process.env.SNIP_TEST_SKIP_GPG === "1" ? "GPG agent socket is unavailable in this environment" : false }, async t => {
  const vault = await temporary(t);
  const keyring = path.join(vault.home, "keyring");
  await fs.mkdir(keyring, { mode: 0o700 });
  const exec = ["--homedir", keyring, "--batch", "--pinentry-mode", "loopback", "--passphrase", ""];
  execFileSync("gpg", [...exec, "--quick-generate-key", "Snip Test <snip-test@example.invalid>", "rsa2048", "encr", "1d"], { stdio: "ignore" });
  t.after(() => { try { execFileSync("gpgconf", ["--homedir", keyring, "--kill", "gpg-agent"], { stdio: "ignore" }); } catch {} });
  await fs.writeFile(path.join(vault.home, ".gpgid"), "snip-test@example.invalid\n");
  const wrapper = path.join(vault.home, "test-gpg");
  await fs.writeFile(wrapper, '#!/bin/sh\nexec gpg --homedir "' + keyring + '" "$@"\n', { mode: 0o700 });
  const isolated = { ...vault, gpg: wrapper };
  await createEntry(isolated, "otp", "example", "JBSWY3DPEHPK3PXP\n", false);
  const [entry] = await listEntries(isolated);
  assert.equal(entry.relative, "otp/example.gpg");
  const encrypted = await fs.readFile(path.join(vault.root, entry.relative));
  assert.notEqual(encrypted.toString(), "JBSWY3DPEHPK3PXP\n");
  assert.equal(await readEntry(isolated, entry), "JBSWY3DPEHPK3PXP\n");
  assert.deepEqual(await fs.readdir(path.join(vault.root, "otp")), ["example.gpg"]);
});

test("encrypted creation pipes content through GPG and writes only its output (synthetic command)", async t => {
  const vault = await temporary(t);
  const wrapper = path.join(vault.home, "mock-gpg");
  // This is a mock of the GPG process boundary, not a cryptography test.
  await fs.writeFile(wrapper, '#!/bin/sh\ncase " $* " in\n  *" --encrypt "*) cat >/dev/null; printf "synthetic-ciphertext";;\n  *" --decrypt "*) printf "synthetic-secret";;\n  *) exit 1;;\nesac\n', { mode: 0o700 });
  await fs.writeFile(path.join(vault.home, ".gpgid"), "test-recipient\n");
  const fixture = { ...vault, gpg: wrapper };
  await createEntry(fixture, "secret", "api", "synthetic-secret", false);
  assert.deepEqual(await fs.readdir(path.join(vault.root, "secrets")), ["api.gpg"]);
  assert.equal(await fs.readFile(path.join(vault.root, "secrets/api.gpg"), "utf8"), "synthetic-ciphertext");
  const [entry] = await listEntries(fixture);
  assert.equal(await readEntry(fixture, entry), "synthetic-secret");
});
