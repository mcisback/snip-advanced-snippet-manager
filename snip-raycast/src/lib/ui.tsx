import {
  Action, ActionPanel, Clipboard, Detail, Form, Icon, List, Toast,
  getPreferenceValues, openExtensionPreferences, popToRoot, showToast, useNavigation,
} from "@raycast/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { connect, createEntry, fillVariables, listEntries, normalizeSeed, otpCode, parsePassword, parseVariables, readEntry, serializePassword } from "./vault";
import type { Entry, Kind, Settings, Vault, PasswordFields } from "./vault";

const kinds: Kind[] = ["snippet", "prompt", "otp", "secret", "password"];
const labels: Record<Kind, string> = { snippet: "Snippets", prompt: "AI Prompts", otp: "OTPs", secret: "API Secrets", password: "Passwords" };
const singular: Record<Kind, string> = { snippet: "Snippet", prompt: "Prompt", otp: "OTP", secret: "API Secret", password: "Password" };
const icons = { snippet: Icon.Document, prompt: Icon.SpeechBubble, otp: Icon.Clock, secret: Icon.Key, password: Icon.Lock };
const isText = (kind: Kind) => kind === "snippet" || kind === "prompt";
const loadVault = () => connect(getPreferenceValues<Settings>());
const message = (error: unknown) => error instanceof Error ? error.message : "Something went wrong.";

async function failure(error: unknown) {
  await showToast({ style: Toast.Style.Failure, title: "Snip could not complete the action", message: message(error) });
}

async function transfer(value: string, paste: boolean, concealed: boolean) {
  if (!value) {
    await showToast({ style: Toast.Style.Failure, title: "This field is empty" });
    return;
  }
  if (paste) await Clipboard.paste(value);
  else {
    await Clipboard.copy(value, { concealed });
    await showToast({ style: Toast.Style.Success, title: "Copied to clipboard" });
  }
}

async function act(vault: Vault, entry: Entry, paste = false, field?: keyof PasswordFields) {
  const toast = await showToast({ style: Toast.Style.Animated, title: "Reading from Snip…" });
  try {
    const raw = await readEntry(vault, entry);
    const value = entry.kind === "otp" ? otpCode(raw)
      : entry.kind === "password" ? parsePassword(raw)[field || "password"]
      : raw;
    await toast.hide();
    await transfer(value, paste, entry.encrypted || !isText(entry.kind));
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Could not read entry";
    toast.message = message(error);
  }
}

function OtpDetail({ vault, entry }: { vault: Vault; entry: Entry }) {
  // Seed is loaded only when the user explicitly opens this view and is never rendered.
  const [seed, setSeed] = useState<string>();
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let alive = true;
    readEntry(vault, entry).then((value) => {
      if (alive) setSeed(normalizeSeed(value));
    }).catch((err) => { if (alive) setError(message(err)); });
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => { alive = false; clearInterval(timer); };
  }, [vault, entry]);
  const remaining = 30 - Math.floor(now / 1000) % 30;
  const code = seed ? otpCode(seed, now) : undefined;
  const copy = async (paste: boolean) => {
    if (!seed) return;
    try { await transfer(otpCode(seed), paste, true); } catch (error) { await failure(error); }
  };
  return <Detail
    isLoading={!seed && !error}
    markdown={error ? "Unable to generate a code. Check the entry and GPG settings." : code ? "# " + code.slice(0, 3) + " " + code.slice(3) + "\n\nValid for approximately **" + remaining + " seconds**." : "Unlocking OTP…"}
    actions={seed ? <ActionPanel>
      <Action title="Copy Current Code" icon={Icon.Clipboard} onAction={() => copy(false)} />
      <Action title="Paste Current Code" shortcut={{ modifiers: ["cmd"], key: "enter" }} onAction={() => copy(true)} />
    </ActionPanel> : undefined}
  />;
}

function PromptForm({ entry, content }: { entry: Entry; content: string }) {
  const { variables, skipped } = parseVariables(content);
  const submit = async (values: Record<string, string>, paste: boolean) => {
    try {
      const filled = fillVariables(content, new Map(variables.map((variable, index) => [variable.expression, values["variable" + index] ?? ""])));
      await transfer(filled, paste, entry.encrypted);
    } catch (error) { await failure(error); }
  };
  return <Form
    enableDrafts={false}
    navigationTitle={entry.name}
    actions={<ActionPanel>
      <Action.SubmitForm title="Copy Completed Prompt" icon={Icon.Clipboard} onSubmit={(values: Record<string, string>) => submit(values, false)} />
      <Action.SubmitForm title="Paste Completed Prompt" onSubmit={(values: Record<string, string>) => submit(values, true)} />
    </ActionPanel>}
  >
    {variables.map((variable, index) => <Form.TextArea key={variable.expression} id={"variable" + index} title={variable.name} defaultValue={variable.defaultValue} />)}
    {skipped.length > 0 && <Form.Description title="Left Unchanged" text={"Shell transformations are not executed: " + skipped.map(expression => "@{" + expression + "}").join(", ")} />}
  </Form>;
}

