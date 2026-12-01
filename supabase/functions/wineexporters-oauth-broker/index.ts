import { createBroker, OAuthError } from "../_shared/wine-mcp-isolated/oauth-core.ts";
import { capabilityRpc } from "../_shared/wine-mcp-isolated/capability-rpc.ts";
import { websiteIdentity } from "../_shared/wine-mcp-isolated/website-identity.ts";
import { subscriptionAllowed } from "../_shared/wine-mcp-isolated/subscriber-access.ts";
import { publicConfig } from "../_shared/wine-mcp-isolated/public-config.ts";
import { publicFunctionRequest } from "../_shared/wine-mcp-isolated/edge-request.ts";
const config=publicConfig(key=>Deno.env.get(key));
const enabled=true;
const call=capabilityRpc("broker",Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const identify=websiteIdentity(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!);
const handler=createBroker({...config,enabled},async (op,data)=>{
 if(op==="decision" && data.approve===true){
  const account=await call("subscription_account",{user_id:data.user_id,session_id:data.session_id});
  if(!await subscriptionAllowed(account,Deno.env.get("STRIPE_SECRET_KEY")||""))
   throw new OAuthError("active_subscription_required",403);
 }
 return call(op,data);
},identify);
Deno.serve(req=>{
 const request=publicFunctionRequest(req,"wineexporters-oauth-broker",config.issuer);
 if(req.method==="GET"&&new URL(request.url).pathname==="/health")
  return Response.json({status:"enabled",version:"subscribers.1",enabled},{headers:{"Cache-Control":"no-store"}});
 return handler(request);
});
