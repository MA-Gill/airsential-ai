import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {places,Place,fmt,wx,aq,river,read,rain72} from './data'
import {Atlas} from './Atlas'
import geo from './geo.json'
import replay from './replay.json'
import study from './study.json'
import pilot from '../lib/pilot.json'
import './style.css'

const pakistan='https://ffd.pmd.gov.pk/river-state'
const india='https://ffs.india-water.gov.in/'
const archive=replay.source
const tabs=['Overview','River flow','Study','Pipeline']

const dname=(d:string)=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})
function Link({href,children}:{href:string,children:React.ReactNode}){return <a href={href} target="_blank" rel="noreferrer">{children} ↗</a>}
function useSeries(url:string,minutes:number,refresh:number){
 const [result,save]=useState<{url:string,stamp:number,record:any}>()
 useEffect(()=>{
  const c=new AbortController()
  const timer=setTimeout(()=>{read(url,c.signal,minutes).then(data=>{if(!c.signal.aborted)save({url,stamp:refresh,record:data})}).catch(()=>{if(!c.signal.aborted)save({url,stamp:refresh,record:null})})},250)
  return ()=>{clearTimeout(timer);c.abort()}
 },[url,refresh])
 return result?.url===url&&result.stamp===refresh?result.record:undefined
}
function Message({data}:{data:any}){return data?<small>{data.current?.time.replace('T',' ')} {data.timezone_abbreviation}</small>:<small role="status">{data===null?'Unavailable · check connection or retry later':'Connecting…'}</small>}
import historyBySite from './regional.json'
import snapshot from './verified.json'

