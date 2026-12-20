import { describe, it, expect } from "vitest";
import { htmlToText } from "../src/sources/mail-text.js";
import { redactSensitive } from "../src/sources/google.js";

/**
 * Whole mail bodies in the shapes real senders produce, each with the text a
 * person would read off it. The unit tests in mail-text.test.ts come from
 * findings, one tag at a time; twice a rewrite passed all of them and lost
 * a whole kind of mail (a template that puts every block of text in a cell
 * styled `font-size:0` came back empty). These pin the shapes. A change to
 * the conversion that drops a word from any of them is a bug.
 *
 * Every name, address and number here is made up.
 */

const pad = "&zwnj;&nbsp;".repeat(60);
const SHAPES = {
  // The table layout a template builder emits: every text block sits in a cell styled font-size:0.
  templated: `<!doctype html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><title>Your order has shipped</title><!--[if !mso]><!--><meta http-equiv="X-UA-Compatible" content="IE=edge"><!--<![endif]--><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"><style type="text/css">#outlook a { padding:0; } body { margin:0;padding:0; } table, td { border-collapse:collapse; }</style><!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/></o:OfficeDocumentSettings></xml></noscript><![endif]--><style type="text/css">@media only screen and (min-width:480px) { .col-100 { width:100% !important; } }</style></head><body style="word-spacing:normal;background-color:#f4f4f4;"><div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;">Your order is on its way ${pad}</div><div style="background-color:#f4f4f4;"><!--[if mso | IE]><table align="center" border="0" cellpadding="0" cellspacing="0" style="width:600px;" width="600" ><tr><td style="line-height:0px;font-size:0px;mso-line-height-rule:exactly;"><![endif]--><div style="margin:0px auto;max-width:600px;"><table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation" style="width:100%;"><tbody><tr><td style="direction:ltr;font-size:0px;padding:20px 0;text-align:center;"><div class="col-100" style="font-size:0px;text-align:left;direction:ltr;display:inline-block;vertical-align:top;width:100%;"><table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%"><tbody><tr><td align="left" style="font-size:0px;padding:10px 25px;word-break:break-word;"><div style="font-family:Helvetica,Arial,sans-serif;font-size:20px;line-height:1;text-align:left;color:#000000;">Your order has shipped</div></td></tr><tr><td align="left" style="font-size:0px;padding:10px 25px;word-break:break-word;"><div style="font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;text-align:left;color:#000000;">Hi Sam,<br>Order <b>HB-20417</b> left our warehouse today and should arrive by <b>Friday, December 4</b>.</div></td></tr><tr><td align="center" vertical-align="middle" style="font-size:0px;padding:10px 25px;word-break:break-word;"><table border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:separate;line-height:100%;"><tr><td align="center" bgcolor="#1a73e8" role="presentation" style="border:none;border-radius:3px;cursor:auto;mso-padding-alt:10px 25px;background:#1a73e8;" valign="middle"><a href="https://click.harbor.example/ls/click?upn=u001.TOKENTOKEN" style="display:inline-block;background:#1a73e8;color:#ffffff;font-size:13px;margin:0;text-decoration:none;padding:10px 25px;mso-padding-alt:0px;border-radius:3px;" target="_blank">Track your package</a></td></tr></table></td></tr><tr><td style="font-size:0px;padding:10px 25px;word-break:break-word;"><p style="border-top:solid 1px #cccccc;font-size:1px;margin:0px auto;width:100%;"></p><!--[if mso | IE]><table align="center" border="0" cellpadding="0" cellspacing="0" style="border-top:solid 1px #cccccc;font-size:1px;margin:0px auto;width:550px;" role="presentation" width="550px" ><tr><td style="height:0;line-height:0;"> &nbsp;</td></tr></table><![endif]--></td></tr><tr><td align="left" style="font-size:0px;padding:10px 25px;word-break:break-word;"><div style="font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.5;text-align:left;color:#666666;">Harbor Outfitters, 12 Quay Street. <a href="https://click.harbor.example/unsub?u=TOKEN" style="color:#666666;">Unsubscribe</a></div></td></tr></tbody></table></div></td></tr></tbody></table></div><!--[if mso | IE]></td></tr></table><![endif]--></div><img src="https://click.harbor.example/open?u=TOKEN" width="1" height="1" style="display:none" alt=""></body></html>`,

  // A receipt: rows of items and amounts, spacer cells styled to nothing.
  receipt: `<html><head><meta name="viewport" content="width=device-width"><style>.muted{color:#888}</style></head><body><table width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-size:0;line-height:0" height="20">&nbsp;</td></tr><tr><td><h2 style="margin:0">Receipt from Wren Ferries</h2><p class="muted">Receipt #2291-0447 &middot; December 1, 2026</p></td></tr><tr><td><table width="100%"><tr><th align="left">Item</th><th align="right">Amount</th></tr><tr><td>Adult return, Port Wren to Gull Rock</td><td align="right">$24.00</td></tr><tr><td>Vehicle under 5 m</td><td align="right">$38.50</td></tr><tr><td><span style="font-size:0;line-height:0">&nbsp;</span>Harbor fee</td><td align="right">$2.00</td></tr><tr><td><strong>Total</strong></td><td align="right"><strong>$64.50</strong></td></tr></table></td></tr><tr><td style="font-size:0;line-height:0" height="20">&nbsp;</td></tr><tr><td><p>Paid with card ending 4242. Sailing departs <b>8:05 AM</b>; check in 30 minutes before.</p><p>Questions? Reply to this email or call 614-555-0142.</p></td></tr></table><div style="max-height:0;overflow:hidden"><span>&#847;</span><span>&#847;</span></div></body></html>`,

  // A reply written in a web mail client, with the message it answers quoted under it.
  quoted: `<div dir="ltr"><div>Hi Nora,</div><div><br></div><div>Tuesday works. Can we do 2:30 instead of 2? I have the architect review until then.</div><div><br></div><div>Thanks,</div><div>Tomas</div></div><br><div class="gmail_quote gmail_quote_container"><div dir="ltr" class="gmail_attr">On Mon, Nov 30, 2026 at 9:14 AM Nora Bell &lt;<a href="mailto:nora@fernhill.example">nora@fernhill.example</a>&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">Tomas, are you free Tuesday at 2 to walk through the estimate?<div><br></div><div>Nora</div></div></blockquote></div>`,

  // What a desktop word processor writes when it is the mail editor.
  office: `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta http-equiv=Content-Type content="text/html; charset=us-ascii"><meta name=Generator content="Microsoft Word 15 (filtered medium)"><style><!--\n/* Font Definitions */\n@font-face\n\t{font-family:Calibri;\n\tpanose-1:2 15 5 2 2 2 4 3 2 4;}\np.MsoNormal, li.MsoNormal, div.MsoNormal\n\t{margin:0in;\n\tfont-size:11.0pt;}\n--></style><!--[if gte mso 9]><xml>\n<o:shapedefaults v:ext="edit" spidmax="1026" />\n</xml><![endif]--></head><body lang=EN-US link="#0563C1" vlink="#954F72" style='word-wrap:break-word'><div class=WordSection1><p class=MsoNormal>Team,<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p><p class=MsoNormal>The north stair closes <b>Thursday</b> for repairs. Use the south entrance until further notice.<o:p></o:p></p><ul style='margin-top:0in' type=disc><li class=MsoListParagraph style='margin-left:0in;mso-list:l0 level1 lfo1'>Deliveries: loading dock B<o:p></o:p></li><li class=MsoListParagraph style='margin-left:0in;mso-list:l0 level1 lfo1'>Visitors: sign in at the south desk<o:p></o:p></li></ul><p class=MsoNormal><span style='font-size:10.0pt;color:#7F7F7F'>Building Services<o:p></o:p></span></p></div></body></html>`,

  // A sign-in code, set large in a block of its own, with a hidden preview and a footer.
  code: `<html><body><span style="display:none !important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;">Your sign-in code</span><table role="presentation" width="100%"><tr><td align="center"><p style="font-size:16px">Use the following code to finish signing in to your Harbor account:</p><p style="font-size:32px;letter-spacing:6px;font-weight:bold">482913</p><p style="font-size:13px;color:#555">This code expires in 10 minutes. If you did not ask for it, you can ignore this message.</p></td></tr><tr><td style="font-size:0;line-height:0"><div style="font-size:11px;color:#999">Harbor Accounts &bull; 12 Quay Street</div></td></tr></table></body></html>`,

  // A page rendered on a server: empty comments between pieces of text, classes instead of inline styles.
  rendered: `<div class="wrap"><h1 class="h">Invoice <!-- -->1047<!-- --> is due</h1><p class="p">Hello <!-- -->Priya<!-- -->, you owe $<!-- -->1,250<!-- -->.<!-- -->00 by <time datetime="2026-12-15">December 15</time>.</p><button type="button" class="btn">Pay now</button><p class="s">Or pay by transfer to the account on file.</p><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M0 0h16v16H0z"/></svg><span class="s">Secured by Wren Pay</span></div>`,
  // A newsletter that carries a second copy of its top for small screens, styled away until a style sheet shows it.
  mobileCopy: `<div class="m" style="display:none;max-height:0;overflow:hidden"><table><tr><td>Mobile headline</td></tr><tr><td><a href="https://x.example/a">Read on your phone</a></td></tr></table></div><table class="d"><tr><td>Desktop headline</td></tr><tr><td>The story continues below.</td></tr></table>`,

  // Spacer cells, a preview line set to nothing, a tracking image, a word styled invisible.
  spacers: `<table><tr><td style="font-size:1px;line-height:1px;height:16px">&nbsp;</td></tr><tr><td style="opacity:0;font-size:1px">preheader text here</td></tr><tr><td><p style="margin:0">Line one.</p><p style="margin:0;font-size:0">&nbsp;</p><p style="margin:0">Line two.</p></td></tr><tr><td height="1" style="font-size:0px;line-height:0px;background:#eee"><img src="https://x.example/s.gif" width="1" height="1" style="display:block" alt=""></td></tr><tr><td><span style="visibility:hidden">hidden words</span>Shown words</td></tr></table>`,

  // A message passed on, with the header lines a web mail client writes over it.
  forwarded: `<div dir="ltr"><br><br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>From: <strong class="gmail_sendername" dir="auto">Port Wren Marina</strong> <span dir="auto">&lt;<a href="mailto:office@portwren.example">office@portwren.example</a>&gt;</span><br>Date: Tue, Dec 1, 2026 at 8:00 AM<br>Subject: Slip renewal due January 15<br>To: Sam Reyes &lt;<a href="mailto:sam@example.com">sam@example.com</a>&gt;<br></div><br><br><div><p>Your slip renewal of <b>$1,480</b> is due <b>January 15, 2027</b>.</p><table border="1"><tbody><tr><td>Slip</td><td>C-14</td></tr><tr><td>Term</td><td>12 months</td></tr></tbody></table></div></div></div>`,

  // A reply from a phone, over the message it answers.
  phoneReply: `<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"></head><body dir="auto">Sounds good.<div><br></div><div>Sent from my phone</div><div dir="ltr"><br><blockquote type="cite">On Dec 1, 2026, at 9:14 AM, Nora Bell &lt;nora@fernhill.example&gt; wrote:<br><br></blockquote></div><blockquote type="cite"><div dir="ltr">\uFEFF<meta http-equiv="content-type" content="text/html; charset=utf-8">Are you free Tuesday?</div></blockquote></body></html>`,
};

