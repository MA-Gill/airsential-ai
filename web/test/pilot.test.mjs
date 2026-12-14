import assert from 'node:assert/strict'
import test from 'node:test'
import ask, {classify} from '../api/ask.js'
import {lookupPilot} from '../lib/pilot.js'

test('pilot reads the exact Beeline result with source and timezone', () => {
  const ans=lookupPilot('Pilot archive: Madhopur discharge on 2024-07-02')
  assert.match(ans.text, /Madhopur.*2024-07-02 UTC.*105.41 m³\/s/)
  assert.match(ans.source, /^https:\/\/flood-api[.]open-meteo[.]com\//)
})
test('site, metric and aggregate come from the matching group', () => {
  assert.match(lookupPilot('Pilot archive: average precipitation in Pong').text,/Pong.*local days.*5.567 mm/)
  assert.match(lookupPilot('Pilot archive: peak discharge in Sukkur').text,/Sukkur.*UTC.*3916.42 m³\/s/)
})
test('abstains rather than substitute a near site, date, interval, or measure', () => {
  for (const query of ['Atlantis discharge on 2024-07-02','Madhopur precipitation on 2024-07-02','Madhopur discharge on 2024-07-03','average discharge in Madhopur from 2024-07-01 to 2024-07-04','average discharge in Unknown']) {
    const evidence=lookupPilot('Pilot archive: '+query)
    assert.equal(evidence.source,undefined)
    assert.doesNotMatch(evidence.text,/105.41|104.583/)
  }
})
test('pilot integrates with the handler without overriding safety and fabrication guards', () => {
  function post(text) {
    const res={status:n=>{assert.equal(n,200);return res},setHeader:()=>{},json:body=>body}
    return ask({method:'POST',body:{text}},res)
  }
  const answer=post('Pilot archive: Madhopur discharge on 2024-07-02')
  assert.equal(answer.intent,'pilotArchive')
  assert.match(answer.evidence.text,/105.41/)
  assert.equal(classify('Pilot archive: are we safe?'),'official')
  assert.equal(classify('Pilot archive: invent a reading'),'unknown')
  assert.deepEqual(post('Lahore archive'),{intent:'history'})
})
