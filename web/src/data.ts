export type Place={name:string;lat:number;lon:number;country:string}
export const places:Place[]=[
 ['Lahore',31.55,74.34,'Pakistan'],['Islamabad',33.69,73.04,'Pakistan'],['Karachi',24.86,67.01,'Pakistan'],['Multan',30.16,71.52,'Pakistan'],['Sukkur',27.68,68.85,'Pakistan'],['Quetta',30.18,66.98,'Pakistan'],['Peshawar',34.01,71.56,'Pakistan'],['Gilgit',35.92,74.31,'Pakistan'],['Skardu',35.3,75.63,'Pakistan'],['Swat',34.77,72.36,'Pakistan'],['Amritsar',31.63,74.87,'India'],['Chandigarh',30.73,76.78,'India'],['Delhi',28.61,77.21,'India'],['Shimla',31.1,77.17,'India'],['Dehradun',30.32,78.03,'India'],['Ferozepur',30.97,74.55,'India']
].map(([name,lat,lon,country])=>({name:String(name),lat:Number(lat),lon:Number(lon),country:String(country)}))
function validate(url:string,d:any){
 if(!d||d.error)throw Error('Provider error')
 const host=new URL(url).hostname
 const series=(a:any,n:number)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
 const dates=(a:any,n:number,start:string)=>Array.isArray(a)&&a.length===n&&a.every((day,i)=>
  typeof day==='string'&&Date.parse(day+'T00:00:00Z')===Date.parse(start+'T00:00:00Z')+i*86400000)
 if(host==='flood-api.open-meteo.com'){
  if(!dates(d.daily?.time,3,new Date().toISOString().slice(0,10))||
    !series(d.daily?.river_discharge,3)||d.daily.river_discharge.some((x:number)=>x<0)||
    (d.daily_units?.river_discharge&&d.daily_units.river_discharge!=='m³/s'))throw Error('Invalid flow')
  return
 }
 const c=d.current
 if(typeof c?.time!=='string'||!Number.isFinite(d.utc_offset_seconds))throw Error('Missing time')
 const age=Date.now()-Date.parse(c.time+'Z')+d.utc_offset_seconds*1000
 if(!Number.isFinite(age)||age>10800000||age< -3600000)throw Error('Out of date')
 if(host==='air-quality-api.open-meteo.com'){
  if(!Number.isFinite(c.us_aqi)||c.us_aqi<0)throw Error('Invalid AQI')
  return
 }
 const day=d.daily,h=d.hourly
 if(!Number.isFinite(c.temperature_2m)||!dates(day?.time,10,day?.time?.[0])||day.time[3]!==c.time.slice(0,10)||
    !['temperature_2m_min','temperature_2m_max','precipitation_sum'].every(k=>series(day[k],10))||
    !Array.isArray(h?.time)||h.time.length<72||!series(h.precipitation,h.time.length)||
    day.precipitation_sum.some((v:number)=>v<0)||h.precipitation.some((v:number)=>v<0)||
    (d.current_units?.temperature_2m&&d.current_units.temperature_2m!=='°C')||
    (d.daily_units?.precipitation_sum&&d.daily_units.precipitation_sum!=='mm')||
    (d.hourly_units?.precipitation&&d.hourly_units.precipitation!=='mm'))throw Error('Invalid weather')
}
const memo=new Map<string,{until:number;data:any}>()
export async function read(url:string,signal:AbortSignal,minutes=15){
 const hit=memo.get(url)
 if(hit&&hit.until>Date.now()){
  try{validate(url,hit.data);return hit.data}catch{memo.delete(url)}
 }
 for(let n=0;n<2;n++){
  try{
   const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(12500)])})
   if(res.status===429)throw Error('Limited')
   if(!res.ok)throw Error('No response')
   const data=await res.json()
   validate(url,data)
   if(memo.size>75)memo.clear()
   memo.set(url,{data,until:Date.now()+minutes*60000})
   return data
  }catch(err){
   if(signal.aborted||n===1||(err instanceof Error&&err.message==='Limited'))throw err
   await new Promise(resolve=>setTimeout(resolve,900))
  }
 }
}
export const wx=(p:Place)=>'https://api.open-meteo.com/v1/forecast?latitude='+p.lat+'&longitude='+p.lon+'&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&hourly=precipitation&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&past_days=3&forecast_days=7'
export const aq=(p:Place)=>'https://air-quality-api.open-meteo.com/v1/air-quality?latitude='+p.lat+'&longitude='+p.lon+'&current=us_aqi,pm2_5,pm10&timezone=auto'
export const river=(p:{lat:number;lon:number})=>'https://flood-api.open-meteo.com/v1/flood?latitude='+p.lat+'&longitude='+p.lon+'&daily=river_discharge&forecast_days=3'
export const fmt=(v:unknown,u='')=>typeof v==='number'&&Number.isFinite(v)?Number(v.toFixed(2)).toLocaleString('en')+u:'—'
export function rain72(data:any){
 if(!data?.hourly)return null
 const i=data.hourly.time.indexOf(data.current.time.slice(0,13)+':00')
 const a=data.hourly.precipitation.slice(i-71,i+1)
 return i>=71 && a.length===72 && a.every(Number.isFinite)?a.reduce((s:number,n:number)=>s+n,0):null
}
