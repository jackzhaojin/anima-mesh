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
 * preview line; none of them is needed to read the text.
 */
const INVISIBLE =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u2800\u3164\uFEFF\uFFA0]/g;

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
  return text
    .replace(INVISIBLE, "")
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
 * An inline style that keeps its element off the screen: the hidden preview
 * line. Tested against the style's value alone, so a zero at its very end
 * counts. `mso-hide` is not here: it hides in one mail client only, and
 * mail puts it on links everyone else sees.
 */
const HIDDEN_STYLE = /display\s*:\s*none|visibility\s*:\s*hidden|(?:max-height|font-size|opacity)\s*:\s*0(?:px|pt|em|%)?\s*(?:;|!|$)/i;

/** The value of a tag's `style` attribute, quoted or bare. */
const STYLE_ATTR = /\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i;

/** A tag longer than this is not looked at for a hiding style (the preview line's tag is short; a long one holds an inline image). */
const MAX_STYLED_TAG_CHARS = 2048;

/** Elements whose content is never part of the visible message. */
const UNSEEN = ["head", "style", "script", "title", "noscript", "template", "svg", "select", "textarea"] as const;
const UNSEEN_CLOSER = new Map<string, RegExp>(UNSEEN.map((name) => [name, new RegExp(`</${name}\\s*>`, "gi")]));

/** Tags that start or end a line of text. */
const LINE_TAGS = new Set([
  "p", "div", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "table", "ul", "ol", "dl", "dd", "dt", "blockquote",
  "section", "article", "header", "footer", "pre", "address", "center", "hr",
]);

const isNameStart = (code: number): boolean => (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
const isNameChar = (code: number): boolean => isNameStart(code) || (code >= 48 && code <= 57) || code === 58 || code === 45 || code === 95;
const isSpace = (code: number): boolean => code === 32 || code === 9 || code === 10 || code === 13 || code === 12;

interface Tag {
  name: string;
  closing: boolean;
  /** The index after the tag's `>`; the end of the input when the tag never closes. */
  end: number;
  /** The tag as written, for a look at its attributes; empty for a declaration or a tag that never closes. */
  text: string;
}

/**
 * The tag that starts at `lt`, or null when the `<` there is only a
 * character. A `>` inside a quoted attribute value does not end the tag (a
 * quote opens a value only after `=`, as in HTML). A tag with no end takes
 * the rest of the input: that is what a cut through a tag leaves behind.
 */
function readTag(src: string, lt: number): Tag | null {
  let i = lt + 1;
  const closing = src.charCodeAt(i) === 47;
  if (closing) i++;
  if (i >= src.length) return null;
  const first = src.charCodeAt(i);
  if (first === 33 || first === 63) {
    // `<!DOCTYPE ...>`, `<![if !mso]>`, `<?xml ...?>`: gone, to the next `>`.
    const end = src.indexOf(">", i);
    return { name: "!", closing: false, end: end < 0 ? src.length : end + 1, text: "" };
  }
  if (!isNameStart(first)) return null;
  let j = i;
  while (j < src.length && isNameChar(src.charCodeAt(j))) j++;
  const name = src.slice(i, j).toLowerCase();
  let afterEquals = false;
  for (; j < src.length; j++) {
    const code = src.charCodeAt(j);
    if (code === 62) return { name, closing, end: j + 1, text: src.slice(lt, j + 1) };
    if ((code === 34 || code === 39) && afterEquals) {
      const close = src.indexOf(src[j]!, j + 1);
      if (close < 0) break;
      j = close;
      afterEquals = false;
    } else if (code === 61) {
      afterEquals = true;
    } else if (!isSpace(code)) {
      afterEquals = false;
    }
  }
  return { name, closing, end: src.length, text: "" };
}

/** The index after `</name>` when exactly that starts at `at`; -1 otherwise. */
function closingTagEnd(src: string, at: number, name: string): number {
  if (src.charCodeAt(at) !== 60 || src.charCodeAt(at + 1) !== 47) return -1;
  const from = at + 2;
  if (src.slice(from, from + name.length).toLowerCase() !== name) return -1;
  let j = from + name.length;
  while (j < src.length && isSpace(src.charCodeAt(j))) j++;
  return src.charCodeAt(j) === 62 ? j + 1 : -1;
}

/** What a tag leaves in the text: a line break, a list mark, a space between cells, or nothing. */
function tagAsText(name: string, closing: boolean): string {
  if (name === "br") return "\n";
  if (name === "li") return closing ? "\n" : "\n- ";
  if (LINE_TAGS.has(name)) return "\n";
  if ((name === "td" || name === "th") && closing) return " ";
  return "";
}

/**
 * The visible text of an HTML mail body. Tags go, their line structure
 * stays; entities are decoded after the tags are gone, so text that spells
 * out a tag stays text. One pass, left to right.
 */
export function htmlToText(html: string): string {
  const src = html.length > MAX_PART_CHARS ? html.slice(0, MAX_PART_CHARS) : html;
  const out: string[] = [];
  /** Unseen elements already known to have no closer ahead: looked for once, not once per opener. */
  const neverCloses = new Set<string>();
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt < 0) {
      out.push(src.slice(i));
      break;
    }
    if (lt > i) out.push(src.slice(i, lt));
    if (src.startsWith("<!--", lt)) {
      const end = src.indexOf("-->", lt + 4);
      if (end < 0) break; // a comment that never closes takes the rest, as in a browser
      out.push(" ");
      i = end + 3;
      continue;
    }
    const tag = readTag(src, lt);
    if (!tag) {
      out.push("<");
      i = lt + 1;
      continue;
    }
    i = tag.end;
    const closer = tag.closing ? undefined : UNSEEN_CLOSER.get(tag.name);
    if (closer) {
      let found: RegExpExecArray | null = null;
      if (!neverCloses.has(tag.name)) {
        closer.lastIndex = i;
        found = closer.exec(src);
      }
      if (found) {
        out.push(" ");
        i = found.index + found[0].length;
        continue;
      }
      neverCloses.add(tag.name);
      // A head or a title left open is ended by the body in a browser: only
      // the tag goes. A style or a script left open takes the rest with it.
      if (tag.name === "head" || tag.name === "title") continue;
      break;
    }
    // The hidden preview line: an element styled off the screen. Only one
    // with no element inside it, so its end is the very next tag.
    if (!tag.closing && tag.text && tag.text.length <= MAX_STYLED_TAG_CHARS) {
      const style = STYLE_ATTR.exec(tag.text);
      if (style && HIDDEN_STYLE.test(style[1] ?? style[2] ?? style[3] ?? "")) {
        const next = src.indexOf("<", i);
        const end = next < 0 ? -1 : closingTagEnd(src, next, tag.name);
        if (end >= 0) {
          out.push(" ");
          i = end;
          continue;
        }
      }
    }
    out.push(tagAsText(tag.name, tag.closing));
  }
  // One line break between blocks: nested tables put a dozen between two
  // lines of text, and every one of them is a character of the read budget.
  return tidyText(decodeEntities(out.join("")), { collapse: true }).replace(/\n{2,}/g, "\n");
}

/** How much a text says, link addresses aside (a stub is often one long address). */
export function textWeight(text: string): number {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim().length;
}
