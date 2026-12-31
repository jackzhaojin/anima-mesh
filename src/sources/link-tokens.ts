/**
 * Sign-in tokens in link addresses (issue #29). Workers-safe, no I/O.
 *
 * "Was this you?", "reset your password", "accept the invitation": the link
 * in such a mail acts on an account with no further sign-in, so its address
 * is a credential. An agent that is shown it could copy it into a report,
 * and a report is committed. So the token is taken out and the rest of the
 * address is left: where it leads is what the agent needs.
 *
 * No list of words finds every such link, so the rule is turned around: in
 * an address with a scheme a long random string goes, whatever the address
 * says, and what is known to be harmless stays (`isKept`: documents, folders,
 * commits, messages, calendar entries, meetings). On top of that:
 *  - a signed token (JWT shape) goes wherever it stands, in a link or not;
 *  - the value of a parameter whose name says it is a credential (`token`,
 *    `ticket`, `code`, ...) goes, whatever it looks like;
 *  - an address that speaks of signing in, verifying, resetting or inviting
 *    loses short random strings and one-time codes too, scheme or not.
 *
 * It reads shapes and proves nothing. What gets through: a token that reads
 * like words; one of fewer than 8 characters in a path; one of 8 to 15, or
 * one without a scheme, in an address that says nothing of what it does; and
 * the second half of one that a mailer broke in two. What is lost and need
 * not be: the id of a document, a page or a video on a site it does not
 * know, and an order number in a link that "confirms".
 */

import { addressEnd } from "./mail-text.js";

const GONE = "[token redacted]";
/** What a redaction rule put in place of something. */
const MARK = String.raw`\[(?:(?:number|code|ssn|token) )?redacted\]`;
const ANY_MARK = new RegExp(MARK, "g");
const ONLY_MARK = new RegExp(`^${MARK}$`);

// ---- signed tokens -------------------------------------------------------------

/** A run of the characters a signed token is written in. Taken whole, so no text is scanned twice. */
const TOKEN_RUN = new RegExp(String.raw`(?:${MARK}|[\w.-])+`, "g");

function redactSignedTokens(text: string): string {
  if (!text.includes("eyJ")) return text; // base64url of `{"`, which every JWT opens with
  return text.replace(TOKEN_RUN, (run) => {
    const at = run.search(/(?<![A-Za-z0-9])eyJ/);
    if (at < 0) return run;
    let end = run.length;
    while (end > at && run[end - 1] === ".") end--; // the full stop of the sentence
    const [head, ...rest] = run.slice(at, end).split(".");
    return head!.length >= 10 && rest.length ? run.slice(0, at) + GONE + run.slice(end) : run;
  });
}

// ---- the parts of an address ------------------------------------------------------

/**
 * A run of the characters an address is written in. A comma, a bar, a quote
 * and a bracket are left out, though an address may hold one: a sheet or a
 * chat puts the next thing right after an address.
 */
