import { useEffect, useState } from 'react'
export function useAdminData(load) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  useEffect(() => {
    let active = true
    Promise.resolve().then(load).then(data => {
      if (active) setResult({ data, loading: false, load, attempt })
    }, () => { if (active) setResult({ error: 'No pudimos consultar estos datos. Inténtalo de nuevo.', loading: false, load, attempt }) })
    return () => { active = false }
  }, [load, attempt])
  const current = result?.load === load && result?.attempt === attempt ? result : { loading: true }
  return { ...current, retry: () => setAttempt(value => value + 1) }
}
