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
 *
 * Anyone can send mail, so the input is hostile. Every step here reads its
 * input once, left to right: no pattern that can be made to rescan (an
 * opener with no closer, a line of spaces before one letter), and a size
 * limit on what is read at all. test/mail-text.test.ts times the worst
 * inputs at full size.
 */

/** The most of one mail part that is read. A part past this is cut before the work starts, and the caller says so. */
export const MAX_PART_CHARS = 600_000;
/** The same limit, under the name the HTML conversion has always used. */
export const MAX_HTML_CHARS = MAX_PART_CHARS;

/**
 * Characters that take no room on screen. Mail uses runs of them to pad the
 * preview line, and text can be written in them that a person never sees
 * (the Unicode tag block spells out ASCII invisibly). None is needed to
 * read the text.
 */
const INVISIBLE_SET =
  "\\u00AD\\u034F\\u061C\\u115F\\u1160\\u17B4\\u17B5\\u180B-\\u180E\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2064\\u2066-\\u206F\\u2800\\u3164\\uFE00-\\uFE0F\\uFEFF\\uFFA0\\uFFF9-\\uFFFB\\u{1D173}-\\u{1D17A}\\u{E0000}-\\u{E007F}\\u{E0100}-\\u{E01EF}";
const INVISIBLE = new RegExp(`[${INVISIBLE_SET}]`, "gu");
const INVISIBLE_IN_NUMBER = new RegExp(`(?<=\\d)[${INVISIBLE_SET}]+(?=\\d)`, "gu");

/** `text` without the characters a person cannot see. For text that comes in from outside (mail). */
export function stripInvisible(text: string): string {
  return text.replace(INVISIBLE, "");
}

/**
 * `text` with the invisible characters taken out of its numbers, and only
 * there: `4111<zero width>1111` reads as one number again, while a joined
 * emoji, a flag, or a script that spells with these characters is left as
 * it was. For text whose wording is not ours to change (a document, a
 * report) but whose numbers must still be found.
 */
export function joinSplitDigits(text: string): string {
  return text.replace(INVISIBLE_IN_NUMBER, "");
}

/** Spaces of other widths, read as one plain space. */
const ODD_SPACES = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;

/** A line without the spaces and tabs at its end. A loop, not `/[ \t]+$/`: that pattern rescans a long run of spaces from every start. */
function trimLineEnd(line: string): string {
  let end = line.length;
  while (end > 0 && (line.charCodeAt(end - 1) === 32 || line.charCodeAt(end - 1) === 9)) end--;
  return end === line.length ? line : line.slice(0, end);
}

/**
 * Text as a person would see it: nothing invisible, one kind of space and
 * line break, no trailing space, no more than one blank line in a row.
 * `collapse` also folds runs of spaces inside a line (right for text that
 * came out of HTML, wrong for plain text that lines its columns up).
 */
