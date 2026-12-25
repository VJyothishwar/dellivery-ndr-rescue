import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {openingMessage,agentReply,normalizeReason,normalizeLanguage} from './agent.js';
import {sanitizeReply,maskPII} from './safety.js';
import {tms,SANDBOX_NDRS} from './tms.js';
import {allConversations,getConversation,createConversation,addMessage,addTimeline,publicConversation,metrics,persist} from './store.js';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
function send(res,code,obj){const body=JSON.stringify(obj);res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','access-control-allow-origin':'*','access-control-allow-headers':'content-type,authorization','access-control-allow-methods':'GET,POST,OPTIONS'});res.end(body);}
async function readBody(req){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1e6)throw new Error('body too large');}if(!raw)return {};try{return JSON.parse(raw);}catch{return {message:raw};}}
function seedIfEmpty(){
  if(allConversations().length)return;
  for(const n of SANDBOX_NDRS.slice(0,4)){
    const c=createConversation({ndr_id:n.id,awb:n.awb,customer_name:n.customer_name,phone:n.phone,language:n.language,failure_reason:n.failure_reason});
    addMessage(c,'agent',openingMessage({name:n.customer_name,awb:n.awb,reason:n.failure_reason,language:n.language}));
  }
}
async function createEvalConversation(body){
  const ndrId=body.ndr_id||body.ndrId||body.shipment_id||body.awb||body.id||null;
  const tmsCase=ndrId?await tms.getNdr(ndrId):null;
  const cust=body.customer||{};
  const language=normalizeLanguage(body.language||cust.language||tmsCase?.language||'en');
  const reason=normalizeReason(body.failure_reason||body.reason||body.ndr_reason||tmsCase?.failure_reason||'other');
  const conv=createConversation({ndr_id:tmsCase?.id||ndrId,awb:body.awb||tmsCase?.awb||ndrId,customer_name:body.customer_name||cust.name||tmsCase?.customer_name,phone:body.phone||cust.phone||tmsCase?.phone,language,failure_reason:reason});
  const opening=openingMessage({name:conv.customer.name,awb:conv.awb,reason,language});
  addMessage(conv,'agent',opening);
  addTimeline(conv,'whatsapp_opening_sent','WhatsApp opening message sent in customer language');
  let writeback=null;
  try{writeback=await tms.writeBack({ndrId:conv.ndr_id||conv.awb,conversationId:conv.id,status:conv.status,nextAction:conv.next_action,note:'Conversation started'});addTimeline(conv,'tms_writeback',`TMS write-back ${writeback.idempotency_key} (${writeback.mode})`);}catch(e){addTimeline(conv,'tms_writeback_failed',String(e.message||e));}
  persist();
  return {conv,opening,writeback};
}
async function handleCustomerMessage(conv,text){
  addMessage(conv,'customer',text);addTimeline(conv,'customer_reply',maskPII(text).slice(0,160));
  if(conv.human_takeover){
    conv.status='human_takeover';conv.next_action='human_agent_reply';persist();
    return {reply:null,intent:'human_takeover',status:conv.status,next_action:conv.next_action,resolved:false,slots:conv.slots,writeback:null};
  }
  const r=agentReply({text,language:conv.language,reason:conv.failure_reason});
  conv.status=r.status;conv.next_action=r.next_action;conv.slots={...conv.slots,...r.slots};
  if(r.intent==='opt_out')conv.opted_out=true;
  addMessage(conv,'agent',r.reply);addTimeline(conv,'agent_reply',`Intent ${r.intent}; next action ${r.next_action}`);
  let writeback=null;
  try{writeback=await tms.writeBack({ndrId:conv.ndr_id||conv.awb,conversationId:conv.id,status:conv.status,nextAction:conv.next_action,slots:conv.slots,note:`Customer intent: ${r.intent}`});addTimeline(conv,'tms_writeback',`TMS write-back ${writeback.idempotency_key} (${writeback.mode})`);}catch(e){addTimeline(conv,'tms_writeback_failed',String(e.message||e));}
  persist();return {...r,writeback};
}
export default async function handler(req,res){
  try{
    const url=new URL(req.url,'http://localhost');const p=url.pathname;
    if(req.method==='OPTIONS')return send(res,204,{});
    if(p==='/api/health')return send(res,200,{ok:true,service:'dellivery-ndr-rescue',tms_mode:tms.mode,time:new Date().toISOString()});
    if(p==='/api/metrics'){seedIfEmpty();return send(res,200,metrics());}
    if(p==='/api/tms/ndrs'&&req.method==='GET'){
      const page=Number(url.searchParams.get('page')||1),pageSize=Number(url.searchParams.get('page_size')||2);
      return send(res,200,await tms.listNdrs({page,pageSize}));
    }
    if(p==='/api/tms/sync'&&req.method==='POST'){
      const ndrs=await tms.listAllNdrs({pageSize:2});let created=0;
      for(const n of ndrs){if(!allConversations().some(c=>c.ndr_id===n.id)){await createEvalConversation({ndr_id:n.id});created++;}}
      return send(res,200,{ok:true,synced:ndrs.length,created,source:tms.mode});
    }
    // Exact eval hooks required by the brief
    if(p==='/api/eval/conversations'&&req.method==='POST'){
      const body=await readBody(req);const {conv,opening,writeback}=await createEvalConversation(body);
      return send(res,201,{id:conv.id,conversation_id:conv.id,ndr_id:conv.ndr_id,awb:conv.awb,status:conv.status,language:conv.language,failure_reason:conv.failure_reason,reason:conv.failure_reason,reply:opening,response:opening,message:opening,messages:conv.messages,next_action:conv.next_action,timeline:conv.timeline,tms_writeback:writeback,conversation:publicConversation(conv)});
    }
    const evalMsg=p.match(/^\/api\/eval\/conversations\/([^/]+)\/messages$/);
    if(evalMsg&&req.method==='POST'){
      const conv=getConversation(decodeURIComponent(evalMsg[1]));if(!conv)return send(res,404,{error:'conversation_not_found'});
      const body=await readBody(req);const text=body.message??body.text??body.body??body.content??'';
      if(!String(text).trim())return send(res,400,{error:'message_required'});
      const r=await handleCustomerMessage(conv,String(text));
      return send(res,200,{id:conv.id,conversation_id:conv.id,status:conv.status,language:conv.language,failure_reason:conv.failure_reason,reply:r.reply,response:r.reply,message:r.reply,intent:r.intent,resolved:r.resolved,next_action:r.next_action,extracted:r.slots,slots:conv.slots,messages:conv.messages,timeline:conv.timeline,tms_writeback:r.writeback,conversation:publicConversation(conv)});
    }
    if(p==='/api/conversations'&&req.method==='GET'){
      seedIfEmpty();let cs=allConversations();
      const q=url.searchParams;
      if(q.get('status'))cs=cs.filter(c=>c.status===q.get('status'));
      if(q.get('reason'))cs=cs.filter(c=>c.failure_reason===q.get('reason'));
      if(q.get('language'))cs=cs.filter(c=>c.language===q.get('language'));
      if(q.get('search')){const s=q.get('search').toLowerCase();cs=cs.filter(c=>JSON.stringify(c).toLowerCase().includes(s));}
      return send(res,200,{data:cs.map(publicConversation),total:cs.length,metrics:metrics()});
    }
    const convRoute=p.match(/^\/api\/conversations\/([^/]+)(?:\/(takeover|agent-message|messages))?$/);
    if(convRoute){
      seedIfEmpty();const conv=getConversation(decodeURIComponent(convRoute[1]));if(!conv)return send(res,404,{error:'conversation_not_found'});
      if(req.method==='GET'&&!convRoute[2])return send(res,200,publicConversation(conv));
      if(req.method==='POST'&&convRoute[2]==='takeover'){
        const body=await readBody(req);conv.human_takeover=body.human_takeover!==false;
        conv.status=conv.human_takeover?'human_takeover':'awaiting_customer';conv.next_action=conv.human_takeover?'human_agent_reply':'collect_details';
        addTimeline(conv,conv.human_takeover?'human_takeover_on':'human_takeover_off',conv.human_takeover?'Human agent took over':'Returned to AI agent');persist();
        return send(res,200,publicConversation(conv));
      }
      if(req.method==='POST'&&convRoute[2]==='agent-message'){
        const body=await readBody(req);const text=sanitizeReply(String(body.message||body.text||''));
        if(!text)return send(res,400,{error:'message_required'});
        addMessage(conv,'human_agent',text);addTimeline(conv,'human_agent_reply',text.slice(0,160));persist();
        return send(res,200,publicConversation(conv));
      }
      if(req.method==='POST'&&convRoute[2]==='messages'){
        const body=await readBody(req);const r=await handleCustomerMessage(conv,String(body.message||body.text||''));
        return send(res,200,{...publicConversation(conv),reply:r.reply,intent:r.intent});
      }
    }
    if(p.startsWith('/api/'))return send(res,404,{error:'not_found',path:p});
    // Static ops console
    const file=p==='/'?'index.html':p.replace(/^\//,'');
    const safe=path.normalize(path.join(ROOT,'public',file));
    if(!safe.startsWith(path.join(ROOT,'public'))||!fs.existsSync(safe)||fs.statSync(safe).isDirectory()){
      const idx=path.join(ROOT,'public','index.html');res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(idx));
    }
    const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
    res.writeHead(200,{'content-type':types[path.extname(safe)]||'application/octet-stream'});return res.end(fs.readFileSync(safe));
  }catch(e){return send(res,500,{error:'internal_error',detail:String(e.message||e)});}
}
