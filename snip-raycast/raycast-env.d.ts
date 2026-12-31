/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Snip Executable - Absolute path to the installed snip command, or snip if already on PATH. */
  "snipPath": string,
  /** GPG Executable - Absolute path to gpg, or gpg if already on PATH. */
  "gpgPath": string,
  /** Snippets Directory Override - Optional absolute path to the existing Snip snippets directory. Leave blank to use snip config snippets. */
  "snippetsPath"?: string,
  /** Snip Home Override - Optional absolute path to the Snip home directory containing .gpgid. Leave blank to use snip config home. */
  "homePath"?: string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `search` command */
  export type Search = ExtensionPreferences & {}
  /** Preferences accessible in the `snippets` command */
  export type Snippets = ExtensionPreferences & {}
  /** Preferences accessible in the `otp` command */
  export type Otp = ExtensionPreferences & {}
  /** Preferences accessible in the `secrets` command */
  export type Secrets = ExtensionPreferences & {}
  /** Preferences accessible in the `passwords` command */
  export type Passwords = ExtensionPreferences & {}
  /** Preferences accessible in the `add-snippet` command */
  export type AddSnippet = ExtensionPreferences & {}
  /** Preferences accessible in the `add-otp` command */
  export type AddOtp = ExtensionPreferences & {}
  /** Preferences accessible in the `add-secret` command */
  export type AddSecret = ExtensionPreferences & {}
  /** Preferences accessible in the `add-password` command */
  export type AddPassword = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `search` command */
  export type Search = {}
  /** Arguments passed to the `snippets` command */
  export type Snippets = {}
  /** Arguments passed to the `otp` command */
  export type Otp = {}
  /** Arguments passed to the `secrets` command */
  export type Secrets = {}
  /** Arguments passed to the `passwords` command */
  export type Passwords = {}
  /** Arguments passed to the `add-snippet` command */
  export type AddSnippet = {}
  /** Arguments passed to the `add-otp` command */
  export type AddOtp = {}
  /** Arguments passed to the `add-secret` command */
  export type AddSecret = {}
  /** Arguments passed to the `add-password` command */
  export type AddPassword = {}
}