export function tidyText(text: string, opts: { collapse?: boolean } = {}): string {
  return stripInvisible(text)
    .replace(/\r\n?/g, "\n")
    .replace(ODD_SPACES, " ")
    .split("\n")
    .map((line) => (opts.collapse ? line.replace(/[ \t]{2,}/g, " ").trim() : trimLineEnd(line)))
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

/**
 * An inline style that takes its element off the screen with everything
 * inside it: the hidden preview line, or text meant for a reader a person
 * cannot see. `mso-hide` is not here: it hides in one mail client only, and
 * mail puts it on links everyone else sees.
 */
const HIDES_ALL = /display\s*:\s*none|visibility\s*:\s*hidden/i;

/**
 * An inline style that sets its element's own text to nothing. What is
 * inside may set a size of its own, and in mail it does: a layout built
 * from tables puts every block of text in a cell styled `font-size:0` and
 * gives the block its real size. So this hides an element only when it
 * holds text and no element. Tested against the style's value alone, so a
 * zero at its very end counts.
 */
const HIDES_OWN_TEXT = /(?:max-height|font-size|opacity)\s*:\s*0(?:px|pt|em|%)?\s*(?:;|!|$)/i;

/** A style value longer than this is not tested for hiding (a real one is a few dozen characters). */
const MAX_STYLE_CHARS = 2048;

/** Elements whose content is never part of the visible message, with what ends each. */
const UNSEEN_END = new Map<string, RegExp>(
  ["style", "script", "title", "noscript", "template", "svg", "select", "textarea"].map((name) => [name, new RegExp(`</${name}\\s*>`, "gi")]),
);
// A head ends at its closer or where the body starts, whichever comes first:
// the closer may be left out, and a quoted mail further down has one of its own.
UNSEEN_END.set("head", /<\/head\s*>|<body[\s>/]/gi);

/** Elements with no content and no closer. One styled out of sight (a tracking image) hides nothing but itself. */
const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** Tags that start or end a line of text. */
const LINE_TAGS = new Set([
  "p", "div", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "table", "ul", "ol", "dl", "dd", "dt", "blockquote",
  "section", "article", "header", "footer", "pre", "address", "center", "hr", "figure", "figcaption", "main", "nav", "aside", "form",
]);

/** Tags that sit in a line and still part it from its neighbours: a cell, a button. */
const SPACED_TAGS = new Set(["td", "th", "button"]);

/** How far ahead the end of a hidden element is looked for. The preview line is short; past this the element is read as visible. */
const HIDDEN_WINDOW_CHARS = 8_000;
/** How many hidden elements with no end in that window one conversion looks into. After that, none is looked for. */
const MAX_HIDDEN_MISSES = 16;

const isNameStart = (code: number): boolean => (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
const isNameChar = (code: number): boolean => isNameStart(code) || (code >= 48 && code <= 57) || code === 58 || code === 45 || code === 95;
const isSpace = (code: number): boolean => code === 32 || code === 9 || code === 10 || code === 13 || code === 12;

interface Tag {
  name: string;
  closing: boolean;
  /** The index after the tag's `>`; the end of the input when the tag never closes. */
  end: number;
  /** The value of its `style` attribute, when it has a short one. */
  style?: string;
  /** Written `<name ... />`. */
  selfClosing: boolean;
}

/**
 * The tag that starts at `lt`, or null when the `<` there is only a
 * character. Attributes are read as HTML reads them: a name, then
 * optionally `=` and a value that is quoted or runs to the next space. So a
 * `>` or the word `style=` inside a quoted value is part of that value. A
 * tag with no end takes the rest of the input: that is what a cut through a
 * tag leaves behind. Every character is read once.
 */
function readTag(src: string, lt: number): Tag | null {
  const n = src.length;
  let i = lt + 1;
  const closing = src.charCodeAt(i) === 47;
  if (closing) i++;
  if (i >= n) return null;
  const first = src.charCodeAt(i);
  if (first === 33 || first === 63) {
    // `<!DOCTYPE ...>`, `<![if !mso]>`, `<?xml ...?>`: gone, to the next `>`.
    const end = src.indexOf(">", i);
    return { name: "!", closing: false, end: end < 0 ? n : end + 1, selfClosing: false };
  }
  if (!isNameStart(first)) return null;
  let j = i;
  while (j < n && isNameChar(src.charCodeAt(j))) j++;
  const name = src.slice(i, j).toLowerCase();
  let style: string | undefined;
  while (j < n) {
    const code = src.charCodeAt(j);
    if (code === 62) return { name, closing, end: j + 1, selfClosing: src.charCodeAt(j - 1) === 47, ...(style !== undefined ? { style } : {}) };
    if (isSpace(code) || code === 47) {
      j++;
      continue;
    }
    // an attribute name: to a space, `=`, `>` or `/`
    const nameStart = j;
    j++;
    while (j < n) {
      const c = src.charCodeAt(j);
      if (isSpace(c) || c === 61 || c === 62 || c === 47) break;
      j++;
    }
    const isStyle = j - nameStart === 5 && src.slice(nameStart, j).toLowerCase() === "style";
    while (j < n && isSpace(src.charCodeAt(j))) j++;
    if (src.charCodeAt(j) !== 61) continue; // no value
    j++;
    while (j < n && isSpace(src.charCodeAt(j))) j++;
    const quote = src.charCodeAt(j);
    let valueStart = j;
    let valueEnd: number;
    if (quote === 34 || quote === 39) {
      valueStart = j + 1;
      valueEnd = src.indexOf(src[j]!, valueStart);
      if (valueEnd < 0) break; // the quote never closes: the rest is this tag
      j = valueEnd + 1;
    } else {
      while (j < n && !isSpace(src.charCodeAt(j)) && src.charCodeAt(j) !== 62) j++;
      valueEnd = j;
    }
    if (isStyle && style === undefined && valueEnd - valueStart <= MAX_STYLE_CHARS) style = src.slice(valueStart, valueEnd);
  }
  return { name, closing, end: n, selfClosing: false };
}

/**
 * The index after a comment that starts at `lt` (`<!--`), or -1 when it
 * never closes. `<!-->` and `<!--->` are empty comments, and `--!>` closes
 * one too, as in a browser.
 */
function commentEnd(src: string, lt: number): number {
  const from = lt + 4;
  if (src.charCodeAt(from) === 62) return from + 1;
  if (src.charCodeAt(from) === 45 && src.charCodeAt(from + 1) === 62) return from + 2;
  for (let at = src.indexOf("--", from); at >= 0; at = src.indexOf("--", at + 1)) {
    if (src.charCodeAt(at + 2) === 62) return at + 3;
    if (src.charCodeAt(at + 2) === 33 && src.charCodeAt(at + 3) === 62) return at + 4;
  }
  return -1;
}

/**
 * Where a hidden element that opens just before `from` ends: the index
 * after its own closer, with comments stepped over. `whole` counts
 * elements of the same name inside it and goes on to the matching closer;
 * without it, any element inside means the element is not hidden (-1).
 * -1 too when no end comes within the window.
 */
function hiddenEnd(src: string, from: number, name: string, whole: boolean): number {
  const limit = Math.min(src.length, from + HIDDEN_WINDOW_CHARS);
  let depth = 1;
  let pos = from;
  while (pos < limit) {
    const lt = src.indexOf("<", pos);
    if (lt < 0 || lt >= limit) return -1;
    if (src.startsWith("<!--", lt)) {
      const end = commentEnd(src, lt);
      if (end < 0 || end > limit) return -1;
      pos = end;
      continue;
    }
    const tag = readTag(src, lt);
    if (!tag) {
      pos = lt + 1;
      continue;
    }
    if (tag.end > limit) return -1;
    if (tag.name === name && tag.closing) {
      depth--;
      if (depth === 0) return tag.end;
    } else if (!whole) {
      return -1;
    } else if (tag.name === name && !tag.selfClosing) {
      depth++;
    }
    pos = tag.end;
  }
  return -1;
}

/** What a tag leaves in the text: a line break, a list mark, a space between cells, or nothing. */
function tagAsText(name: string, closing: boolean): string {
  if (name === "br") return "\n";
  if (name === "li") return closing ? "\n" : "\n- ";
  if (LINE_TAGS.has(name)) return "\n";
  if (SPACED_TAGS.has(name)) return " ";
  return "";
}

/**
 * The visible text of an HTML mail body. Tags go, their line structure
 * stays; entities are decoded after the tags are gone, so text that spells
 * out a tag stays text. What is taken out leaves nothing behind, not even
 * a space: a comment or a hidden span in the middle of a number must not
 * split it. One pass, left to right.
 */
export function htmlToText(html: string): string {
  const src = html.length > MAX_PART_CHARS ? html.slice(0, MAX_PART_CHARS) : html;
  const out: string[] = [];
  /** Unseen elements already known to have no end ahead: looked for once, not once per opener. */
  const neverEnds = new Set<string>();
  let hiddenMisses = 0;
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt < 0) {
      out.push(src.slice(i));
      break;
    }
    if (lt > i) out.push(src.slice(i, lt));
    if (src.startsWith("<!--", lt)) {
      const end = commentEnd(src, lt);
      if (end < 0) break; // a comment that never closes takes the rest, as in a browser
      i = end;
      continue;
    }
    const tag = readTag(src, lt);
    if (!tag) {
      out.push("<");
      i = lt + 1;
      continue;
    }
    i = tag.end;
    const unseenEnd = tag.closing || tag.selfClosing ? undefined : UNSEEN_END.get(tag.name);
    if (unseenEnd) {
      let found: RegExpExecArray | null = null;
      if (!neverEnds.has(tag.name)) {
        unseenEnd.lastIndex = i;
        found = unseenEnd.exec(src);
      }
      if (found) {
        // A head that ends where the body starts leaves the body tag to be read.
        i = found[0].charCodeAt(1) === 47 ? found.index + found[0].length : found.index;
        continue;
      }
      neverEnds.add(tag.name);
      // A style or a script left open takes the rest with it, as in a
      // browser. Any other loses only its tag: the text after it is read.
      if (tag.name === "style" || tag.name === "script") break;
      continue;
    }
    // An element styled off the screen. `display:none` takes everything
    // inside it, to its own closer. A zero size takes only an element that
    // holds text and no element (see HIDES_OWN_TEXT). A void element (a
    // tracking image) is only itself.
    if (!tag.closing && !tag.selfClosing && tag.style !== undefined && !VOID_TAGS.has(tag.name)) {
      if (HIDES_ALL.test(tag.style)) {
        if (hiddenMisses < MAX_HIDDEN_MISSES) {
          const end = hiddenEnd(src, i, tag.name, true);
          if (end >= 0) {
            i = end;
            continue;
          }
          hiddenMisses++;
        }
      } else if (HIDES_OWN_TEXT.test(tag.style)) {
        // Stops at the first element inside, so it is never a long look.
        const end = hiddenEnd(src, i, tag.name, false);
        if (end >= 0) {
          i = end;
          continue;
        }
      }
    }
    out.push(tagAsText(tag.name, tag.closing));
  }
  // One line break between blocks: nested tables put a dozen between two
  // lines of text, and every one of them is a character of the read budget.
  // A list mark left alone on its line (`<li><p>...`) joins the line after it.
  return tidyText(decodeEntities(out.join("")), { collapse: true })
    .replace(/\n{2,}/g, "\n")
    .replace(/(^|\n)-\n(?=[^\n-])/g, "$1- ");
}

