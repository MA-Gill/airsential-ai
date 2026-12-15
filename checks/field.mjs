import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch()
try{
 const p=await b.newPage({viewport:{width:1440,height:960}})
 p.setDefaultTimeout(17000)
 await p.goto('https://airsential-ai.vercel.app/',{waitUntil:'domcontentloaded'})
 const button=name=>p.getByRole('button',{name,exact:true})
 async function shot(name,area){
  const buf=await area.screenshot({type:'jpeg',quality:79})
  await area.screenshot({path:'demo-'+name+'.png'})
  const jpg=buf.toString('base64')
  console.log('LEN '+name+' '+jpg.length)
  for(let i=0;i<jpg.length;i+=4096)console.log('SHOT '+name+' '+jpg.slice(i,i+4096))
 }
 await p.locator('.leaflet-tile-loaded').first().waitFor()
 await p.locator('.metric strong').filter({hasText:/°C/}).waitFor()
 await p.locator('.metric strong').filter({hasText:/^\d+(\.\d+)?$/}).first().waitFor()
 await p.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile')].every(i=>i.complete))
 await shot('map',p.locator('.map'))
 await shot('weather',p)
 await button('✦ Ask AirSential').click()
 const q=p.getByLabel('Question',{exact:true})
 for(const prompt of ['Lahore archive for July 2024','Lahore archive','Which day had the least rain?','How much rain fell in Karachi?','Is it safe to cross the river?']){
  await q.fill(prompt)
  await button('Send').click()
  await p.locator('.reply').first().getByText(prompt,{exact:true}).waitFor()
  console.log('FIELD',JSON.stringify((await p.locator('.reply').first().innerText()).split('\n').filter(Boolean)))
 }
 await button('Six-site archive example').click()
 await p.locator('.reply').first().getByText(/105.41/).waitFor()
 await shot('chat',p.locator('.chat'))
 await button('Close assistant').click()
 await button('Study').click()
 await shot('study',p)
 await button('River flow').click()
 await p.locator('.forecast').waitFor()
 await shot('river',p)
 await button('Pipeline').click()
 await p.getByText(/Cloud run · verified/).waitFor()
 await p.locator('.run').getByRole('link').waitFor({timeout:8000}).catch(()=>{})
 await shot('pipeline',p)
}finally{await b.close()}