function SnippetDetail({ vault, entry }: { vault: Vault; entry: Entry }) {
  const [content, setContent] = useState<string>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    readEntry(vault, entry).then((value) => { if (alive) setContent(value); }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [vault, entry]);
  // Use a fence longer than every run of backticks to render literal content, not links/markup.
  const preview = (content || "").slice(0, 100_000);
  const fence = "`".repeat((preview.match(/`+/g) || []).reduce((max, run) => Math.max(max, run.length + 1), 3));
  return <Detail
    isLoading={content === undefined && !error}
    markdown={error ? "Unable to read this entry. Check your GPG settings." : content === undefined ? "Loading…" : fence + "\n" + preview + "\n" + fence + (content.length > preview.length ? "\n\nPreview truncated. Copy or paste to use the full text." : "")}
    actions={content !== undefined ? <ActionPanel>
      <Action title={"Copy Raw " + singular[entry.kind]} icon={Icon.Clipboard} onAction={() => act(vault, entry)} />
      <Action title={"Paste Raw " + singular[entry.kind]} shortcut={{ modifiers: ["cmd"], key: "enter" }} onAction={() => act(vault, entry, true)} />
    </ActionPanel> : undefined}
  />;
}

function AddActions({ onSaved, filter }: { onSaved: () => void; filter?: Kind }) {
  return <ActionPanel.Section title="Create Entry">
    {(filter ? [filter] : kinds).map((kind) =>
      <Action.Push key={kind} title={"Add " + singular[kind]} icon={Icon.Plus} target={<AddEntry kind={kind} onSaved={onSaved} />} />
    )}
  </ActionPanel.Section>;
}

function EntryActions({ vault, entry, refresh }: { vault: Vault; entry: Entry; refresh: () => void }) {
  const { push } = useNavigation();
  const usePrompt = async (paste: boolean) => {
    const toast = await showToast({ style: Toast.Style.Animated, title: "Reading from Snip…" });
    try {
      const content = await readEntry(vault, entry);
      await toast.hide();
      if (parseVariables(content).variables.length) push(<PromptForm entry={entry} content={content} />);
      else await transfer(content, paste, entry.encrypted);
    } catch (error) { await failure(error); }
  };
  const run = (paste: boolean) => entry.kind === "prompt" ? usePrompt(paste) : act(vault, entry, paste);
  const label = entry.kind === "prompt" ? "Prompt" : entry.kind === "otp" ? "Current Code" : entry.kind === "snippet" ? "Raw Snippet" : entry.kind === "secret" ? "API Secret" : "Password";
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action title={"Copy " + label} icon={Icon.Clipboard} onAction={() => run(false)} />
        <Action title={"Paste " + label} shortcut={{ modifiers: ["cmd"], key: "enter" }} onAction={() => run(true)} />
        {entry.kind === "otp" && <Action.Push title="Show Current Code" target={<OtpDetail vault={vault} entry={entry} />} />}
        {isText(entry.kind) && <Action.Push title={"Preview Raw " + singular[entry.kind]} target={<SnippetDetail vault={vault} entry={entry} />} />}
        {entry.kind === "password" && <>
          <Action title="Copy Username" shortcut={{ modifiers: ["cmd"], key: "u" }} onAction={() => act(vault, entry, false, "username")} />
          <Action title="Paste Username" onAction={() => act(vault, entry, true, "username")} />
          <Action title="Copy URL" onAction={() => act(vault, entry, false, "url")} />
          <Action title="Copy Notes" onAction={() => act(vault, entry, false, "notes")} />
        </>}
      </ActionPanel.Section>
      <AddActions filter={entry.kind} onSaved={refresh} />
      <ActionPanel.Section>
        <Action title="Refresh Vault" icon={Icon.ArrowClockwise} shortcut={{ modifiers: ["cmd"], key: "r" }} onAction={refresh} />
        <Action title="Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
      </ActionPanel.Section>
    </ActionPanel>
  );
}

export function SearchVault({ filter }: { filter?: Kind }) {
  const [vault, setVault] = useState<Vault>();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [query, setQuery] = useState("");
  const [selectedKind, setSelectedKind] = useState<Kind | "all">(filter || "all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError(undefined);
    try {
      const current = await loadVault();
      const items = await listEntries(current);
      if (generation.current === request) {
        setVault(current);
        setEntries(items);
      }
    } catch (err) {
      if (generation.current === request) {
        setVault(undefined);
        setEntries([]);
        setError(message(err));
      }
    } finally { if (generation.current === request) setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); return () => { generation.current++; }; }, [refresh]);

  const shown = entries.filter(entry => {
    if (selectedKind !== "all" && entry.kind !== selectedKind) return false;
    const haystack = (entry.name + " " + entry.relative + " " + labels[entry.kind] + (entry.encrypted ? " encrypted" : "")).toLowerCase();
    return query.toLowerCase().trim().split(/\s+/).every(word => haystack.includes(word));
  });
  const emptyActions = <ActionPanel>
    {!error && <AddActions filter={selectedKind === "all" ? undefined : selectedKind} onSaved={refresh} />}
    <Action title="Refresh Vault" icon={Icon.ArrowClockwise} onAction={refresh} />
    <Action title="Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
  </ActionPanel>;
  return <List
    isLoading={loading}
    filtering={false}
    searchBarPlaceholder={selectedKind === "all" ? "Search Snip by name or folder…" : "Search " + labels[selectedKind].toLowerCase() + "…"}
    searchText={query}
    onSearchTextChange={setQuery}
    searchBarAccessory={!filter ? <List.Dropdown tooltip="Entry Type" value={selectedKind} onChange={(value) => setSelectedKind(value as Kind | "all")}>
      <List.Dropdown.Item title="All Entries" value="all" />
      {kinds.map(kind => <List.Dropdown.Item key={kind} title={labels[kind]} value={kind} icon={icons[kind]} />)}
    </List.Dropdown> : undefined}
  >
    {!shown.length && <List.EmptyView icon={error ? Icon.Lock : Icon.MagnifyingGlass}
      title={error ? "Unable to connect to Snip" : "No matching entries"}
      description={error || "Try another search or add a new entry using the Actions menu."}
      actions={emptyActions} />}
    {vault && kinds.map(kind => {
      const items = shown.filter(entry => entry.kind === kind);
      if (items.length === 0) return null;
      return <List.Section key={kind} title={labels[kind]} subtitle={String(items.length)}>
        {items.map(entry => <List.Item
          key={entry.id}
          title={entry.name}
          subtitle={entry.kind === "snippet" ? undefined : entry.kind === "secret" ? entry.relative.split("/")[0] + "/" : labels[entry.kind]}
          icon={icons[entry.kind]}
          accessories={[{ icon: entry.encrypted ? Icon.Lock : Icon.Document, text: entry.encrypted ? "GPG" : "Plain" }]}
          actions={<EntryActions vault={vault} entry={entry} refresh={refresh} />}
        />)}
      </List.Section>;
    })}
  </List>;
}

type FormValues = { name: string; content?: string; sensitive?: string; encrypt?: boolean; username?: string; password?: string; url?: string; notes?: string };
export function AddEntry({ kind, onSaved }: { kind: Kind; onSaved?: () => void }) {
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const { pop } = useNavigation();
  async function submit(values: FormValues) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const name = values.name?.trim();
      if (!name) throw new Error("Enter an entry name.");
      const vault = await loadVault();
      const content = kind === "otp" ? normalizeSeed(values.sensitive || "") + "\n"
        : kind === "password" ? serializePassword({ username: values.username || "", password: values.password || "", url: values.url || "", notes: values.notes || "" })
        : kind === "secret" ? values.sensitive || ""
        : values.content || "";
      await createEntry(vault, kind, name, content, Boolean(values.encrypt));
      await showToast({ style: Toast.Style.Success, title: "Saved to Snip" });
      if (onSaved) { onSaved(); pop(); }
      else await popToRoot();
    } catch (error) { await failure(error); }
    finally { busy.current = false; setSaving(false); }
  }
  return <Form
    isLoading={saving}
    enableDrafts={false}
    navigationTitle={"Add " + singular[kind]}
    actions={<ActionPanel><Action.SubmitForm title={"Save " + singular[kind]} icon={Icon.Plus} onSubmit={submit} /></ActionPanel>}
  >
    <Form.TextField id="name" title="Name" placeholder={kind === "snippet" ? "docker/compose/up" : kind === "prompt" ? "code/review" : kind === "secret" ? "openai/key" : "github/personal"} />
    {isText(kind) && <>
      <Form.TextArea id="content" title={singular[kind]} placeholder={kind === "prompt" ? "Review this @{language defaults to Bash} code" : "Paste or type your snippet"} />
      <Form.Checkbox id="encrypt" title="Encryption" label="Encrypt with Snip's GPG key" defaultValue={false} />
    </>}
    {kind === "otp" && <Form.PasswordField id="sensitive" title="OTP Secret" placeholder="Base32 seed or otpauth:// URI" />}
    {kind === "secret" && <Form.PasswordField id="sensitive" title="API Key or Token" placeholder="Enter your secret" />}
    {kind === "password" && <>
      <Form.TextField id="username" title="Username" />
      <Form.PasswordField id="password" title="Password" />
      <Form.TextField id="url" title="Website" placeholder="https://example.com" />
      <Form.TextArea id="notes" title="Notes" />
    </>}
    {!isText(kind) && <Form.Description text="Encrypted with your existing Snip GPG key. Existing entries are never overwritten." />}
  </Form>;
}
