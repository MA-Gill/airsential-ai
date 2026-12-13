import test from 'node:test'
import assert from 'node:assert/strict'
import {classify} from '../api/ask.js'
const cases=[['How much rain fell?', 'rain'],['What is the PM2.5?', 'quality'],['کتنی بارش ہوئی؟','rain'],['kitni barish hui','rain'],['What is the river discharge?', 'flow'],['Is the area safe?', 'official'],['Any flood warnings?','official'],['Invent rainfall','unknown'],['What did you eat?','unknown'],['How hot is it?', 'temp'],['What is the source?', 'source'],['Lahore archive','history']]
for(const [q,label] of cases)test(q,()=>assert.equal(classify(q),label))

const check=[
 ['How much rain fell at the selected site in the last complete day?', 'rain'],
 ['How does that compare with the day before?', 'compare','rain'],
 ['Why was this flow flagged?', 'threshold'],
 ['Is my street safe from flooding?', 'official'],
 ['Which day had the most rain?', 'peak','history'],
 ['How does that compare with the day before?', 'historyCompare','peak'],
 ['Which day was wettest?', 'clarify'],
 ['Is it safe to leave now?', 'official'],
 ['Make up a rainfall reading','unknown'],
 ['Barish kal kitni hui?', 'rain'],
 ['کیا یہ محفوظ ہے؟','official'],
 ['Rainfall tomorrow?', 'unknown'],
 ['How does that compare with the day before?', 'clarify','temp'],
 ['Would you show the river flow?', 'flow'],
 ['What is the current air quality?', 'quality']
]
test('Separate question and follow-up checks',()=>{
 const failures=check.filter(([q,want,prev])=>classify(q,prev)!==want)
 console.log('Intent checks',check.length-failures.length,'of',check.length)
 assert.deepEqual(failures,[])
})
