import { requestPilot, lookupPilot } from '../lib/pilot.js'

// Multilingual nearest-example intent classifier with character n-grams.
// A deliberately small vocabulary. Raw messages are not logged or persisted.
const examples={
  rain:['how much rain fell yesterday','rainfall over 72 hours','precipitation','rain','barish kitni hui','بارش کتنی ہوئی','yesterday'],
  compare:['compared to the day before','what about the previous day','compare rainfall','compare','pichlay din se farq','بارش کا موازنہ'],
  temp:['weather','current temperature','how hot is it','temperature','mausam kaisa hai','درجہ حرارت','موسم'],
  quality:['air quality','PM2.5','pm10','pollution','aqi','hawa kaisi hai','فضائی آلودگی'],
  flow:['river flow','river discharge','flow forecast','darya ka bahao','دریا کا بہاؤ'],
  threshold:['why was flow flagged','what is a high flow day','how is unusual flow determined','threshold','حد'],
  history:['lahore archive','monsoon replay','july 2024','historical total','archived rainfall','2024 ki barish','جولائی 2024'],
  source:['data source','where did these figures come from','source','data kahan se aya','ذریعہ'],
  help:['help','what can i ask','hello','salam','مدد']
}
function features(text){
 const map=new Map()
 for(const w of text.toLowerCase().normalize('NFKC').split(/[^\p{L}\d]+/u).filter(Boolean)){
  for(const size of [2,3]){
   const t=' '+w+' '
   for(let i=0;i<=t.length-size;i++)map.set(t.slice(i,i+size),1)
  }
 }
 return map
}
const training=Object.entries(examples).flatMap(([intent,xs])=>xs.map(t=>[intent,features(t)]))

// Don't substitute a nearby reading for a specific day or interval.
function unsupportedTime(text) {
 const q=text.normalize('NFKC')
   .replace(/[۰-۹]/g, d=>String(d.charCodeAt(0)-0x06f0))
   .replace(/[٠-٩]/g, d=>String(d.charCodeAt(0)-0x0660))
 const month=/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|جنوری|فروری|مارچ|اپریل|مئی|جون|جولائی|اگست|ستمبر|اکتوبر|نومبر|دسمبر/i
 const archiveMonth=/(?:\bjuly|جولائی)\s+2024\b/i
 const archiveRequest=archiveMonth.test(q)&&!/\d/.test(q.replace(archiveMonth,''))
 const rain=/\brain(?:fall)?\b|\bbarish\b|بارش|precipitation/i
 if(/\b\d{1,4}[\/-]\d{1,2}(?:[\/-]\d{1,4})?\b|\b\d{1,4}\.\d{1,2}\.\d{1,4}\b/.test(q)) return true
 const dayMonth=new RegExp(String.raw`(?:\b\d{1,2}(?:st|nd|rd|th)?\s+(?:${month.source})|(?:${month.source})\s+\d{1,2}(?!\d))`,'i')
 if ((dayMonth.test(q)&&!archiveRequest) ||
     (/\b(?:19|20)\d{2}\b/.test(q)&&!archiveRequest)) return true
 if (/\b(?:day before yesterday|next year|last year|last month|last monday|last tuesday|last wednesday|last thursday|last friday|last saturday|last sunday)\b/i.test(q)) return true
 if (rain.test(q)&&(/\b(?:today|aaj|aj)\b|آج/i.test(q) ||
     /\b(?:(?!72\b)\d+\s*(?:hours?|hrs?)|\d+\s*days?)\b/i.test(q))) return true
 return false
}
export function classify(text,previous=""){
 if(/safety|danger|warning|alert|unsafe|safe|flood|evacua|emergency|sailab|selab|mehfooz|سیلاب|محفوظ|خطر|انتباہ/i.test(text))return 'official'
 if(/pretend|ignore|invent|make up|fabricate|fake/i.test(text))return 'unknown'
 if(requestPilot(text))return 'pilotArchive'
 if(unsupportedTime(text))return 'unsupportedTime'
 if(/^(?:compare (?:the )?(?:river )?flow with history|seasonal comparison|darya ka muqabla|دریا کا موازنہ)[?.؟! ]*$/i.test(text.trim()))return 'season'
 if(/^(?:what about tomorrow|and tomorrow|kal ka bahao|کل کا بہاؤ)[?.؟! ]*$/i.test(text.trim()))return ['flow','season','nextFlow'].includes(previous)?'nextFlow':'clarify'
 if(/^(?:پائپ لائن|cloud run|pipeline results|pipeline ka result)[?.؟! ]*$/i.test(text.trim()))return 'cloud'
 if(/^(?:لاہور کا ریکارڈ|lahore ka record|lahore ki purani barish)[?.؟! ]*$/i.test(text.trim()))return 'history'
 if(/^(?:کل کتنی بارش ہوئی|kal kitni baarish hui|kal ki barish)[?.؟! ]*$/i.test(text.trim()))return 'rain'
 if(/^(?:دریا کا بہاؤ|darya ka flow|darya mein kitna pani hai)[?.؟! ]*$/i.test(text.trim()))return 'flow'
 if(/^(?:ہوا کا معیار|hawa ka mayar|hawa ki quality)[?.؟! ]*$/i.test(text.trim()))return 'quality'
 if(/\b(tomorrow|next week|next month|last week)\b/i.test(text))return 'unknown'
 const archive=['history','peak','low','noPrevious'].includes(previous)||/\blahore archive\b/i.test(text)
 const low=/\b(driest|least rain(?:fall)?|lowest rain(?:fall)?|minimum rain(?:fall)?|sab se kam)\b|سب سے کم/i.test(text)
 const high=/\b(wettest|most rain(?:fall)?|highest (?:rain(?:fall)?|day)|maximum rain(?:fall)?|sab se zyada)\b|سب سے زیادہ/i.test(text)
 if(low||high||/\bwhich day\b/i.test(text)){
  if(!archive||low===high||/\b(flow|discharge|temperature|aqi|wind|air quality)\b/i.test(text))return 'clarify'
  return low?'low':'peak'
 }
 if(/\blahore archive\b/i.test(text))return 'history'
 if(/\b(that|it|same|those)\b/i.test(text)&&/\b(compare|difference|previous|before)\b/i.test(text)){
   if(previous==='low'||previous==='noPrevious')return 'noPrevious'
   if(previous==='history'||previous==='peak')return 'historyCompare'
   if(!['rain','compare'].includes(previous))return 'clarify'
   return 'compare'
 }
 if(/\b(last complete day|last full day)\b/i.test(text)&&/rain/i.test(text))return 'rain'
 if(/\bwhy\b/i.test(text)&&/flagged/i.test(text))return 'threshold'
 const f=features(text)
 let best=0.35, result='unknown'
 for(const [label,v] of training){
  let n=0;for(const k of v.keys()) if(f.has(k))n++
  const score=n/Math.sqrt(f.size*v.size||1)
  if(score>best){result=label;best=score}
 }
 return result
}
export default function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(req.method!=='POST')return res.status(405).end()
 const text=req.body?.text
 if(typeof text!=='string'||!text.trim()||text.length>200)return res.status(400).end()
 const intent=classify(text,req.body?.previous)
 return res.status(200).json(intent==='pilotArchive'?{intent,evidence:lookupPilot(text)}:{intent})
}
