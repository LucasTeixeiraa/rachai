import { useEffect, useState } from 'preact/hooks'

/** Lê os dados que vieram no endereço. Nulo enquanto carrega. */
export function useLink<T>(data: string, read: (text: string) => Promise<T>): T | 'error' | null {
  const [value, setValue] = useState<T | 'error' | null>(null)
  useEffect(() => {
    let live = true
    read(data).then((v) => live && setValue(() => v), () => live && setValue('error'))
    return () => void (live = false)
  }, [data])
  return value
}