const symbols:Record<string,string>={
 Temperature:'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0 M12 9v9',
 'Estimated rain · 72 h':'M6 15a5 5 0 0 1 0-10 6 6 0 0 1 11 2 4 4 0 0 1 1 8 M10 14l-2 6m7-6-2 6',
 'US AQI':'M2 8h11a3 3 0 1 0-3-3M3 12h16a2 2 0 1 0-2-2M5 16h9a3 3 0 1 1-3 3',
 'PM2.5 · µg/m³':'M6 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M12 16a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M4 17a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M18 5v1'
}
function Range({day,index}:{day:any,index:number}){
 const low=day.temperature_2m_min.slice(3), high=day.temperature_2m_max.slice(3)
 const min=Math.min(...low),span=Math.max(.1,Math.max(...high)-min)
 return <i aria-hidden style={{'--start':(low[index]-min)*100/span+'%','--end':Math.max(0,100-(high[index]-min)*100/span)+'%'} as React.CSSProperties}/>
}
function reference(site:string,date:string){
 const month=Number(date.slice(5,7))
 return historyBySite[site as keyof typeof historyBySite][month-1]
}
function historyUrl(site:{lat:number,lon:number}){
 return 'https://flood-api.open-meteo.com/v1/flood?latitude='+site.lat+'&longitude='+site.lon+'&start_date=2015-01-01&end_date=2024-12-31&daily=river_discharge'
}
function Regional({site,data}:{site:typeof geo.sites[number],data:any}){
 if(!data)return null
 const [median,p95]=reference(site.name,data.time[0])
 const days:string[]=data.time.filter((d:string,i:number)=>data.river_discharge[i]>reference(site.name,d)[1])
 return <div className="forecast"><b>Seasonal comparison · {site.name}</b>
 {data.time[0].slice(0,7)} · First forecast day vs the same month in 2015–24. Median {fmt(median)} · 95th percentile {fmt(p95)} m³/s.
 <p>{days.length?'Above the monthly 95th percentile on '+days.join(', '):'No forecast day exceeds its monthly 95th percentile.'} This research comparison cannot establish flooding or safety.</p>
 <Link href={historyUrl(site)}>Daily grid history</Link></div>
}
function RunStatus(){
 const [run,setRun]=useState<{id:number,status:string,time:string}|null>()
 useEffect(()=>{
  const c=new AbortController()
  const update=async()=>{
   try{
    const r=await fetch('https://api.github.com/repos/MA-Gill/airsential-ai/actions/workflows/cloud-test.yml/runs?branch=main&per_page=1',{signal:AbortSignal.any([c.signal,AbortSignal.timeout(7000)]),credentials:'omit',cache:'no-store'})
    if(!r.ok)throw Error()
    const v=(await r.json()).workflow_runs[0]
    if(!Number.isSafeInteger(v.id))throw Error()
    if(!c.signal.aborted)setRun({id:v.id,status:v.conclusion||v.status,time:new Date(v.updated_at).toISOString().slice(0,16).replace('T',' ')})
   }catch{if(!c.signal.aborted)setRun(null)}
  }
  update()
  const handle=setInterval(update,120000)
  return ()=>{c.abort();clearInterval(handle)}
 },[])
 return <p className="run">{run?<><Link href={'https://github.com/MA-Gill/airsential-ai/actions/runs/'+run.id}>Latest main workflow</Link> · {run.status} · updated {run.time} UTC</>:run===undefined?'Checking cloud workflow…':'Current workflow status unavailable. Showing saved evidence.'}</p>
}
function Evidence(){
 const [name,change]=useState('Lahore')
 return <article><div className="sub"><h2>Cloud run · verified snapshot</h2><Link href={'https://github.com/MA-Gill/airsential-ai/actions/runs/'+snapshot.run}>Run log</Link></div>
 <RunStatus/><p>Captured {snapshot.utc.replace('T',' ').replace('+00:00',' UTC')} · On-demand job, separate from the current map.</p>
 <div className="metrics"><Metric title="Kafka" value={(snapshot.offsets[1]-snapshot.offsets[0]+1)+' events'} desc={'Partition 0 · offsets '+snapshot.offsets.join('–')}/><Metric title="Spark" value={snapshot.seconds+' s'} desc="Includes publish and checkpoint recovery"/><Metric title="HDFS" value={snapshot.files+' files'} desc="Gold Parquet · one DataNode"/><Metric title="Hive" value={snapshot.rows.length+' rows'} desc="8 grids · duplicate removed"/></div>
 <select aria-label="Inspect cloud site" value={name} onChange={e=>change(e.target.value)}>{geo.sites.map(s=><option key={s.name}>{s.name}</option>)}</select>
 {snapshot.rows.filter(r=>r.site===name).map(r=><p className="flow" key={r.measurement}>{r.measurement==='river_discharge'?'Daily flow':'Temperature'} · {r.stamp.replace('T',' ')} UTC <b>{fmt(r.reading,' '+r.unit)}</b></p>)}
 </article>
}

function Metric({title,value,desc}:{title:string,value:string,desc:string}){return <div className="metric"><small>{title}</small>{symbols[title]&&<svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d={symbols[title]}/></svg>}<strong>{value}</strong><span>{desc}</span></div>}
function Reports(){return <aside className="advisory"><b>Official flood information</b><span>Live bulletin status unavailable. Check the issuing agency for current warnings. This research map cannot establish safety or flooded areas.</span><Link href={pakistan}>Pakistan FFD</Link><Link href={india}>India CWC</Link></aside>}

