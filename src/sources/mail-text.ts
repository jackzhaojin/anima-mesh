/**
 * Readable text out of a mail body. Workers-safe: no DOM, no dependency.
 *
 * Mail written by a system is HTML first. Its plain-text part is often
 * missing, or a stub (a stylesheet line and a tagline), or a run of
 * zero-width characters that only pads the inbox preview. A reader that
 * takes "the plain part, else the preview" then returns nothing an agent
 * can use, and says nothing about it. This module turns the HTML part into
 * text and strips what takes no room on screen, so the caller can compare
 * the two parts and keep the one that holds the message.
 *
 * It is not a renderer. It keeps the words and the line breaks and drops
 * everything else: styles, scripts, link targets, images. Link targets go
 * on purpose: in system mail they are tracking addresses that carry tokens,
 * and a read-only agent cannot follow them.
 */

/** The most HTML one conversion reads. A mail body past this is cut before the work starts. */
export const MAX_HTML_CHARS = 600_000;

/**
 * Characters that take no room on screen. Mail uses runs of them to pad the
 * preview line; none of them is needed to read the text.
 */
const INVISIBLE =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u2800\u3164\uFEFF\uFFA0]/g;

/** Spaces of other widths, read as one plain space. */
const ODD_SPACES = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;

/**
 * Text as a person would see it: nothing invisible, one kind of space and
 * line break, no trailing space, no more than one blank line in a row.
 * `collapse` also folds runs of spaces inside a line (right for text that
 * came out of HTML, wrong for plain text that lines its columns up).
 */
export function tidyText(text: string, opts: { collapse?: boolean } = {}): string {
  return text
    .replace(INVISIBLE, "")
    .replace(/\r\n?/g, "\n")
    .replace(ODD_SPACES, " ")
    .split("\n")
    .map((line) => (opts.collapse ? line.replace(/[ \t]{2,}/g, " ").trim() : line.replace(/[ \t]+$/, "")))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  zwnj: "",
  zwj: "",
  shy: "",
  lrm: "",
  rlm: "",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  hellip: "\u2026",
  bull: "\u2022",
  middot: "\u00B7",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
  deg: "\u00B0",
  euro: "\u20AC",
  pound: "\u00A3",
  yen: "\u00A5",
  cent: "\u00A2",
  sect: "\u00A7",
  laquo: "\u00AB",
  raquo: "\u00BB",
  times: "\u00D7",
  frac12: "\u00BD",
  rarr: "\u2192",
  larr: "\u2190",
};

/** Named and numeric character references; one it does not know stays as written. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,10});/gi, (whole, ref: string) => {
    if (ref.startsWith("#")) {
      const hex = ref[1] === "x" || ref[1] === "X";
      const code = hex ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
      return valid ? String.fromCodePoint(code) : "";
    }
    return NAMED_ENTITIES[ref] ?? NAMED_ENTITIES[ref.toLowerCase()] ?? whole;
  });
}

/** An inline style that keeps its element off the screen: the hidden preview line. */
const HIDDEN_STYLE =
  /display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all|(?:max-height|font-size|opacity)\s*:\s*0(?:px|pt|em)?\s*(?:;|!|$)/i;

/** Elements whose content is never part of the visible message. */
const UNSEEN_BLOCK = /<(head|style|script|title|noscript|template|svg|select|textarea)\b[^<>]*>[\s\S]*?<\/\1\s*>/gi;

/** A closing tag after which a new line starts. */
const LINE_END = /<\/(?:p|div|tr|li|h[1-6]|table|ul|ol|dl|dd|dt|blockquote|section|article|header|footer|pre|address|center)\s*>/gi;

/** An opening tag before which a new line starts. */
const LINE_START = /<(?:p|div|tr|h[1-6]|table|ul|ol|dl|dd|dt|blockquote|section|article|header|footer|pre|address|center|hr)\b[^<>]*>/gi;

/**
 * The visible text of an HTML mail body. Tags go, their line structure
 * stays; entities are decoded after the tags are gone, so text that spells
 * out a tag stays text.
 */
export function htmlToText(html: string): string {
  let s = html.length > MAX_HTML_CHARS ? html.slice(0, MAX_HTML_CHARS) : html;
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(UNSEEN_BLOCK, " ");
  // A style or script that never closes takes the rest of the body with it.
  s = s.replace(/<(?:style|script)\b[^<>]*>[\s\S]*$/i, " ");
  // The hidden preview line: an element styled off the screen. Only one with
  // no element inside it, so a pattern can find its end without a parser.
  s = s.replace(
    /<([a-z][a-z0-9]*)\b[^<>]*\bstyle\s*=\s*("[^"]*"|'[^']*')[^<>]*>[^<]*<\/\1\s*>/gi,
    (whole, _tag: string, style: string) => (HIDDEN_STYLE.test(style) ? " " : whole),
  );
  s = s.replace(/<br\b[^<>]*>/gi, "\n");
  s = s.replace(/<li\b[^<>]*>/gi, "\n- ");
  s = s.replace(LINE_END, "\n");
  s = s.replace(LINE_START, "\n");
  s = s.replace(/<\/t[dh]\s*>/gi, " ");
  // Every tag left. `[^<>]` stops a stray "<" at the next one, so a body
  // with many of them is still read in one pass.
  s = s.replace(/<\/?[a-z!?][^<>]*>/gi, "");
  // One line break between blocks: nested tables put a dozen between two
  // lines of text, and every one of them is a character of the read budget.
  return tidyText(decodeEntities(s), { collapse: true }).replace(/\n{2,}/g, "\n");
}

/** How much a text says, link addresses aside (a stub is often one long address). */
export function textWeight(text: string): number {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim().length;
}
