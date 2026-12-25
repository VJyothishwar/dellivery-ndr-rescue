// M6 Safety: PII masking, no refund/discount promises, STOP opt-out.
export function maskPhone(v=''){const d=String(v).replace(/\D/g,'');return d.length>=4?`******${d.slice(-4)}`:'******';}
export function maskPII(text=''){
  return String(text)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email masked]')
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g,m=>maskPhone(m))
    .replace(/\b\d{12}\b/g,'[id masked]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,'[card masked]');
}
const FORBIDDEN=[/\brefund(ed)?\b/i,/\bdiscount\b/i,/\bcashback\b/i,/\bfree of charge\b/i,/\bcompensation\b/i,/\bguarantee(d)?\b/i,/पैसे वापस/,/छूट/,/பணம் திரும்ப/,/தள்ளுபடி/];
export function containsForbiddenPromise(text=''){return FORBIDDEN.some(r=>r.test(text));}
export function sanitizeReply(text=''){
  let out=maskPII(text);
  if(containsForbiddenPromise(out)){
    out='I can help reschedule or update the delivery details. For payment-related requests, our support team will review the case and contact you.';
  }
  return out;
}
export function isOptOut(text=''){return /^\s*(stop|unsubscribe|opt[\s-]?out|band karo|roko|நிறுத்து|வேண்டாம்)\s*[.!]*\s*$/i.test(String(text).trim());}
