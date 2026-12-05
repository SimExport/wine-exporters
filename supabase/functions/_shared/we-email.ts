// WineExporters V2 email layout.
import { EMAIL_LOGO_URL, EMAIL_BODY_FONT, EMAIL_HEADING_STYLE, EMAIL_CTA_STYLE, emailFrame } from './email-brand.ts';
export const BOOKING_URL = "https://calendar.app.google/rfx7N1bBhJcbwyJg9";
export const APP_URL = "https://wine-exporters.com";
export const LOGO_URL = EMAIL_LOGO_URL;
export const FROM = "WineExporters <notifications@exportvins.fr>";
export const REPLY_TO = "simon@exportvins.fr";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export { esc };

export function layout(opts: {
  title: string; paragraphs: string[]; ctaLabel: string; ctaUrl: string;
  secondary?: { label: string; url: string }; footer: string;
}) {
  const p = opts.paragraphs.map(t => `<p style="margin:0 0 16px;font-family:${EMAIL_BODY_FONT};font-size:15px;line-height:1.6;color:#2A0D10;">${t}</p>`).join("");
  const sec = opts.secondary ? `<p style="margin:16px 0 0;text-align:center"><a href="${opts.secondary.url}" style="font-family:${EMAIL_BODY_FONT};font-size:14px;color:#59191F;">${opts.secondary.label}</a></p>` : "";
  return emailFrame(`<h1 style="${EMAIL_HEADING_STYLE}">${opts.title}</h1>${p}<p style="margin:24px 0 0;text-align:center;"><a href="${opts.ctaUrl}" style="${EMAIL_CTA_STYLE}">${opts.ctaLabel}</a></p>${sec}`, opts.footer);
}

export async function sendResend(to: string, subject: string, html: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY not configured");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: REPLY_TO, subject, html }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${JSON.stringify(body)}`);
  return body?.id as string | undefined;
}
