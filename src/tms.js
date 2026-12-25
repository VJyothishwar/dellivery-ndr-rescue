// M2/M4 TMS integration: retries+backoff, rate limiting, pagination, idempotent write-back.
// If TMS_BASE_URL is unset, a deterministic in-process sandbox is used so the
// live demo + eval hooks work without credentials. Point env vars at the real
// TMS sandbox and the same code path calls it.
import crypto from 'node:crypto';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export class RateLimiter{
  constructor(perSec=5){this.minInterval=1000/Math.max(1,perSec);this.next=0;this.chain=Promise.resolve();}
  async wait(){let release;this.chain=this.chain.then(async()=>{const now=Date.now();const at=Math.max(now,this.next);this.next=at+this.minInterval;if(at>now)await sleep(at-now);});await this.chain;}
}
export const SANDBOX_NDRS=[
 {id:'NDR-1001',awb:'DLV1001',customer_name:'Priya Sharma',phone:'+919876543210',language:'en',failure_reason:'address_incomplete',city:'Bengaluru',attempts:1,status:'ndr_open'},
 {id:'NDR-1002',awb:'DLV1002',customer_name:'Arjun Kumar',phone:'+919876543211',language:'hinglish',failure_reason:'customer_unavailable',city:'Delhi',attempts:2,status:'ndr_open'},
 {id:'NDR-1003',awb:'DLV1003',customer_name:'Meena Devi',phone:'+919876543212',language:'hi',failure_reason:'cod_refusal',city:'Lucknow',attempts:1,status:'ndr_open'},
 {id:'NDR-1004',awb:'DLV1004',customer_name:'Kavitha R',phone:'+919876543213',language:'ta',failure_reason:'gate_security',city:'Chennai',attempts:1,status:'ndr_open'},
 {id:'NDR-1005',awb:'DLV1005',customer_name:'Rahul Verma',phone:'+919876543214',language:'en',failure_reason:'phone_unreachable',city:'Pune',attempts:2,status:'ndr_open'},
 {id:'NDR-1006',awb:'DLV1006',customer_name:'Sneha Patil',phone:'+919876543215',language:'en',failure_reason:'wrong_address',city:'Mumbai',attempts:1,status:'ndr_open'}
];
export class TmsClient{
  constructor({baseUrl=process.env.TMS_BASE_URL||'',apiKey=process.env.TMS_API_KEY||'',fetchImpl=globalThis.fetch,maxRetries=Number(process.env.TMS_MAX_RETRIES||3),timeoutMs=Number(process.env.TMS_TIMEOUT_MS||4000),ratePerSec=Number(process.env.TMS_RATE_LIMIT_PER_SEC||5)}={}){
    this.baseUrl=baseUrl.replace(/\/$/,'');this.apiKey=apiKey;this.fetch=fetchImpl;this.maxRetries=maxRetries;this.timeoutMs=timeoutMs;this.limiter=new RateLimiter(ratePerSec);this.writebacks=new Map();this.sandboxWritebacks=[];
  }
  get mode(){return this.baseUrl?'remote':'sandbox';}
  async request(path,{method='GET',body,idempotencyKey}={}){
    if(!this.baseUrl)throw new Error('sandbox mode');
    let lastErr;
    for(let attempt=0;attempt<=this.maxRetries;attempt++){
      await this.limiter.wait();
      try{
        const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),this.timeoutMs);
        const res=await this.fetch(this.baseUrl+path,{method,signal:ctrl.signal,headers:{'content-type':'application/json',...(this.apiKey?{authorization:`Bearer ${this.apiKey}`}:{}),...(idempotencyKey?{'idempotency-key':idempotencyKey}:{})},body:body?JSON.stringify(body):undefined});
        clearTimeout(t);
        if(res.status===429||res.status>=500)throw Object.assign(new Error(`TMS ${res.status}`),{retryable:true,retryAfter:Number(res.headers?.get?.('retry-after')||0)});
        if(!res.ok)throw Object.assign(new Error(`TMS ${res.status}`),{retryable:false});
        return await res.json().catch(()=>({}));
      }catch(e){lastErr=e;if(e.retryable===false||attempt===this.maxRetries)break;
        const backoff=Math.min(4000,(e.retryAfter?e.retryAfter*1000:250*2**attempt))+Math.random()*100;await sleep(backoff);}
    }
    throw lastErr;
  }
  async listNdrs({page=1,pageSize=2}={}){
    if(this.mode==='sandbox'){const start=(page-1)*pageSize;return {data:SANDBOX_NDRS.slice(start,start+pageSize),page,page_size:pageSize,total:SANDBOX_NDRS.length,has_more:start+pageSize<SANDBOX_NDRS.length,source:'sandbox'};}
    const r=await this.request(`/ndrs?page=${page}&page_size=${pageSize}`);
    const data=r.data||r.items||r.results||[];const total=r.total??data.length;
    return {data,page,page_size:pageSize,total,has_more:r.has_more??(page*pageSize<total),source:'remote'};
  }
  async listAllNdrs({pageSize=2,maxPages=50}={}){ // pagination
    const all=[];for(let page=1;page<=maxPages;page++){const r=await this.listNdrs({page,pageSize});all.push(...r.data);if(!r.has_more||r.data.length===0)break;}return all;
  }
  async getNdr(id){
    if(this.mode==='sandbox')return SANDBOX_NDRS.find(n=>n.id===id||n.awb===id)||null;
    try{return await this.request(`/ndrs/${encodeURIComponent(id)}`);}catch{return null;}
  }
  idempotencyKey(payload){return 'ndr-'+crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0,32);}
  async writeBack({ndrId,conversationId,status,nextAction,slots={},note=''}){
    const payload={ndr_id:ndrId,conversation_id:conversationId,status,next_action:nextAction,slots,note,source:'dellivery-ndr-rescue'};
    const key=this.idempotencyKey(payload);
    if(this.writebacks.has(key))return {...this.writebacks.get(key),deduplicated:true};
    let result;
    if(this.mode==='sandbox'){result={ok:true,mode:'sandbox',idempotency_key:key,recorded_at:new Date().toISOString(),payload};this.sandboxWritebacks.push(result);}
    else{const r=await this.request(`/ndrs/${encodeURIComponent(ndrId)}/write-back`,{method:'POST',body:payload,idempotencyKey:key});result={ok:true,mode:'remote',idempotency_key:key,recorded_at:new Date().toISOString(),response:r};}
    this.writebacks.set(key,result);return result;
  }
}
export const tms=new TmsClient();
