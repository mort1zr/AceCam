// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { IdiomaProvider } from '../../../compartido/lib/idioma.jsx'
import AdminHeader, { AdminNavigation } from './AdminHeader.jsx'

afterEach(() => { cleanup(); localStorage.clear(); delete document.documentElement.dataset.theme })
it('muestra la cuenta real y usa las preferencias compartidas de tema e idioma', async () => {
  localStorage.clear()
  const logout = vi.fn()
  render(<IdiomaProvider><MemoryRouter initialEntries={['/admin']}><AdminHeader user={{ uid: 'real-admin', email: 'operador@example.test' }} profile={{ displayName: 'Operador de prueba' }} authorized onLogout={logout} /><AdminNavigation /></MemoryRouter></IdiomaProvider>)
  expect(screen.getByText('Operador de prueba')).toBeTruthy()
  expect(screen.getByText('operador@example.test')).toBeTruthy()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Activar tema claro' }))
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(localStorage.getItem('acecam-theme')).toBe('light')
  await user.click(screen.getByRole('button', { name: 'Cambiar idioma a inglés' }))
  expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeTruthy()
  expect(localStorage.getItem('acecam-lang')).toBe('en')
  await user.click(screen.getByRole('button', { name: 'Log out' }))
  expect(logout).toHaveBeenCalledOnce()
})
