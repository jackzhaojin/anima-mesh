import { describe, expect, it } from "vitest";
import { redactLinkTokens } from "../src/sources/link-tokens.js";
import { readGmailMessage, listInbox, redactOwnText, redactSensitive } from "../src/sources/google.js";
import { MAX_PART_CHARS } from "../src/sources/mail-text.js";

/**
 * Issue #29: "was this you?" and "reset your password" links act on an account
 * with no further sign-in, so their address is a credential. Everything here
 * is made up, in shapes that real products use.
 */
const b64 = (s: string) => Buffer.from(s).toString("base64url");
const JWT = `${b64('{"alg":"RS256","typ":"JWT"}')}.${b64('{"sub":"user_example","exp":1800000000}')}.${b64("made-up signature, for this test only")}`;
const T = "q5Lt38hQDc959PVoo6b7gX";
const HEX = "9f86d081884c7d659a2feaa0c55ad015";
const GONE = "[token redacted]";

const ENV = { GOOGLE_READ_CLIENT_ID: "x", GOOGLE_READ_CLIENT_SECRET: "x", GOOGLE_READ_REFRESH_TOKEN: "x", GMAIL_READ_BODIES: "true" };
/** The two ways a mail reaches a prompt: opened in full, and as a line of the inbox listing. */
async function served(mimeType: "text/plain" | "text/html", body: string): Promise<{ full: string; listed: string }> {
  const msg = { id: "msg12345", snippet: "", payload: { mimeType, headers: [{ name: "Subject", value: "Hello" }], body: { data: b64(body) } } };
  const fetchImpl = (async (url: string) =>
    Response.json(url.includes("oauth2") ? { access_token: "at" } : url.includes("/messages?q=") ? { messages: [{ id: "msg12345" }] } : msg)) as unknown as typeof fetch;
  return { full: await readGmailMessage({ env: ENV, fetchImpl }, "msg12345", { maxChars: 1e6 }), listed: (await listInbox({ env: ENV, fetchImpl })).items[0]!.text };
}

