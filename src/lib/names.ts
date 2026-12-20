// Couple names: the questionnaire asks for the bride's and groom's names separately,
// and the database keeps one `couple_names` string ("Ayesha & Hamza").

export const OUR_SHAADI = 'Our Shaadi'

/** "Ayesha & Hamza", just one name, or "Our Shaadi" when both are skipped. */
export function coupleName(bride: string, groom: string): string {
  const b = bride.trim()
  const g = groom.trim()
  if (b && g) return `${b} & ${g}`
  return b || g || OUR_SHAADI
}

/** Best guess at the two names inside a stored `couple_names`. */
export function splitCouple(names: string | null | undefined): { bride: string; groom: string } {
  const n = (names ?? '').trim()
  if (!n || n === OUR_SHAADI) return { bride: '', groom: '' }
  const parts = n.split(/\s*(?:&|\band\b|\+)\s*/i)
  return parts.length === 2 ? { bride: parts[0], groom: parts[1] } : { bride: n, groom: '' }
}
