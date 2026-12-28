import type { Item } from './types'

/** Linha ainda não preenchida: fica à espera embaixo e é ignorada ao salvar. */
export const isBlank = (i: Item) => !i.cents && !i.name.trim()

/** Mantém sempre exatamente uma linha vazia no fim da lista, pronta para o próximo item. */
export function withNext(items: Item[], create: () => Item): Item[] {
  const list = [...items]
  while (list.length > 1 && isBlank(list[list.length - 1]!) && isBlank(list[list.length - 2]!)) list.pop()
  if (!list.length || !isBlank(list[list.length - 1]!)) list.push(create())
  // Com um item só não há a opção "entra na taxa": ele sempre entra.
  return list.filter((i) => !isBlank(i)).length === 1 ? list.map((i) => (i.hasFee ? i : { ...i, hasFee: true })) : list
}