describe("redactLinkTokens", () => {
  it("takes a signed token out wherever it stands", () => {
    expect(redactLinkTokens(`https://a.example/v1/tickets/accept?ticket=${JWT}`)).toBe(`https://a.example/v1/tickets/accept?ticket=${GONE}`);
    expect(redactLinkTokens(`https://a.example/x?data=${JWT}&lang=en`)).toBe(`https://a.example/x?data=${GONE}&lang=en`);
    expect(redactLinkTokens(`Your token is ${JWT}.\nKeep it safe.`)).toBe(`Your token is ${GONE}.\nKeep it safe.`);
    // a number rule may have cut into it first
    expect(redactLinkTokens("eyJhbGciOi[number redacted]J9.eyJzdWI-[number redacted]-x.c2ln")).toBe(GONE);
    // not one: no second part, or a word that only holds the letters
    expect(redactLinkTokens("the prefix eyJhbGciOiJ9 and heyJude.mp3 stay")).toBe("the prefix eyJhbGciOiJ9 and heyJude.mp3 stay");
  });

  it("takes out the value of a parameter whose name says it is a credential, long or short", () => {
    for (const name of ["token", "ticket", "code", "access_token", "accesstoken", "resetPasswordToken", "token_hash", "oobCode", "auth_code", "otp", "pass",
      "__clerk_ticket", "X-Amz-Signature", "sig", "client_secret", "jwt", "tok", "midToken", "TOKEN", "user[reset_token]", "user%5Breset_token%5D"])
      expect(redactLinkTokens(`https://a.example/x?lang=en&${name}=Ab9&utm=1`), name).toBe(`https://a.example/x?lang=en&${name}=${GONE}&utm=1`);
    for (const same of ["zipcode=43004", "country_code=US", "statusCode=404", "discount_code=SPRING26", "max_tokens=4096", "encode=utf8", "secretary=Nora", "ticket=48213", "ticket=OPS-482"])
      expect(redactLinkTokens(`https://a.example/x?${same}`), same).toBe(`https://a.example/x?${same}`);
  });

  it("finds the parameter without a scheme, in a fragment, and encoded once or twice inside another address", () => {
    expect(redactLinkTokens("open a.example/x?token=Ab9 now")).toBe(`open a.example/x?token=${GONE} now`);
    expect(redactLinkTokens("exampleapp://login?token=Ab9")).toBe(`exampleapp://login?token=${GONE}`);
    expect(redactLinkTokens("https://a.example/cb#access_token=Ab9&type=x")).toBe(`https://a.example/cb#access_token=${GONE}&type=x`);
    expect(redactLinkTokens("https://a.example/x?a=1&amp;token=Ab9")).toBe(`https://a.example/x?a=1&amp;token=${GONE}`);
    expect(redactLinkTokens("https://c.example/r?url=https%3A%2F%2Fa.example%2Fx%3Fticket%3DAb9")).toBe(`https://c.example/r?url=https%3A%2F%2Fa.example%2Fx%3Fticket%3D${GONE}`);
    expect(redactLinkTokens("https://c.example/r?u=https%253A%252F%252Fa.example%252Fx%253Ftoken%253DAb9")).toBe(`https://c.example/r?u=https%253A%252F%252Fa.example%252Fx%253Ftoken%253D${GONE}`);
  });

  it("takes a random string out of a link, whatever words the link uses", () => {
    for (const shape of [
      "https://a.example/magic/T", "https://a.example/password_reset/T/edit", "https://a.example/resetpassword/T?ref=mail", "https://a.example/Account/ResetPassword/T",
      "https://a.example/verifyEmail/T", "https://a.example/acceptInvite/T", "https://a.example/account_activations/T/edit", "https://a.example/users/sign_in/48/T",
      "https://a.example/users/log_in/T", "https://a.example/welcome/T", "https://a.example/unlock/T", "https://a.example/rsvp?g=T&r=yes", "https://a.example/p/session/live_T",
      // the word comes after it, is only a flag, or is not there at all
      "https://a.example/u/T/confirm", "https://a.example/tokens/T/verify", "https://a.example/l?t=T&type=magiclink", "https://a.example/?verify_email=1&k=T", "https://a.example/a/c/r?k=T",
      "https://a.example/account?activationKey=T", "https://a.example/x;jsessionid=T", "https://a.example/#/reset/T", "https://a.example/verify?T", "https://a.example/verify//T", "https://a.example/verify-T",
      "https://login.example.com/l/T", "www.a.example/magic/T", "exampleapp://magic-login/T", "https://b\u00fccher.example/magic/T",
      "https://c.example/r?u=https%3A%2F%2Fa.example%2Fmagic%2FT", "https://c.example/r?u=https%253A%252F%252Fa.example%252Fmagic%252FT",
    ])
      for (const token of [T, HEX, "550e8400-e29b-41d4-a716-446655440000"]) {
        const out = redactLinkTokens(shape.replace("T", () => token).replace(/^(.*?)$/, "Go to $1 today."));
        expect(out, shape).toContain(GONE);
        for (const piece of token.match(/[A-Za-z0-9]{6,}/g)!) expect(out, shape).not.toContain(piece);
        expect(out, shape).toMatch(/^Go to \S.* today\.$/);
      }
  });

  it("goes further in a link that says it acts on an account: short, all capitals, all letters, or a number", () => {
    for (const [address, safe] of [
      ["https://a.example/confirmemail.php?e=nora%40fernhill.example&c=kJ8dLw2QpZ4x", `https://a.example/confirmemail.php?e=nora%40fernhill.example&c=${GONE}`],
      ["https://a.example/invite/QWJK-MNPR-TVXZ", `https://a.example/invite/${GONE}`],
      ["https://a.example/invite/qwertyuiopasdfghjk", `https://a.example/invite/${GONE}`],
      ["https://a.example/login/483920", `https://a.example/login/${GONE}`],
      ["https://a.example/login/483-920", `https://a.example/login/${GONE}`],
      ["https://a.example/verify?email=nora&v=483920", `https://a.example/verify?email=nora&v=${GONE}`],
      [`https://a.example/signin?eid=${T}`, `https://a.example/signin?eid=${GONE}`],
      [`https://a.example/invite/folders/${T}`, `https://a.example/invite/folders/${GONE}`],
      ["https://a.example/verify?QWI5YTg3NjU0MzIx==", `https://a.example/verify?${GONE}==`],
      // a number rule took a piece of it first; what is left is still part of the token
      ["https://a.example/reset/ab-[number redacted]-Xy9", `https://a.example/reset/${GONE}`],
      ["https://nora:Hunter2@a.example/x", `https://${GONE}@a.example/x`],
    ] as const)
      expect(redactLinkTokens(address), address).toBe(safe);
  });

  it("takes out a token that a mailer broke off onto a line of its own", () => {
    expect(redactLinkTokens(`https://a.example/edit?reset_password_token=\r\n${T}\r\nThanks`)).toBe(`https://a.example/edit?reset_password_token=\r\n${GONE}\r\nThanks`);
    expect(redactLinkTokens(`> https://a.example/reset/\n> ${T}\n> Thanks`)).toBe(`> https://a.example/reset/\n> ${GONE}\n> Thanks`);
    expect(redactLinkTokens(`<https://a.example/reset/\n${T}>`)).toBe(`<https://a.example/reset/\n${GONE}>`);
    // broken inside the token: half of it goes, and a half opens nothing
    expect(redactLinkTokens(`https://a.example/reset/${T.slice(0, 11)}\n${T.slice(11)}`)).toBe(`https://a.example/reset/${GONE}\n${T.slice(11)}`);
  });

  it("takes nothing else that stands after a link, on its line or under it", () => {
    for (const link of [`https://a.example/reset/${GONE}`, "https://a.example/login/", "https://a.example/x?utm_source=", `https://a.example/x?token=${GONE}`])
      for (const next of ["IMPORTANT: do not share this link.", "SECURITY NOTICE", "FERNHILL LLC", "AB12CD34EF is your order number", "AB12CD34EF", "10:30am-11:30am in Room 4",
        "2026-12-31T10:00Z", "jsmith1984@fernhill.example", "UA1234/DL5678", "TRK-1Z999AA10-US"])
        for (const gap of ["\n", "\n\n", " ", "\t"]) expect(redactLinkTokens(link + gap + next), link + gap + next).toBe(link + gap + next);
    expect(redactLinkTokens(`https://a.example/x?token=Ab9,AB12CD34EF,900`)).toBe(`https://a.example/x?token=${GONE},AB12CD34EF,900`);
    expect(redactLinkTokens(`The part number = AB12CD34EF, pin = [redacted]`)).toBe(`The part number = AB12CD34EF, pin = [redacted]`);
  });

  it("leaves the links a person works with alone", () => {
    const id = "aB3x".repeat(11);
    for (const text of [
      `https://docs.example/document/d/${id}/edit?usp=sharing`,
      `https://docs.example/document/u/0/d/${id}/edit`,
      `https://docs.example/spreadsheets/d/${id}/edit#gid=1234567`,
      `https://docs.example/forms/d/e/${id}/viewform`,
      `https://drive.example/file/d/${id}/view?resourcekey=0-${T}`,
      `https://drive.example/drive/folders/${id}`,
      `https://drive.example/open?id=${id}`,
      `https://accounts.example/ServiceLogin?continue=https://docs.example/document/d/${id}/edit`,
      `https://calendar.example/event?eid=${T}${T}`,
      `https://calendar.example/calendar/u/0/r/eventedit/${T}${T}`,
      `https://calendar.example/event?action=TEMPLATE&tmeid=${T}${T}`,
      `https://team.webex.example/team/j.php?MTID=m${HEX}`,
      "https://meet.example/abc-defg-hij?authuser=0",
      `https://teams.example/l/meetup-join/19%3ameeting_${id}%40thread.v2/0`,
      `https://mail.example/mail/u/0/#inbox/${T}`,
      "https://chat.example/archives/C0ABC12DE/p1733333333333339",
      "https://github.example/team/auth-service/pull/482/files",
      `https://github.example/team/auth-service/commit/${"9f3e1d7a".repeat(5)}`,
      `https://github.example/team/site/compare/9f3e1d7a...1d7a9f3e`,
      "https://github.example/team/auth-service/blob/main/CHANGELOG.md",
      "https://github.example/team/auth-service/pull/482013",
      "https://portal.example/login?next=/orders/483920",
      "https://a.example/blog-insights/Q4FY2026-results",
      "https://video.example/watch?v=dQw4w9WgXcQ",
      "https://help.example/how-to-verify-your-email-2026",
      "https://a.example/reset-password/help/choose-a-strong-password-in-2026",
      "https://a.example/accept/TermsOfUse?lang=en-US&version=2026-12",
      "https://news.example/2026/12/31/a-year-in-review?ref=mail",
      "Ask Nora <nora@fernhill.example> whether and/or a token; code or ticket = 5 helps, by 12/31/2026.",
      "LOGIN/REGISTER, drafts/welcome-pack/FERNHILL-2026.md and auth/CHANGELOG.md",
    ])
      expect(redactLinkTokens(text), text).toBe(text);
  });

  it("keeps the sentence, the bracket and the next cell around an address", () => {
    expect(redactLinkTokens(`Go (https://a.example/x?token=${T}).`)).toBe(`Go (https://a.example/x?token=${GONE}).`);
    expect(redactLinkTokens(`[Yes](https://a.example/magic/${T}), or not`)).toBe(`[Yes](https://a.example/magic/${GONE}), or not`);
    expect(redactLinkTokens(`\u8bf7\u6253\u5f00https://a.example/magic/${T}\u3002`)).toBe(`\u8bf7\u6253\u5f00https://a.example/magic/${GONE}\u3002`);
    expect(redactLinkTokens("Fernhill,https://shop.example/r?code=SPRING,900,paid")).toBe(`Fernhill,https://shop.example/r?code=${GONE},900,paid`);
    expect(redactLinkTokens(`<https://a.example/x?token=${T}|Open the plan>`)).toBe(`<https://a.example/x?token=${GONE}|Open the plan>`);
  });

  it("an agent's own text keeps the links it cites, and still loses the ones that act", () => {
    const cited = `See https://learn.example/credentials/${HEX} and https://mail.example/mail/#all/${T}.`;
    expect(redactOwnText(cited)).toBe(cited);
    expect(redactOwnText(`https://a.example/reset/${T}, https://a.example/x?token=${T}, account 000123456789`)).toBe(
      `https://a.example/reset/${GONE}, https://a.example/x?token=${GONE}, account [number redacted]`,
    );
  });

  it("an agent's own text keeps the paths it names files by", () => {
    const block = "```draft-request\npath: drafts/welcome-pack/FERNHILL-2026-Q4ab12cd.md\n```\n```read-request\nbundle: [auth/CHANGELOG.md, invites/2026-12-31-AB12CD34EF.md]\n```";
    expect(redactOwnText(block)).toBe(block);
  });

  it("stays fast on the worst text a mail can hold", () => {
    for (const worst of ["?token".repeat(100_000), "&tokentokentokentokentokentokentoken".repeat(17_000), "eyJ-".repeat(150_000), "eyJ.".repeat(150_000), `https://${"/a1B2".repeat(120_000)}`,
      `https://login.example/${"/a1b2c3d4e5".repeat(55_000)}`, `https://x/?${"=".repeat(MAX_PART_CHARS)}`, `?token=${")".repeat(MAX_PART_CHARS)}`, "%3F".repeat(200_000), `/%${"25".repeat(300_000)}`,
      `https://login.example/${"[number redacted]".repeat(35_000)}`, `https://login.example/${"Abc".repeat(200_000)}`, "/reset/ ".repeat(75_000),
      `a.example/?${"&id=1".repeat(120_000)}`, `https://a.example/?${"&id=1".repeat(120_000)}`, `https://a.example/login?${"&n=48392".repeat(75_000)}`, "https://a.example/reset/\n".repeat(25_000), `${"a.".repeat(300_000)}/=\n`,
      ...[".", ">", ")", ",", "=", "%", "-", " ", "a1", "> "].map((c) => `https://a.example/reset/\n${"a".repeat(16)}${c.repeat(600_000 / c.length)}!`)]) {
      const started = performance.now();
      redactLinkTokens(worst);
      expect(performance.now() - started, worst.slice(0, 40)).toBeLessThan(2_000);
    }
  });
});

