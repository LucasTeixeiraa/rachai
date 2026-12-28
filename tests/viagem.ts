import type { Bill, EventData, Fee } from '../src/core/types'

/** Viagem real de 5 pessoas e 41 despesas, com nomes trocados por letras. */
const people = ['A', 'B', 'C', 'D', 'E']
type Row = [name: string, reais: number, who: string, hasFee?: boolean]

let n = 0
const bill = (title: string, payer: string, percent: number, rows: Row[]): Bill => ({
  id: `b${++n}`,
  title,
  date: '2026-09-10',
  fee: (percent ? { kind: 'percent', percent } : { kind: 'none' }) as Fee,
  payers: [{ personId: payer, cents: 0 }],
  items: rows.map(([name, reais, who, hasFee = true], i) => ({
    id: `b${n}i${i}`,
    name,
    cents: Math.round(reais * 100),
    hasFee,
    shares: [...who].reduce<Record<string, number>>((s, p) => ({ ...s, [p]: (s[p] ?? 0) + 1 }), {}),
  })),
})

export const viagem: EventData = {
  id: 'viagem',
  name: 'Festival',
  date: '2026-09-10',
  people: people.map((id, color) => ({ id, name: id, color })),
  mode: 'direct',
  done: [],
  updatedAt: 0,
  bills: [
    bill('Uber', 'A', 10, [['Jantar ida', 30.97, 'ABC']]),
    bill('Uber', 'A', 10, [['Jantar volta', 31.48, 'ABC']]),
    bill('Uber', 'A', 10, [['Praia ida', 31.98, 'ABCDE']]),
    bill('Uber', 'D', 10, [['Praia ida', 32.98, 'ABCDE']]),
    bill('Uber', 'A', 10, [['Shopping ida', 14.97, 'ABCDE']]),
    bill('Uber', 'D', 10, [['Shopping ida', 15.97, 'ABCDE']]),
    bill('Uber', 'A', 10, [['Shopping volta', 26.45, 'ABCDE']]),
    bill('Uber', 'E', 10, [['Shopping volta', 24.99, 'ABCDE']]),
    bill('Boteco', 'E', 12, [
      ['Burrata', 59.5, 'E'],
      ['Filé', 151.5, 'AB'],
      ['Parmegiana', 153, 'CD'],
      ['Guaraná', 10.5, 'A'],
      ['Suco natural', 16, 'D'],
    ]),
    bill('Restaurante', 'A', 11, [
      ['Drink', 29, 'A'],
      ['Chá de limão', 15, 'E'],
      ['Suco de morango', 21, 'D'],
      ['Bolinho', 44, 'ABC'],
      ['Arroz', 24, 'DE'],
      ['Moqueca', 80, 'DE'],
      ['Prato 1', 69, 'C'],
      ['Prato 2', 69, 'A'],
      ['Prato 3', 69, 'B'],
      ['Soda', 15, 'B'],
      ['Sobremesa', 27, 'A'],
    ]),
    bill('Bar', 'A', 12, [
      ['Canudos', 39, 'AD'],
      ['Água', 7, 'A'],
      ['Pizza', 59, 'AC'],
      ['Limonada', 16, 'B'],
      ['Filet mignon', 188, 'BD'],
      ['Couvert', 32, 'ABCD', false],
    ]),
    bill('Boteco', 'A', 12, [
      ['Parmegiana', 153, 'ABC'],
      ['Guaraná', 10.5, 'A'],
    ]),
    bill('Pizzaria', 'A', 0, [['Pizza', 194.69, 'ABCDE']]),
    bill('Estacionamento', 'A', 0, [['', 10, 'ABCDE']]),
    bill('Gasolina', 'A', 0, [['', 250.37, 'ABCDE']]),
    bill('Gasolina', 'A', 0, [['', 171.53, 'ABCDE']]),
    bill('Gasolina', 'A', 0, [['', 140.39, 'ABCDE']]),
    bill('Gasolina', 'A', 0, [['', 153.6, 'ABCDE']]),
    bill('Pedágio', 'A', 0, [['', 198.27, 'ABCDE']]),
    bill('Estacionamento', 'A', 0, [['', 31, 'ABCDE']]),
    bill('Estacionamento', 'A', 0, [['', 16, 'ABCDE']]),
  ],
}