const RUN = new RegExp(String.raw`(?:${MARK}|[!#-&*+\--;=?-{}~])+`, "g");
/** What stands between its parts, also percent-encoded once or more. */
const BETWEEN = /([/?#&=;]|%(?:25)*(?:2F|3F|3D|26|23|2C))/i;
const mark = (between: string | undefined): string => {
  if (!between || between.length === 1) return between ?? "";
  const hex = between.slice(-2).toUpperCase();
  return hex === "2F" ? "/" : hex === "3F" ? "?" : hex === "3D" ? "=" : hex === "26" ? "&" : hex === "23" ? "#" : ",";
};
const opensName = (between: string | undefined): boolean => /^[?&#;]$/.test(mark(between));

/** `resetToken`, `reset_token` and `user[reset-token]` as lower-case words. */
const words = (part: string): string[] =>
  part
    .replace(/%(?:25)*[0-9a-f]{2}/gi, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const ACTING_STEM =
  /magic|login|logon|(?<!de)signin|signup|\b(?:sign|log) (?:in|on|up)\b|verif|confirm|passw|recover|activat|invit|validat|authenticat|authoriz|unlock|(?<!p)reset|register|registration|one ?time/;
const ACTING_WORD = /^(?:auth|oauth2?|sso|otp|ott|mfa|2fa|rsvp|join|welcome|accept|approve|tokens?)$/;
/** The part speaks of signing in, verifying, resetting, inviting or the like. */
function acts(part: string): boolean {
  const w = words(part);
  return ACTING_STEM.test(w.join(" ")) || w.some((x) => ACTING_WORD.test(x));
}

const CREDENTIAL_WORD = /^(?:token|tok|jwt|secret|password|passwd|passcode|pass|pwd|signature|sig|credentials?|assertion|otp|ott|hmac)$/;
const CREDENTIAL_END = /(?:token|secret|password|passwd|signature|jwt|otp)$/;
/** Names that end in "code" and hold no credential. */
const PLAIN_CODE = /(?:zip|post|postal|area|country|region|state|city|lang|language|currency|status|error|response|promo|coupon|discount|product|item|color|colour|source|campaign|tracking|airport|bar|qr|geo|en|de|uni)code$/;
/** The name of a parameter says that its value is a credential. */
function namesCredential(name: string, value: string): boolean {
  const w = words(name);
  const all = w.join("");
  if (w.some((x) => CREDENTIAL_WORD.test(x)) || CREDENTIAL_END.test(all)) return true;
  // `ticket=48213` or `OPS-482` is a request at a help desk; a sign-in ticket is never a short number.
  if (all.endsWith("ticket")) return !/^(?:[A-Z]{2,10}-)?\d{1,7}$/.test(value);
  return all.endsWith("code") && !PLAIN_CODE.test(all);
}
const WEAK_NAME = /key$|^(?:sid|sess|session|sessionid|jsessionid|nonce)$/;

/** `TermsOfUse`: capitals apart from each other, three letters or more to each on average. */
const isWordsRunTogether = (piece: string): boolean =>
  /^[A-Z]?[a-z]*(?:[A-Z][a-z]+)+$/.test(piece) && piece.length >= 3 * piece.replace(/[a-z]+/g, "").length;

/**
 * How many characters of a part read like a random string: those of the
 * pieces that are no word, no number and no date. In an address that acts,
 * a part all in capitals counts too (`QWJK-MNPR-TVXZ`), and long pieces sooner.
 */
function strangeness(part: string, acting: boolean): number {
  let strange = 0;
  const rest = part.replace(ANY_MARK, () => {
    strange += 8; // a long number was there, and it was part of the string
    return " ";
  });
  const plain = rest.replace(/%(?:25)*[0-9a-f]{2}/gi, " ");
  const allCaps = acting && !/[a-z]/.test(plain); // and not `CHANGELOG.md`
  for (const piece of plain.split(/[^A-Za-z0-9]+/)) {
    const n = piece.length;
    if (/^\d*$/.test(piece) || /^\d{8}T\d{4,6}Z?$/.test(piece)) continue;
    if (/^[A-Z]+$/.test(piece)) strange += allCaps || n >= 16 ? n : 0;
    else if (/^[A-Z]?[a-z]+$/.test(piece)) strange += n >= (acting ? 16 : 24) ? n : 0;
    else if (!isWordsRunTogether(piece)) strange += n;
  }
  return strange;
}

/** What an address says of itself, read once. */
interface Address {
  parts: string[];
  acting: boolean;
  /** `/drive/folders/<id>`, `/open?id=<id>`, `/uc?id=<id>` */
  drive: boolean;
}

/** An id that leads to a thing which asks who you are, or that is public. */
function isKept({ parts, acting, drive }: Address, i: number, part: string, name: string | undefined): boolean {
  if (name !== undefined) {
    const n = name.toLowerCase();
    return (n === "id" && drive) || (!acting && /^(?:eid|tmeid|mtid|resourcekey)$/.test(n)) || (n === "context" && parts.includes("meetup-join"));
  }
  const step = (back: number): string => (parts[i - 2 * back] ?? "").toLowerCase();
  const before = step(1);
  if (/^(?:commits?|blob|tree|blame|compare|raw)$/.test(before)) return /^[0-9a-f]{7,64}(?:\.{2,3}[0-9a-f]{7,64})?$/.test(part);
  // `/document/d/<id>`, `/document/u/0/d/<id>`, `/forms/d/e/<id>`
  if (before === "d" || (before === "e" && step(2) === "d")) {
    const d = before === "d" ? 2 : 3;
    return /^(?:document|spreadsheets|presentation|forms|file|drawings)$/.test(/^\d+$/.test(step(d)) && step(d + 1) === "u" ? step(d + 2) : step(d));
  }
  if (step(2) === "archives") return /^p\d+$/.test(part); // one message in a chat
  if (/^(?:all|inbox|sent|starred)$/.test(before)) return mark(parts[i - 3]) === "#"; // one message in the reader's own mailbox
  return (before === "folders" && drive) || before === "meetup-join" || (before === "eventedit" && !acting);
}

/** The part after `https://`: where the address leads, which is what stays. */
const isHost = (parts: string[], i: number): boolean =>
  mark(parts[i - 1]) === "/" && parts[i - 2] === "" && mark(parts[i - 3]) === "/" && /(?::|%(?:25)*3A)$/i.test(parts[i - 4] ?? "");

const SCHEME = /:\/\/|%(?:25)*3A%(?:25)*2F/i;
/** `www.a.example/...` or `a.example?...`, and not a path in a folder, which an agent names files by. */
const HOST_FIRST = /^[^/?#]*\.[a-z]{2,}(?::\d+)?[/?#]/i;

/** One address without its tokens. */
function redactAddress(run: string, ownText: boolean): string {
  const scheme = SCHEME.test(run);
  const parts = run.split(BETWEEN); // the parts are at the even places
  const acting = (scheme || HOST_FIRST.test(run)) && parts.some((part, i) => i % 2 === 0 && acts(part));
  const address: Address = { parts, acting, drive: parts.some((p) => p === "drive" || p === "open" || p === "uc") };
  const usual = acting ? 8 : scheme && !ownText ? 16 : Infinity;
  for (let i = 2; i < parts.length; i += 2) {
    const part = parts[i]!;
    if (isHost(parts, i)) {
      const at = part.lastIndexOf("@");
      if (at > 0) parts[i] = GONE + part.slice(at); // https://user:password@host
      continue;
    }
    // `?name=value`. A bare `?<base64>=` has nothing after its sign: that is padding.
    if (opensName(parts[i - 1]) && mark(parts[i + 1]) === "=" && parts[i + 2]) continue;
    const end = addressEnd(part);
    const core = part.slice(0, end);
    if (!core || ONLY_MARK.test(core)) continue;
    const name = mark(parts[i - 1]) === "=" && opensName(parts[i - 3]) ? parts[i - 2]! : undefined;
    if (isToken(address, i, core, name, usual)) parts[i] = GONE + part.slice(end);
  }
  return parts.join("");
}

function isToken(address: Address, i: number, core: string, name: string | undefined, usual: number): boolean {
  if (name !== undefined && namesCredential(name, core)) return true;
  if (isKept(address, i, core, name)) return false;
  if (address.acting) {
    // A one-time code: six digits as a value, or `/login/48392` right after the word. Not `/pull/482013`.
    if (/^\d{3}-\d{3}$/.test(core) || (name !== undefined && /^\d{6}$/.test(core))) return true;
    if (name === undefined && /^\d{5,8}$/.test(core) && acts(address.parts[i - 2]!)) return true;
  }
  return strangeness(core, address.acting) >= (name !== undefined && WEAK_NAME.test(words(name).join("")) ? 8 : usual);
}

/**
 * A mailer can break an address right before its token: the line ends in
 * `token=` or `/reset/`, and the token is the whole of the next one. Only
 * that is taken: a word, a name or an order number under a link stays. (Where
 * the break is inside the token its first half goes, and a half opens
 * nothing.) Run it before a text is folded to one line.
 */
export function redactWrappedTokens(text: string): string {
  if (!/[=/]>?[ \t]*\r?\n/.test(text)) return text;
  const lines = text.split("\n");
  for (let i = 0; i + 1 < lines.length; i++) {
    const line = lines[i]!.trimEnd();
    if (!/[=/]$/.test(line)) continue;
    const address = line.slice(Math.max(line.lastIndexOf(" "), line.lastIndexOf("\t"), line.lastIndexOf("<")) + 1);
    if (!SCHEME.test(address) && !HOST_FIRST.test(address)) continue;
    const parts = address.split(BETWEEN);
    if (!parts.some((part, n) => n % 2 === 0 && acts(part)) && !namesCredential(parts[parts.length - 3] ?? "", "")) continue;
    // By steps and not with one pattern: what closes a line is also what a token holds, and a long run of it was scanned again and again.
    const next = lines[i + 1]!;
    const quote = /^(?:> ?)*/.exec(next)![0].length;
    let end = next.trimEnd().length;
    while (end > quote && ">).,".includes(next[end - 1]!)) end--;
    const token = next.slice(quote, end);
    if (/^[\w.~%+/=-]{16,}$/.test(token) && /\d/.test(token) && strangeness(token, true) >= 16) lines[i + 1] = next.slice(0, quote) + GONE + next.slice(end);
  }
  return lines.join("\n");
}

/**
 * `text` with the sign-in tokens taken out of its links. Run it once, as the
 * last step before the text is shown: the older rules read labels that can
 * stand in an address, and `shortenLinks` measures one, so both must have
 * seen the whole of it.
 *
 * `ownText`: the text is an agent's own, not mail or a document. The links it
 * cites are there to be opened, so a random string stays unless the address
 * or its name says it is a credential.
 */
export function redactLinkTokens(text: string, opts: { ownText?: boolean } = {}): string {
  return redactWrappedTokens(redactSignedTokens(text)).replace(RUN, (run) => (/[/?=]|%(?:2F|3F|3D|25)/i.test(run) ? redactAddress(run, opts.ownText === true) : run));
}