/**
 * Where an HTML document may start in a part that should be plain text: a
 * line that opens with one of these. That alone is not enough (see
 * `documentEnd`): people write about tags, and mail writes addresses and
 * links in angle brackets.
 */
const DOCUMENT_LINE = /(?:^|\n)[ \t]*(?:<\?xml[^<>\n]{0,200}\?>\s*)?(?=<(!doctype\s+html|html|head|body|style)[\s>])/gi;
/** A tag that lays out a page. A document has some; a sentence about `<html>` has none. */
const LAYOUT_TAG = /<\/?(?:head|body|p|div|table|tr|td|br|span|meta|center|h[1-6]|a|img|font|section)(?=[\s>/])/i;
/** The start of a document whose end was cut off: two of its own tags, one after the other. */
const DOCUMENT_HEAD = /^\s*(?:<\?xml[^<>\n]{0,200}\?>\s*)?<(?:!doctype\s+html[^>]{0,400}>\s*<(?:html|head|body|meta|title|table|div|p)|html(?:\s[^>]{0,800})?>\s*<(?:head|body|meta|title|style))[\s>]/i;

/** The index after the last match of `closer`, or -1. */
function lastEnd(text: string, closer: RegExp): number {
  let end = -1;
  for (const m of text.matchAll(closer)) end = m.index + m[0].length;
  return end;
}

