import pilot from './pilot.json' with {type:'json'}

const proof = 'https://github.com/MA-Gill/airsential-ai/actions/runs/' + pilot.run
const scope = 'This historical pilot covers 1–3 July 2024 only. Ask “Pilot archive: average precipitation in Pong” or “Pilot archive: Madhopur discharge on 2024-07-02”.'
const metric = label => label === 'precipitation' ? 'precipitation_sum' : 'river_discharge'
export function requestPilot(text) {
  return /^\s*pilot archive\s*:/i.test(text)
}
export function lookupPilot(text) {
  const query = text.trim().toLowerCase().replace(/^pilot archive\s*:\s*/, '').replace(/\?$/, '').trim()
  const aggregate = query.match(/^(average|peak)\s+(precipitation|discharge)\s+in\s+([a-z]+)(?:\s+from\s+2024-07-01\s+to\s+2024-07-03)?$/)
  if (aggregate) {
    const [,stat,label,site] = aggregate
    const row = pilot.groups.find(r => r.site.toLowerCase() === site && r.measurement === metric(label))
    if (!row) return {text: 'That site is not in the checked pilot archive. ' + scope}
    const measure = label === 'precipitation' ? 'modelled daily precipitation (local days)' : 'modelled daily discharge (UTC)'
    const value = stat === 'average' ? row.mean_daily : row.peak_daily
    return {text: `${row.site} (${row.region}), 1–3 July 2024 · ${stat} ${measure}: ${value} ${row.unit}. Based on ${row.n_days} days in Hive, not a gauge reading or warning.`, source: proof}
  }
  const daily = query.match(/^([a-z]+)\s+(precipitation|discharge)\s+on\s+(\d{4}-\d{2}-\d{2})$/)
  if (daily) {
    const [,site,label,date] = daily
    const row = pilot.example
    if (site === row.site.toLowerCase() && metric(label) === row.measurement && date === row.day) {
      return {text: `${row.site} (${row.region}), ${row.day} ${row.day_timezone} · modelled daily discharge: ${row.value} ${row.unit}. Verified against Hive; not a gauge reading or warning.`, source:row.source}
    }
    return {text: 'That exact site, date and measure are not in the checked daily export. ' + scope}
  }
  return {text: scope}
}