describe("a mail, as an agent is shown it", () => {
  it("shows where a sign-in link leads and not its token, opened or listed, plain or HTML", async () => {
    for (const address of [`https://auth.example.com/v1/tickets/accept?ticket=${JWT}`, `https://a.example/magic/${T}`, `https://a.example/x?token=${T}`]) {
      const plain = await served("text/plain", `New sign-in from 203.0.113.7.\n\nThis was me: ${address}\n\nThanks`);
      const html = await served("text/html", `<html><body><p>New sign-in from 203.0.113.7.</p><p>This was me: <a href="${address}">${address}</a></p><p>Thanks</p></body></html>`);
      for (const out of [plain.full, plain.listed, html.full, html.listed]) {
        expect(out, address).not.toMatch(/eyJ|q5Lt38/);
        expect(out, address).toContain(new URL(address).host);
        expect(out, address).toContain("New sign-in from 203.0.113.7.");
      }
    }
  });

  // Both of these showed in a first version of the rule, which ran inside every redaction step.
  it("still shortens a long address whole, though its token would have made it short enough", async () => {
    const { full, listed } = await served("text/plain", `Join: https://a.example/w/81?tk=${T}&salary=185000&token=${"Zx81".repeat(20)}\nThanks`);
    for (const out of [full, listed]) {
      expect(out).toContain("https://a.example/w/81\u2026");
      expect(out).not.toMatch(/185000|q5Lt/);
    }
    expect(full).toContain("Long link addresses in it are shortened");
  });

  it("still hides a code whose only label stands in a token", async () => {
    const held = await served("text/plain", "<html><body><p>Hi Nora,</p><p>482913</p><p>or open https://a.example/magic/pin-aB3dE5fG7h</p></body></html>");
    const folded = await served("text/plain", "Open https://a.example/s?token=code-453965\n58791 is next");
    expect(held.full + held.listed).not.toMatch(/482913|aB3dE5/);
    expect(folded.listed).not.toMatch(/58791|453965/);
    // and nothing more than that: the second look at a listed mail does not read our own mark as a label
    expect((await served("text/plain", "https://a.example/x?code=A7x\nOrder 48213 ships Friday")).listed).toContain("Order 48213 ships Friday");
  });

  it("one hostile mail cannot hold up a run", async () => {
    const started = performance.now();
    await served("text/plain", `a.example/?${"&id=1".repeat(110_000)}`);
    expect(performance.now() - started).toBeLessThan(3_000);
  });

  it("finds a token on a line of its own in a listed mail as well, before its lines are folded", async () => {
    for (const more of ["", `trk=${"Qw7".repeat(50)}&`]) {
      const { full, listed } = await served("text/plain", `Reset it here:\r\nhttps://a.example/edit?${more}reset_password_token=\r\n${T}\r\nIMPORTANT: it works once.`);
      for (const out of [full, listed]) {
        expect(out).not.toContain("q5Lt38");
        expect(out).toContain("IMPORTANT: it works once.");
      }
    }
  });

  it("a document loses them too", () => {
    expect(redactSensitive(`Reset it at https://a.example/reset/${T} by Friday.`)).toBe(`Reset it at https://a.example/reset/${GONE} by Friday.`);
  });
});
