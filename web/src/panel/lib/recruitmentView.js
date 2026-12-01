import { parseYouTubeUrl } from './videoSources.js'
import { playerAge } from './players.js'

export const normalizeRecruitmentText = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
export function recruitmentDate(row) {
  if (row.source === 'google-forms') return /^\d{4}-\d{2}-\d{2}$/.test(row.sourceSubmittedDate ?? '') ? row.sourceSubmittedDate : null
  const date = row.createdAt?.toDate?.() ?? (Number.isFinite(row.createdAt?.toMillis?.()) ? new Date(row.createdAt.toMillis()) : null)
  return date && Number.isFinite(date.getTime()) ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : null
}
export function recruitmentLinks(values) {
  const seen = new Set()
  return (Array.isArray(values) ? values : []).filter(value => {
    if (typeof value !== 'string') return false
    try {
      const url = new URL(value)
      if (url.protocol !== 'https:' || url.username || url.password) return false
      const key = parseYouTubeUrl(value)?.url ?? url.href
      if (seen.has(key)) return false
      seen.add(key)
      return true
    } catch { return false }
  })
}
export function matchesRecruitmentFilters(row, filters) {
  const age = playerAge(row.birthDate)
  return (!filters.academy || normalizeRecruitmentText(row.academy).includes(normalizeRecruitmentText(filters.academy)))
    && (filters.minAge === '' || (age != null && age >= Number(filters.minAge)))
    && (filters.maxAge === '' || (age != null && age <= Number(filters.maxAge)))
    && (filters.graduation === '' || row.graduationYear === Number(filters.graduation))
    && (filters.minUtr === '' || (row.utr != null && row.utr >= Number(filters.minUtr)))
    && (!filters.video || (filters.video === 'con' ? row.hasVideo : !row.hasVideo))
    && (!filters.reviewer || (filters.reviewer === 'sin' ? !row.reviewerId : row.reviewerId === filters.reviewer))
}
