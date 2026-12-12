import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { validateTestConfig } from './preflight.mjs';

const config = JSON.parse(await readFile(new URL('./test-config.json', import.meta.url), 'utf8'));
const credentials = { web: {
  project_id: config.project_id, client_id: config.client_id,
  redirect_uris: [config.redirect_uri],
  auth_uri: 'https://accounts.google.com/o/oauth2/auth',
  token_uri: 'https://oauth2.googleapis.com/token',
  client_secret: 'fictional-test-value',
}};

test('accepts the isolated send-only pilot configuration', () => {
  assert.deepEqual(validateTestConfig(config, credentials), []);
});
test('rejects production callbacks and additional redirect URIs', () => {
  const production = 'https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/gmail-oauth-callback';
  assert.ok(validateTestConfig({ ...config, redirect_uri: production }).length);
  assert.ok(validateTestConfig(config, { web: { ...credentials.web,
    redirect_uris: [config.redirect_uri, production] } }).length);
});
test('rejects read permission, broad Gmail scope, missing identity and duplicates', () => {
  for (const scopes of [
    [...config.scopes, 'https://www.googleapis.com/auth/gmail.readonly'],
    ['https://mail.google.com/', 'openid', 'https://www.googleapis.com/auth/userinfo.email'],
    ['https://www.googleapis.com/auth/gmail.send'],
    [...config.scopes, config.scopes[0]],
  ]) assert.ok(validateTestConfig({ ...config, scopes }).length);
});
test('rejects other projects, installed clients and foreign token endpoints', () => {
  assert.ok(validateTestConfig(config, { web: { ...credentials.web, project_id: 'other' } }).length);
  assert.ok(validateTestConfig(config, { installed: credentials.web }).length);
  assert.ok(validateTestConfig(config, { web: { ...credentials.web,
    token_uri: 'https://example.invalid/token' } }).length);
});
test('rejects publishing, enabling sends, additional origins and public credentials', () => {
  assert.ok(validateTestConfig({ ...config, publishing_status: 'In production' }).length);
  assert.ok(validateTestConfig({ ...config, send_enabled: true }).length);
  assert.ok(validateTestConfig({ ...config, client_secret: 'fictional-test-value' }).length);
  assert.ok(validateTestConfig(config, { web: { ...credentials.web,
    javascript_origins: ['https://wine-exporters.com'] } }).length);
});
