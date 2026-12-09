
const BASE64_CHARS =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-'

function readBits(values: number[], start: number, length: number) {
  let result = 0

  for (let i = 0; i < length; i++) {
    const position = start + i
    const charIndex = Math.floor(position / 6)
    const bitIndex = position % 6

    const bit = (values[charIndex] >> bitIndex) & 1
    result |= bit << i
  }

  return result
}

export function decodeCraftHash(hash: string) {
  const cleanHash = hash.replace(/^#/, '').replace(/^CR-/, '')

  if (!cleanHash) {
    throw new Error('Hashが空です')
  }

  const values = [...cleanHash].map((char) => {
    const value = BASE64_CHARS.indexOf(char)

    if (value === -1) {
      throw new Error('Hashに使用できない文字があります')
    }

    return value
  })

  const legacy = readBits(values, 0, 1)

  if (legacy !== 0) {
    throw new Error('旧形式のHashにはまだ対応していません')
  }

  const version = readBits(values, 1, 7)

  if (version !== 2) {
    throw new Error(`未対応のエンコードバージョンです: ${version}`)
  }

  let position = 8

  const ingredientIds = []

  for (let i = 0; i < 6; i++) {
    ingredientIds.push(readBits(values, position, 12))
    position += 12
  }

  const recipeId = readBits(values, position, 12)
  position += 12

  const materialTiers = []

  for (let i = 0; i < 2; i++) {
    materialTiers.push(readBits(values, position, 3) + 1)
    position += 3
  }

  return {
    version,
    ingredientIds,
    recipeId,
    materialTiers,
  }
}
