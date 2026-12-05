// WineExporters V2 email design. Pure presentation helpers: no network or data writes.
export const EMAIL_LOGO_URL = "https://resend-attachments.s3.amazonaws.com/YqSOSiGSaKQ4qSgo1wmPaQ/98045f6e-8888-45c2-a471-97bc169baf2b";
export const EMAIL_BODY_FONT = "Inter,Arial,Helvetica,sans-serif";
export const EMAIL_HEADING_FONT = "'Bricolage Grotesque',Arial,Helvetica,sans-serif";
export const EMAIL_LOGO = `<img src="${EMAIL_LOGO_URL}" alt="WineExporters" width="210" height="69" border="0" style="display:block;width:210px;height:auto;max-width:100%;font-family:${EMAIL_HEADING_FONT};font-size:24px;line-height:30px;font-weight:800;color:#FFFFFF;">`;
export const EMAIL_HEADING_STYLE = `font-family:${EMAIL_HEADING_FONT};font-size:26px;line-height:1.25;font-weight:800;color:#59191F;margin:0 0 18px;`;
export const EMAIL_CTA_STYLE = `display:inline-block;background-color:#C8F031;color:#2A0D10;text-decoration:none;font-family:${EMAIL_BODY_FONT};font-size:15px;line-height:20px;font-weight:700;padding:13px 18px;border-radius:14px;border-bottom:3px solid #9BBE1A;`;
export function emailFrame(content: string, footer = "") {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge"></head>
<body style="margin:0;padding:0;background-color:#F6EFE4;font-family:${EMAIL_BODY_FONT};color:#2A0D10;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F6EFE4"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #E8DACA;border-radius:24px;">
<tr><td bgcolor="#59191F" style="background-color:#59191F;padding:24px 28px;border-radius:24px 24px 0 0;">${EMAIL_LOGO}</td></tr>
<tr><td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:28px;font-family:${EMAIL_BODY_FONT};font-size:15px;line-height:1.6;color:#2A0D10;">${content}</td></tr>
${footer ? `<tr><td bgcolor="#FBF7F1" style="background-color:#FBF7F1;border-top:1px solid #E8DACA;padding:20px 28px;font-family:${EMAIL_BODY_FONT};font-size:13px;line-height:1.5;color:#6B4A4D;">${footer}</td></tr>` : ""}
</table></td></tr></table></body></html>`;
}
