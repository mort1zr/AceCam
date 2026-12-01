// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import AdminAnalyses from './AdminAnalyses.jsx'
import { loadPlatformAnalyses } from '../../lib/services/platformOperations.js'
vi.mock('../../lib/firebase.js', () => ({ db: {} }))
vi.mock('../../lib/services/platformOperations.js', () => ({ loadPlatformAnalyses: vi.fn() }))
afterEach(() => { cleanup(); vi.resetAllMocks() })
it('filtra registros cargados y continúa desde el cursor sin ejecutar análisis', async () => {
  loadPlatformAnalyses.mockResolvedValueOnce({ rows: [{ id: 'fallido', orgId: 'club-a', status: 'error', errorMessage: 'Video no disponible' }], cursor: 'cursor-1', more: true })
    .mockResolvedValueOnce({ rows: [{ id: 'terminado', orgId: 'club-b', status: 'listo' }], more: false })
  render(<MemoryRouter><AdminAnalyses /></MemoryRouter>)
  expect(await screen.findByText('Video no disponible')).toBeTruthy()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Cargar 50 más' }))
  expect(await screen.findByText('terminado')).toBeTruthy()
  expect(loadPlatformAnalyses).toHaveBeenLastCalledWith({}, 'cursor-1')
  await user.selectOptions(screen.getByLabelText('Estado del análisis'), 'error')
  expect(screen.queryByText('terminado')).toBeNull()
  expect(screen.getByText(/1 resultados de 2 registros cargados/)).toBeTruthy()
})
