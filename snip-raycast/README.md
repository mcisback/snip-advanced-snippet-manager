# Snip for Raycast

A local Raycast extension for your installed [Snip – Advanced Snippet Manager](https://github.com/mcisback/snip-advanced-snippet-manager). No server, second vault, Raycast Pro, account credentials, or data migration. Raycast and Snip continue to use the same local files.

## Installation

You need macOS, Raycast, Node.js **22.22.2 or newer**, npm, and your existing Snip installation.

1. Unzip the downloaded archive and open Terminal in the extracted `snip-raycast` directory.
2. Check that Snip and GPG are available. The list must show `[ENC]` or `[---]` before each entry; if it doesn't, update Snip first:

   ```bash
   command -v snip
   snip list "" --raw
   gpg --version
   ```

3. Install dependencies and register the extension:

   ```bash
   npm ci
   npm run dev
   ```

4. Open Raycast and search for **Search Snip**. The first run may prompt you to sign in to a free Raycast account. When the extension is registered, you can stop the development command with Ctrl+C; run it again after changing the source.

If Raycast cannot find Snip, open the extension preferences from its Actions menu and set the absolute path returned by `command -v snip`. Homebrew locations, ~/.local/bin, ~/bin and the normal PATH are included automatically. `gpg` must be in one of those locations too.

The local extension author field is initially set to `mcisback`, the GitHub handle of the supplied Snip repository. If Raycast asks for a different handle, change `author` in package.json to your Raycast username. This is a local development extension; no Store publication is needed.

## Commands

| Command | What it does |
|---|---|
| Search Snip | Search across all entry types with an optional category filter |
| Search Snippets | Copy, paste or preview the stored snippet literally |
| Search Prompts | Fill in variables, then copy or paste an AI prompt |
| Search OTPs | Copy or paste the current 6-digit TOTP; show a countdown on demand |
| Search API Secrets | Copy or paste API keys from `api/`, plus existing entries in `secrets/` |
| Search Passwords | Copy/paste passwords or usernames, copy URL and notes |
| Add Snippet | Create a nested snippet, optionally GPG-encrypted |
| Add Prompt | Create an AI prompt in `prompts/`, optionally GPG-encrypted |
| Add OTP | Store a Base32 secret or compatible otpauth TOTP URI |
| Add API Secret | Store a GPG-encrypted key or token in `api/` |
| Add Password | Store encrypted username/password/URL/notes |

In search, **Enter** copies the selected value, **Cmd+Enter** pastes it into the previously focused app, and **Cmd+K** opens the other actions. Use **Cmd+R** to refresh the vault after changes in the terminal. Give each command an optional global shortcut in Raycast Settings → Extensions.

## How it works with Snip

The extension runs the installed `snip` command for all vault access and never reads or writes the vault files itself:

- `snip list "" --raw` builds the search list (names and encryption status only).
- `snip show <path> --raw` reads the selected entry, decrypting it if needed.
- `snip put <path> [--encrypt]` creates an entry. Its content is sent through stdin, so it never appears in the process list.

Entry types come from their folder:

- Normal snippets are copied as Snip prints them, without trailing newlines.
- Entries in `otp/` are treated as Base32 TOTP seeds. Codes are calculated locally (SHA1, six digits, 30 seconds), matching Snip's documented TOTP format. Raw OTP seeds are not displayed or copied. The add form also accepts default-parameter `otpauth://totp/...` URIs.
- `passwords/` entries use Snip's documented `username:`, `password:`, `url:`, `notes:` format. Notes are assumed to be last and may span lines.
- API secrets use the `api/` folder, the same one as `snip api`, so a key added in Raycast opens with `snip api <name>` and vice versa. Existing entries in `secrets/`, `apis/` and `api-keys/` are still listed, with their folder shown; they are not moved.
- `prompts/` entries are AI prompts, shared with `snip prompt`. If a prompt contains `@{name}` or `@{name defaults to value}` variables, a form asks for their values before copying or pasting. Placeholders with an `@shell` transformation are left unchanged.
- `snip api` and `snip prompt` are interactive and need a terminal, so the extension uses `list`, `show` and `put` on the same folders.

Outside `prompts/`, a snippet with variables is copied literally, including placeholders. This intentionally avoids executing shell transformations embedded in Snip snippets. The extension does not execute, sync, share, edit, or delete entries.

## Encryption and security

- Existing entries are not copied into Raycast's local storage or a separate database. Search loads only names, type and encryption status. Sensitive values are read only when requested.
- New OTPs, API secrets and passwords **require GPG encryption**, using the recipient set with `snip gpg_id`. Snip pipes the content straight to GPG, without a plaintext temporary file. If encryption fails the new entry is not written. New files are created with owner-only permissions; snippets and prompts can optionally be encrypted too.
- Existing files are never overwritten by the Add commands. Existing plaintext items are marked Plain. Existing GPG ciphertext is not modified.
- If you have not configured a GPG recipient in Snip, run `snip gpg_id YOUR_KEY_ID` in Terminal (replace with your own existing key ID). Unlocking a secret requires your existing private key and correctly configured GPG agent/pinentry. On macOS, a GUI pinentry such as pinentry-mac is useful when Raycast launches GPG outside a terminal.
- Copies of sensitive items use Raycast's concealed clipboard option to avoid storing them in Raycast Clipboard History. Direct paste uses Raycast's standard paste API, which does not provide the concealed flag; clipboard managers or the destination app may retain content. For sensitive entries, prefer concealed copy followed by manual paste if history is a concern. Other applications can still access clipboard content; avoid copying to untrusted apps.
- There are no network calls, secret logging, vault exports, or AI tools in the extension itself. Dependencies are downloaded during installation. Keep your GPG key and Snip directory private.

## Development / verification

```bash
npm run typecheck
npm run build
npm test
```

The tests run the repository's `snip.sh` with synthetic data in a temporary home and an isolated keyring, so your own vault is not used. The full GPG roundtrip test requires a working GPG agent and ability to create a Unix socket. To skip just that test in a restrictive environment, use `SNIP_TEST_SKIP_GPG=1 npm test`. Use `SNIP_TEST_TMPDIR` to override the temporary directory if needed.

The Raycast UI itself is not covered by the tests.

## Local smoke test

Before using real credentials, create a harmless test snippet and OTP from Raycast. Confirm they appear in `snip list "" --raw`, compare the current OTP with `snip otp show test-name` within the same 30-second window, and verify password fields with a dummy password. If your version of Snip differs from the documented file format, stop and adapt the integration rather than editing important entries.
