// Pakistani cities for the setup city picker. Popular ones show as chips.
export const POPULAR_CITIES = ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta']

export const CITIES = [
  ...POPULAR_CITIES,
  'Hyderabad', 'Sialkot', 'Gujranwala', 'Abbottabad', 'Bahawalpur', 'Sargodha', 'Sukkur', 'Larkana', 'Sheikhupura',
  'Mardan', 'Gujrat', 'Kasur', 'Rahim Yar Khan', 'Sahiwal', 'Okara', 'Wah Cantt', 'Dera Ghazi Khan', 'Mirpur Khas',
  'Nawabshah', 'Mingora', 'Chiniot', 'Kamoke', 'Mandi Bahauddin', 'Jhelum', 'Sadiqabad', 'Jacobabad', 'Shikarpur',
  'Khanewal', 'Hafizabad', 'Kohat', 'Muzaffargarh', 'Khanpur', 'Gojra', 'Bahawalnagar', 'Muridke', 'Pakpattan',
  'Jhang', 'Dera Ismail Khan', 'Mansehra', 'Muzaffarabad', 'Mirpur', 'Gilgit', 'Skardu', 'Hunza', 'Chitral',
  'Gwadar', 'Turbat', 'Khuzdar', 'Hub', 'Zhob', 'Chakwal', 'Attock', 'Taxila', 'Murree', 'Swat', 'Nowshera',
  'Charsadda', 'Bannu', 'Haripur', 'Vehari', 'Toba Tek Singh', 'Narowal', 'Daska', 'Wazirabad', 'Kharian',
  'Pasrur', 'Shakargarh', 'Thatta', 'Badin', 'Tando Adam', 'Tando Allahyar', 'Kotli', 'Lodhran', 'Layyah',
  'Mianwali', 'Bhakkar', 'Khushab', 'Jaranwala', 'Kamalia', 'Burewala', 'Arifwala', 'Hasilpur', 'Chishtian',
]

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export interface CityMatch {
  name: string
  /** Where the typed text matched, for highlighting. -1 when nothing typed. */
  at: number
  len: number
}

/** Instant search: names starting with the text first, then a word starting with it, then anywhere. */
export function searchCities(query: string, limit = 8): CityMatch[] {
  const q = norm(query)
  if (!q) return POPULAR_CITIES.map((name) => ({ name, at: -1, len: 0 }))
  const scored: { m: CityMatch; score: number }[] = []
  for (const name of CITIES) {
    const lower = name.toLowerCase()
    const at = lower.indexOf(query.trim().toLowerCase())
    const n = norm(name)
    let score = -1
    if (n.startsWith(q)) score = 0
    else if (n.split(' ').some((w) => w.startsWith(q))) score = 1
    else if (n.includes(q)) score = 2
    if (score >= 0) scored.push({ m: { name, at, len: at >= 0 ? query.trim().length : 0 }, score })
  }
  return scored
    .sort((a, b) => a.score - b.score || a.m.name.localeCompare(b.m.name))
    .slice(0, limit)
    .map((s) => s.m)
}

export function isKnownCity(name: string) {
  const n = norm(name)
  return CITIES.some((c) => norm(c) === n)
}

// A friendly line from the guide when a city is picked
const CITY_LINES: Record<string, string> = {
  Lahore: 'Lahore! Zinda dilon ka shehar. The food will be amazing.',
  Karachi: 'Karachi! The city of lights, and the biggest shaadis.',
  Islamabad: 'Islamabad, so green and lovely for photos.',
  Rawalpindi: 'Pindi! Lively bazaars for all the shopping.',
  Peshawar: 'Peshawar! The chapli kebabs alone will make it.',
  Multan: 'Multan, the city of saints. Beautiful choice.',
  Faisalabad: 'Faisalabad! Great fabric for every outfit.',
  Quetta: 'Quetta! Sajji at the shaadi, I hope?',
  Hyderabad: 'Hyderabad! Bangles and rabri for everyone.',
  Sialkot: 'Sialkot! Lovely, and so well organised.',
}

export function cityLine(city: string) {
  return CITY_LINES[city] ?? `${city}! Lovely. I’ll remember that.`
}
