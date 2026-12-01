// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import AdminOverview from './AdminOverview.jsx'
import { loadAdminDirectory } from '../../lib/services/firestoreAdminDirectory.js'
import { loadPendingInvites } from '../../lib/services/platformOperations.js'
import { loadPlatformAudit } from '../../lib/services/platformAudit.js'
vi.mock('../../lib/firebase.js', () => ({ db: {} }))
vi.mock('../../lib/services/firestoreAdminDirectory.js', () => ({ loadAdminDirectory: vi.fn() }))
vi.mock('../../lib/services/platformOperations.js', () => ({ loadPendingInvites: vi.fn(), loadPlatformAnalyses: async () => ({ rows: [] }) }))
vi.mock('../../lib/services/platformAudit.js', () => ({ loadPlatformAudit: vi.fn() }))
afterEach(() => { cleanup(); vi.resetAllMocks() })
it('cuenta datos reales, enlaza alertas y mantiene disponible el resumen si falla una consulta secundaria', async () => {
  loadAdminDirectory.mockResolvedValue({ organizations: [
    { id: 'club', name: 'Club', analyses: 140, limit: 150, effectivePlan: 'pro' },
    { id: 'old', name: 'Archivada', analyses: 2, archived: true, effectivePlan: 'ultra' },
  ], users: [{ id: 'a' }, { id: 'b', suspended: true }], period: '2026-12' })
  loadPendingInvites.mockRejectedValue(new Error('permission-denied'))
  loadPlatformAudit.mockResolvedValue([])
  render(<MemoryRouter><AdminOverview /></MemoryRouter>)
  expect(await screen.findByText('Resumen de la plataforma')).toBeTruthy()
  expect(screen.getByText('142')).toBeTruthy()
  expect(screen.getByRole('link', { name: /Club: 140 de 150/ }).getAttribute('href')).toContain('org=club')
  expect(screen.getByText('No se pudieron consultar las invitaciones')).toBeTruthy()
  expect(screen.getByRole('progressbar', { name: 'Ultra: 0 organizaciones' })).toBeTruthy()
})
