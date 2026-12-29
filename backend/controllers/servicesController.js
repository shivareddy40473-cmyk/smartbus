import { readFileSync } from 'node:fs'

// Static bus service list parsed from data/data.txt
// (see scripts/parse_services.py in the repository root).
const services = JSON.parse(readFileSync(new URL('../data/services.json', import.meta.url), 'utf8'))

export function getServices(_req, res) {
  res.json(services)
}