/** Where the document that opens at `at` with `opener` ends, by its own closer (a quoted mail inside it has one too), or -1 when it is no document. */
function documentEnd(text: string, at: number, opener: string, last: { html: number; body: number }): number {
  if (/^(?:head|style)$/i.test(opener)) {
    // Loose styles with the page right behind them, as the whole part. Styles somebody pasted have words behind them.
    if (text.slice(0, at).trim()) return -1;
    const closed = new RegExp(`</${opener}\\s*>\\s*(<[a-z!])?`, "i").exec(text);
    if (!closed?.[1]) return -1;
    return lastEnd(text, /<\/(?:p|div|table|tr|td|span|center|h[1-6]|a|font|section|ul|ol|li|body|html)\s*>/gi);
  }
  const name = !/^body$/i.test(opener) && last.html > at ? "html" : last.body > at ? "body" : null;
  if (!name) return DOCUMENT_HEAD.test(text) ? text.length : -1;
  const tags = new RegExp(`<(/?)${name}(?=[\\s>])[^>]*>?`, "gi");
  tags.lastIndex = at;
  let depth = 0;
  for (let m = tags.exec(text); m; m = tags.exec(text)) {
    depth += m[1] ? -1 : 1;
    if (depth <= 0) return m.index + m[0].length;
  }
  return last[name];
}

