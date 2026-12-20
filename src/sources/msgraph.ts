import type { SourceContext } from "./types.js";
import { getEnv } from "../instance/env-core.js";

/**
 * Microsoft Graph / OneDrive, read-only, via OAuth refresh token — the
 * instance's filing cabinet. Pure fetch + Web platform (this module runs on
 * Workers: the beat inlines a cabinet listing into agent prompts).
 *
 * Env contract (names only; values live in Worker secrets / instance .env):
 * - MSGRAPH_CLIENT_ID      required — the app registration's client id
 * - MSGRAPH_REFRESH_TOKEN  required — delegated consent, read scopes only
 * - MSGRAPH_CLIENT_SECRET  optional — absent for public clients (device-code
 *                          consent needs no secret; the refresh grant then
 *                          authenticates by client_id alone)
 * - MSGRAPH_TENANT         optional — Entra tenant id/domain; default "common"
 * - MSGRAPH_DRIVE_ID       optional — a specific drive (e.g. a SharePoint
 *                          library); default the consenting user's OneDrive
 * - MSGRAPH_CABINET_PATH   optional — folder path under the drive root that
 *                          IS the cabinet; default the drive root
 * - MSGRAPH_SCOPE          optional — default "Files.Read.All offline_access"
 *                          (read-only superset that can follow shortcuts into
 *                          shared libraries; never request a write scope)
 *
 * Production runtimes inject a persistent credential manager through
 * SourceContext.msGraphToken. The configured refresh token bootstraps that
 * store; replacing it after re-consent starts a new rotation chain.
 */

const LOGIN_BASE = "https://login.microsoftonline.com";
const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
const DEFAULT_SCOPE = "https://graph.microsoft.com/Files.Read.All offline_access";
const PAGE_SIZE = 200;
const SELECT = "id,name,size,folder,file,lastModifiedDateTime,remoteItem";

export function assertMsGraphConfigured(ctx: SourceContext): void {
  for (const key of ["MSGRAPH_CLIENT_ID", "MSGRAPH_REFRESH_TOKEN"]) {
    if (!getEnv(ctx.env, key)) throw new Error(`msgraph source: ${key} is not set`);
  }
}

export function msGraphConfigured(ctx: SourceContext): boolean {
  return Boolean(getEnv(ctx.env, "MSGRAPH_CLIENT_ID") && getEnv(ctx.env, "MSGRAPH_REFRESH_TOKEN"));
}

export async function msGraphAccessToken(ctx: SourceContext): Promise<string> {
  if (ctx.msGraphToken) return ctx.msGraphToken();
  return (await redeemMsGraphToken(ctx, getEnv(ctx.env, "MSGRAPH_REFRESH_TOKEN") ?? "")).access_token;
}

export interface MsGraphTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

