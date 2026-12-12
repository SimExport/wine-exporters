// Offline configuration check only. No HTTP, OAuth exchange, token output or send.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const expectedScopes = new Set([
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/gmail.send',
]);
const callback = 'http://127.0.0.1:54321/functions/v1/gmail-oauth-callback';

export function validateTestConfig(config, credentials) {
  const issues = [];
  if (config.project_id !== 'wineexporters') issues.push('Unexpected Cloud project');
  if (!/^1073603990563-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(config.client_id ?? '')) {
    issues.push('Unexpected client identity');
  }
  if (config.redirect_uri !== callback) issues.push('Only the exact local callback is permitted');
  if (!Array.isArray(config.scopes) || config.scopes.length !== expectedScopes.size ||
      new Set(config.scopes).size !== expectedScopes.size ||
      config.scopes.some(scope => !expectedScopes.has(scope))) {
    issues.push('Scope set must be exactly send + openid + email');
  }
  if (config.publishing_status !== 'Testing' || config.test_user !== 'simon@exportvins.fr') {
    issues.push('Pilot must be Testing and limited to Simon');
  }
  if (config.send_enabled !== false) issues.push('Sending must stay disabled during preparation');
  if (Object.keys(config).some(key => /secret|token|password/i.test(key))) {
    issues.push('Public configuration contains a credential field');
  }
  if (credentials !== undefined) {
    const web = credentials?.web;
    if (!web || credentials.installed) issues.push('Expected a web OAuth client');
    else {
      if (web.project_id !== config.project_id || web.client_id !== config.client_id) {
        issues.push('Downloaded credentials do not match the configured client');
      }
      if (web.auth_uri !== 'https://accounts.google.com/o/oauth2/auth' ||
          web.token_uri !== 'https://oauth2.googleapis.com/token') {
        issues.push('Unexpected Google endpoints');
      }
      if (!Array.isArray(web.redirect_uris) || web.redirect_uris.length !== 1 ||
          web.redirect_uris[0] !== callback || (web.javascript_origins ?? []).length !== 0) {
        issues.push('Downloaded credentials have unexpected origins or redirects');
      }
      if (typeof web.client_secret !== 'string' || !web.client_secret.length) {
        issues.push('Missing client secret');
      }
    }
  }
  return issues;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const config = JSON.parse(await readFile(new URL('./test-config.json', import.meta.url), 'utf8'));
    const credentials = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : undefined;
    const issues = validateTestConfig(config, credentials);
    for (const issue of issues) console.error(issue);
    if (issues.length) process.exitCode = 1;
    else console.log('Offline configuration checks passed. OAuth connection and sending are NOT tested.');
    if (config.credential_status !== 'ready') {
      console.log('Live use blocked: isolated Supabase startup and secure secret installation remain required.');
    }
  } catch {
    // Never echo a parsing error: it can contain part of the credential JSON.
    console.error('Unable to read or validate configuration. No credential content was logged.');
    process.exitCode = 1;
  }
}
