import { readFileSync } from 'node:fs'

// Static student transport timetable parsed from the college PDF
// (see scripts/parse_timetable.py in the repository root).
const timetable = JSON.parse(readFileSync(new URL('../data/timetable.json', import.meta.url), 'utf8'))

export function getTimetable(_req, res) {
  res.json(timetable)
}
