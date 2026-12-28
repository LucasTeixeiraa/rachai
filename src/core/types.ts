/** Todo valor em dinheiro é guardado em centavos inteiros, nunca em ponto flutuante. */
export type Cents = number

export type PixKeyType = 'cpf' | 'cnpj' | 'phone' | 'email' | 'random'

export interface PixInfo {
  type: PixKeyType
  key: string
  /** Nome do titular, como aparece no banco. Se vazio, usa o nome da pessoa. */
  holder?: string
}

export interface Person {
  id: string
  name: string
  color: number
  pix?: PixInfo
  /** Casal ou família: quem faz e recebe o Pix por esta pessoa. O consumo continua separado. */
  with?: string
}

/** Taxa ou gorjeta de uma conta: nenhuma, percentual, ou um valor fixo em centavos. */
export type Fee =
  | { kind: 'none' }
  | { kind: 'percent'; percent: number }
  | { kind: 'fixed'; cents: Cents }

export interface Item {
  id: string
  name: string
  cents: Cents
  /** Falso para itens fora da gorjeta, como o couvert. */
  hasFee: boolean
  /** Peso de cada pessoa: 1 é uma parte, 2 são duas partes. Ausente = não consumiu. */
  shares: Record<string, number>
}

export interface Payment {
  personId: string
  cents: Cents
}

export interface Bill {
  id: string
  title: string
  date: string
  fee: Fee
  items: Item[]
  /** Com um só pagador, ele paga o total e `cents` é ignorado. */
  payers: Payment[]
}

export interface Transfer {
  from: string
  to: string
  cents: Cents
}

export type SettleMode = 'direct' | 'hub'

export interface EventData {
  id: string
  name: string
  date: string
  people: Person[]
  bills: Bill[]
  mode: SettleMode
  /** Quem centraliza no modo "hub". Vazio = quem tem mais a receber. */
  hubId?: string
  /** Pix que já foram feitos. */
  done: Transfer[]
  /** O que o grupo já sabe: os Pix da última imagem enviada ou, sem envio, de quando alguém pagou. */
  told?: { by: 'sent' | 'paid'; transfers: Transfer[] }
  updatedAt: number
}
