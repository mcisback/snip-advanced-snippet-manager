# Snip - Advanced Snippet Manager

## Written in Bash

A powerful command-line snippet manager for storing, organizing, and executing
code snippets and commands with support for encryption,
variables with default values, OTP codes,
and multiple interfaces (CLI, fzf, rofi).

## Features

- **Snippet Management**: Create, edit, delete, list, and search snippets
- **Variable Substitution**: Use `@{varName}` placeholders for dynamic values with optional defaults
- **GPG Encryption**: Encrypt sensitive snippets with GPG
- **OTP Support**: Store and generate TOTP codes for 2FA
- **Password Management**: Store and manage passwords with username, URL, and notes
- **Secrets Management**: Store and encrypt sensitive data like API keys, passwords, etc...
- **AI Prompts**: Store and reuse AI prompts with variable support
- **Multiple Interfaces**: CLI, fzf search, and rofi integration
- **Raycast Extension**: Search, copy, paste, and add entries from Raycast on macOS
- **Git Sync**: Version control and sync snippets across devices
- **Share Snippets**: Quick sharing via termbin.com
- **Execution Preview**: Preview and confirm before running snippets
- **Health Check**: Check required dependencies
- **Cross-Platform**: Works on macOS and Linux

## Installation

1. Clone this repository or download the script
2. Make it executable:

```bash
chmod +x snip.sh
```

3. Move to your PATH (optional):

```bash
sudo mv snip.sh /usr/local/bin/snip
```

## Dependencies

### Required

