import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import ask from '../api/ask.js'
const server=await preview({preview:{host:'127.0.0.1',port:4173,strictPort:true},plugins:[{name:'local-function-test',configurePreviewServer(s){
 s.middlewares.use('/api/ask',async(req,res)=>{
  let input=''
  for await(const part of req)input+=part
  req.body=JSON.parse(input)
  res.status=n=>{res.statusCode=n;return res}
  res.json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}
  ask(req,res)
 })
}}]})
const browser=await chromium.launch()
try{
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:960}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  // Do not fetch public tiles in automated tests.
  await page.route('https://tile.openstreetmap.org/**',r=>r.abort())
  await page.goto('http://127.0.0.1:4173/')
  const btn=(name)=>page.getByRole('button',{name,exact:true})
  await page.locator('.leaflet-container').waitFor()
  await page.getByText(/Connecting/).first().waitFor({state:'detached',timeout:30000}).catch(()=>{})
  console.log('Weather status',width,await page.locator('.report').innerText())
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.screenshot({path:'overview-'+width+'.png',fullPage:true})
  if(process.env.AIRSENTIAL_REVIEW){
   const b=(await page.screenshot({type:'jpeg',quality:74})).toString('base64')
   for(let i=0;i<b.length;i+=4000)console.log('VIEW'+width+' '+b.slice(i,i+4000))
  }
  await page.getByLabel('Search city').fill('Delhi')
  await page.getByLabel('Search city').press('Enter')
  await page.getByRole('heading',{name:'Delhi'}).waitFor()
  await btn('River flow').click()
  await page.getByLabel('River location').selectOption({label:'Indus · Sukkur'})
  await page.getByRole('heading',{name:/Indus/}).first().waitFor()
  await page.locator('.report').getByText(/m³\/s|No verified/).first().waitFor()
  await btn('Study').click()
  await page.getByText('22.438').waitFor()
  await btn('2023 validation').click()
  await page.getByText('29.67').waitFor()
  await page.screenshot({path:'study-'+width+'.png',fullPage:true})
  await btn('Pipeline').click()
  await page.getByText(/Cumulative rainfall/).waitFor()
  await page.getByLabel('Inspect cloud site').selectOption({label:'Madhopur'})
  await page.getByText(/Daily flow ·/).waitFor()
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await btn('✦ Ask AirSential').click()
  await btn('Cloud run').click()
  await page.locator('.reply').first().getByText(/Sukkur · saved cloud run/).waitFor({timeout:7000})
  await btn('Lahore archive').click()
  await page.locator('.reply').getByText(/Hive archive total was 5.3/).waitFor({timeout:5000})
  async function follow(question,pattern){
   await page.getByLabel('Question',{exact:true}).fill(question)
   await btn('Send').click()
   await page.locator('.reply').first().getByText(pattern).waitFor({timeout:5000})
  }
  await follow('Lahore archive for July 2024',/5\.3 mm/)
  await follow('Which day had the least rain?',/2024-07-01.*driest.*0\.9 mm/)
  await follow('How does that compare with the day before?',/no previous day/)
  await follow('Lahore archive',/5\.3 mm/)
  await follow('Which day was wettest?',/2024-07-03.*3.2 mm/)
  await follow('How does that compare with the day before?',/Difference 2 mm/)
  await follow('Lahore archive for Delhi',/covers Lahore only/)
  await follow('How much rain fell in Atlantis?',/cannot verify that location/)
  await follow('Rainfall on 12/08/2025?',/cannot verify that date or time range/)
  await btn('Six-site archive example').click()
  await page.locator('.reply').first().getByText(/105.41 m³\/s/).waitFor({timeout:5000})
  assert.match(await page.locator('.reply').first().getByRole('link',{name:/Source/}).getAttribute('href'), /flood-api[.]open-meteo[.]com/)
  await follow('Pilot archive: average precipitation in Pong',/5.567 mm/)
  await follow('Pilot archive: Madhopur discharge on 2024-07-04',/not in the checked daily export/)
  await btn('Clear chat').click()
  await follow('Which day was wettest?',/Which reading/)
  await page.getByLabel('Question',{exact:true}).fill('Is my street safe from flooding?')
  await btn('Send').click()
  await page.getByText(/cannot confirm safety/).waitFor({timeout:5000})
  await page.screenshot({path:'chat-'+width+'.png',fullPage:true})
  await btn('Close assistant').click()
  await btn('Toggle theme').click()
  await page.context().setOffline(true)
  await page.getByRole('alert').waitFor({timeout:4000})
  await page.context().setOffline(false)
  await page.getByRole('alert').waitFor({state:'detached'})
  if(width===1440){
   let mode='missing',calls=0
   const today=new Date().toISOString().slice(0,10)
   const hours=Array.from({length:240},(_,i)=>new Date(Date.parse(today)+(i-72)*3600000).toISOString().slice(0,16))
   const vals=Array(10).fill(1)
   await page.route('https://api.open-meteo.com/**',r=>{
    calls++
    if(mode==='limited')return r.fulfill({status:429,body:'limited'})
    const time=mode==='old'?'2001-01-01T12:00':new Date().toISOString().slice(0,16)
    return r.fulfill({json:{utc_offset_seconds:0,timezone_abbreviation:'UTC',
     current:mode==='missing'?null:{time,temperature_2m:27},
     current_units:{temperature_2m:mode==='unit'?'°F':'°C'},
     hourly:{time:hours,precipitation:Array(240).fill(1)},
     daily:{time:hours.filter((_,i)=>i%24===0).map(x=>x.slice(0,10)),temperature_2m_min:vals,temperature_2m_max:vals,precipitation_sum:vals}}})
   })
   for(mode of ['missing','old','unit','limited','restored']){
    calls=0
    await page.reload({waitUntil:'domcontentloaded'})
    const status=page.locator('.report .sub').first()
    if(mode==='restored')await page.getByText('27°C',{exact:true}).waitFor({timeout:6000})
    else await status.getByText(/Unavailable/).waitFor({timeout:6000})
    if(mode==='limited')assert.equal(calls,1)
    console.log('FEED_PASS',mode,calls)
   }
  }
  assert.deepEqual(errors,[])
  console.log('BROWSER_PASS',width)
  await page.close()
 }
}finally{
 await browser.close()
 await server.close()
}