function App(){
 const [place,pick]=useState<Place>(places[0]),[sel,choose]=useState(geo.sites.findIndex(s=>s.name==='Lahore')),[tab,setTab]=useState(0)
 const [clock,tick]=useState(0),[night,theme]=useState(false),[chat,ask]=useState(false)
 const [query,search]=useState(''),[offline,setOffline]=useState(!navigator.onLine)
 useEffect(()=>{
  const update=()=>{setOffline(!navigator.onLine);tick(v=>v+1)}
  const interval=setInterval(update,15*60000)
  window.addEventListener('online',update);window.addEventListener('offline',update)
  return ()=>{clearInterval(interval);window.removeEventListener('online',update);window.removeEventListener('offline',update)}
 },[])
 const site=geo.sites[sel]
 const weather=useSeries(wx(place),15,clock), air=useSeries(aq(place),60,clock)
 const resp=useSeries(river(site),180,clock)
 const discharge=!offline&&resp&&Math.abs(resp.latitude-site.grid[0])<.001&&Math.abs(resp.longitude-site.grid[1])<.001&&resp.daily?.time?.[0]===new Date().toISOString().slice(0,10)?resp.daily:null
 const w=offline?null:weather?.current,a=offline?null:air?.current
 const day=offline?null:weather?.daily
 function riverSelect(i:number){choose(i);setTab(1)}
 function pickPlace(p:Place){pick(p);setTab(0);search('')}
 const matches=places.filter(p=>(p.name+' '+p.country).toLowerCase().includes(query.trim().toLowerCase()))
 function answer(intent:string,q:string){
  const missing='I cannot verify this reading. Check the selected point and time or try again later.'
  const context=place.name+' ('+place.lat+', '+place.lon+')'
  const stamp=weather?.current?.time.replace('T',' ')+' '+weather?.timezone_abbreviation
  if(intent==='official')return ['I cannot confirm safety or issue a warning. Check Pakistan FFD or India CWC for official information.',pakistan]
  if(intent==='unsupportedTime')return ['I cannot verify that date or time range. Try yesterday’s rainfall, the last 72 completed hours, or the Lahore archive (1–3 July 2024).','']
  if(intent==='clarify')return ['Which reading? Ask about yesterday’s rain or the Lahore archive first.','']
  const historical=['history','peak','historyCompare','low','noPrevious'].includes(intent)
  const target=historical?replay.site:['season','flow','nextFlow','cloud'].includes(intent)?site.name:place.name
  const names=[...places,...geo.sites].map(p=>p.name.toLowerCase())
  const lower=q.trim().toLowerCase()
  const named=names.find(name=>name!==target.toLowerCase()&&new RegExp('\\b'+name+'\\b').test(lower))
  const locationText=historical?lower.replace(/\b(?:for|in)\s+july\s+2024\b/g,''):lower
  const at=locationText.match(/\b(?:in|near|at|for)\s+([a-z]{3,})\b/)?.[1]
  if(named||(at&&!['the','this','my','yesterday','today','last','past',target.toLowerCase()].includes(at)))
    return [historical?'This three-day rainfall example covers Lahore only.':'I cannot verify that location for this question. Select the requested '+(intent==='flow'?'river point':'weather location')+' on the map first.','']
  if(intent==='noPrevious')return ['The archive starts on 1 July 2024. There is no previous day in this sample.',archive]
  if(intent==='peak'||intent==='low'){
   const i=replay.mm.indexOf((intent==='low'?Math.min:Math.max)(...replay.mm))
   return [replay.site+' archive · '+replay.days[i]+' was the '+(intent==='low'?'driest':'wettest')+' of these three days at '+replay.mm[i]+' mm.',archive]
  }
  if(intent==='historyCompare'){
   const last=replay.mm.length-1
   return [replay.site+' archive · '+replay.days[last]+' vs '+replay.days[last-1]+'. Difference '+fmt(replay.mm[last]-replay.mm[last-1],' mm')+'.',archive]
  }
  if(intent==='history')return ['Lahore, 1–3 July 2024. The Hive archive total was '+replay.total+' mm across three days.',archive]
  if(intent==='help')return ['Ask about rainfall, air quality or temperature at the selected map point. River questions use the separate river selection.','']
  if(intent==='source')return ['Weather and air quality are Open-Meteo model estimates. Discharge comes from GloFAS. The July archive total was checked against Hive.','https://open-meteo.com/']
  if(intent==='threshold')return ['The Lahore research study calls a day unusual when modelled flow exceeds the monthly 95th percentile from 2015–2022. This threshold applies to that study grid only.',study.source]
  const urdu=/[\u0600-\u06ff]/.test(q),roman=/\b(darya|kal|pani|hawa|muqabla|bahao|kitni|mausam)\b/i.test(q)
  if(intent==='cloud'){
   const rows=snapshot.rows.filter(r=>r.site===site.name)
   return [site.name+' · saved cloud run (UTC). '+rows.map(r=>r.measurement.replaceAll('_',' ')+' '+r.stamp+' · '+r.reading+' '+r.unit).join('. '),'https://github.com/MA-Gill/airsential-ai/actions/runs/'+snapshot.run]
  }
  if(offline)return [missing,'']
  if(intent==='season'||intent==='nextFlow'){
   if(!discharge)return [missing,'']
   const i=intent==='season'?0:1, date=discharge.time[i], value=discharge.river_discharge[i]
   const [median,p95]=reference(site.name,date)
   if(urdu)return [site.name+' · '+date+' UTC · دریا کے بہاؤ کا تخمینہ '+fmt(value,' m³/s')+'۔ اسی مہینے کا تاریخی وسطانیہ '+fmt(median)+' اور 95th percentile '+fmt(p95,' m³/s')+' ہے۔ یہ سرکاری انتباہ نہیں۔',historyUrl(site)]
   if(roman)return [site.name+' · '+date+' UTC · Darya ka andazati bahao '+fmt(value,' m³/s')+'. Is mahinay ka median '+fmt(median)+' aur 95th percentile '+fmt(p95,' m³/s')+'. Yeh sarkari warning nahi hai.',historyUrl(site)]
   return [site.name+' · '+date+' UTC · '+fmt(value,' m³/s')+' modelled flow. Same month in 2015–24: median '+fmt(median)+', 95th percentile '+fmt(p95,' m³/s')+'. '+(value>p95?'Above':'At or below')+' this research threshold. No safety assessment.',historyUrl(site)]
  }
  if(intent==='flow'&&(urdu||roman)&&discharge)return [site.name+' · '+discharge.time[0]+' UTC · '+(urdu?'دریا کے بہاؤ کا تخمینہ ':'Darya ka andazati bahao ')+fmt(discharge.river_discharge[0],' m³/s'),river(site)]
  if(intent==='flow')return [Number.isFinite(discharge?.river_discharge?.[0])?site.name+' grid, '+discharge.time[0]+' UTC. Modelled discharge '+fmt(discharge.river_discharge[0],' m³/s')+'. This is not a gauge reading.':missing,river(site)]
  if(intent==='quality')return [Number.isFinite(a?.pm2_5)?context+' at '+a?.time+' '+air.timezone_abbreviation+' · PM2.5 '+fmt(a.pm2_5,' µg/m³')+', PM10 '+fmt(a.pm10,' µg/m³')+', US AQI '+fmt(a.us_aqi):missing,aq(place)]
  if(intent==='temp')return [Number.isFinite(w?.temperature_2m)?context+' at '+stamp+' · '+fmt(w.temperature_2m,' °C'):missing,wx(place)]
  if(intent==='rain'||intent==='compare'){
   if(intent==='rain'&&(urdu||roman)&&!/[0-9۰-۹]/.test(q)&&Number.isFinite(day?.precipitation_sum?.[2]))return [context+' · '+day.time[2]+' · '+(urdu?'گزشتہ دن کی بارش کا تخمینہ ':'Pichlay din ki andazati barish ')+fmt(day.precipitation_sum[2],' mm'),wx(place)]
   if(/\b72\s*(?:hours?|hrs?)\b/i.test(q))return [Number.isFinite(rain72(weather))?context+' · '+fmt(rain72(weather),' mm')+' in the 72 completed hours ending near '+stamp:missing,wx(place)]
   const x=day?.precipitation_sum[2],y=day?.precipitation_sum[1]
   return [Number.isFinite(x)&&Number.isFinite(y)?context+' · '+day.time[2]+': '+fmt(x,' mm')+'. '+day.time[1]+': '+fmt(y,' mm')+'. Difference '+fmt(x-y,' mm')+'.':missing,wx(place)]
  }
  return ['I could not match that question. Try one of the suggested questions or select another location.','']
 }
 return <div className={night?'app dark':'app'}>
 <header><div className="head"><div className="brand"><svg width="38" height="38" viewBox="0 0 40 40" aria-hidden><rect width="40" height="40" rx="12" fill="#087469"/><path d="M7 25 Q14 9 20 20 T33 15 M9 31 Q15 21 20 27 T31 25" stroke="#bcffe1" fill="none" strokeWidth="3" strokeLinecap="round"/><circle cx="16" cy="10" r="3" fill="#ffda80"/></svg>AirSential <span>AI</span></div>
 <nav>{tabs.map((t,i)=><button aria-pressed={tab===i} key={t} onClick={()=>setTab(i)}>{t}</button>)}</nav>
 <button className="theme" aria-label="Toggle theme" onClick={()=>theme(!night)}>{night?'☼':'◐'}</button>
 <button className="primary" onClick={()=>ask(!chat)}>✦ Ask AirSential</button></div></header>
 <main>
 {offline&&<aside role="alert">Offline · Current data unavailable. Any displayed numbers are from the previous connection.</aside>}
 {tab<2?<><div className="title"><div><small>{tab===0?'WEATHER & AIR QUALITY':'DAILY DISCHARGE  /  UTC'}</small><h1>{tab===0?place.name:site.river+' · '+site.name}</h1>
 <span>{tab===0?place.country+'   /   '+place.lat.toFixed(3)+'° N, '+place.lon.toFixed(3)+'° E':'Model grid near the river · No station or inundation estimate'}</span></div>
 {tab===0?<div className="search"><input type="search" placeholder="Search city or region" aria-label="Search city" value={query} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&matches[0])pickPlace(matches[0]);if(e.key==='Escape')search('')}}/>
 {query&&<div className="matches">{matches.slice(0,8).map(p=><button key={p.name} onClick={()=>pickPlace(p)}>{p.name} · {p.country}</button>)}{!matches.length&&<span>Choose a point on the map.</span>}</div>}</div>:<select aria-label="River location" value={sel} onChange={e=>choose(+e.target.value)}>{geo.sites.map((s,i)=><option key={s.name} value={i}>{s.river} · {s.name}</option>)}</select>}
 </div>
 <div className="grid"><Atlas place={place} pick={pickPlace} showRiver={riverSelect} site={tab===1?sel:-1}/>
 {tab===0?<article className="report"><div className="sub"><h2>Current estimates</h2><Message data={offline?null:weather}/></div>
 <div className="metrics"><Metric title="Temperature" value={fmt(w?.temperature_2m,'°C')} desc={'Humidity '+fmt(w?.relative_humidity_2m,'%')}/><Metric title="Estimated rain · 72 h" value={fmt(offline?null:rain72(weather),' mm')} desc={'Wind '+fmt(w?.wind_speed_10m,' km/h')}/></div>
 <div className="sub"><h2>Air quality</h2><Message data={offline?null:air}/></div><div className="metrics"><Metric title="US AQI" value={fmt(a?.us_aqi)} desc="Model estimate"/><Metric title="PM2.5 · µg/m³" value={fmt(a?.pm2_5)} desc={'PM10 '+fmt(a?.pm10,' µg/m³')}/></div>
 <div className="links"><Link href={wx(place)}>Weather data</Link><Link href={aq(place)}>Air data</Link></div></article>:
 <article className="report"><h2>Three-day flow forecast</h2><p>GloFAS · daily means in m³/s</p>
 {discharge?discharge.time.map((d:string,i:number)=><p className="flow" key={d}>{dname(d)} <b>{fmt(discharge.river_discharge[i],' m³/s')}</b></p>):<p>{resp===undefined?'Loading flow data…':'No verified current response for this grid.'}</p>}
 <Regional site={site} data={discharge}/><p>Grid centre {site.distance} km from the mapped {site.river} centreline. The nearest mapped river can differ from the model channel.</p>
 <div className="links"><Link href={river(site)}>GloFAS data</Link><Link href={geo.source}>Natural Earth</Link></div></article>}
 </div>
 {tab===0&&<article className="weekly"><div className="sub"><h2>Seven-day outlook</h2><span>High / low · total rain</span></div><div className="days">
 {day?day.time.slice(3).map((date:string,i:number)=><div key={date}><small>{i===0?'Today':dname(date)}</small><strong>{fmt(day.temperature_2m_max[i+3],'°')} / {fmt(day.temperature_2m_min[i+3],'°')}</strong><Range day={day} index={i}/><span>{fmt(day.precipitation_sum[i+3],' mm')}</span></div>):<Message data={weather}/>}</div></article>}
 {tab===1&&<article><h2>Available grid points</h2><div className="chips">{geo.sites.map((s,i)=><button aria-pressed={i===sel} key={s.name} onClick={()=>choose(i)}>{s.river} · {s.name}</button>)}</div></article>}
 </>:<Research model={tab===2}/>}
 <Reports/><footer>AirSential AI · DS422 research prototype <Link href="https://open-meteo.com/">Open-Meteo · CC BY 4.0</Link> <Link href="https://www.globalfloods.eu/">GloFAS</Link></footer>
 </main>
 {chat&&<Chat key={place.name+place.lat+','+place.lon+sel} context={place.name+' · '+site.name+' flow grid'} close={()=>ask(false)} answer={answer}/>}
 </div>
}

