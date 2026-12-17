import type { Strictness } from '../practice/follower.ts'

export interface Preferences {
  strictness: Strictness
  showWrongNotes: boolean
  zoom: number
}

const DEFAULTS: Preferences = { strictness: 'standard', showWrongNotes: true, zoom: 45 }

export function loadPreferences(): Preferences {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('preferences') ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

export function savePreferences(preferences: Preferences) {
  localStorage.setItem('preferences', JSON.stringify(preferences))
}

/** The last score is kept on this computer so it's there when the app opens again. */
export const loadLastScore = () => localStorage.getItem('last-score')

export function saveLastScore(musicXml: string) {
  try {
    localStorage.setItem('last-score', musicXml)
  } catch {
    localStorage.removeItem('last-score') // too large to keep
  }
}
