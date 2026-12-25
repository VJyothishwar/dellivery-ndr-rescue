import crypto from 'node:crypto';
import fs from 'node:fs';
import {maskPhone,maskPII} from './safety.js';
const FILE=process.env.DATA_FILE||'/tmp/dellivery-ndr-data.json';
let state={conversations:[],seq:100};
try{const raw=fs.readFileSync(FILE,'utf8');const p=JSON.parse(raw);if(Array.isArray(p.conversations))state=p;}catch{}
export function persist(){try{fs.writeFileSync(FILE,JSON.stringify(state));}catch{}}
export function resetStore(){state={conversations:[],seq:100};persist();}
export function allConversations(){return state.conversations;}
export function getConversation(id){return state.conversations.find(c=>c.id===id||c.conversation_id===id)||null;}
export function createConversation(input){
  state.seq+=1;const id=`conv_${state.seq}_${crypto.randomBytes(3).toString('hex')}`;
  const now=new Date().toISOString();
  const conv={id,conversation_id:id,ndr_id:input.ndr_id||null,awb:input.awb||input.ndr_id||'DLV-DEMO',
    customer:{name:input.customer_name||'Customer',phone_masked:maskPhone(input.phone||''),language:input.language},
    language:input.language,failure_reason:input.failure_reason,reason:input.failure_reason,
    status:'awaiting_customer',next_action:'collect_details',human_takeover:false,opted_out:false,
    slots:{},messages:[],timeline:[],created_at:now,updated_at:now};
  state.conversations.unshift(conv);addTimeline(conv,'conversation_created',`NDR conversation created for ${conv.awb} (${conv.failure_reason}, ${conv.language})`);persist();return conv;
}
export function addMessage(conv,from,text,meta={}){
  const msg={id:`msg_${crypto.randomBytes(4).toString('hex')}`,from,role:from,text:maskPII(text),at:new Date().toISOString(),...meta};
  conv.messages.push(msg);conv.updated_at=msg.at;persist();return msg;
}
export function addTimeline(conv,type,detail){
  const ev={id:`evt_${crypto.randomBytes(4).toString('hex')}`,type,detail:maskPII(detail),at:new Date().toISOString()};
  conv.timeline.push(ev);conv.updated_at=ev.at;persist();return ev;
}
export function publicConversation(conv){
  if(!conv)return null;
  return {...conv,customer:{...conv.customer}};
}
export function metrics(){
  const cs=state.conversations;const by=(k)=>cs.reduce((a,c)=>(a[c[k]]=(a[c[k]]||0)+1,a),{});
  const resolved=cs.filter(c=>['rescheduled','closed_declined'].includes(c.status)).length;
  return {total_conversations:cs.length,resolved,resolution_rate:cs.length?Math.round(resolved/cs.length*100):0,
    awaiting_customer:cs.filter(c=>c.status==='awaiting_customer').length,
    human_takeover:cs.filter(c=>c.human_takeover).length,
    opted_out:cs.filter(c=>c.opted_out).length,
    by_status:by('status'),by_reason:by('failure_reason'),by_language:by('language')};
}
