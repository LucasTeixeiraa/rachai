// Gera os PNGs do app a partir de public/icon.svg. Rode com: npm run icons
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const svg = readFileSync('public/icon.svg', 'utf8')
const square = svg.replace('rx="116"', 'rx="0"')
const png = (source, size, out) =>
  sharp(Buffer.from(source), { density: 300 }).resize(size, size).png().toFile(`public/${out}`)

await Promise.all([
  png(svg, 192, 'icon-192.png'),
  png(svg, 512, 'icon-512.png'),
  png(square, 512, 'icon-maskable-512.png'),
  png(square, 180, 'apple-touch-icon.png'),
])
