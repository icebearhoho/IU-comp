/** ONE MORE design tokens shared with the web app (cutting room palette). */
export const colors = {
  paper: '#f3f5f2',
  sheet: '#ffffff',
  table: '#e9ece7',
  fabric: '#fbfcfa',
  grid: '#dde2dc',

  ink: '#1a2230',
  ink2: '#4b5666',
  ink3: '#7c8694',
  rule: '#d5dad3',
  ruleStrong: '#b9c0b7',

  indigo: '#25407a',
  indigoHover: '#1c3364',
  indigoTint: '#e4e9f3',
  selvedge: '#b8352b',
  selvedgeTint: '#f7e4e1',
  chalk: '#e3b23c',
  chalkTint: '#faf0d6',
  thread: '#2f7a59',
  threadTint: '#e0efe7',
} as const

export const PIECE_PALETTE = [
  '#25407a',
  '#2f7a59',
  '#8c5a2b',
  '#6a4c93',
  '#1f6f8b',
  '#b85d3b',
  '#4e6e58',
  '#9c3d54',
  '#3f5f8a',
  '#7c6a0a',
  '#4a5d7e',
  '#a64b2a',
] as const

export function colorForKey(key: string): string {
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  }
  return PIECE_PALETTE[hash % PIECE_PALETTE.length]
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}