/** Exchange only: persistence and concurrency are owned by the runtime manager. */
export async function redeemMsGraphToken(ctx: SourceContext, refreshToken: string): Promise<MsGraphTokenResponse> {
  assertMsGraphConfigured(ctx);
  const doFetch = ctx.fetchImpl ?? fetch;
  const tenant = getEnv(ctx.env, "MSGRAPH_TENANT") || "common";
  const params: Record<string, string> = {
    client_id: getEnv(ctx.env, "MSGRAPH_CLIENT_ID")!,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
    scope: getEnv(ctx.env, "MSGRAPH_SCOPE") || DEFAULT_SCOPE,
  };
  const secret = getEnv(ctx.env, "MSGRAPH_CLIENT_SECRET");
  if (secret) params.client_secret = secret;

  const res = await doFetch(`${LOGIN_BASE}/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    // Entra error bodies carry an error code worth surfacing (e.g.
    // invalid_grant = consent expired → re-run the consent helper).
    const raw = await res.text().catch(() => "");
    let error: { error?: string } = {};
    try { error = JSON.parse(raw) as typeof error; } catch { /* Non-JSON identity-provider error. */ }
    const code = typeof error.error === "string" && /^[a-z_]+$/.test(error.error) ? error.error : "oauth_error";
    const aadsts = raw.match(/AADSTS\d+/)?.[0];
    throw new Error(`msgraph token refresh → HTTP ${res.status} ${code}${aadsts ? ` (${aadsts})` : ""}` +
      (code === "invalid_grant" ? "; operator sign-in required: re-run the instance consent helper and replace MSGRAPH_REFRESH_TOKEN" : ""));
  }
  const token = await res.json() as MsGraphTokenResponse;
  if (typeof token.access_token !== "string" || !token.access_token) throw new Error("msgraph token refresh returned no access token");
  return token;
}

export interface CabinetEntry {
  /** Cabinet-relative path, e.g. "Finance/Receipts/2025-10-01.pdf". */
  path: string;
  name: string;
  isFolder: boolean;
  size?: number;
  lastModified?: string;
  /** Graph coordinates — what readCabinetFile needs. */
  driveId: string;
  itemId: string;
}

export interface CabinetListing {
  entries: CabinetEntry[];
  /** True when maxEntries/maxDepth cut the walk short — never silently. */
  truncated: boolean;
  root: string;
}

interface GraphItem {
  id: string;
  name: string;
  size?: number;
  folder?: { childCount?: number };
  file?: object;
  lastModifiedDateTime?: string;
  remoteItem?: { id: string; parentReference?: { driveId?: string } };
}

function driveBase(ctx: SourceContext): string {
  const driveId = getEnv(ctx.env, "MSGRAPH_DRIVE_ID");
  return driveId ? `${GRAPH_BASE}/drives/${driveId}` : `${GRAPH_BASE}/me/drive`;
}

async function graphJson<T>(ctx: SourceContext, token: string, url: string): Promise<T> {
  const doFetch = ctx.fetchImpl ?? fetch;
  const res = await doFetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(`msgraph GET ${new URL(url).pathname} → HTTP ${res.status} ${await res.text().catch(() => "")}`.trim());
  }
  return (await res.json()) as T;
}

/** Resolve the cabinet root folder to (driveId, itemId), following a shortcut if the root itself is one. */
async function resolveRoot(ctx: SourceContext, token: string): Promise<{ driveId: string; itemId: string; label: string }> {
  const path = (getEnv(ctx.env, "MSGRAPH_CABINET_PATH") ?? "").replace(/^\/+|\/+$/g, "");
  const url = path
    ? `${driveBase(ctx)}/root:/${encodeURIComponent(path).replace(/%2F/gi, "/")}`
    : `${driveBase(ctx)}/root`;
  const item = await graphJson<GraphItem & { parentReference?: { driveId?: string } }>(ctx, token, `${url}?$select=${SELECT},parentReference`);
  // A Teams/SharePoint channel folder added to OneDrive is a shortcut
  // (remoteItem): the real children live in the remote drive.
  if (item.remoteItem?.parentReference?.driveId) {
    return { driveId: item.remoteItem.parentReference.driveId, itemId: item.remoteItem.id, label: path || "(drive root)" };
  }
  const driveId = getEnv(ctx.env, "MSGRAPH_DRIVE_ID") ?? item.parentReference?.driveId ?? "me";
  return { driveId, itemId: item.id, label: path || "(drive root)" };
}

/**
 * Bounded breadth-first listing of the cabinet — folders and files with
 * sizes and modified dates, shortcuts followed into their remote drives.
 * Read-only by construction: nothing here issues anything but GETs.
 */
export async function listCabinet(
  ctx: SourceContext,
  opts: { maxEntries?: number; maxDepth?: number } = {},
): Promise<CabinetListing> {
  const maxEntries = opts.maxEntries ?? 300;
  const maxDepth = opts.maxDepth ?? 4;
  const token = await msGraphAccessToken(ctx);
  const root = await resolveRoot(ctx, token);

  const entries: CabinetEntry[] = [];
  let truncated = false;
  const queue: Array<{ driveId: string; itemId: string; prefix: string; depth: number }> = [
    { driveId: root.driveId, itemId: root.itemId, prefix: "", depth: 0 },
  ];

  while (queue.length > 0) {
    const dir = queue.shift()!;
    const base = dir.driveId === "me" ? `${GRAPH_BASE}/me/drive` : `${GRAPH_BASE}/drives/${dir.driveId}`;
    let url: string | undefined = `${base}/items/${dir.itemId}/children?$select=${SELECT}&$top=${PAGE_SIZE}`;

    while (url) {
      const page: { value: GraphItem[]; "@odata.nextLink"?: string } = await graphJson(ctx, token, url);
      for (const item of page.value) {
        if (entries.length >= maxEntries) {
          truncated = true;
          return { entries, truncated, root: root.label };
        }
        const isFolder = Boolean(item.folder) || Boolean(item.remoteItem);
        const childDriveId = item.remoteItem?.parentReference?.driveId ?? dir.driveId;
        const childItemId = item.remoteItem?.id ?? item.id;
        const path = dir.prefix ? `${dir.prefix}/${item.name}` : item.name;
        entries.push({
          path,
          name: item.name,
          isFolder,
          size: item.size,
          lastModified: item.lastModifiedDateTime,
          driveId: childDriveId,
          itemId: childItemId,
        });
        if (isFolder) {
          if (dir.depth + 1 < maxDepth) {
            queue.push({ driveId: childDriveId, itemId: childItemId, prefix: path, depth: dir.depth + 1 });
          } else {
            truncated = true; // there is a level below that the walk won't visit
          }
        }
      }
      url = page["@odata.nextLink"];
    }
  }
  return { entries, truncated, root: root.label };
}

const TEXT_EXTENSIONS = /\.(md|txt|csv|tsv|json|ya?ml|xml|html?|log)$/i;

/**
 * Content of one text-like cabinet file, clipped. Binary formats are
 * refused by extension — extraction pipelines belong to the instance, not
 * a prompt-assembly source.
 */
export async function readCabinetFile(
  ctx: SourceContext,
  entry: Pick<CabinetEntry, "driveId" | "itemId" | "name">,
  opts: { maxChars?: number; token?: string } = {},
): Promise<string> {
  if (!TEXT_EXTENSIONS.test(entry.name)) {
    throw new Error(`msgraph source: '${entry.name}' is not a text format this source will inline`);
  }
  const maxChars = opts.maxChars ?? 20_000;
  const token = opts.token ?? (await msGraphAccessToken(ctx));
  const doFetch = ctx.fetchImpl ?? fetch;
  const base = entry.driveId === "me" ? `${GRAPH_BASE}/me/drive` : `${GRAPH_BASE}/drives/${entry.driveId}`;
  // /content 302s to a pre-authenticated download URL; fetch follows it.
  const res = await doFetch(`${base}/items/${entry.itemId}/content`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`msgraph content → HTTP ${res.status} ${await res.text().catch(() => "")}`.trim());
  }
  const text = await res.text();
  return text.length > maxChars ? text.slice(0, maxChars) + "\n…(truncated)" : text;
}

// ---- ask-driven reads (v0.17.0): resolve a model-named path, PDFs included ----

const PDF_EXT = /\.pdf$/i;
const PDF_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Extract text from PDF bytes via unpdf (a serverless pdf.js build that runs
 * on Workers). Dynamically imported so the cost is paid only when a PDF is
 * actually requested. Injectable for tests.
 */
export async function extractPdfText(data: Uint8Array, opts: { maxChars: number }): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(data);
  const { text } = await extractText(doc, { mergePages: true });
  const merged = typeof text === "string" ? text : (text as string[]).join("\n");
  return merged.length > opts.maxChars ? merged.slice(0, opts.maxChars) + "\n…(truncated)" : merged;
}

/**
 * Read one cabinet file by its listing path — the serving half of a
 * `read-request`. Unlike the inline heuristics this follows the MODEL's
 * choice, so it also covers PDFs (extracted, size-capped): extraction cost
 * is only ever paid on request, never in the ambient budget.
 */
export async function readCabinetPath(
  ctx: SourceContext,
  path: string,
  opts: { maxChars?: number; pdfExtractor?: typeof extractPdfText; listing?: CabinetListing } = {},
): Promise<string> {
  const maxChars = opts.maxChars ?? 12_000;
  // A caller reading several paths lists the cabinet once and passes it in.
  const listing = opts.listing ?? (await listCabinet(ctx));
  const want = path.replace(/^\/+|\/+$/g, "").toLowerCase();
  const entry = listing.entries.find((e) => !e.isFolder && e.path.toLowerCase() === want);
  if (!entry) {
    throw new Error(
      `'${path}' is not in the cabinet listing${listing.truncated ? " (listing is bounded — the file may sit deeper than the walk reaches)" : " — check the exact path shown in the listing"}`,
    );
  }
  if (!PDF_EXT.test(entry.name)) return readCabinetFile(ctx, entry, { maxChars });

  if (entry.size !== undefined && entry.size > PDF_MAX_BYTES) {
    throw new Error(`'${path}' is ${formatSize(entry.size)} — PDFs over ${formatSize(PDF_MAX_BYTES)} are not extracted`);
  }
  const token = await msGraphAccessToken(ctx);
  const doFetch = ctx.fetchImpl ?? fetch;
  const base = entry.driveId === "me" ? `${GRAPH_BASE}/me/drive` : `${GRAPH_BASE}/drives/${entry.driveId}`;
  const res = await doFetch(`${base}/items/${entry.itemId}/content`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`msgraph content → HTTP ${res.status} ${await res.text().catch(() => "")}`.trim());
  }
  const data = new Uint8Array(await res.arrayBuffer());
  return (opts.pdfExtractor ?? extractPdfText)(data, { maxChars });
}

// ---- content inlining: which files, in what order, within what budget ----

const INLINE_FILE_LIMIT = 6;
const INLINE_CHAR_BUDGET = 20_000;
const INLINE_PER_FILE_CHARS = 8_000;
const INLINE_MAX_BYTES = 256 * 1024;

/** README/index files describe the rest of the cabinet — they go first. */
const INDEX_FILE = /^(readme|index)\.(md|txt)$/i;

export interface InlinedFile {
  path: string;
  lastModified?: string;
  content?: string;
  /** Per-file read failure, stated honestly — never shrinks the list silently. */
  error?: string;
}

/**
 * Which text files deserve prompt budget: index-like files first (they refer
 * to the other files — the cabinet's own map), then most recently modified.
 * Oversized and non-text entries never qualify.
 */
export function selectFilesToInline(
  listing: CabinetListing,
  opts: { maxFiles?: number; maxBytes?: number } = {},
): CabinetEntry[] {
  const maxFiles = opts.maxFiles ?? INLINE_FILE_LIMIT;
  const maxBytes = opts.maxBytes ?? INLINE_MAX_BYTES;
  const candidates = listing.entries.filter(
    (e) => !e.isFolder && TEXT_EXTENSIONS.test(e.name) && (e.size === undefined || e.size <= maxBytes),
  );
  candidates.sort((a, b) => {
    const rank = (e: CabinetEntry) => (INDEX_FILE.test(e.name) ? 0 : 1);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    const am = a.lastModified ?? "";
    const bm = b.lastModified ?? "";
    if (am !== bm) return am > bm ? -1 : 1; // ISO strings — newest first
    return a.path < b.path ? -1 : 1;
  });
  return candidates.slice(0, maxFiles);
}

/**
 * Read the selected files' contents within a total character budget, one
 * token refresh for the batch. A file that fails to read becomes an error
 * entry — visible in the prompt, never an aborted run.
 */
export async function inlineCabinetFiles(
  ctx: SourceContext,
  listing: CabinetListing,
  opts: { maxFiles?: number; maxBytes?: number; charBudget?: number; perFileChars?: number } = {},
): Promise<InlinedFile[]> {
  const charBudget = opts.charBudget ?? INLINE_CHAR_BUDGET;
  const perFile = opts.perFileChars ?? INLINE_PER_FILE_CHARS;
  const selected = selectFilesToInline(listing, opts);
  if (selected.length === 0) return [];
  const token = await msGraphAccessToken(ctx);
  const out: InlinedFile[] = [];
  let spent = 0;
  for (const entry of selected) {
    const room = Math.min(perFile, charBudget - spent);
    if (room <= 0) break;
    try {
      const content = await readCabinetFile(ctx, entry, { maxChars: room, token });
      spent += content.length;
      out.push({ path: entry.path, lastModified: entry.lastModified, content });
    } catch (err) {
      out.push({
        path: entry.path,
        lastModified: entry.lastModified,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return out;
}

/** Inlined contents as markdown — one #### block per file, fenced. */
export function cabinetContentsMarkdown(files: InlinedFile[]): string {
  if (files.length === 0) return "_(no text-format files qualified for inlining)_";
  return files
    .map((f) => {
      const stamp = f.lastModified ? ` (modified ${f.lastModified.slice(0, 10)})` : "";
      return f.error !== undefined
        ? `#### ${f.path}${stamp}\n\n_(read failed this run: ${f.error})_`
        : `#### ${f.path}${stamp}\n\n\`\`\`\n${f.content}\n\`\`\``;
    })
    .join("\n\n");
}