const READS: Record<keyof typeof SHAPES, string> = {
  templated: [
    "Your order has shipped",
    "Hi Sam,",
    "Order HB-20417 left our warehouse today and should arrive by Friday, December 4.",
    "Track your package",
    "Harbor Outfitters, 12 Quay Street. Unsubscribe",
  ].join("\n"),
  receipt: [
    "Receipt from Wren Ferries",
    "Receipt #2291-0447 \u00B7 December 1, 2026",
    "Item Amount",
    "Adult return, Port Wren to Gull Rock $24.00",
    "Vehicle under 5 m $38.50",
    "Harbor fee $2.00",
    "Total $64.50",
    "Paid with card ending 4242. Sailing departs 8:05 AM; check in 30 minutes before.",
    "Questions? Reply to this email or call 614-555-0142.",
  ].join("\n"),
  quoted: [
    "Hi Nora,",
    "Tuesday works. Can we do 2:30 instead of 2? I have the architect review until then.",
    "Thanks,",
    "Tomas",
    "On Mon, Nov 30, 2026 at 9:14 AM Nora Bell <nora@fernhill.example> wrote:",
    "Tomas, are you free Tuesday at 2 to walk through the estimate?",
    "Nora",
  ].join("\n"),
  office: [
    "Team,",
    "The north stair closes Thursday for repairs. Use the south entrance until further notice.",
    "- Deliveries: loading dock B",
    "- Visitors: sign in at the south desk",
    "Building Services",
  ].join("\n"),
  code: [
    "Use the following code to finish signing in to your Harbor account:",
    "482913",
    "This code expires in 10 minutes. If you did not ask for it, you can ignore this message.",
    "Harbor Accounts \u2022 12 Quay Street",
  ].join("\n"),
  rendered: [
    "Invoice 1047 is due",
    "Hello Priya, you owe $1,250.00 by December 15.",
    "Pay now",
    "Or pay by transfer to the account on file.",
    "Secured by Wren Pay",
  ].join("\n"),
  // the copy for small screens is styled away, with everything in it
  mobileCopy: ["Desktop headline", "The story continues below."].join("\n"),
  spacers: ["Line one.", "Line two.", "Shown words"].join("\n"),
  forwarded: [
    "---------- Forwarded message ---------",
    "From: Port Wren Marina <office@portwren.example>",
    "Date: Tue, Dec 1, 2026 at 8:00 AM",
    "Subject: Slip renewal due January 15",
    "To: Sam Reyes <sam@example.com>",
    "Your slip renewal of $1,480 is due January 15, 2027.",
    "Slip C-14",
    "Term 12 months",
  ].join("\n"),
  phoneReply: ["Sounds good.", "Sent from my phone", "On Dec 1, 2026, at 9:14 AM, Nora Bell <nora@fernhill.example> wrote:", "Are you free Tuesday?"].join("\n"),
};

