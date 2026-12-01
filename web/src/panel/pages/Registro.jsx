import { useLayoutEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router'
import { AuthHeader, Field, FormError } from '../components/AuthForm.jsx'
import Button from '../../compartido/components/Button.jsx'
import { useTextos } from '../../compartido/lib/idioma.jsx'
import { useAuth } from '../context/AuthContext.js'
import { authErrorMessage, MIN_PASSWORD_LENGTH, validateRegistration } from '../lib/auth.js'

const EMPTY = { name: '', orgName: '', email: '', password: '', confirmPassword: '' }

const textos = {
  es: {
    titulo: 'Crear cuenta',
    subtitulo: 'Registra a tu equipo o programa. Serás su entrenador principal.',
    subtituloInvitacion: 'Te invitaron a un equipo. Crea tu cuenta con el correo invitado para unirte.',
    nombre: 'Nombre y apellido',
    organizacion: 'Organización',
    ejemploOrganizacion: 'Universidad, club o academia',
    correo: 'Correo',
    clave: 'Contraseña',
    minimo: (n) => `Al menos ${n} caracteres`,
    repetir: 'Repite la contraseña',
    boton: 'Crear cuenta',
    cargando: 'Creando tu cuenta…',
    aceptas: 'He leído y acepto los',
    faltaAceptacion: 'Debes aceptar los Términos de uso y la Política de privacidad para crear tu cuenta.',
    terminos: 'Términos de uso',
    y: 'y la',
    privacidad: 'Política de privacidad',
  },
  en: {
    titulo: 'Sign up',
    subtitulo: 'Register your team or program. You will be its head coach.',
    subtituloInvitacion: 'You were invited to a team. Sign up with the invited email to join.',
    nombre: 'Full name',
    organizacion: 'Organization',
    ejemploOrganizacion: 'University, club or academy',
    correo: 'Email',
    clave: 'Password',
    minimo: (n) => `At least ${n} characters`,
    repetir: 'Repeat the password',
    boton: 'Sign up',
    cargando: 'Creating your account…',
    aceptas: 'I have read and accept the',
    faltaAceptacion: 'You must accept the Terms of use and Privacy policy to create your account.',
    terminos: 'Terms of use',
    y: 'and the',
    privacidad: 'Privacy policy',
  },
}

export default function Registro() {
  const t = useTextos(textos)
  const { user, profile, registerCoach } = useAuth()
  const navigate = useNavigate()
  // PCIT-40: el enlace de invitación trae el correo y no pide organización.
  const [parametros] = useSearchParams()
  const correoInvitado = parametros.get('invitacion')?.trim() ?? ''
  const invited = Boolean(correoInvitado)
  const [values, setValues] = useState(() => ({ ...EMPTY, email: correoInvitado }))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const acceso = useOutletContext()
  const from = useLocation().state?.from
  const destino = from ? `${from.pathname}${from.search ?? ''}` : '/inicio'
  const etiqueta = submitting ? t.cargando : t.boton

  useLayoutEffect(() => {
    acceso?.setBoton({ label: etiqueta, disabled: submitting })
  }, [acceso, etiqueta, submitting])

  if (user && profile && !submitting) return <Navigate to={destino} replace />

  const change = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    const found = validateRegistration({ ...values, invited })
    if (!accepted) found.acceptance = t.faltaAceptacion
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) return
    setSubmitting(true)
    try {
      // Con invitación, el enlace del correo de verificación vuelve al panel (PCIT-220).
      await registerCoach({ ...values, invited, legalAccepted: accepted, continueUrl: `${window.location.origin}/inicio` })
      if (acceso?.entrar) await acceso.entrar(destino)
      else navigate(destino, { replace: true })
    } catch (error) {
      setFormError(authErrorMessage(error))
      setSubmitting(false)
    }
  }

  return (
    <>
      <AuthHeader
        compacto
        title={t.titulo}
        subtitle={invited ? t.subtituloInvitacion : t.subtitulo}
      />
      <form id="acceso-form" className="grid gap-3" onSubmit={submit} noValidate>
        <FormError message={formError} />
        <Field compacto id="name" label={t.nombre} autoComplete="name" value={values.name} onChange={change} error={errors.name} />
        {invited ? null : (
          <Field compacto id="orgName" label={t.organizacion} placeholder={t.ejemploOrganizacion} autoComplete="organization" value={values.orgName} onChange={change} error={errors.orgName} />
        )}
        <Field compacto id="email" label={t.correo} type="email" autoComplete="email" value={values.email} onChange={change} error={errors.email} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field compacto id="password" label={t.clave} type="password" autoComplete="new-password" placeholder={t.minimo(MIN_PASSWORD_LENGTH)} value={values.password} onChange={change} error={errors.password} />
          <Field compacto id="confirmPassword" label={t.repetir} type="password" autoComplete="new-password" value={values.confirmPassword} onChange={change} error={errors.confirmPassword} />
        </div>
        <div className="rounded-lg border border-line2 bg-bg p-3">
          <div className="flex items-start gap-3">
            <input id="registration-acceptance" type="checkbox" checked={accepted} disabled={submitting} required
              aria-invalid={errors.acceptance ? 'true' : undefined}
              aria-describedby={errors.acceptance ? 'registration-acceptance-error' : undefined}
              onChange={event => { setAccepted(event.target.checked); setErrors(current => ({ ...current, acceptance: undefined })) }}
              className="mt-0.5 size-4 shrink-0 accent-accent-ink" />
            <label htmlFor="registration-acceptance" className="text-xs leading-relaxed text-muted">
          {t.aceptas}{' '}
          <Link to="/terminos" target="_blank" rel="noopener noreferrer" className="font-medium text-text2 underline underline-offset-2 hover:text-text">
            {t.terminos}
          </Link>{' '}
          {t.y}{' '}
          <Link to="/privacidad" target="_blank" rel="noopener noreferrer" className="font-medium text-text2 underline underline-offset-2 hover:text-text">
            {t.privacidad}
          </Link>
          .
            </label>
          </div>
          {errors.acceptance && <p id="registration-acceptance-error" role="alert" className="mt-2 text-xs text-bad">{errors.acceptance}</p>}
        </div>
        {acceso ? null : (
          <Button type="submit" size="lg" className="mt-2" disabled={submitting}>
            {etiqueta}
          </Button>
        )}
      </form>
    </>
  )
}
