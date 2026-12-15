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

env.PAYMENT_MODE='live'
env.STRIPE_SECRET_KEY='sk_live_mock'
current.livemode=true
await check('live upgrade',1,'pro',{livemode:true})
current.items.data[0].price.id='p1'
await check('live downgrade',2,'premium',{livemode:true})
await check('live duplicate',2,'premium',{livemode:true})
current.items.data[0].price.id='p2'
await check('reject test event in live',3,'premium',{},400)
await check('wrong live customer',4,'premium',{livemode:true,data:{object:{...current,customer:'cus_b'}}})
current.pending_update={}
await check('pending live update',5,'premium',{livemode:true})
current.pending_update=null
env.STRIPE_SECRET_KEY='sk_test_mock'
await check('reject test key in live',6,'premium',{livemode:true},500)
env.STRIPE_SECRET_KEY='sk_live_mock'
current.livemode=false
await check('reject test snapshot in live',7,'premium',{livemode:true},500)

current.livemode=true
db.exec("UPDATE stripe_customers SET stripeSubscriptionId=NULL WHERE userId='u'")
await check('known customer binding pending retries',8,'premium',{livemode:true},500)
db.exec("UPDATE stripe_customers SET stripeSubscriptionId='sub_a' WHERE userId='u'")
await check('binding established retry succeeds',8,'pro',{livemode:true})
await check('old live cancellation ignored',9,'pro',{livemode:true,type:'customer.subscription.deleted',data:{object:{...current,id:'sub_old',status:'canceled'}}})
assert.equal(db.prepare("SELECT stripeSubscriptionId FROM stripe_customers WHERE userId='u'").get().stripeSubscriptionId,'sub_a')
console.log('PASS current live binding preserved')
await check('replayed live event ignored',8,'pro',{livemode:true})
assert.equal(db.prepare("SELECT stripeSubscriptionId FROM stripe_customers WHERE userId='u'").get().stripeSubscriptionId,'sub_a')
console.log('PASS replay preserves live binding')
