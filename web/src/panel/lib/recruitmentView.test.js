import { expect, it } from 'vitest'
import { matchesRecruitmentFilters, recruitmentDate, recruitmentLinks } from './recruitmentView.js'
import { googleSubmissionDate } from './googleFormsApplications.js'
const filters = { academy: '', minAge: '', maxAge: '', graduation: '', minUtr: '', video: '', reviewer: '' }
it('distingue la fecha original de Google de la fecha de importación', () => {
  const createdAt = { toDate: () => new Date('2026-12-01T12:00:00') }
  expect(recruitmentDate({ source: 'google-forms', createdAt, sourceSubmittedDate: '2026-11-10' })).toBe('2026-11-10')
  expect(recruitmentDate({ source: 'google-forms', createdAt })).toBeNull()
  expect(recruitmentDate({ createdAt })).toBe('2026-12-01')
  expect(googleSubmissionDate('26/11/2026 20:26:35')).toBe('2026-11-26')
  expect(googleSubmissionDate('31/02/2026 20:26:35')).toBeNull()
})
it('deduplica formatos de YouTube sin perder el enlace original que autoriza la importación', () => {
  expect(recruitmentLinks(['https://youtu.be/l7ShweLhjEs', 'https://www.youtube.com/watch?v=l7ShweLhjEs', 'javascript:alert(1)', 'https://user:secret@example.test/'])).toEqual(['https://youtu.be/l7ShweLhjEs'])
})
it('combina filtros deportivos sin inventar valores cuando faltan datos', () => {
  const row = { academy: 'Academia Perú', birthDate: '2000-01-01', graduationYear: 2027, utr: 8, hasVideo: true, reviewerId: 'coach' }
  expect(matchesRecruitmentFilters(row, { ...filters, academy: 'peru', minAge: '18', maxAge: '40', minUtr: '7', graduation: '2027', video: 'con', reviewer: 'coach' })).toBe(true)
  expect(matchesRecruitmentFilters({ ...row, utr: null }, { ...filters, minUtr: '7' })).toBe(false)
  expect(matchesRecruitmentFilters(row, { ...filters, reviewer: 'sin' })).toBe(false)
})