/**
 * The text of a plain-text part, tidied. Some mailers put the whole HTML
 * document there (issue #28), and its markup then outweighs the message. So
 * a document is converted where it stands, and what stands around it is left
 * as it was written: the conversion would take an address in angle brackets
 * for a tag. When it cannot be sure, it leaves the text alone.
 */
export function plainPartText(part: string): { text: string; heldHtml: boolean } {
  const text = tidyText(part);
  const last = { html: lastEnd(text, /<\/html\s*>/gi), body: lastEnd(text, /<\/body\s*>/gi) };
  const out: string[] = [];
  let kept = 0;
  /** Looked at already, up to here: a stretch that is no document is not looked at again from every line in it. */
  let seen = 0;
  for (const m of text.matchAll(DOCUMENT_LINE)) {
    const at = m.index + m[0].length;
    if (at < seen) continue;
    const end = documentEnd(text, at, m[1]!, last);
    if (end < 0) continue;
    seen = end;
    const doc = text.slice(m.index, end);
    if (!LAYOUT_TAG.test(doc)) continue;
    out.push(text.slice(kept, m.index).trim(), htmlToText(doc));
    kept = end;
  }
  if (!out.length) return { text, heldHtml: false };
  out.push(text.slice(kept).trim());
  return { text: out.filter(Boolean).join("\n"), heldHtml: true };
}

/** A link address up to this long is left as it is: a shared document, a calendar entry, a pull request. */
const MAX_LINK_CHARS = 120;
/**
 * A link address in text: the characters an address is written in, and a
 * number or a token the redaction took out of one. It ends at the first other
 * character, and not only at a space: Chinese and Japanese put none there.
 */
export const LINK = /https?:\/\/(?:\[(?:(?:number|code|ssn|token) )?redacted\]|[!#-;=?-~])+/gi;

/**
 * Where an address that was found in text ends: what closes the sentence or
 * the bracket around it is not part of it. A loop: `[...]+$` rescans.
 */
export function addressEnd(found: string): number {
  let end = found.length;
  while (end > 0 && ")].,;:!?'".includes(found[end - 1]!) && !found.endsWith("redacted]", end)) end--;
  return end;
}

/**
 * `text` with its long link addresses shortened to where they lead. In
 * system mail one address is often longer than the message, and all of that
 * is a tracking token. The query goes first; if that is not enough, whole
 * steps of the path go from the end. `\u2026` marks each one.
 *
 * For text that is redacted already. Shortening brings the words on both
 * sides of an address together and can take a label out of it, so a rule
 * that reads what stands near a number must have run before.
 */
export function shortenLinks(text: string): { text: string; shortened: number } {
  let shortened = 0;
  const out = text.replace(LINK, (found) => {
    const end = addressEnd(found);
    if (end <= MAX_LINK_CHARS) return found;
    const url = found.slice(0, end);
    shortened++;
    const query = url.search(/[?#]/);
    let kept = query < 0 ? url : url.slice(0, query);
    if (kept.length > MAX_LINK_CHARS) {
      const step = kept.lastIndexOf("/", MAX_LINK_CHARS - 1);
      // Past the `//` of the scheme there may be no step at all: then nothing of it can be kept whole.
      kept = step > "https://".length ? kept.slice(0, step + 1) : kept.slice(0, kept.indexOf("//") + 2);
    }
    return `${kept}\u2026${found.slice(end)}`;
  });
  return { text: out, shortened };
}

/** How much a text says, link addresses aside (a stub is often one long address). */
export function textWeight(text: string): number {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim().length;
}
