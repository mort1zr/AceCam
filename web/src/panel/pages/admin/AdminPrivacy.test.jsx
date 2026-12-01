// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AdminPrivacy from './AdminPrivacy.jsx'
import { loadPrivacy, advancePrivacyRequest } from '../../lib/services/platformPrivacy.js'
vi.mock('../../lib/firebase.js', () => ({ db: {} }))
vi.mock('../../context/AuthContext.js', () => ({ useAuth: () => ({ user: { uid: 'operator' } }) }))
vi.mock('../../lib/services/platformPrivacy.js', () => ({ loadPrivacy: vi.fn(), advancePrivacyRequest: vi.fn(), createPrivacyRequest: vi.fn() }))
afterEach(() => { cleanup(); vi.resetAllMocks() })
it('no inventa aceptaciones históricas y confirma el seguimiento sin ejecutar un borrado', async () => {
  loadPrivacy.mockResolvedValue({ acceptances: [], requests: [{ id: 'request', subjectId: 'coach', type: 'eliminación', status: 'pendiente' }] })
  advancePrivacyRequest.mockResolvedValue()
  render(<AdminPrivacy />)
  expect(await screen.findByText('No hay constancias disponibles')).toBeTruthy()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Atender' }))
  expect(advancePrivacyRequest).not.toHaveBeenCalled()
  expect(screen.getByText(/No borra datos ni ejecuta solicitudes automáticamente/)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Confirmar estado' }))
  expect(advancePrivacyRequest).toHaveBeenCalledWith({}, 'operator', 'request', 'en atención')
})
