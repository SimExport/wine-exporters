import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACKS, annualOffer, configuredPrice, packFor, validatePrice, fulfillCreditCheckout, refundCreditPurchase } from '../supabase/functions/_shared/monetization';
import { syncBillingAccount } from '../supabase/functions/stripe-webhook/billing-sync';
import { WINEEXPORTERS_PRICES } from '../supabase/functions/stripe-webhook/first-payment';
import { activeSubscription } from '../supabase/functions/_shared/wine-mcp-isolated/subscription';
test('approved EUR catalogue, malicious SKU and price mismatch fail closed',()=>{
 assert.deepEqual(Object.values(PACKS).map(p=>p.amount),[3900,9900,14900,8900,24900,37900,69900,1900,4900,7900]);
 for(const sku of ['__proto__','constructor',null,{},'search_9']) assert.equal(packFor(sku),null);
 assert.equal(annualOffer(false).amount,199000);assert.equal(annualOffer(true).amount,99000);
 assert.throws(()=>configuredPrice('standard_annual',()=>undefined));
 validatePrice({active:true,currency:'eur',unit_amount:199000,recurring:{interval:'year',interval_count:1}},199000,true);
 for(const price of [{active:false,currency:'eur',unit_amount:3900},{active:true,currency:'usd',unit_amount:3900},{active:true,currency:'eur',unit_amount:1},{active:true,currency:'eur',unit_amount:3900,recurring:{interval:'month'}}]) assert.throws(()=>validatePrice(price,3900));
});
function checkoutFixture() {
 const calls:any[]=[];
 const order={id:'order',user_id:'u',customer_id:'cus_u',session_id:'cs_u',amount:3900,price_id:'price_u'};
 const session:any={id:'cs_u',mode:'payment',metadata:{purpose:'wineexporters_credits',order_id:'order'},payment_status:'paid',status:'complete',client_reference_id:'u',customer:'cus_u',currency:'eur',amount_subtotal:3900,line_items:{data:[{quantity:1,price:{id:'price_u'}}]},payment_intent:'pi_u',created:1800000000};
 const stripe={checkout:{sessions:{retrieve:async()=>session}}};
 const admin={from:()=>({select:()=>({eq:()=>({single:async()=>({data:order})})})}),rpc:async(...args:any[])=>{calls.push(args);return {};}};
 return {session,stripe,admin,calls};
}
test('checkout completed unpaid/canceled never grants; async paid uses same fulfillment key',async()=>{
 const f=checkoutFixture(); f.session.payment_status='unpaid';
 assert.equal(await fulfillCreditCheckout(f.stripe,f.admin,{id:'cs_u'}),true);assert.equal(f.calls.length,0);
 f.session.payment_status='paid';f.session.status='expired';await fulfillCreditCheckout(f.stripe,f.admin,{id:'cs_u'});assert.equal(f.calls.length,0);
 f.session.status='complete';await fulfillCreditCheckout(f.stripe,f.admin,{id:'cs_u'});await fulfillCreditCheckout(f.stripe,f.admin,{id:'cs_u'});
 assert.deepEqual(f.calls[0],f.calls[1]);assert.equal(f.calls[0][1]._payment,'pi_u');
});
test('checkout ownership/amount/line mismatch cannot grant; failed RPC requests webhook retry',async()=>{
 for(const [key,value] of [['client_reference_id','other'],['customer','cus_other'],['amount_subtotal',1],['currency','usd'],['line_items',{data:[]}]] as const) {
  const f=checkoutFixture();f.session[key]=value;
  await assert.rejects(fulfillCreditCheckout(f.stripe,f.admin,{id:'cs_u'}),/mismatch/);assert.equal(f.calls.length,0);
 }
 const f=checkoutFixture();f.admin.rpc=async()=>({error:'failed'} as any);
 await assert.rejects(fulfillCreditCheckout(f.stripe,f.admin,{id:'cs_u'}),/fulfillment_failed/);
});
test('refund errors retry; no payment identity never calls database',async()=>{
 let calls=0;
 const admin={rpc:async()=>{calls++;return {error:true};}};
 await refundCreditPurchase(admin,{amount_refunded:1});assert.equal(calls,0);
 await assert.rejects(refundCreditPurchase(admin,{payment_intent:'pi',amount_refunded:1}),/refund_failed/);
});
test('billing canonical snapshot: duplicate renewals do not reset credits, unpaid upgrade is blocked',async()=>{
 const price=[...WINEEXPORTERS_PRICES][0];let paid=true;const calls:any[]=[];
 const sub={id:'sub',status:'active',customer:'cus_u',created:1,latest_invoice:'in',items:{data:[{current_period_end:1800000000,price:{id:price,unit_amount:199000,recurring:{interval:'year'}}}]}};
 const stripe={subscriptions:{list:async()=>({data:[sub],has_more:false})},invoices:{retrieve:async()=>({status:paid?'paid':'open',amount_remaining:paid?0:199000})}};
 const admin={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{user_id:'u'}})})})}),rpc:async(...args:any[])=>{calls.push(args);return {};}};
 await syncBillingAccount(stripe,admin,'cus_u');await syncBillingAccount(stripe,admin,'cus_u');
 assert.deepEqual({...calls[0][1],_observed_at:null},{...calls[1][1],_observed_at:null});assert.equal(calls[0][0],'sync_billing_account');assert.equal(calls[0][1]._interval,'year');
 paid=false;await syncBillingAccount(stripe,admin,'cus_u');assert.equal(calls[2][1]._status,'past_due');
 stripe.subscriptions.list=async()=>({data:[sub,sub],has_more:false});await assert.rejects(syncBillingAccount(stripe,admin,'cus_u'),/multiple_subscriptions/);
});
test('MCP annual eligibility accepts configured annual price only, retains identity check',async()=>{
 const account={email:'user@example.com',stripe_customer_id:'cus_Test'};
 const request=async(input:any)=>new Response(JSON.stringify(String(input).includes('subscriptions?')?{data:[{status:'active',customer:'cus_Test',items:{data:[{price:{id:'price_annual',product:'prod_unknown'}}]}}],has_more:false}:{email:account.email}));
 assert.equal(await activeSubscription(account,'test',request),false);
 assert.equal(await activeSubscription(account,'test',request,['price_annual']),true);
 assert.equal(await activeSubscription({...account,email:'other@example.com'},'test',request,['price_annual']),false);
});
import { createCheckoutHandler } from '../supabase/functions/monetization-checkout/core';
function endpointFixture({founding=false,active=true,enabled=true,live=false}={}) {
 const calls:any[]=[];
 const activeSub:any={id:'sub',status:'active',items:{data:[{id:'si',price:{id:'price_1T17dgK7E7uiZKC0kOXpLP7Y',recurring:{interval:'month'}}}]}};
 const admin:any={rpc:async(name:string)=>({data:name==='annual_checkout_ready'?true:'checkout_claim'}),auth:{getUser:async()=>({data:{user:{id:'u',email:'user@example.com'}}})},from:(table:string)=>({
  select:()=>({eq:()=>({single:async()=>({data:{stripe_customer_id:'cus_u'}}),maybeSingle:async()=>({data:{founding}})})}),
  insert:async(data:any)=>{calls.push(['order',data]);return {};},update:()=>({eq:async()=>({})}),
 })};
 const env=(key:string)=>({MONETIZATION_ENABLED:String(enabled),STRIPE_SECRET_KEY:live?'sk_live_placeholder':'sk_test_placeholder',STRIPE_PORTAL_STANDARD:'bpc_standard',STRIPE_PORTAL_FOUNDING:'bpc_founding',STRIPE_PRICE_STANDARD_ANNUAL:'price_standard',STRIPE_PRICE_FOUNDING_ANNUAL:'price_founding',STRIPE_PRICE_SEARCH_1:'price_search',STRIPE_PRICE_EXPORT_100:'price_100',STRIPE_PRICE_EXPORT_500:'price_500',STRIPE_PRICE_EXPORT_1000:'price_1000'} as Record<string,string>)[key];
 const stripe:any={customers:{retrieve:async()=>({email:'user@example.com'})},subscriptions:{list:async()=>({data:active?[activeSub]:[],has_more:false})},
 prices:{retrieve:async(id:string)=>({active:true,currency:'eur',unit_amount:id==='price_search'?3900:id==='price_founding'?99000:199000,recurring:id==='price_search'?null:{interval:'year',interval_count:1}})},
 checkout:{sessions:{create:async(data:any,options:any)=>{calls.push(['checkout',data,options]);return {id:'cs_u',url:'https://checkout.stripe.com/test'};}}},
 billingPortal:{sessions:{create:async(data:any)=>{calls.push(['portal',data]);return {url:'https://billing.stripe.com/test'};}}}};
 const handler=createCheckoutHandler({env,syncBilling:async()=>{},createClient:()=>admin,Stripe:class {constructor(){return stripe;}}});
 const invoke=(body:any)=>handler(new Request('https://example.com',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify(body)}));
 return {calls,admin,stripe,invoke,activeSub};
}
test('checkout API: feature gate, authentication, test mode and extraction phase 2 enforced',async()=>{
 let f=endpointFixture({enabled:false});assert.equal((await f.invoke({sku:'search_1'})).status,503);assert.equal(f.calls.length,0);
 f=endpointFixture();f.admin.auth.getUser=async()=>({data:{user:null},error:true});assert.equal((await f.invoke({sku:'search_1'})).status,401);
 f=endpointFixture({live:true});assert.equal((await f.invoke({sku:'search_1'})).status,503);
 f=endpointFixture();assert.equal((await f.invoke({sku:'export_100'})).status,409);
 assert.equal((await f.invoke({sku:'founding_annual',founding:true,amount:1})).status,400);
 f=endpointFixture({active:false});assert.equal((await f.invoke({sku:'search_1'})).status,403);
});
test('checkout API: server SKU/amount/identity; forged Founding ignored; eligible user gets 990 annual',async()=>{
 for(const founding of [false,true]){
  const f=endpointFixture({founding,active:false});assert.equal((await f.invoke({sku:'annual',founding:!founding,amount:1})).status,200);
  const data=f.calls.find(c=>c[0]==='checkout')[1];assert.equal(data.line_items[0].price,founding?'price_founding':'price_standard');assert.equal(data.mode,'subscription');assert.equal(data.customer,'cus_u');assert.equal(data.client_reference_id,'u');
 }
 const f=endpointFixture();assert.equal((await f.invoke({sku:'search_1',units:10000,amount:1})).status,200);
 const order=f.calls.find(c=>c[0]==='order')[1];assert.equal(order.units,1);assert.equal(order.amount,3900);assert.equal(order.kind,'search');
});
test('checkout API: existing monthly subscription uses Stripe confirmation and never creates another',async()=>{
 const f=endpointFixture();assert.equal((await f.invoke({sku:'annual'})).status,200);
 assert.equal(f.calls.filter(c=>c[0]==='checkout').length,0);
 const portal=f.calls.find(c=>c[0]==='portal')[1];assert.equal(portal.configuration,'bpc_standard');assert.equal(portal.flow_data.type,'subscription_update_confirm');assert.equal(portal.flow_data.subscription_update_confirm.subscription,'sub');
 f.activeSub.items.data[0].price.recurring.interval='year';assert.equal((await f.invoke({sku:'annual'})).status,409);
});
test('checkout API: unrelated products and duplicated active subscriptions never authorize packs',async()=>{
 const f=endpointFixture(); f.activeSub.items.data[0].price.id='price_other';
 assert.equal((await f.invoke({sku:'search_1'})).status,403);
 f.stripe.subscriptions.list=async()=>({data:[f.activeSub,f.activeSub],has_more:false});
 assert.equal((await f.invoke({sku:'annual'})).status,409);
 assert.equal(f.calls.length,0);
});

