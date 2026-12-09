
const DATA_BASE_URL =
  'https://cdn.jsdelivr.net/gh/wynnbuilder/wynnbuilder.github.io@master/data/baseline/compressed'

export async function loadCraftData() {
  const [ingredientsResponse, recipesResponse] = await Promise.all([
    fetch(`${DATA_BASE_URL}/ingreds_compress.json`),
    fetch(`${DATA_BASE_URL}/recipes_compress.json`),
  ])

  if (!ingredientsResponse.ok || !recipesResponse.ok) {
    throw new Error('公式Craftデータを取得できませんでした')
  }

  const [ingredients, recipes] = await Promise.all([
    ingredientsResponse.json(),
    recipesResponse.json(),
  ])

  return {
    ingredients,
    recipes,
  }
}
