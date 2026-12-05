import { emailFrame, EMAIL_LOGO_URL, EMAIL_CTA_STYLE } from "./email-brand.ts";
import { layout } from "./we-email.ts";
import { buildScheduledEmail, buildLaunchEmail } from "./campaign-notify.ts";

function check(ok: unknown, message: string) { if (!ok) throw new Error(message); }
function checkBrand(html: string) {
  for (const token of ["#59191F", "#F6EFE4", "#2A0D10", "#C8F031", "#9BBE1A", "Bricolage Grotesque", "Inter", EMAIL_LOGO_URL, 'alt="WineExporters"']) {
    check(html.includes(token), "Missing " + token);
  }
  check(!/#C9A84C|#7c3aed|Caacup[eé]|DM Sans/i.test(html), "Legacy visual token");
}
Deno.test("Email frame and CTA are shared, logo and fallback fonts present", () => {
  const html = emailFrame(`<h1 style="font-family:'Bricolage Grotesque',Arial,sans-serif">Test</h1><a style="${EMAIL_CTA_STYLE}" href="https://wine-exporters.com">Open</a>`, "Footer");
  checkBrand(html);
  check(html.includes("Footer") && html.includes('href="https://wine-exporters.com"'), "Content or link changed");
});
Deno.test("Shared transactional layout preserves body and links", () => {
  const html = layout({ title:"Votre compte", paragraphs:["Votre message"], ctaLabel:"Ouvrir", ctaUrl:"https://wine-exporters.com/dashboard", footer:"Pied de page", secondary:{label:"Aide",url:"https://wine-exporters.com/help"} });
  checkBrand(html);
  for (const text of ["Votre compte","Votre message","Pied de page","https://wine-exporters.com/dashboard","https://wine-exporters.com/help"]) check(html.includes(text), text);
});
Deno.test("Campaign notifications retain links, dynamic escaping and language", () => {
  for (const lang of ["fr", "en"] as const) {
    const scheduled = buildScheduledEmail(lang, "Domaine <test>", "2026-12-05", "demo-id");
    const launched = buildLaunchEmail(lang, "Domaine <test>", "2026-12-05T08:00:00Z", "demo-id", ["France"]);
    for (const mail of [scheduled, launched]) {
      checkBrand(mail.html);
      check(mail.html.includes("Domaine &lt;test&gt;"), "Escaped campaign name");
      check(mail.html.includes("https://wine-exporters.com/campaigns/demo-id"), "Campaign link");
    }
  }
});
