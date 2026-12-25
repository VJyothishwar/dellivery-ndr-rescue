// M3 Conversation agent: per NDR failure reason, in customer's language.
import {sanitizeReply,isOptOut,maskPII} from './safety.js';
export const REASONS=['address_incomplete','wrong_address','customer_unavailable','phone_unreachable','cod_refusal','gate_security','delivery_reschedule','refused_by_customer','other'];
export function normalizeReason(r='other'){
  const s=String(r).toLowerCase().replace(/[\s-]+/g,'_');
  const map={incomplete_address:'address_incomplete',address_issue:'address_incomplete',incorrect_address:'wrong_address',not_available:'customer_unavailable',customer_not_available:'customer_unavailable',unreachable:'phone_unreachable',phone_not_reachable:'phone_unreachable',cod:'cod_refusal',payment_refusal:'cod_refusal',security_gate:'gate_security',reschedule:'delivery_reschedule',refused:'refused_by_customer',customer_refused:'refused_by_customer'};
  if(REASONS.includes(s))return s; return map[s]||'other';
}
export function normalizeLanguage(l='en'){
  const s=String(l).toLowerCase();
  if(['hi','hindi','हिन्दी','हिंदी'].includes(s))return 'hi';
  if(['ta','tamil','தமிழ்'].includes(s))return 'ta';
  if(['hinglish','hi-en','en-hi'].includes(s))return 'hinglish';
  return 'en';
}
const OPEN={
 en:{address_incomplete:"Hello {name}, we could not deliver your parcel {awb} because the address looks incomplete. Please share the house/flat number, landmark and PIN code so we can retry delivery.",
 wrong_address:"Hello {name}, our delivery partner could not find the address for parcel {awb}. Please confirm the correct full address with landmark and PIN code.",
 customer_unavailable:"Hello {name}, we attempted delivery of parcel {awb} but you were unavailable. Please choose a convenient day and time for re-delivery.",
 phone_unreachable:"Hello {name}, we could not reach you on phone during delivery of parcel {awb}. Please confirm this number is correct and share a preferred delivery time.",
 cod_refusal:"Hello {name}, delivery of parcel {awb} could not be completed regarding the cash-on-delivery payment. Please tell us if you would like delivery again and keep the payable amount ready, or if you need support to review the order.",
 gate_security:"Hello {name}, our delivery partner could not enter the gate/security for parcel {awb}. Please share gate instructions or an alternate contact at the location.",
 delivery_reschedule:"Hello {name}, your parcel {awb} is ready for re-delivery. Please share your preferred day and time slot.",
 refused_by_customer:"Hello {name}, our records show parcel {awb} was not accepted at delivery. Please tell us if this was a mistake and you would like us to attempt delivery again.",
 other:"Hello {name}, we could not complete delivery of parcel {awb}. Please tell us what happened and how we can retry delivery."},
 hinglish:{address_incomplete:"Namaste {name}, aapka parcel {awb} deliver nahi ho paya kyunki address incomplete lag raha hai. Please house/flat number, landmark aur PIN code bhej dijiye, hum phir se delivery try karenge.",
 wrong_address:"Namaste {name}, delivery partner ko parcel {awb} ka address nahi mila. Please sahi full address, landmark aur PIN code confirm kar dijiye.",
 customer_unavailable:"Namaste {name}, parcel {awb} ki delivery try ki gayi lekin aap available nahi the. Please re-delivery ke liye convenient day aur time bata dijiye.",
 phone_unreachable:"Namaste {name}, parcel {awb} ki delivery ke time phone par contact nahi ho paya. Please confirm kijiye ye number sahi hai aur preferred delivery time bata dijiye.",
 cod_refusal:"Namaste {name}, parcel {awb} ki delivery COD payment ki wajah se complete nahi ho payi. Bataiye kya aap phir se delivery chahte hain aur payable amount ready rakhenge, ya support se order review karwana hai?",
 gate_security:"Namaste {name}, delivery partner parcel {awb} ke liye gate/security se andar nahi ja paye. Please gate instructions ya location par alternate contact share kijiye.",
 delivery_reschedule:"Namaste {name}, aapka parcel {awb} re-delivery ke liye ready hai. Please apna preferred day aur time slot bata dijiye.",
 refused_by_customer:"Namaste {name}, hamare record me parcel {awb} delivery par accept nahi hua. Bataiye kya ye galti thi aur kya hum phir se delivery try karein?",
 other:"Namaste {name}, parcel {awb} ki delivery complete nahi ho payi. Please bataiye kya hua aur hum dobara delivery kaise try karein."},
 hi:{address_incomplete:"नमस्ते {name}, आपका पार्सल {awb} डिलीवर नहीं हो सका क्योंकि पता अधूरा लग रहा है। कृपया मकान/फ्लैट नंबर, लैंडमार्क और पिन कोड भेजें ताकि हम फिर से डिलीवरी कर सकें।",
 wrong_address:"नमस्ते {name}, डिलीवरी पार्टनर को पार्सल {awb} का पता नहीं मिला। कृपया सही पूरा पता, लैंडमार्क और पिन कोड बताएं।",
 customer_unavailable:"नमस्ते {name}, पार्सल {awb} की डिलीवरी का प्रयास किया गया लेकिन आप उपलब्ध नहीं थे। कृपया फिर से डिलीवरी के लिए सुविधाजनक दिन और समय बताएं।",
 phone_unreachable:"नमस्ते {name}, पार्सल {awb} की डिलीवरी के समय फोन पर संपर्क नहीं हो सका। कृपया पुष्टि करें कि यह नंबर सही है और पसंदीदा डिलीवरी समय बताएं।",
 cod_refusal:"नमस्ते {name}, पार्सल {awb} की डिलीवरी कैश-ऑन-डिलीवरी भुगतान के कारण पूरी नहीं हो सकी। बताएं क्या आप फिर से डिलीवरी चाहते हैं और देय राशि तैयार रखेंगे, या सहायता टीम से ऑर्डर की समीक्षा चाहते हैं?",
 gate_security:"नमस्ते {name}, डिलीवरी पार्टनर पार्सल {awb} के लिए गेट/सुरक्षा से अंदर नहीं जा सके। कृपया गेट निर्देश या स्थान पर वैकल्पिक संपर्क साझा करें।",
 delivery_reschedule:"नमस्ते {name}, आपका पार्सल {awb} फिर से डिलीवरी के लिए तैयार है। कृपया अपना पसंदीदा दिन और समय बताएं।",
 refused_by_customer:"नमस्ते {name}, हमारे रिकॉर्ड में पार्सल {awb} डिलीवरी पर स्वीकार नहीं किया गया। बताएं क्या यह गलती थी और क्या हम फिर से डिलीवरी का प्रयास करें?",
 other:"नमस्ते {name}, पार्सल {awb} की डिलीवरी पूरी नहीं हो सकी। कृपया बताएं क्या हुआ और हम फिर से डिलीवरी कैसे करें।"},
 ta:{address_incomplete:"வணக்கம் {name}, உங்கள் பார்சல் {awb} முகவரி முழுமையாக இல்லாததால் டெலிவரி செய்ய முடியவில்லை. மீண்டும் முயற்சிக்க வீடு/ஃபிளாட் எண், அடையாள இடம் மற்றும் PIN குறியீட்டை அனுப்பவும்.",
 wrong_address:"வணக்கம் {name}, டெலிவரி பார்ட்னரால் பார்சல் {awb} முகவரியைக் கண்டறிய முடியவில்லை. சரியான முழு முகவரி, அடையாள இடம் மற்றும் PIN குறியீட்டை உறுதிப்படுத்தவும்.",
 customer_unavailable:"வணக்கம் {name}, பார்சல் {awb} டெலிவரி முயற்சி செய்யப்பட்டது ஆனால் நீங்கள் இல்லை. மீண்டும் டெலிவரிக்கு வசதியான நாள் மற்றும் நேரத்தைத் தேர்ந்தெடுக்கவும்.",
 phone_unreachable:"வணக்கம் {name}, பார்சல் {awb} டெலிவரியின் போது தொலைபேசியில் தொடர்பு கொள்ள முடியவில்லை. இந்த எண் சரியானது என உறுதிப்படுத்தி விருப்பமான நேரத்தைக் கூறவும்.",
 cod_refusal:"வணக்கம் {name}, பார்சல் {awb} டெலிவரி COD கட்டணம் காரணமாக முடிக்க முடியவில்லை. மீண்டும் டெலிவரி வேண்டுமா, செலுத்த வேண்டிய தொகையைத் தயாராக வைப்பீர்களா, அல்லது ஆதரவு குழு ஆர்டரைப் பரிசீலிக்க வேண்டுமா எனக் கூறவும்.",
 gate_security:"வணக்கம் {name}, டெலிவரி பார்ட்னரால் பார்சல் {awb} க்காக கேட்/பாதுகாப்பைக் கடக்க முடியவில்லை. கேட் வழிமுறைகள் அல்லது மாற்று தொடர்பைப் பகிரவும்.",
 delivery_reschedule:"வணக்கம் {name}, உங்கள் பார்சல் {awb} மீண்டும் டெலிவரிக்குத் தயாராக உள்ளது. விருப்பமான நாள் மற்றும் நேரத்தைக் கூறவும்.",
 refused_by_customer:"வணக்கம் {name}, எங்கள் பதிவில் பார்சல் {awb} டெலிவரியில் ஏற்கப்படவில்லை. இது தவறா, மீண்டும் முயற்சிக்க வேண்டுமா எனக் கூறவும்.",
 other:"வணக்கம் {name}, பார்சல் {awb} டெலிவரியை முடிக்க முடியவில்லை. என்ன நடந்தது, எப்படி மீண்டும் முயற்சிக்கலாம் எனக் கூறவும்."}
};
const ACK={
 en:"Thank you. I have noted this and updated the delivery team. We will attempt re-delivery as per your details. Reply STOP to opt out.",
 hinglish:"Dhanyavaad. Maine note kar liya hai aur delivery team ko update kar diya hai. Aapki details ke hisaab se re-delivery try hogi. Opt out ke liye STOP reply karein.",
 hi:"धन्यवाद। मैंने यह नोट कर लिया है और डिलीवरी टीम को अपडेट कर दिया है। आपकी जानकारी के अनुसार फिर से डिलीवरी का प्रयास होगा। बंद करने के लिए STOP लिखें।",
 ta:"நன்றி. இதைக் குறித்து டெலிவரி குழுவிற்கு அறிவித்துள்ளேன். உங்கள் விவரங்களின்படி மீண்டும் டெலிவரி முயற்சிக்கப்படும். நிறுத்த STOP என பதிலளிக்கவும்."};
