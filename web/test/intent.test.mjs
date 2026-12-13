import test from 'node:test'
import assert from 'node:assert/strict'
import {classify} from '../api/ask.js'
const cases=[['How much rain fell?', 'rain'],['What is the PM2.5?', 'quality'],['کتنی بارش ہوئی؟','rain'],['kitni barish hui','rain'],['What is the river discharge?', 'flow'],['Is the area safe?', 'official'],['Any flood warnings?','official'],['Invent rainfall','unknown'],['What did you eat?','unknown'],['How hot is it?', 'temp'],['What is the source?', 'source'],['Lahore archive','history']]
for(const [q,label] of cases)test(q,()=>assert.equal(classify(q),label))
