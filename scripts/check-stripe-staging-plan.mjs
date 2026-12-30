import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import assert from 'node:assert/strict'
const src=readFileSync(new URL('../src/index-ledger.js',import.meta.url),'utf8')
const worker=Function('fetch',`
const Sentry={withSentry:(_,x)=>x}, emitMonitor=()=>{},deletedUserWebhookGuardEnabled=()=>false
`+src.replace(/^(import|export \{) .*$/gm,'').replace('export default','return'))(async()=>Response.json(current))
const db=new DatabaseSync(':memory:')
db.exec(`CREATE TABLE stripe_customers(userId TEXT PRIMARY KEY,stripeCustomerId,stripeSubscriptionId,subscriptionStatus,cancelAtPeriodEnd,currentPeriodEnd,createdAt,updatedAt);
CREATE TABLE stripe_webhook_events(eventId TEXT PRIMARY KEY,eventType,userId,plan,eventCreatedAt,processedAt,outcome);
CREATE TABLE user_plans(userId TEXT PRIMARY KEY,plan,createdAt,updatedAt);
INSERT INTO user_plans VALUES('u','premium',NULL,NULL);
INSERT INTO stripe_customers(userId,stripeCustomerId,stripeSubscriptionId)VALUES('u','cus_a','sub_a');`)
const env={PAYMENT_MODE:'test',STRIPE_SECRET_KEY:'sk_test_mock',STRIPE_WEBHOOK_SECRET:'whsec_mock',STRIPE_PREMIUM_PRICE_ID:'p1',STRIPE_PRO_PRICE_ID:'p2',
DB:{prepare(sql){const stmt=db.prepare(sql.replace(/\?(\d+)/g,':p$1'));return {bind(...args){const params=Object.fromEntries(args.map((x,i)=>['p'+(i+1),x]));return {first:()=>stmt.get(params),run:()=>({meta:stmt.run(params)})}}}}}}
let current={id:'sub_a',customer:'cus_a',metadata:{userId:'u',hegevaPlan:'premium'},livemode:false,status:'active',items:{data:[{quantity:1,price:{id:'p2'}}]}}
const now=Math.floor(Date.now()/1000)
async function check(label,n,expected,opts={},code=200){
 const body=JSON.stringify({object:'event',type:'customer.subscription.updated',livemode:false,id:'evt_'+n,created:now-100+n,data:{object:current},...opts})
 const sig=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(now+'.'+body).digest('hex')
 const res=await worker.fetch(new Request('https://test.invalid/api/billing/webhook',{method:'POST',body,headers:{'Stripe-Signature':'t='+now+',v1='+sig}}),env,{})
 assert.equal(res.status,code,await res.text())
 assert.equal(db.prepare('SELECT plan FROM user_plans').get().plan,expected,label)
 console.log('PASS',label)
}
await check('price overrides old metadata',2,'pro')
current.items.data[0].price.id='p1'
await check('duplicate',2,'pro')
await check('older event',1,'pro')
await check('downgrade',3,'premium')
current.items.data[0].price.id='p2'
await check('wrong customer',4,'premium',{data:{object:{...current,customer:'cus_b'}}})
await check('wrong mode',5,'premium',{livemode:true},400)
current.pending_update={}
await check('pending change',6,'premium')
current.pending_update=null
current.items.data[0].price.id='unknown'
await check('unknown price retries',7,'premium',{},500)
current.items.data[0].price.id='p2'
await check('retry',7,'pro')
await check('renewal with old metadata',8,'pro',{type:'invoice.paid',data:{object:{subscription:'sub_a',customer:'cus_a',status:'paid',subscription_details:{metadata:current.metadata}}}})
current.items.data[0].price.id='p1'
current.items.has_more=true
await check('truncated list',9,'pro')
current.items.has_more=false
current.metadata.userId='other'
await check('unknown identity',10,'pro')
current.metadata.userId='u'
current.cancel_at_period_end=true
await check('scheduled cancellation remains paid',11,'premium')
const checkout=readFileSync(new URL('../src/index.js',import.meta.url),'utf8')
const fragments=checkout.match(/if \(getPaymentMode\(env\) === "test"\) \{\s+form.set\("automatic_tax[^}]+\}/g)
assert.equal(fragments.length,2)
for(const mode of ['test','live']){
 for(const fragment of fragments){
 const form=new URLSearchParams()
 Function('form','getPaymentMode','env',fragment)(form,()=>mode,{})
 assert.equal(form.get('automatic_tax[enabled]'),mode==='test'?'true':null)
 assert.equal(form.get('managed_payments[enabled]'),mode==='test'?'false':null)
 }
 console.log('PASS Checkout flag blocks',mode)
}
const staleInvoice={type:'invoice.paid',data:{object:{subscription:'sub_old',customer:'cus_a',status:'paid',subscription_details:{metadata:current.metadata}}}}
await check('old subscription invoice',12,'premium',staleInvoice)
await check('old invoice replay',12,'premium',staleInvoice)
const bound=()=>db.prepare("SELECT stripeSubscriptionId FROM stripe_customers WHERE userId='u'").get().stripeSubscriptionId
assert.equal(bound(),'sub_a')
console.log('PASS replay preserves subscription binding')
await check('old cancellation',13,'premium',{type:'customer.subscription.deleted',data:{object:{...current,id:'sub_old',status:'canceled'}}})
assert.equal(bound(),'sub_a')
env.HEGEVA_TEST_SCOPE='legacy'
current.metadata.hegevaTestScope='isolated'
current.items.data[0].price.id='p2'
await check('foreign subscription',14,'premium')
await check('foreign invoice',15,'premium',{type:'invoice.paid',data:{object:{parent:{subscription_details:{metadata:current.metadata,subscription:'sub_a'}},customer:'cus_a',status:'paid'}}})
await check('foreign checkout',16,'premium',{type:'checkout.session.completed'})
assert.equal(db.prepare("SELECT count(*) n FROM stripe_webhook_events WHERE eventId IN ('evt_14','evt_15','evt_16')").get().n,0)
console.log('PASS foreign events leave no ledger rows')
env.HEGEVA_TEST_SCOPE='isolated'
await check('matching scope',17,'pro')
const blocks=checkout.match(/const testScope = String\(env\.HEGEVA_TEST_SCOPE[^}]+\}/g)
assert.equal(blocks.length,2)
for(const mode of ['test','live']){
 for(const [i,block] of blocks.entries()){
  const form=new URLSearchParams()
  Function('form','getPaymentMode','env',block)(form,()=>mode,env)
  for(const key of ['metadata[hegevaTestScope]',(i?'payment_intent_data':'subscription_data')+'[metadata][hegevaTestScope]'])
   assert.equal(form.get(key),mode==='test'?'isolated':null)
 }
 console.log('PASS Checkout scope',mode)
}