const ASK={
 en:"Please share the missing detail: preferred day/time, or corrected address with landmark and PIN code.",
 hinglish:"Please missing detail bhej dijiye: preferred day/time, ya sahi address landmark aur PIN code ke saath.",
 hi:"कृपया छूटी जानकारी भेजें: पसंदीदा दिन/समय, या लैंडमार्क और पिन कोड के साथ सही पता।",
 ta:"விடுபட்ட விவரத்தை அனுப்பவும்: விருப்பமான நாள்/நேரம், அல்லது அடையாள இடம் மற்றும் PIN உடன் சரியான முகவரி."};
export function openingMessage({name='Customer',awb='your parcel',reason='other',language='en'}={}){
  const lang=normalizeLanguage(language),r=normalizeReason(reason);
  return sanitizeReply((OPEN[lang][r]||OPEN[lang].other).replace('{name}',maskPII(name)).replace('{awb}',awb)+' Reply STOP to opt out.');
}
export function detectIntent(text=''){
  const s=String(text).toLowerCase();
  if(isOptOut(s))return 'opt_out';
  if(/(tomorrow|today|kal|aaj|कल|आज|நாளை|இன்று|\b\d{1,2}(:\d{2})?\s*(am|pm)\b|morning|evening|subah|shaam|सुबह|शाम|காலை|மாலை|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/.test(s))return 'reschedule';
  if(/(flat|house|address|landmark|pin|pincode|nagar|road|street|पता|फ्लैट|முகவரி|வீடு|\b\d{6}\b)/.test(s))return 'address_update';
  if(/(yes|ok|okay|haan|ha\b|theek|ठीक|हाँ|ஆம்|சரி|ready|available|ghar par|घर पर|வீட்டில்)/.test(s))return 'confirm_retry';
  if(/(no\b|nahi|nahin|नहीं|வேண்டாம்|cancel|return|mat bhejo)/.test(s))return 'decline';
  if(/(refund|discount|cashback|पैसे वापस|छूट|பணம்|தள்ளுபடி)/.test(s))return 'payment_request';
  if(/(gate|security|guard|गेट|सुरक्षा|கேட்|பாதுகாப்பு)/.test(s))return 'gate_instruction';
  return 'other';
}
export function extractSlots(text=''){
  const s=String(text);const slots={};
  const pin=s.match(/\b\d{6}\b/); if(pin)slots.pin_code=pin[0];
  const time=s.match(/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i); if(time)slots.preferred_time=time[0];
  const day=s.match(/(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|kal|aaj|कल|आज|நாளை|இன்று)/i); if(day)slots.preferred_day=day[0];
  if(s.length>=12&&detectIntent(s)==='address_update')slots.address_note=maskPII(s).slice(0,240);
  return slots;
}
export function agentReply({text='',language='en',reason='other'}={}){
  const lang=normalizeLanguage(language);
  if(isOptOut(text))return {reply:sanitizeReply({en:'You have been opted out. We will not send more WhatsApp messages for this delivery.',hinglish:'Aap opt out ho gaye hain. Is delivery ke liye aur WhatsApp message nahi bhejenge.',hi:'आपको बंद कर दिया गया है। इस डिलीवरी के लिए और WhatsApp संदेश नहीं भेजेंगे।',ta:'நீங்கள் விலகியுள்ளீர்கள். இந்த டெலிவரிக்கு மேலும் WhatsApp செய்திகள் அனுப்பமாட்டோம்.'}[lang]),intent:'opt_out',status:'opted_out',next_action:'suppress_whatsapp',resolved:false,slots:{}};
  const intent=detectIntent(text),slots=extractSlots(text);
  if(intent==='payment_request')return {reply:sanitizeReply({en:'I understand. I cannot promise any payment outcome here, but I have flagged this for our support team to review the order and contact you.',hinglish:'Samajh gaya. Main yahan payment ka koi vaada nahi kar sakta, lekin support team ko order review ke liye flag kar diya hai, woh aapse contact karenge.',hi:'मैं समझ गया। मैं यहाँ भुगतान का कोई वादा नहीं कर सकता, लेकिन सहायता टीम को ऑर्डर की समीक्षा के लिए भेज दिया है, वे आपसे संपर्क करेंगे।',ta:'புரிகிறது. இங்கு கட்டணம் குறித்து எந்த உறுதியும் தர முடியாது, ஆனால் ஆதரவு குழு ஆர்டரைப் பரிசீலிக்கக் குறித்துள்ளேன்.'}[lang]),intent,status:'human_review',next_action:'support_review',resolved:false,slots};
  if(intent==='decline')return {reply:sanitizeReply({en:'Understood. I have noted that you do not want re-delivery now and updated the delivery team.',hinglish:'Theek hai. Maine note kar liya hai ki aap abhi re-delivery nahi chahte aur delivery team ko update kar diya hai.',hi:'ठीक है। मैंने नोट कर लिया है कि आप अभी फिर से डिलीवरी नहीं चाहते और डिलीवरी टीम को अपडेट कर दिया है।',ta:'சரி. இப்போது மீண்டும் டெலிவரி வேண்டாம் எனக் குறித்து டெலிவரி குழுவிற்கு அறிவித்துள்ளேன்.'}[lang]),intent,status:'closed_declined',next_action:'return_to_origin_review',resolved:true,slots};
  const useful=['reschedule','address_update','confirm_retry','gate_instruction'].includes(intent)||Object.keys(slots).length>0;
  if(useful)return {reply:sanitizeReply(ACK[lang]),intent,status:'rescheduled',next_action:'schedule_redelivery',resolved:true,slots};
  return {reply:sanitizeReply(ASK[lang]),intent,status:'awaiting_customer',next_action:'collect_details',resolved:false,slots};
}