function Research({model}:{model:boolean}){
 const [year,set]=useState<'2023'|'2024'>('2024')
 const test=study[year],a=test.model,b=test.baseline
 const [n,advance]=useState(3)
 return model?<><small>GRID STUDY · 31.625° N, 74.275° E</small><h1>Forecast performance</h1>
 <p>This experiment predicts next-day modelled flow at one grid near Lahore. It cannot establish real flood occurrence.</p>
 <div className="chips"><button aria-pressed={year==='2023'} onClick={()=>set('2023')}>2023 validation</button><button aria-pressed={year==='2024'} onClick={()=>set('2024')}>2024 test</button></div>
 <article><div className="sub"><h2>How close was the forecast?</h2><Link href={study.source}>Daily history</Link></div>
 <p>{study.valid.toLocaleString()} daily values · 2015–2022 training · {test.days} days evaluated</p>
 <div className="scroll"><table><thead><tr><th>Method</th><th>MAE (m³/s)</th><th>RMSE (m³/s)</th><th>R²</th></tr></thead><tbody>
 <tr><td>Linear regression</td><td>{a.mae}</td><td>{a.rmse}</td><td>{a.r2}</td></tr><tr><td>Yesterday’s flow</td><td>{b.mae}</td><td>{b.rmse}</td><td>{b.r2}</td></tr></tbody></table></div>
 <p>Lower mean absolute error (MAE) is better. {b.mae<a.mae?'Repeating yesterday’s value was closer on average.':'Linear regression was closer on average.'}</p>
 </article>
 <article><h2>Did the SVM catch unusual days?</h2><p>A high-flow day exceeds this grid’s monthly 95th percentile from the training years. Only {a.tp+a.fn} days met that definition in {year}.</p>
 <div className="metrics"><Metric title="Detected" value={a.tp+' of '+(a.tp+a.fn)} desc={a.fn+' missed · '+a.fp+' false alarms'}/><Metric title="F1 score" value={String(a.f1)} desc={'Persistence baseline '+b.f1}/></div>
 <p>Precision {fmt(100*a.precision,'%')} · Recall {fmt(100*a.recall,'%')} · Accuracy {fmt(a.accuracy*100,'%')}. Most days were ordinary, so accuracy alone can be misleading.</p>
 </article></>:<><small>PIPELINE · CLOUD TESTS</small><h1>From rain to records</h1><Evidence/>
 <article><div className="sub"><h2>Lahore · 1–3 July 2024</h2><Link href={archive}>Archive</Link></div>
 <p>One duplicate entered the stream. The final Hive total counts each day once.</p>
 <div className="bars">{replay.mm.map((mm,i)=><div key={i}>July {i+1}<i style={{width:(mm*20)+'%',opacity:n>i?1:.12}}/><b>{n>i?mm+' mm':'—'}</b></div>)}</div>
 <label>Replay through July {n} <input type="range" min="1" max="3" value={n} onChange={e=>advance(+e.target.value)}/></label>
 <h2>Cumulative rainfall · {fmt(replay.mm.slice(0,n).reduce((a,b)=>a+b,0))} mm</h2></article>
 <article><h2>Six-site historical pilot</h2><p>{pilot.historical_records} distinct precipitation and discharge readings from Pakistan and India. Spark removed one repeated event; Hive returned {pilot.site_metric_groups} site/measure groups after an HDFS DataNode restart.</p><p>Example: {pilot.example.site} · {pilot.example.day} {pilot.example.day_timezone} · {pilot.example.value} {pilot.example.unit} modelled discharge.</p><Link href={'https://github.com/MA-Gill/airsential-ai/actions/runs/'+pilot.run}>Verified pipeline run</Link></article>
 <article><h2>Saved integration results</h2><p>13 December 2026 · One temporary runner. These figures describe the completed test.</p>
 <div className="metrics"><Metric title="Kafka" value="4 events" desc="Offsets 0 to 3"/><Metric title="Spark" value="3 days" desc="Duplicate removed"/><Metric title="HDFS" value="1 node" desc="DataNode restart verified"/><Metric title="Hive" value={replay.total+' mm'} desc="Matched independent sum"/></div></article></>
}
function Chat({close,context,answer}:{close:()=>void,context:string,answer:(i:string,q:string)=>string[]}){
 const [previous,remember]=useState('')
 const [messages,add]=useState<string[][]>([]),[draft,edit]=useState(''),[busy,wait]=useState(false)
 async function submit(q:string){
  if(!q.trim()||busy)return
  edit('');wait(true)
  try{
   const r=await fetch('/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:q,previous}),signal:AbortSignal.timeout(9000)})
   if(!r.ok)throw Error()
   const {intent,evidence}=await r.json()
   const result=intent==='pilotArchive'&&typeof evidence?.text==='string'?[evidence.text,evidence.source??'']:answer(intent,q)
   remember(result[1]?(intent==='historyCompare'?'history':intent):'')
   add(m=>[[q,...result],...m].slice(0,10))
  }catch{remember('');add(m=>[[q,'Assistant unavailable. Check the dashboard and official sources directly.',''],...m])}
  finally{wait(false)}
 }
 return <section className="chat" aria-label="Ask AirSential">
 <div className="sub"><h2>✦ Ask AirSential</h2><button onClick={close} aria-label="Close assistant">✕</button></div>
 <small>{context}</small><p>Ask in English, Urdu or Roman Urdu. Select a map point to change location.</p>
 <div className="chips">{['Yesterday’s rain','Compare rainfall','Air quality','River flow','Seasonal comparison','And tomorrow?','Cloud run','Lahore archive'].map(q=><button key={q} disabled={busy} onClick={()=>submit(q)}>{q}</button>)}</div>
 <button className="pilot-example" disabled={busy} onClick={()=>submit('Pilot archive: Madhopur discharge on 2024-07-02')}>Six-site archive example</button>
 <form onSubmit={e=>{e.preventDefault();submit(draft)}}><input aria-label="Question" placeholder="Ask about this point" maxLength={200} value={draft} onChange={e=>edit(e.target.value)}/><button className="primary" disabled={busy}>{busy?'…':'Send'}</button></form>
 <div aria-live="polite">{messages.map(([q,a,link],i)=><div key={i} className="reply"><b dir="auto">{q}</b><p dir="auto">{a}</p>{link&&<Link href={link}>Source</Link>}</div>)}</div>
 {messages.length>0&&<button disabled={busy} onClick={()=>{remember('');add([])}}>Clear chat</button>}<Reports/>
 </section>
}
createRoot(document.getElementById('root')!).render(<App/>)
