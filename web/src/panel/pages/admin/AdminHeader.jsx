import { Link, NavLink } from 'react-router'
import Logo from '../../../compartido/components/Logo.jsx'
import ControlsPill from '../../../compartido/components/ControlsPill.jsx'
import Icon from '../../../landing/components/Icon.jsx'
import Avatar from '../../components/Avatar.jsx'
import { useAvatar } from '../../hooks/useAvatar.js'
import { useTextos } from '../../../compartido/lib/idioma.jsx'

const copy = {
  es: { home: 'Volver al inicio', role: 'Administrador de plataforma', account: 'Cuenta', logout: 'Cerrar sesión', leaving: 'Cerrando sesión…', navigation: 'Administración de AceCam', sections: ['Resumen', 'Organizaciones', 'Usuarios', 'Análisis', 'Privacidad', 'Auditoría'] },
  en: { home: 'Back to home', role: 'Platform administrator', account: 'Account', logout: 'Log out', leaving: 'Logging out…', navigation: 'AceCam Administration', sections: ['Overview', 'Organizations', 'Users', 'Analyses', 'Privacy', 'Audit log'] },
}
const sections = [['/admin', 'layout'], ['/admin/organizaciones', 'building'], ['/admin/usuarios', 'users'], ['/admin/analisis', 'play'], ['/admin/privacidad', 'shield'], ['/admin/auditoria', 'history']]

export function AdminNavigation() {
  const t = useTextos(copy)
  return <nav aria-label={t.navigation} className="admin-navigation flex flex-wrap gap-2 text-sm">
    {sections.map(([to, icon], index) => <NavLink key={to} to={to} end={index === 0}><Icon name={icon} size={18} /><span>{t.sections[index]}</span></NavLink>)}
  </nav>
}

export default function AdminHeader({ user, profile, authorized = false, leaving = false, onLogout, demo = false }) {
  const t = useTextos(copy)
  const name = profile?.displayName || user?.displayName || user?.email || user?.uid || t.account
  const { indice } = useAvatar(user?.email)
  return <header className="admin-header border-b border-line bg-surface">
    <div className="mx-auto max-w-7xl admin-header-inner px-5 py-3 sm:px-8">
      <Link to="/" aria-label={t.home}><Logo /></Link>
      {demo && <span className="admin-pill admin-muted">Demo</span>}
      <div className="admin-header-controls">
        <ControlsPill inline ocultarIngreso />
        <div className="admin-identity" aria-label={t.account}>
          <span aria-hidden="true"><Avatar nombre={name} indice={indice} className="size-10" /></span>
          <div className="min-w-0"><p className="truncate font-semibold" title={name}>{name}</p><p className="truncate admin-muted" title={user?.email}>{user?.email || (authorized ? t.role : t.account)}</p></div>
          {authorized && <span className="admin-role" title={t.role}><Icon name="shield" size={17} /></span>}
        </div>
        <button type="button" className="admin-icon-button" aria-label={leaving ? t.leaving : t.logout} title={t.logout} disabled={leaving || demo} onClick={onLogout}><Icon name="logout" size={20} /></button>
      </div>
    </div>
  </header>
}