- `bash`
- `gpg` - For encryption features
- `gum` - For interactive prompts ([install here](https://github.com/charmbracelet/gum))
- `fzf` - For interactive snippet search ([install here](https://github.com/junegunn/fzf))
- `bat` - For syntax-highlighted preview ([install here](https://github.com/sharkdp/bat))

### Optional

- `rofi` - For GUI snippet selection
- `tree` - For directory listing
- `git` - For sync functionality
- `oathtool` - For OTP/TOTP code generation
- `nc` - For sharing snippets via termbin.com
- `notify-send` - For desktop notifications in rofi
- `pbcopy` - For clipboard support in rofi and interactive search (Linux requires a compatible wrapper)

### Check Dependencies

Run the health check to check required tools:

```bash
snip doctor
```

This will show:

- ✅ Installed tools
- ⚠️ Missing tools with installation links

## Configuration

On first run, snip creates:

- `~/.snip/` - Main directory
- `~/.snip/snippets/` - Snippets storage
- `~/.snip/.env` - Configuration file

The `~/.snip/.gpgid` file is created when you configure a GPG key.

### Default Configuration

The `.env` file contains:

```bash
EDITOR=vim
```

You can customize settings:

```bash
snip config edit
```

Available config commands:

- `snip config home` - Print snip home path
- `snip config snippets` - Print snippets directory
- `snip config dotenv` - Print config file path
- `snip config editor` - Print current editor executable path
- `snip config edit` - Edit configuration file

## Usage

### Basic Commands

| Command    | Shortcut | Description                                    |
| ---------- | -------- | ---------------------------------------------- |
| `help`     | `h`      | Display help information                       |
| `doctor`   | `doc`    | Check required dependencies                    |
| `add`      | `a`      | Create a new snippet                           |
| `edit`     | `e`      | Edit an existing snippet                       |
| `del`      | `d`      | Delete a snippet                               |
| `list`     | `ls`     | List snippets in a directory                   |
| `search`   | `fzf`    | Search snippets interactively                  |
| `show`     | `s`      | Display a snippet with variable substitution   |
| `raw`      | `rw`     | Show snippet without variable parsing          |
| `run`      | `r`      | Execute a snippet                              |
| `share`    | `shr`    | Share snippet via termbin                      |
| `sync`     | `u`      | Sync with git repository                       |
| `config`   | `c`      | Manage configuration                           |
| `runrofi`  | `rf`     | Run rofi interface                             |
| `gpg_id`   | `gi`     | Set GPG ID for encryption                      |
| `encrypt`  | `enc`    | Encrypt a snippet                              |
| `decrypt`  | `dec`    | Decrypt a snippet to stdout                    |
| `otp`      | `otp`    | Manage OTP/TOTP codes                          |
| `password` | `psw`    | Manage passwords with username, URL, and notes |
| `api`      | `api`    | Create or show API keys in the api folder      |
| `prompt`   | `pm`     | Create or show AI prompts with variables       |
| `put`      | `put`    | Create a snippet from stdin, without prompts   |

### Examples

#### Creating Snippets

```bash
# Create a simple snippet
snip add docker/ps
# Prompts for snippet path if not provided
# Choose between inline input or opening editor

# Create nested snippet
snip add git/workflows/deploy

# Add with inline content
snip add kubernetes/pods
# Choose "inline" then enter content
```

Adding an existing snippet with inline input overwrites its content.

#### Creating Snippets From Stdin

Use `put` in scripts and other tools. It reads the content from stdin and
never asks questions:

```bash
# Create a snippet from a command's output or a file
echo "docker ps -a" | snip put docker/ps-all
snip put deploy/script < deploy.sh

# Create an encrypted entry (requires a GPG ID)
pbpaste | snip put api/openai/key --encrypt
```

With `--encrypt`, the content is piped straight to GPG and no plaintext file
is written. `put` never overwrites: it fails if a plain or encrypted snippet
with the same path already exists.

#### Viewing Snippets

```bash
# Show a snippet (with variable substitution)
snip show docker/ps

# Show without variable substitution
snip raw docker/ps
# Or
snip show docker/ps --raw

# Copy snippet to clipboard (raw, without variable substitution)
snip show docker/ps --copy

# List all snippets in a directory
snip list docker

# List snippet paths without tree output
snip list docker --raw

# List all snippet paths without tree output
snip list "" --raw
# Output:
# [---] docker/ps
# [ENC] api/openai/key

# Print only the paths, without the encryption marker
snip list "" --raw | cut -c7-

# Show snippet from a directory (opens fzf picker)
snip show docker/
```

#### Interactive Search

```bash
# Search and choose an action
snip search

# Search with preview
snip fzf

# Search with an initial query
snip search docker

# Search and edit
snip search "" edit

# Search and show
snip search "" show

# Search and delete
snip search "" delete

# Search and run
snip search "" run

# Search and copy to clipboard
snip search "" copy-to-clipboard

# Search with a query and a specific action
snip search docker show
```

The search command accepts an optional query followed by an action.
If no action is provided, an interactive menu is displayed.

Any first argument containing a `/` (for example `snip docker/ps`) is
also treated as a search query, so you can jump straight to a snippet path.

#### Editing Snippets

```bash
# Edit a specific snippet
snip edit docker/ps

# Edit via interactive search (no argument opens fzf)
snip edit

# Edit encrypted snippet (auto-detects .gpg files)
snip edit secrets/db-password
# Opens in temp file, encrypts on save
# Press Ctrl-C to exit encrypted edit mode
```

Use the logical snippet path without the `.gpg` extension when editing
encrypted snippets.

#### Running Snippets

```bash
# Run a snippet (prompts for confirmation)
snip run docker/cleanup

# The script will:
# 1. Read the snippet
# 2. Prompt for any variables
# 3. Show the final command
# 4. Wait for CTRL-R to execute (or any key to cancel)
```

### Variable Substitution

Snippets can contain variables using the syntax `@{varName}`:

```bash
# Example snippet: docker/run
docker run -d \
  --name @{container_name} \
  -p @{port}:@{port} \
  @{image_name}
```

When you show or run this snippet, you'll be prompted for:

- `container_name`
- `port`
- `image_name`

Each identical placeholder expression is only prompted once, and all
instances are replaced with the same value.

#### Default Values

You can specify default values for variables using the `defaults to` syntax:

```bash
# Example snippet: docker/run-with-defaults
docker run -d \
  --name @{container_name defaults to my-app} \
  -p @{port defaults to 8080}:@{port defaults to 8080} \
  @{image_name defaults to nginx:latest}
```

When prompted, the default value will be pre-filled. Simply press Enter to accept the default, or type a new value to override it.

**Default value syntax:**

- `@{varName defaults to defaultValue}` - Variable with a default
- The default value appears after the `defaults to` delimiter
- Spaces are preserved in default values

**Example with complex defaults:**

```bash
# Snippet: deploy/kubernetes
kubectl apply -f @{manifest defaults to deployment.yaml}
kubectl rollout status deployment/@{app_name defaults to my-application}
```

#### Variable Transformations

Variables can also be processed through external commands using the `@shell` syntax:

```bash
# Convert the input to uppercase
echo @{name|@shell`tr a-z A-Z`}

# Combine a default value with a transformation
echo @{name defaults to hello|@shell`tr a-z A-Z`}
```

The input is passed to the specified command, and its output replaces the
placeholder.

Transformations are executed during variable substitution, including when
using `snip show`. Only use trusted commands.

### Encryption

#### Create a New GPG Key

1. Run `gpg --full-generate-key`
2. Select RSA and RSA
3. Choose 4096-bit key size
4. Set expiration (recommended: 1 year)
5. Enter your name and email
6. Set a strong passphrase
7. View your key with `gpg --list-keys`
8. Copy your key ID

To see your newly created key, run:

```bash
gpg --list-keys
```

You'll see output like:

```
pub   rsa4096 2026-01-02 [SC] [expires: 2027-01-02]
      A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0
uid           [ultimate] John Doe <john.doe@example.com>
sub   rsa4096 2026-01-02 [E] [expires: 2027-01-02]
```

The key fingerprint is the long hexadecimal string:
`A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0`

**Remember:** Keep your private key and passphrase secure. Never share your private key with anyone.

#### Setup GPG Encryption

```bash
# Set your GPG ID
snip gpg_id A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0

# View current GPG ID
snip gpg_id
```

#### Encrypt/Decrypt Snippets

```bash
# Encrypt a snippet
snip encrypt secrets/db-password
# Creates secrets/db-password.gpg and removes original

# Decrypt and view
snip show secrets/db-password
# Automatically detects .gpg extension

# Decrypt to stdout
snip decrypt secrets/db-password

# Edit encrypted snippet
snip edit secrets/db-password
# Opens in temp file, auto-saves encrypted version
# Watch for file changes and re-encrypt on save
# Press Ctrl-C to exit
```

The `decrypt` command prints the decrypted content without removing or
replacing the encrypted file.

**Warning:** The current encryption implementation removes the original
file even if GPG fails. Keep a secure backup before encrypting or editing
important snippets.

#### Store Secrets

```bash
# Create an encrypted secret from the clipboard (macOS)
pbpaste | snip put secrets/db-password --encrypt

# View decrypted content
snip show secrets/db-password
# Or
snip raw secrets/db-password
```

For API keys, use the `api/` folder instead. See
[API Key Management](#api-key-management).

### OTP/TOTP Management

Snip includes built-in support for managing TOTP (Time-based One-Time Password) codes for two-factor authentication.

#### OTP Commands

| Action | Command                   | Description                                         |
| ------ | ------------------------- | --------------------------------------------------- |
| Create | `snip otp myservice`      | Create new OTP secret or show an existing TOTP code |
| Show   | `snip otp show myservice` | Show current TOTP code                              |
| Edit   | `snip otp edit myservice` | Edit OTP secret                                     |
| Delete | `snip otp del myservice`  | Delete OTP secret                                   |

**Note:** When no action is specified, `show` is the default behavior.
If the specified entry does not exist, snip prompts you to create it.

#### Create OTP Code

```bash
# Create new OTP secret
snip otp myservice
# Prompts for Base32 OTP secret
# Asks if you want to encrypt it

# Create OTP in subfolder
snip otp github/personal
```

#### View OTP Code

```bash
# Show current TOTP code (explicit action)
snip otp show myservice
# Outputs: 123456

# Show current TOTP code (implicit, same as above)
snip otp myservice

# Interactive selection (no argument)
snip otp
# Opens fzf to select from available OTP secrets
```

#### Edit OTP Secret

```bash
# Edit OTP secret
snip otp edit myservice

# Edit encrypted OTP
snip otp edit github/personal
# Decrypts, allows editing, re-encrypts on save
```

#### Delete OTP

```bash
# Delete OTP secret
snip otp del myservice

# Delete encrypted OTP
snip otp del github/personal
# Removes the .gpg file
```

**Note:** OTP secrets are stored in `~/.snip/snippets/otp/` and can be encrypted for additional security.

### Password Management

Snip includes built-in password management functionality to store
credentials with username, password, URL, and notes, with optional GPG
encryption.

#### Password Commands

| Action        | Command                           | Description                                    |
| ------------- | --------------------------------- | ---------------------------------------------- |
| Create        | `snip password myservice`         | Create new password entry or show existing one |
| Show All      | `snip password show myservice`    | Show all password fields                       |
| Show Password | `snip password show -p myservice` | Show only password                             |
| Show Username | `snip password show -u myservice` | Show only username                             |
| Show URL      | `snip password show -l myservice` | Show only URL                                  |
| Show Notes    | `snip password show -n myservice` | Show only notes                                |
| Edit          | `snip password edit myservice`    | Edit password entry                            |
| Delete        | `snip password del myservice`     | Delete password entry                          |

**Note:** When no action is specified, `show` is the default behavior.
If the specified entry does not exist, snip prompts you to create it.

#### Create Password Entry

```bash
# Create new password
snip password myservice
# Prompts for:
# - Username
# - Password
# - URL
# - Notes (multi-line)
# Asks if you want to encrypt it

# Create password in subfolder
snip password github/personal
```

#### View Password

```bash
# Show all fields (explicit action)
snip password show myservice
# Output:
# username:john.doe
# password:secretpass123
# url:https://example.com
# notes:My notes here

# Show all fields (implicit, same as above)
snip password myservice

# Show only password
snip password show -p myservice
# Output: secretpass123

# Show only username
snip password show -u myservice
# Output: john.doe

# Show only URL
snip password show -l myservice
# Output: https://example.com

# Show only notes
snip password show -n myservice
# Output: My notes here

# Interactive selection (no argument)
snip password
# Opens fzf to select from available passwords
```

#### Edit Password

```bash
# Edit password entry
snip password edit myservice
# Prompts to edit each field (username, password, URL, notes)

# Edit encrypted password
snip password edit github/personal
# Decrypts, prompts to edit, re-encrypts on save
```

#### Delete Password

```bash
# Delete password entry
snip password del myservice

# Delete encrypted password
snip password del github/personal
# Removes the .gpg file
```

**Note:** Password entries are stored in `~/.snip/snippets/passwords/` and can be encrypted for additional security.

### API Key Management

Snip provides a shorthand for creating and viewing API keys stored in the
`~/.snip/snippets/api/` directory.

```bash
# Create a new API key, or show it if it already exists
snip api openai/key

# Interactive selection (no argument)
snip api
# Opens fzf with "api" as the initial query, then choose:
# show, copy-to-clipboard, edit, or delete

# Encrypt an API key
snip encrypt api/openai/key

# Show the encrypted API key (auto-decrypts)
snip api openai/key
```

**Note:** Encrypted API keys are detected and decrypted automatically.

### AI Prompts

Store reusable AI prompts in the `~/.snip/snippets/prompts/` directory.
Prompts support the same [variable substitution](#variable-substitution) as
other snippets, including defaults and transformations.

```bash
# Create a new prompt, or show it if it already exists
snip prompt code/review
# Or
snip pm code/review

# Interactive selection (no argument)
snip prompt
# Opens fzf with "prompts" as the initial query, then choose:
# show, copy-to-clipboard, edit, or delete
```

Example prompt:

```text
Review this @{language defaults to Bash} code, focusing on @{focus defaults to security}.
```

When you show or copy the prompt from the menu, snip asks for each variable
and outputs the completed text.

**Note:** Encrypted prompts are detected and decrypted automatically.

### Sharing Snippets

```bash
# Share a snippet (gets a termbin.com URL)
snip share docker/compose/up
# Returns: http://termbin.com/xxxxx

# Share from directory (opens fzf picker)
snip share docker/

# Encrypted snippets prompt for confirmation
snip share passwords/config
# Asks for confirmation before sharing unencrypted content
```

Only share non-sensitive snippets. Content is uploaded to an external
service and is not encrypted.

### Git Sync

```bash
# Initialize git repository first
cd ~/.snip
git init
git remote add origin <your-repo-url>
git branch -M main
git add .
git commit -m "Initial commit"
git push -u origin main

# Sync snippets (auto-commit and push)
snip sync
# Uses the commit message: "Updated Snippets"
```

The sync command stages all files in `~/.snip`, commits, and pushes them
to the configured remote. It does not pull remote changes.

Custom commit messages are not currently supported.
Review your `.gitignore` and repository contents before syncing sensitive data.

### Rofi Integration

For GUI-based snippet selection (requires rofi):

```bash
# Copy snippet to clipboard (default)
snip runrofi
# Or explicitly
snip runrofi --copy
snip runrofi -c

# Edit snippet via rofi
snip runrofi --edit
snip runrofi -e

# Add new snippet via rofi
snip runrofi --add
snip runrofi -a
```

Set custom rofi theme:

```bash
# In ~/.snip/.env
ROFI_USER_THEME=/path/to/your/theme.rasi
```

Rofi copy and edit operate directly on stored files without decrypting
them or substituting variables. Use `snip show` or `snip edit` for
encrypted snippets.

## Copy To Clipboard

**Note:** The clipboard functions use `pbcopy` (macOS).
On Linux, you can create a compatible executable using `xclip`.

**On Linux:**

```bash
mkdir -p ~/.local/bin

cat > ~/.local/bin/pbcopy <<'EOF'
#!/bin/sh
exec xclip -selection clipboard
EOF

chmod +x ~/.local/bin/pbcopy
```

Make sure `~/.local/bin` is included in your PATH.

## Snippet Organization

Organize snippets in directories for better management:

```bash
~/.snip/snippets/
├── docker/
│   ├── ps
│   ├── cleanup
│   └── compose/
│       ├── up
│       └── down
├── git/
│   ├── rebase
│   └── workflows/
│       └── deploy
├── kubernetes/
│   ├── pods
│   └── services
├── otp/
│   ├── github.gpg
│   ├── google.gpg
│   └── aws.gpg
├── passwords/
│   ├── github.gpg
│   ├── google.gpg
│   └── work-email.gpg
├── api/
│   ├── openai.gpg
│   └── github.gpg
├── prompts/
│   └── code/
│       └── review
└── secrets/
    ├── db-password.gpg
    └── tokens.gpg
```

## Advanced Usage

### Working with Directories

```bash
# Show snippet from a directory (opens fzf picker)
snip show docker/

# Edit a specific snippet within a directory
snip edit kubernetes/pods

# Search within a category and edit
snip search kubernetes edit

# Delete entire directory
snip del docker/
# Prompts for confirmation before deleting directory

# List directory tree
snip list docker/

# List only snippets, without the tree
snip list docker/ --raw
```

### Script Integration

```bash
# Get unencrypted snippet content programmatically
snippet_content=$(cat "$(snip config snippets)/docker/ps")

# Preview and execute a snippet
snip run deployment/prod

# Get OTP in script (existing entry)
otp_code=$(snip otp github)
curl -H "X-OTP: $otp_code" https://api.example.com
```

The `raw` command (and `show --raw`) skips variable substitution and
prints the snippet verbatim, without syntax highlighting. Use it for
non-interactive reads. Encrypted snippets are decrypted first, and the command
exits with an error if decryption fails.

### Encrypted Workflow

```bash
# Complete encrypted workflow
pbpaste | snip put secrets/db-password --encrypt

# Edit encrypted secret
snip edit secrets/db-password
# Opens temp file, auto-saves encrypted
# Ctrl-C to exit

# Use in script
DB_PASS=$(snip show secrets/db-password --raw)
```

## Security Notes

1. **Encryption**: Encrypted snippets use GPG and require your GPG key
2. **Sharing**: Warning when sharing encrypted snippets
3. **Execution**: `run` command requires confirmation (CTRL-R) before execution, but variable transformations run before confirmation
4. **OTP Secrets**: Consider encrypting OTP secrets for additional security
5. **Encrypted Editing**: Temporary decrypted files are used during editing and are not automatically cleaned up
6. **Configuration**: The `.env` file is sourced as Bash code; only use trusted configuration files
7. **Backups**: Encryption failures can result in data loss; keep secure backups of important snippets
8. **Deletion**: Individual snippets are deleted immediately, while directory deletion requires confirmation

## Troubleshooting

### Editor Not Found

```bash
# Set your preferred editor
echo "EDITOR=nano" >> ~/.snip/.env
# Or
snip config edit
```

### GPG Errors

```bash
# Verify GPG ID is set
snip gpg_id

# List available GPG keys
gpg --list-keys

# Set GPG ID
snip gpg_id YOUR_KEY_ID
```

### Missing Dependencies

```bash
# Check what's missing
snip doctor

# Install on Ubuntu/Debian
sudo apt install fzf bat tree gpg

# Install on macOS
brew install fzf bat tree gnupg gum

# Install gum
brew install gum
# Or see: https://github.com/charmbracelet/gum
```

Some Linux distributions install `bat` as `batcat`. Make sure the `bat`
executable is available in your PATH.

### OTP Not Working

```bash
# Install oathtool
# Ubuntu/Debian
sudo apt install oathtool

# macOS
brew install oath-toolkit
```

### Encrypted Edit Not Saving

- Ensure you have write permissions to `~/.snip/snippets/`
- Check that your GPG key is properly configured
- Verify the GPG ID matches your key: `snip gpg_id`

### Platform-Specific Issues

**macOS:**

- Uses `stat -f %m` for file modification time
- Uses `pbcopy` for clipboard in rofi mode

**Linux:**

- Uses `stat -c %Y` for file modification time
- Requires a `pbcopy`-compatible executable for clipboard support

## Tips & Tricks

1. **Quick Access**: Create shell aliases:

   ```bash
   alias s='snip'
   alias sr='snip run'
   alias sf='snip search'
   alias se='snip edit'
   alias sotp='snip otp'
   alias spsw='snip password'
   ```

2. **Template Snippets with Defaults**:

   ```bash
   # Snippet: projects/new
   mkdir -p @{project_name}/{src,tests,docs}
   cd @{project_name}
   git init
   echo "# @{project_name}" > README.md
   npm init -y
   echo "node_modules" > .gitignore
   code @{editor_flags defaults to .}
   ```

3. **Backup**: Regular sync keeps snippets versioned:

   ```bash
   # Add to cron (every 6 hours)
   0 */6 * * * snip sync
   ```

   Make sure the required PATH and Git authentication are available
   in your cron environment.

4. **Categories**: Use consistent naming for easy searching:

   ```bash
   snip search docker    # Search with docker as initial query
   snip list kubernetes  # List all k8s snippets
   ```

5. **Encrypted OTP**: Store 2FA codes securely:

   ```bash
   snip otp github
   # Choose to encrypt when prompted
   # Later: snip otp github outputs current code
   ```

6. **Password Management**: Store credentials with full details:

   ```bash
   snip password github
   # Enter username, password, URL, and notes
   # Choose to encrypt when prompted
   # Later: snip password show -p github outputs just the password
   ```

7. **Complex Variables with Defaults**: Chain snippets with sensible defaults:

   ```bash
   # Snippet: deploy/app
   IMAGE=@{docker_image defaults to myapp}
   TAG=@{version defaults to latest}
   REPLICAS=@{replicas defaults to 3}
   kubectl set image deployment/@{app_name defaults to web} app=$IMAGE:$TAG
   kubectl scale deployment/@{app_name defaults to web} --replicas=$REPLICAS
   ```

8. **Interactive Editing**: Use fzf for quick access:

   ```bash
   snip search "" edit
   # Opens fzf, select snippet, edit immediately
   ```

9. **Deletion**: Preview before deleting:

   ```bash
   snip del
   # Opens fzf with preview, select to delete
   # Individual files are deleted immediately
   # Directories require confirmation
   ```

## Common Workflows

### Managing Passwords

```bash
# Store encrypted password
snip password github/work
# Enter username, password, URL, and notes
# Choose to encrypt

# Get password in scripts
GITHUB_USER=$(snip password show -u github/work)
GITHUB_PASS=$(snip password show -p github/work)

# Or just view all details
snip password show github/work
```

### Managing API Keys

```bash
# Store an encrypted API key from the clipboard (macOS)
pbpaste | snip put api/openai/key --encrypt

# Show it
snip api openai/key

# Use in scripts
API_KEY=$(snip api openai/key)
# Or
API_KEY=$(snip show api/openai/key --raw)
curl -H "Authorization: Bearer $API_KEY" https://api.openai.com
```

Both return the same key. The difference is what happens when the key doesn't
exist:

- `snip api openai/key` starts creating it and waits for your input.
- `snip show api/openai/key --raw` stops with an error, so it is the safer
  choice for unattended scripts such as cron jobs.

### Quick Commands

```bash
# Store frequently used commands
snip add docker/cleanup
# Content: docker system prune -af --volumes

# Run with one command
snip run docker/cleanup
```

### Project Templates

```bash
# Create project template with variables and defaults
snip add templates/react-app
# Content:
# npx create-react-app @{app_name defaults to my-app}
# cd @{app_name defaults to my-app}
# npm install @{dependencies defaults to axios}

# Use template
snip run templates/react-app
# Prompts with pre-filled defaults for: app_name, dependencies
```

### SSH Connection Manager

```bash
# Create SSH snippets with defaults
snip add ssh/production
# Content:
# ssh @{user defaults to deploy}@@{host defaults to prod.example.com} -p @{port defaults to 22}

# Quick connect
snip run ssh/production
```

## File Structure

```bash
~/.snip/
├── .env                # Configuration file
├── .gpgid              # GPG key ID for encryption (optional)
├── .git/               # Git repository (optional)
└── snippets/           # All snippets
    ├── docker/
    │   ├── ps
    │   └── cleanup
    ├── api/
    │   └── openai.gpg   # Encrypted API keys
    ├── prompts/
    │   └── review       # AI prompts
    ├── secrets/
    │   └── db-password.gpg  # Other encrypted secrets
    ├── otp/
    │   └── github.gpg   # Encrypted OTP secrets
    └── passwords/
        └── github.gpg   # Encrypted password entries
```

## Raycast Extension

The [`snip-raycast`](./snip-raycast) folder contains a Raycast extension for
searching, copying, pasting, and adding snippets, AI prompts, API keys, OTP
codes, and passwords. It runs your installed `snip` command, so Raycast and the
terminal share the same entries.

### Requirements

- macOS with [Raycast](https://www.raycast.com/)
- Node.js 22.22.2 or newer, with npm
- `snip` installed from this version or newer (the extension needs `put`)
- `gpg` with a GPG ID set, for encrypted entries ([setup](#setup-gpg-encryption))

### Install the Extension

1. Check that `snip` is up to date. Each entry should start with `[ENC]` or `[---]`:

   ```bash
   snip list "" --raw
   ```

2. From the Snip repository, install the dependencies and start the extension:

   ```bash
   cd snip-raycast
   npm ci
   npm run dev
   ```

3. Open Raycast and run **Search Snip**. Raycast may ask you to sign in the
   first time.

4. Once the commands appear in Raycast, stop `npm run dev` with Ctrl-C. The
   extension stays installed.

To update it later, pull the latest changes and repeat step 2.

### Raycast Cannot Find Snip

Raycast does not use your shell's PATH. The extension looks in the Homebrew
folders, `/usr/local/bin`, `~/.local/bin`, and `~/bin`. If `snip` is somewhere
else, get its path:

```bash
command -v snip
```

Then open the extension preferences in Raycast and paste the path into
**Snip Executable**. `gpg` must also be in one of the folders above.

If decryption fails only in Raycast, GPG may be unable to ask for your
passphrase without a terminal. Installing a graphical prompt such as
`pinentry-mac` and setting it as the `pinentry-program` in
`~/.gnupg/gpg-agent.conf` usually fixes this.

See the [extension README](./snip-raycast/README.md) for all commands,
shortcuts, and security details.

## Agent Skills

Snip includes a [`SKILL.md`](./skills/snip/SKILL.md) following the
[Agent Skills](https://agentskills.io/) format, allowing compatible AI
agents to discover, create, update, and reuse snippets from your local library.

To install the skill, copy `SKILL.md` into your agent's skills directory.
For example, from the Snip repository:

```bash
# Claude Code
mkdir -p ~/.claude/skills/snip
cp SKILL.md ~/.claude/skills/snip/

# OpenAI Codex
mkdir -p ~/.agents/skills/snip
cp SKILL.md ~/.agents/skills/snip/
```

For other compatible agents, use their respective skills directory.
Make sure `snip` is installed and accessible in the agent's environment.

Once installed, you can use natural language to interact with your snippets:

```text
Find my Docker snippets using Snip.

Save this React hook as react/hooks/use-debounce.

Use my existing React component template to create a ProductCard component.
```

The skill uses Snip's existing CLI and local storage, without requiring
an additional service or MCP server.

### Install it on WARP

If you use [WARP TERMINAL](https://github.com/warpdotdev/warp)

You can install it with:

```bash
npx skills add . --skill snip --agent warp -g
```

Or manually with:

```bash
mkdir -p ~/.warp/skills/snip
cp SKILL.md ~/.warp/skills/snip/
```

## Contributing

Contributions are welcome! Please feel free to submit issues or pull requests.

## License

This script is provided as-is for personal and commercial use.

## Changelog

### Latest Version

- ✅ Added a Raycast extension for macOS
- ✅ Added `put` command for creating snippets from stdin, with optional encryption
- ✅ `list` now marks each entry as encrypted (`[ENC]`) or plain (`[---]`)
- ✅ `show` now fails with an error when decryption fails
- ✅ Added `prompt` command (`pm`) for storing and reusing AI prompts with variables
- ✅ `api` now creates missing keys and opens an interactive picker when no path is given
- ✅ Added `api` command for viewing API keys from the api folder
- ✅ Added password management with username, password, URL, and notes fields
- ✅ Added password show flags (-p, -u, -l, -n) for selective field display
- ✅ Added variable default values with `@{var defaults to value}` syntax
- ✅ Added OTP/TOTP support for 2FA codes with show/edit/del actions
- ✅ Added `doctor` command to check dependencies
- ✅ Improved encrypted snippet editing with auto-save
- ✅ Enhanced error handling with `gum` integration
- ✅ Better platform detection (macOS/Linux)
- ✅ Interactive prompts with `gum`
- ✅ Improved search with better fzf integration
- ✅ Enhanced encrypted file handling
- ✅ Better directory deletion with confirmation

## Resources

- [fzf - Fuzzy Finder](https://github.com/junegunn/fzf)
- [bat - Cat Clone with Syntax Highlighting](https://github.com/sharkdp/bat)
- [gum - Interactive CLI Tool](https://github.com/charmbracelet/gum)
- [GPG Documentation](https://www.gnupg.org/documentation/)
- [OATH Toolkit](https://www.nongnu.org/oath-toolkit/)