test('checkout routes eligible annual switches through the dedicated portal and collects tax on packs',async()=>{
 const f=endpointFixture({founding:true});
 f.activeSub.items.data[0].price.id='price_1TI7IsK7E7uiZKC0vIcHojGh';
 assert.equal((await f.invoke({sku:'annual'})).status,200);
 assert.equal(f.calls.find(c=>c[0]==='portal')[1].configuration,'bpc_founding');
 assert.equal((await f.invoke({sku:'search_1'})).status,200);
 assert.equal(f.calls.find(c=>c[0]==='checkout')[1].automatic_tax.enabled,true);
});

test('annual checkout remains closed until annual allowances are enabled',async()=>{
 const f=endpointFixture(); f.admin.rpc=async()=>({data:false});
 assert.equal((await f.invoke({sku:'annual'})).status,503);
 assert.equal(f.calls.length,0);
});

test('Importer packs require the ledger and use server prices and quantities',async()=>{
 for(const [units,amount] of [[100,1900],[500,4900],[1000,7900]]){
  const f=endpointFixture();
  f.admin.rpc=async(name:string)=>({data:name==='importer_credit_ready'});
  f.stripe.prices.retrieve=async(id:string)=>{assert.equal(id,'price_'+units);return {active:true,currency:'eur',unit_amount:amount,recurring:null};};
  assert.equal((await f.invoke({sku:'export_'+units,units:99999,amount:0})).status,200);
  const order=f.calls.find(c=>c[0]==='order')[1];
  assert.deepEqual([order.units,order.amount,order.kind],[units,amount,'export']);
 }
});
