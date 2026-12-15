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


test('Explicit dates and unsupported periods never fall back to yesterday',()=>{
 for(const q of [
  'How much rain fell on 2025-08-12?', 'Rainfall on 12/08/2025?',
  'Rainfall on July 2, 2024?', 'Rainfall in August 2024?',
  'Rainfall on ۲۰۲۵-۰۸-۱۲?', 'کتنی بارش ہوئی ۲۰۲۵ میں؟',
  'How much rain fell today?', 'Aaj barish kitni hui?',
  'Rainfall over the last 48 hours?', 'Rainfall over the last 3 days?'
 ]) assert.equal(classify(q),'unsupportedTime',q)
 assert.equal(classify('Lahore archive July 2024'),'history')
 assert.equal(classify('Rainfall over 72 hours'),'rain')
 assert.equal(classify('What is the PM2.5?'),'quality')
 assert.equal(classify('May I see the PM2.5?'),'quality')
})

test('Archive polarity, ambiguity and boundary dates',()=>{
 for(const q of ['Which day had the least rain?','Which was driest?','sab se kam barish'])assert.equal(classify(q,'history'),'low')
 assert.equal(classify('Lahore archive for July 2024'),'history')
 assert.equal(classify('Which day was wettest?','low'),'peak')
 assert.equal(classify('Which day was driest and wettest?','history'),'clarify')
 assert.equal(classify('Which day had the highest temperature?','history'),'clarify')
 assert.equal(classify('How does that compare with the day before?','low'),'noPrevious')
 assert.equal(classify('Lahore archive for July 2025'),'unsupportedTime')
})

test('River context and multilingual shortcuts',()=>{
 for(const [q,want] of [['دریا کا موازنہ','season'],['دریا کا بہاؤ','flow'],['hawa ka mayar','quality'],['کل کتنی بارش ہوئی؟','rain'],['pipeline ka result','cloud'],['Lahore ka record','history']])assert.equal(classify(q),want)
 assert.equal(classify('And tomorrow?','flow'),'nextFlow')
 assert.equal(classify('And tomorrow?','history'),'clarify')
})
