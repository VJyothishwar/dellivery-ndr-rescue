import test from 'node:test';import assert from 'node:assert';
import http from 'node:http';
process.env.DATA_FILE='/tmp/dellivery-test-'+Date.now()+'.json';
const {default:handler}=await import('../src/app.js');
const {agentReply,openingMessage}=await import('../src/agent.js');
const {maskPII,sanitizeReply,containsForbiddenPromise}=await import('../src/safety.js');
const {TmsClient}=await import('../src/tms.js');

test('safety masks PII and blocks promises',()=>{
  assert.ok(!maskPII('call 9876543210').includes('9876543210'));
  assert.ok(containsForbiddenPromise('we will refund you with discount'));
  assert.ok(!/refund|discount/i.test(sanitizeReply('we will refund you')));
});
test('agent speaks 4 languages per reason',()=>{
  for(const lang of ['en','hinglish','hi','ta']){
    const m=openingMessage({name:'Priya',awb:'DLV1',reason:'address_incomplete',language:lang});
    assert.ok(m.includes('DLV1')&&m.includes('STOP'));
  }
  assert.ok(/पार्सल/.test(openingMessage({reason:'other',language:'hi'})));
  assert.ok(/பார்சல்/.test(openingMessage({reason:'other',language:'ta'})));
});
test('STOP opts out, reschedule resolves, payment goes to review',()=>{
  assert.equal(agentReply({text:'STOP'}).status,'opted_out');
  const r=agentReply({text:'Tomorrow 11 am'});assert.equal(r.status,'rescheduled');assert.equal(r.slots.pin_code,undefined);
  assert.equal(agentReply({text:'Flat 4B, MG Road, 560001'}).slots.pin_code,'560001');
  assert.equal(agentReply({text:'I want refund'}).status,'human_review');
});
test('TMS pagination + idempotent write-back (sandbox)',async()=>{
  const c=new TmsClient({baseUrl:''});
  const all=await c.listAllNdrs({pageSize:2});assert.ok(all.length>=6);
  const a=await c.writeBack({ndrId:'NDR-1001',conversationId:'x',status:'rescheduled',nextAction:'schedule_redelivery'});
  const b=await c.writeBack({ndrId:'NDR-1001',conversationId:'x',status:'rescheduled',nextAction:'schedule_redelivery'});
  assert.equal(a.idempotency_key,b.idempotency_key);assert.equal(b.deduplicated,true);
});
test('TMS retries on 500 then succeeds, rate limiter present',async()=>{
  let calls=0;const fetchImpl=async()=>{calls++;if(calls<3)return {status:500,ok:false,headers:{get:()=>null},json:async()=>({})};return {status:200,ok:true,headers:{get:()=>null},json:async()=>({data:[],total:0,has_more:false})};}
  const c=new TmsClient({baseUrl:'http://tms.test',fetchImpl,maxRetries:3,ratePerSec:100});
  const r=await c.listNdrs({});assert.equal(calls,3);assert.equal(r.source,'remote');
});
test('eval hooks end-to-end',async()=>{
  const srv=http.createServer(handler);await new Promise(r=>srv.listen(0,r));
  const base=`http://127.0.0.1:${srv.address().port}`;
  try{
    const h=await (await fetch(base+'/api/health')).json();assert.equal(h.ok,true);
    const created=await (await fetch(base+'/api/eval/conversations',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({awb:'DLV9001',failure_reason:'customer_unavailable',language:'ta',customer:{name:'Kavitha',phone:'+919876543210'}})})).json();
    assert.ok(created.conversation_id);assert.ok(created.reply.includes('DLV9001'));assert.ok(!JSON.stringify(created).includes('9876543210'));
    const replied=await (await fetch(`${base}/api/eval/conversations/${created.conversation_id}/messages`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message:'Tomorrow 11 am'})})).json();
    assert.equal(replied.status,'rescheduled');assert.ok(replied.tms_writeback.idempotency_key);
    const stop=await (await fetch(`${base}/api/eval/conversations/${created.conversation_id}/messages`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message:'STOP'})})).json();
    assert.equal(stop.status,'opted_out');
    const list=await (await fetch(base+'/api/conversations?language=ta')).json();assert.ok(list.total>=1);assert.ok(list.metrics.total_conversations>=1);
    const page=await (await fetch(base+'/api/tms/ndrs?page=1&page_size=2')).json();assert.equal(page.data.length,2);assert.equal(page.has_more,true);
  }finally{srv.close();}
});
