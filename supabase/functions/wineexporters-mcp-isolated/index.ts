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
Deno.serve(req=>handler(publicFunctionRequest(req,"wineexporters-mcp-isolated",config.resource)));
