import type { Cents, PixInfo, PixKeyType } from './types'

export const PIX_TYPES: { type: PixKeyType; label: string; hint: string }[] = [
  { type: 'phone', label: 'Celular', hint: '(21) 99999-9999' },
  { type: 'cpf', label: 'CPF', hint: '000.000.000-00' },
  { type: 'email', label: 'E-mail', hint: 'nome@email.com' },
  { type: 'random', label: 'Aleatória', hint: '123e4567-e89b-12d3-a456-426614174000' },
  { type: 'cnpj', label: 'CNPJ', hint: '00.000.000/0000-00' },
]

/** Deixa a chave no formato exato que o Banco Central espera no código. */
export function normalizeKey({ type, key }: Pick<PixInfo, 'type' | 'key'>): string {
  const raw = key.trim()
  if (type === 'cpf') return raw.replace(/\D/g, '')
  if (type === 'cnpj') return raw.replace(/[^0-9a-z]/gi, '').toUpperCase()
  if (type === 'phone') {
    const digits = raw.replace(/\D/g, '')
    if (raw.startsWith('+')) return `+${digits}`
    return digits.length > 11 && digits.startsWith('55') ? `+${digits}` : `+55${digits}`
  }
  return raw.toLowerCase()
}

function checkDigits(value: string, size: number, maxWeight: number): boolean {
  const code = (i: number) => value.charCodeAt(i) - 48
  for (let len = size - 2; len < size; len++) {
    let sum = 0
    let weight = 2
    for (let i = len - 1; i >= 0; i--) {
      sum += code(i) * weight
      weight = weight === maxWeight ? 2 : weight + 1
    }
    const rest = sum % 11
    if (code(len) !== (rest < 2 ? 0 : 11 - rest)) return false
  }
  return true
}

export function isValidKey(pix: Pick<PixInfo, 'type' | 'key'>): boolean {
  const k = normalizeKey(pix)
  switch (pix.type) {
    case 'cpf':
      return /^\d{11}$/.test(k) && !/^(\d)\1+$/.test(k) && checkDigits(k, 11, 99)
    case 'cnpj':
      // Desde julho de 2026 o CNPJ pode ter letras nas 12 primeiras posições.
      return /^[0-9A-Z]{12}\d{2}$/.test(k) && !/^(\d)\1+$/.test(k) && checkDigits(k, 14, 9)
    case 'phone':
      return /^\+55[1-9]{2}9?\d{8}$/.test(k) || /^\+(?!55)\d{8,15}$/.test(k)
    case 'email':
      return k.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k)
    case 'random':
      return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(k)
  }
}

/** Forma legível da chave para mostrar na tela e nas imagens. */
export function displayKey(pix: Pick<PixInfo, 'type' | 'key'>): string {
  const k = normalizeKey(pix)
  if (pix.type === 'cpf') return k.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  if (pix.type === 'cnpj') return k.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5')
  if (pix.type === 'phone') return k.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
  return k
}

function crc16(text: string): string {
  let crc = 0xffff
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value

const plain = (text: string, max: number) =>
  text
    .normalize('NFD')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()
    .toUpperCase()

/** Código "Pix copia e cola" estático (BR Code), já com o valor. */
export function pixCode(pix: PixInfo, personName: string, cents: Cents): string {
  const payload =
    field('00', '01') +
    field('26', field('00', 'br.gov.bcb.pix') + field('01', normalizeKey(pix))) +
    field('52', '0000') +
    field('53', '986') +
    field('54', (cents / 100).toFixed(2)) +
    field('58', 'BR') +
    field('59', plain(pix.holder || personName, 25) || 'RECEBEDOR') +
    field('60', 'BRASIL') +
    field('62', field('05', '***')) +
    '6304'
  return payload + crc16(payload)
}