describe("whole mail bodies read as a person reads them", () => {
  it.each(Object.keys(SHAPES) as Array<keyof typeof SHAPES>)("%s", (name) => {
    expect(htmlToText(SHAPES[name])).toBe(READS[name]);
  });

  it("none of them lets a link address, a style rule or a tracking token into the text", () => {
    for (const html of Object.values(SHAPES)) {
      expect(htmlToText(html)).not.toMatch(/https?:|TOKEN|click\.|font-family|margin:|@media|mso-|panose|\{|\}/);
    }
  });

  it("the sign-in code is redacted from the text of its mail, and only the code", () => {
    const text = redactSensitive(htmlToText(SHAPES.code));
    expect(text).toBe(READS.code.replace("482913", "[code redacted]"));
    // the receipt keeps its amounts, its date and the last four digits it shows
    expect(redactSensitive(htmlToText(SHAPES.receipt))).toBe(READS.receipt);
  });

  it("is read the same with its line breaks and indentation as an editor would save it", () => {
    for (const name of ["receipt", "quoted", "rendered"] as const) {
      const spread = SHAPES[name].replace(/></g, ">\n    <");
      expect(htmlToText(spread).replace(/\s+/g, " "), name).toBe(READS[name].replace(/\s+/g, " "));
    }
  });
});
