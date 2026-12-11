import { authorizationMetadata } from "../_shared/wine-mcp-isolated/oauth-core.ts";
import { createResourceHandler } from "../_shared/wine-mcp-isolated/resource-handler.ts";
import { capabilityRpc } from "../_shared/wine-mcp-isolated/capability-rpc.ts";
import { subscriptionAllowed } from "../_shared/wine-mcp-isolated/subscriber-access.ts";
import { publicConfig } from "../_shared/wine-mcp-isolated/public-config.ts";
import { publicFunctionRequest } from "../_shared/wine-mcp-isolated/edge-request.ts";
const config=publicConfig(key=>Deno.env.get(key));
const enabled=true;
const handler=createResourceHandler({...config,enabled},
 capabilityRpc("resource",Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!),
 identity=>subscriptionAllowed(identity,Deno.env.get("STRIPE_SECRET_KEY")||""));
Deno.serve(req=>{
 const request=publicFunctionRequest(req,"wineexporters-mcp-isolated",config.resource);
 // Compatibility mirror for clients probing the MCP path. Keep the canonical OAuth
 // issuer and broker unchanged; this endpoint exposes public metadata only.
 if(request.method==="GET" && new URL(request.url).pathname===new URL(config.resource).pathname+"/.well-known/oauth-authorization-server")
  return Response.json(authorizationMetadata({...config,enabled}),{headers:{"Cache-Control":"no-store"}});
 return handler(request);
});
