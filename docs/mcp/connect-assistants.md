# Connect WineExporters (private pilot)

Single remote Streamable HTTP endpoint: https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/wineexporters-mcp-isolated

## Claude
Customize > Connectors > Add custom connector. Name WineExporters; use the endpoint above; Sign in now; Use Claude's published identity. If necessary choose your own OAuth client ID: wineexporters-claude-pilot (public client, no secret). Sign in and consent on WineExporters.

## Cursor
Open Customize > MCP or edit ~/.cursor/mcp.json, merging the entry with existing servers. Public OAuth client ID, no secret.

```json
{
  "mcpServers": {
    "WineExporters": {
      "url": "https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/wineexporters-mcp-isolated",
      "auth": {
        "CLIENT_ID": "wineexporters-cursor-pilot",
        "scopes": [
          "wineexporters:account",
          "wineexporters:importers",
          "wineexporters:crm:read",
          "wineexporters:crm:write"
        ]
      }
    }
  }
}
```

Install link (open in Cursor): cursor://anysphere.cursor-deeplink/mcp/install?name=WineExporters&config=eyJ1cmwiOiJodHRwczovL2RtZ2FmbWlncWZ5Y3lhb3Bkdml3LnN1cGFiYXNlLmNvL2Z1bmN0aW9ucy92MS93aW5lZXhwb3J0ZXJzLW1jcC1pc29sYXRlZCIsImF1dGgiOnsiQ0xJRU5UX0lEIjoid2luZWV4cG9ydGVycy1jdXJzb3ItcGlsb3QiLCJzY29wZXMiOlsid2luZWV4cG9ydGVyczphY2NvdW50Iiwid2luZWV4cG9ydGVyczppbXBvcnRlcnMiLCJ3aW5lZXhwb3J0ZXJzOmNybTpyZWFkIiwid2luZWV4cG9ydGVyczpjcm06d3JpdGUiXX19

## Claude Code
`claude mcp add --transport http wineexporters https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/wineexporters-mcp-isolated` (then authenticate via /mcp; verify client support).

## Pilot boundary
Only existing admin pilot account can consent and call tools. Production launch to subscribers remains disabled. OAuth code flow with PKCE, fixed allowlisted metadata and redirect URIs, shared credits and revocation. No DCR for arbitrary clients. HTTP authorization entry and transactional SQL exchange/refresh/revoke tests passed; real Claude/Cursor user sign-in and tool calls remain to be verified.

Sources: https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp ; https://cursor.com/docs/mcp ; https://cursor.com/docs/mcp/install-links
