CREATE OR REPLACE FUNCTION wine_mcp_private.client_redirect_allowed(client text, registered text[], target text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(case
  when client in ('https://chatgpt.com/oauth/codex/client.json','https://claude.ai/oauth/claude-code-client-metadata') then
    case when target ~ '^http://(127[.]0[.]0[.]1|localhost):[0-9]{1,5}/callback$' then
      split_part(split_part(target,'/',3),':',2)::integer between 1 and 65535
      and regexp_replace(target,':[0-9]{1,5}/callback$','/callback')=any(registered)
    else false end
  when client='wineexporters-cursor-pilot' then target=any(registered) and target in ('http://localhost:8787/callback','https://www.cursor.com/agents/mcp/oauth/callback')
  else target=any(registered) and target ~ '^https://[^/@#[:space:]]+(/[^#[:space:]]*)?$'
 end,false);
$function$
;
revoke all on function wine_mcp_private.client_redirect_allowed(text,text[],text) from public,anon,authenticated;
insert into wine_mcp_private.clients(id,name,redirect_uris,scopes,enabled) values
 ('https://claude.ai/oauth/mcp-oauth-client-metadata','Claude — WineExporters pilote',array['https://claude.ai/api/mcp/auth_callback'],array['wineexporters:account','wineexporters:importers','wineexporters:crm:read','wineexporters:crm:write'],true),
 ('wineexporters-claude-pilot','Claude — WineExporters pilote (configuration manuelle)',array['https://claude.ai/api/mcp/auth_callback'],array['wineexporters:account','wineexporters:importers','wineexporters:crm:read','wineexporters:crm:write'],true),
 ('https://claude.ai/oauth/claude-code-client-metadata','Claude Code — WineExporters pilote',array['http://localhost/callback','http://127.0.0.1/callback'],array['wineexporters:account','wineexporters:importers','wineexporters:crm:read','wineexporters:crm:write'],true),
 ('wineexporters-cursor-pilot','Cursor — WineExporters pilote',array['http://localhost:8787/callback','https://www.cursor.com/agents/mcp/oauth/callback'],array['wineexporters:account','wineexporters:importers','wineexporters:crm:read','wineexporters:crm:write'],true)
 on conflict(id) do nothing;
