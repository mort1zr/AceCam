// Despertar al worker del modelo en cuanto se encola un partido.
//
// El worker corre en GitHub Actions y GitHub no respeta el horario programado ("cada 10
// minutos"): hubo días con 3 o 4 ejecuciones y huecos de 10 horas. Por eso, al encolar un
// partido, la web pide a la API de videos que lance "Worker del modelo"; el horario queda de
// respaldo. Es un aviso: si falla, el partido sigue en cola y el worker lo toma después.
//
// rutas.jsx registra la función real (la API de videos de Azure); sin registrar, no hace nada.

let wake = null

/** Registra la función que despierta al worker (o null para quitarla). */
export function setWorkerWake(fn) {
  wake = typeof fn === 'function' ? fn : null
}

/** Avisa que hay un partido en cola. Nunca lanza ni bloquea a quien lo llama. */
export function notifyMatchQueued() {
  if (!wake) return
  try {
    Promise.resolve(wake()).catch(() => {})
  } catch {
    // Un aviso fallido no puede romper el encolado.
  }
}