const LISTING_CHAR_BUDGET = 12_000;

/**
 * The listing as compact markdown for prompt injection. Entries are grouped
 * under a header naming their parent folder's full path, because the walk
 * is breadth-first: indentation alone can't tie a deep file to its folder
 * (engine issue #10). Group order follows the walk, so the char budget
 * still drops the deepest levels first.
 */
export function cabinetListingMarkdown(listing: CabinetListing): string {
  const lines: string[] = [];
  let parent: string | undefined;
  for (const e of listing.entries) {
    const slash = e.path.lastIndexOf("/");
    const dir = slash === -1 ? "" : e.path.slice(0, slash);
    if (dir !== parent) {
      if (parent !== undefined) lines.push("");
      lines.push(dir ? `**${dir}/**` : `**(top level)**`);
      parent = dir;
    }
    const meta = e.isFolder
      ? "folder"
      : [e.size !== undefined ? formatSize(e.size) : null, e.lastModified?.slice(0, 10)].filter(Boolean).join(", ");
    lines.push(`- ${e.name}${e.isFolder ? "/" : ""}${meta ? ` (${meta})` : ""}`);
  }
  let body = lines.join("\n");
  let clipped = false;
  if (body.length > LISTING_CHAR_BUDGET) {
    body = body.slice(0, LISTING_CHAR_BUDGET);
    body = body.slice(0, body.lastIndexOf("\n"));
    clipped = true;
  }
  const notes = [
    `${listing.entries.length} entries under ${listing.root}`,
    listing.truncated || clipped ? "listing bounded — deeper/further content exists" : null,
  ].filter(Boolean);
  return `${body}\n\n_(${notes.join("; ")})_`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
