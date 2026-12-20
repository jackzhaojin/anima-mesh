import { describe, it, expect } from "vitest";
import { htmlToText, tidyText, decodeEntities, textWeight, MAX_HTML_CHARS } from "../src/sources/mail-text.js";

/**
 * Readable text out of a mail body (issues #20, #21, #24, #25). What must
 * hold: the words and the line breaks survive; styles, scripts, hidden
 * preview lines and invisible padding do not; link addresses are left out;
 * a hostile or broken body is still read in one pass.
 */

describe("htmlToText", () => {
  it("keeps the words and the lines of a system mail, and drops what is never on screen", () => {
    const html = `<!DOCTYPE html><html><head><title>Itinerary</title>
      <style>@import url("https://fonts.example/css"); .x{color:red}</style></head>
      <body><!-- tracking --><script>track("open")</script>
      <table><tr><td>Depart</td><td>Harbor City 8:05 AM</td></tr>
      <tr><td>Arrive</td><td>Port Wren 9:40 AM</td></tr></table>
      <p>Confirmation <b>QX7RT2</b>.<br>Bags: 1 checked &amp; 1 carry-on.</p>
      <ul><li>Seat 14C</li><li>Gate&nbsp;B7</li></ul>
      <a href="https://click.example/t?token=SECRET-TOKEN">Manage your trip</a>
      </body></html>`;
    const text = htmlToText(html);
    expect(text).toContain("Depart Harbor City 8:05 AM");
    expect(text).toContain("Arrive Port Wren 9:40 AM");
    expect(text).toContain("Confirmation QX7RT2.\nBags: 1 checked & 1 carry-on.");
    expect(text).toContain("- Seat 14C\n- Gate B7");
    expect(text).toContain("Manage your trip");
    expect(text).not.toMatch(/@import|color:red|track\(|tracking|Itinerary|SECRET-TOKEN|click\.example/);
    expect(text).not.toMatch(/[<>]/);
    expect(text).not.toMatch(/\n{3,}/);
  });

  it("removes the hidden preview line and the zero-width padding around it", () => {
    const pad = "&zwnj;&nbsp;\u200B\u034F\u00AD".repeat(40);
    const html = `<div style="display:none;max-height:0px;overflow:hidden">Preview only${pad}</div>
      <span style='font-size:0;'>also hidden</span><span style="font-size:0.9em">Shown small</span>
      <div style="opacity:0.5">Shown faded</div><p>${pad}Your table is booked for 7:00 PM.${pad}</p>`;
    const text = htmlToText(html);
    expect(text).toBe("Shown small\nShown faded\nYour table is booked for 7:00 PM.");
  });

  it("decodes entities after the tags are gone, so text that spells out a tag stays text", () => {
    expect(htmlToText("<p>Use &lt;b&gt;bold&lt;/b&gt; sparingly &#8212; or &#x2014; never. &copy; &unknownthing;</p>")).toBe(
      "Use <b>bold</b> sparingly \u2014 or \u2014 never. \u00A9 &unknownthing;",
    );
    expect(decodeEntities("&#0;&#xD800;&#1114112;ok")).toBe("ok");
  });

  it("a style block that never closes takes the rest with it, not the text before it", () => {
    expect(htmlToText("<p>Before.</p><style>.a{b:c}")).toBe("Before.");
  });

  it("reads a body full of stray angle brackets in one pass, and stops at the size limit", () => {
    const hostile = "a < b ".repeat(60_000) + "<p>end</p>";
    const started = Date.now();
    const text = htmlToText(hostile);
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(text.startsWith("a < b a < b")).toBe(true);
    expect(htmlToText("x".repeat(MAX_HTML_CHARS) + "<p>past the limit</p>")).not.toContain("past the limit");
  });
});

describe("tidyText", () => {
  it("leaves plain text's columns alone, and removes only what cannot be seen", () => {
    const plain = "Item      Qty\r\nBolts       4   \r\n\r\n\r\n\r\nTotal\u00A0due\u200B: 12\uFEFF";
    expect(tidyText(plain)).toBe("Item      Qty\nBolts       4\n\nTotal due: 12");
    expect(tidyText("a   b\t\tc ", { collapse: true })).toBe("a b c");
    expect(tidyText("\u200B\u200C\u200D \u00AD\u2060")).toBe("");
  });
});

describe("textWeight", () => {
  it("does not count link addresses, so a stub that is one long link weighs little", () => {
    expect(textWeight("View in browser: https://click.example/" + "x".repeat(400))).toBe("View in browser:".length);
  });
});
