import { EMAIL_LOGO_URL } from "./email-brand.ts";
function check(ok: unknown, message: string) { if (!ok) throw new Error(message); }
const base = new URL("../../templates/", import.meta.url);
const types = {
  invite: ["Token", "RedirectTo"],
  magic_link: ["Token", "RedirectTo"],
  recovery: ["Token", "RedirectTo"],
  confirmation: ["ConfirmationURL"],
  email_change: ["ConfirmationURL"],
  reauthentication: ["Token"],
};
for (const [type, expected] of Object.entries(types)) {
  Deno.test("Native Auth draft: " + type, async () => {
    const html = await Deno.readTextFile(new URL(type + ".html", base));
    const variables = [...html.matchAll(/\{\{\s*\.([A-Za-z]+)\s*\}\}/g)].map(m=>m[1]);
    check(JSON.stringify(variables) === JSON.stringify(expected), "Unexpected template variables");
    for (const token of ["#59191F", "#F6EFE4", "#2A0D10", "#C8F031", "Bricolage Grotesque", "Inter", EMAIL_LOGO_URL, 'alt="WineExporters"']) {
      if (token === "#C8F031" && type === "reauthentication") continue;
      check(html.includes(token), "Missing " + token);
    }
    check(!/by ExportVins|#C9A84C/i.test(html), "Legacy identity");
    const rendered = html.replace(/\{\{\s*\.Token\s*\}\}/g,"123456").replace(/\{\{\s*\.(RedirectTo|ConfirmationURL)\s*\}\}/g,"https://wine-exporters.com/set-password");
    check(!/\{\{/.test(rendered),"Unresolved variables");
    if (expected.includes("Token")) {
      check(rendered.includes(">123456<"),"Code must be readable");
      check(!/href="[^"]*123456/.test(rendered),"Code must not enter URL");
      check(!html.includes(".ConfirmationURL"),"No consuming link in code flow");
    }
  });
}
for (const slug of ["we-opportunity-weekly","weekly-importer-recommendations"]) {
  Deno.test("Weekly layout wired: "+slug, async ()=>{
    const source=await Deno.readTextFile(new URL("../"+slug+"/index.ts",import.meta.url));
    for (const token of ["const html=emailFrame(", "EMAIL_HEADING_STYLE", "EMAIL_CTA_STYLE", "deliverWeekly(", "unsubscribe", "#FBF7F1", "#59191F"]) check(source.includes(token),slug+" missing "+token);
  });
}
