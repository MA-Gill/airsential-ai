// Run in a clean checkout following .github/workflows/production.yml
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const url='https://airsential-ai.vercel.app/'
const browser=await chromium.launch()
try {
 for(const width of [1440,390]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:930}})
  const page=await ctx.newPage()
  const errors=[]
  page.setDefaultTimeout(13000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{
   if(r.url().includes('open-meteo.com')||r.url().includes('/api/ask'))console.log('API',r.status(),r.url().split('?')[0])
  })
  // Check the app's local river overlay and markers without scraping third-party tiles.
  await page.route('https://tile.openstreetmap.org/**',route=>route.abort())
  const btn=name=>page.getByRole('button',{name,exact:true})
  const capture=name=>page.screenshot({path:'public-test-'+name+'-'+width+'.png',fullPage:true})
  try {
   const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000})
   console.log('SITE',width,r.status(),page.url())
   assert.equal(r.status(),200)
   assert.equal(page.url(),url)
   await page.locator('.leaflet-container .river-pin').first().waitFor({state:'attached'})
   const pins=await page.locator('.river-pin').count()
   const lines=await page.locator('.leaflet-overlay-pane path').count()
   console.log('MAP',pins,lines)
   assert(pins>=6 && lines>=6)
   const report=page.locator('.report')
   await page.waitForFunction(()=>!document.querySelector('.report')?.innerText.includes('Connecting'),null,{timeout:30000}).catch(()=>{})
   const data=await report.innerText()
   console.log('WEATHER',width,data.replaceAll('\n',' '))
   const weather=/\d°C/.test(data), air=/US AQI\s*\d/.test(data)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await capture('overview')
   await btn('River flow').click()
   await report.getByText(/No verified|m³\/s/).last().waitFor()
   await page.locator('.flow').first().or(page.getByText('No verified current response for this grid.')).waitFor({timeout:30000})
   console.log('RIVER',width,(await report.innerText()).replaceAll('\n',' '))
   const river=await page.locator('.flow').count()===3 && /\d m³\/s/.test(await report.innerText())
   await report.getByText(/Seasonal comparison/).waitFor()
   assert.equal(await page.locator('.activeRiver').count(),1)
   await capture('river')
   await btn('Study').click()
   await page.getByText('22.438').waitFor()
   await btn('Pipeline').click()
   await page.getByText(/Cumulative rainfall/).waitFor()
   await btn('✦ Ask AirSential').click()
   const reply=page.locator('.reply').first()
   async function check(question,expected){
    await page.getByLabel('Question',{exact:true}).fill(question)
    const response=page.waitForResponse(r=>r.url()===url+'api/ask')
    await btn('Send').click()
    const resp=await response
    if(!resp.ok())console.log('FUNCTION_ERROR',(await resp.text()).slice(0,130))
    assert.equal(resp.status(),200)
    await reply.getByText(question,{exact:true}).waitFor()
    const output=await reply.innerText()
    console.log('ANSWER',output.replaceAll('\n',' '))
    assert.match(output,expected)
   }
   await check('Cloud run',/Lahore · saved cloud run/)
   await check('دریا کا موازنہ',/95th percentile/)
   await check('kal ka bahao',/andazati bahao/)
   await check('And tomorrow?',/modelled flow/)
   await check('Lahore archive',/5\.3 mm/)
   await check('Lahore archive for July 2024',/5\.3 mm/)
   await check('Which day had the least rain?',/2024-07-01.*driest.*0\.9 mm/)
   await check('How does that compare with the day before?',/no previous day/)
   await check('Lahore archive',/5\.3 mm/)
   await check('Which day was wettest?',/2024-07-03.*3\.2 mm/)
   await check('How does that compare with the day before?',/Difference 2 mm/)
   await check('Pilot archive: Madhopur discharge on 2024-07-02',/105\.41 m³\/s/)
   assert.match(await reply.getByRole('link',{name:/Source/}).getAttribute('href'),/^https:\/\/flood-api\.open-meteo\.com\//)
   await capture('chat')
   await check('Is my street safe from flooding?',/cannot confirm safety/)
   await btn('Close assistant').click()
   await page.reload({waitUntil:'domcontentloaded'})
   await page.getByLabel('Search city').fill('Delhi')
   await page.getByLabel('Search city').press('Enter')
   await page.getByRole('heading',{name:'Delhi'}).waitFor()
   assert.deepEqual(errors,[])
   console.log('LIVE_CHECK',width,{weather,air,river})
   assert(weather&&air&&river,'Provider data must load before claiming a live pass')
   console.log('PUBLIC_PASS',width)
  }catch(e){
   console.error('CHECK_FAILED',width,e.message,errors)
   await capture('failure').catch(()=>{})
   process.exitCode=1
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
