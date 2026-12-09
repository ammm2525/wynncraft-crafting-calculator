import { useState, useEffect } from 'react'
import './App.css'
import { decodeCraftHash } from './craftDecoder'
import { loadCraftData } from './craftData'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'

function App() {
  function formatRetrievedTime(date: Date | null) {
    if (!date) return 'NOT AVAILABLE'

    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  }

  const [decodedData, setDecodedData] = useState<ReturnType<typeof decodeCraftHash> | null>(null)
  const [craftData, setCraftData] = useState<Awaited<ReturnType<typeof loadCraftData>> | null>(null)
  const [dataError, setDataError] = useState('')
  const [recipeUrl, setRecipeUrl] = useState('')
  const [message, setMessage] = useState('RECIPE ANALYSIS SYSTEM — COMING SOON')
  const [ingredientPrices, setIngredientPrices] = useState<any[]>([])
  const [materialPrices, setMaterialPrices] = useState<any[]>([])
  const [ingredientPriceUpdatedAt, setIngredientPriceUpdatedAt] = useState<Date | null>(null)
  const [materialPriceUpdatedAt, setMaterialPriceUpdatedAt] = useState<Date | null>(null)
  const [ingredientPriceStatus, setIngredientPriceStatus] = useState('WAITING')
  const [materialPriceStatus, setMaterialPriceStatus] = useState('WAITING')
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    loadCraftData()
      .then((data) => {
        setCraftData(data)
        setDataError('')

        console.log('Craft data loaded:', data)
        console.log('Ingredient ID 906:', data.ingredients.find((item: any) => item.id === 906))
        console.log('Ingredient ID 859:', data.ingredients.find((item: any) => item.id === 859))
        console.log('Ingredient ID 937:', data.ingredients.find((item: any) => item.id === 937))
        console.log('Ingredient ID 610:', data.ingredients.find((item: any) => item.id === 610))

        console.log(
          'Recipe ID 677:',
          JSON.stringify(
            data.recipes.recipes.find((item: any) => item.id === 677),
            null,
            2
          )
        )
      })
      .catch((error) => {
        setDataError(
          error instanceof Error ? error.message : 'DATA LOAD ERROR'
        )
      })
  }, [])

  const ingredientNames =
    decodedData && craftData
      ? decodedData.ingredientIds.map((id) => {
          return (
            craftData.ingredients.find((item: any) => item.id === id)
              ?.displayName ?? `Unknown (${id})`
          )
        })
      : []

  const recipe =
    decodedData && craftData
      ? craftData.recipes.recipes.find(
          (item: any) => item.id === decodedData.recipeId
        )
      : null

  // Ingredientの合計金額
  const ingredientHasMissingPrice = ingredientNames.some((name) => {
    const price = ingredientPrices.find(
      (item) => item.name === name
    )

    return price?.medianPrice == null
  })

  const ingredientTotalCost = ingredientNames.reduce((total, name) => {
    const price = ingredientPrices.find(
      (item) => item.name === name
    )

    return total + (price?.medianPrice ?? 0)
  }, 0)

  // 同じIngredientをまとめる
  const groupedIngredients = Object.values(
    ingredientNames.reduce((groups: any, name) => {
      if (!groups[name]) {
        groups[name] = {
          name,
          amount: 0,
          unitPrice:
            ingredientPrices.find((item) => item.name === name)
              ?.medianPrice ?? null,
        }
      }

      groups[name].amount += 1

      return groups
    }, {})
  )

  // Materialの合計金額
  const materialHasMissingPrice =
    materialPriceStatus === 'ERROR' ||
    materialPrices.some((material) => {
      return material.medianPrice == null
    })

  const materialTotalCost = materialPrices.reduce((total, material) => {
    return total + (material.medianPrice ?? 0) * material.amount
  }, 0)

  // 全体の合計金額
  const hasMissingPrice =
    ingredientHasMissingPrice || materialHasMissingPrice

  // 価格を取得できた項目が1つでもあるか
  const hasAnyAvailablePrice =
    ingredientNames.some((name) => {
      const price = ingredientPrices.find(
        (item) => item.name === name
      )
      return price?.medianPrice != null
    }) ||
    materialPrices.some((material) => {
      return material.medianPrice != null
    })

  // 取得できた価格だけで合計する
  const totalCraftingCost = hasAnyAvailablePrice
    ? ingredientTotalCost + materialTotalCost
    : null

  const totalCraftingCostLE =
    totalCraftingCost !== null
      ? totalCraftingCost / 4096
      : null

  async function fetchIngredientPrices(names: string[]) {
    const uniqueNames = [...new Set(names)]

    if (uniqueNames.length === 0) {
      setIngredientPrices([])
      setIngredientPriceStatus('SUCCESS')
      setIngredientPriceUpdatedAt(new Date())
      return
    }

    try {
      const params = new URLSearchParams({
        names: uniqueNames.join(','),
      })

      const response = await fetch(
        `${API_BASE_URL}/api/wynnventory/ingredient-prices?${params}`
      )

      if (!response.ok) {
        throw new Error('Ingredient価格の取得に失敗しました')
      }

      const data = await response.json()

      setIngredientPrices(data.ingredients)
      setIngredientPriceUpdatedAt(new Date())

      const hasMissing = names.some((name) => {
        const price = data.ingredients.find(
          (item: any) => item.name === name
        )

        return price?.medianPrice == null
      })

      setIngredientPriceStatus(hasMissing ? 'PARTIAL' : 'SUCCESS')
    } catch (error) {
      setIngredientPrices([])
      setIngredientPriceStatus('ERROR')
      console.error(error)
    }
  }

  async function fetchMaterialPrices(materials: any[], tiers: number[]) {
    if (materials.length === 0) {
      setMaterialPrices([])
      setMaterialPriceStatus('SUCCESS')
      setMaterialPriceUpdatedAt(new Date())
      return
    }

    try {
      const results = await Promise.all(
        materials.map(async (material, index) => {
          const itemName = material.item.replace(/^Refined /, '')
          const tier = tiers[index]

          const response = await fetch(
            `${API_BASE_URL}/api/wynnventory/price/${encodeURIComponent(itemName)}?tier=${tier}`
          )

          if (!response.ok) {
            throw new Error(`${itemName} の価格取得に失敗しました`)
          }

          const data = await response.json()

          return {
            name: material.item,
            amount: material.amount,
            tier,
            medianPrice: data.data?.p50_price ?? null,
          }
        })
      )

      setMaterialPrices(results)
      setMaterialPriceUpdatedAt(new Date())

      const hasMissing = results.some(
        (material) => material.medianPrice == null
      )

      setMaterialPriceStatus(hasMissing ? 'PARTIAL' : 'SUCCESS')
    } catch (error) {
      setMaterialPrices([])
      setMaterialPriceStatus('ERROR')
      console.error(error)
    }
  }

  const checkRecipeUrl = async () => {
    setIsLoading(true)

    try {

      setIngredientPrices([])
      setMaterialPrices([])

      setIngredientPriceUpdatedAt(null)
      setMaterialPriceUpdatedAt(null)

      setIngredientPriceStatus('WAITING')
      setMaterialPriceStatus('WAITING')

      const url = new URL(recipeUrl.trim())

      const isWynnCrafter =
        url.hostname === 'wynnbuilder.github.io' &&
        (url.pathname === '/crafter/' || url.pathname === '/crafter')

      if (!isWynnCrafter) {
        setDecodedData(null)
        setMessage('ERROR: NOT A WYNNCRAFTER URL')
        return
      }

      if (!url.hash || url.hash.length <= 1) {
        setDecodedData(null)
        setMessage('ERROR: RECIPE DATA NOT FOUND')
        return
      }

      const result = decodeCraftHash(url.hash)

      setDecodedData(result)

      const names = result.ingredientIds.map((id) => {
        return (
          craftData?.ingredients.find((item: any) => item.id === id)
            ?.displayName ?? `Unknown (${id})`
        )
      })

      await fetchIngredientPrices(names)

      const selectedRecipe = craftData?.recipes.recipes.find(
        (item: any) => item.id === result.recipeId
      )

      if (selectedRecipe?.materials) {
        await fetchMaterialPrices(
          selectedRecipe.materials,
          result.materialTiers
        )
      }

      setMessage('SUCCESS: RECIPE DATA DECODED!')

      } catch (error) {
        setDecodedData(null)

        const errorMessage =
          error instanceof Error ? error.message : 'UNKNOWN ERROR'

        setMessage(`ERROR: ${errorMessage}`)
      } finally {
        setIsLoading(false)
      }
    }

  return (
    <main className="app">
      <header className="header">
        <div className="brand">
          <span className="brand-icon">✦</span>
          <span>WYNNCRAFT</span>
        </div>
        <span className="header-label">CRAFTING TOOLS</span>
      </header>

      <section className="hero">
        <p className="eyebrow">CRAFTING / MATERIALS / ECONOMY</p>
        <h1>
          Crafting Cost
          <span> Calculator</span>
        </h1>
        <p className="description">
          Calculate the cost of your Wynncraft recipes.
          <br />
          Just paste a recipe link to get started.
        </p>
      </section>

      <section className="calculator">
        <label htmlFor="recipe-url">RECIPE URL</label>

        <div className="url-input">
          <span>↗</span>
          <input
            id="recipe-url"
            type="url"
            placeholder="Paste your WynnCrafter recipe URL here..."
            value={recipeUrl}
            onChange={(event) => {
              setRecipeUrl(event.target.value)
              setMessage('READY TO CHECK YOUR RECIPE')
            }}
          />
        </div>

        <button
          type="button"
          disabled={!recipeUrl.trim() || isLoading}
          onClick={checkRecipeUrl}
        >
          {isLoading ? 'FETCHING PRICES...' : 'ANALYZE RECIPE'}
        </button>

        <p
          className="coming-soon"
          style={{
            color: isLoading ? '#55D9E8' : undefined,
            fontWeight: isLoading ? 700 : undefined,
          }}
        >
          {isLoading
            ? 'FETCHING RECIPE AND PRICE DATA...'
            : message}
        </p>
      </section>

      {dataError && (
        <p style={{ color: '#F06464', textAlign: 'center' }}>
          {dataError}
        </p>
      )}

      {decodedData && (
        <div className="result">
          <section className="total-card">

          <h2>💰 TOTAL CRAFTING COST</h2>

          {hasMissingPrice && (
            <div style={{ marginBottom: '12px' }}>
              <p style={{
                color: '#F5C542',
                fontWeight: 700,
                fontSize: '13px',
                letterSpacing: '1px',
                margin: '0 0 6px',
              }}>
                ⚠ ESTIMATED
              </p>

              <p style={{
                color: '#a49f91',
                fontSize: '12px',
                margin: 0,
              }}>
                Some prices are unavailable. Actual cost may be higher.
              </p>
            </div>
          )}

          {totalCraftingCost !== null && totalCraftingCostLE !== null ? (
            <>
              <h1>
                {totalCraftingCost.toLocaleString()} e
              </h1>

              <h2 style={{ color: '#36B879' }}>
                ({totalCraftingCostLE.toFixed(1)}le)
              </h2>
            </>
          ) : (
            <p style={{ color: '#F5C542' }}>
              TOTAL COST UNAVAILABLE
            </p>
          )}

          </section>

          <section className="recipe-card">
            <h2>RECIPE INFORMATION</h2>

            <h3>{recipe?.name ?? 'Unknown Recipe'}</h3>

            <div className="recipe-details">
              <div>
                <span>TYPE</span>
                <strong>{recipe?.type ?? 'Unknown'}</strong>
              </div>

              <div>
                <span>SKILL</span>
                <strong>{recipe?.skill ?? 'Unknown'}</strong>
              </div>

              <div>
                <span>LEVEL</span>
                <strong>{recipe?.lvl?.minimum} - {recipe?.lvl?.maximum}</strong>
              </div>

              <div>
                <span>MATERIAL TIERS</span>

                <div className="material-tier-list">
                  {recipe?.materials?.map((material: any, index: number) => {
                    const tier = decodedData.materialTiers[index]

                    const tierColors: Record<number, string> = {
                      1: '#F5C542',
                      2: '#E88AC7',
                      3: '#55D9E8',
                    }

                    const stars = '★'.repeat(tier) + '☆'.repeat(3 - tier)
                    const materialType = material.item.split(' ').pop().toLowerCase()

                    return (
                      <div className="material-tier-row" key={material.item}>
                        <span className="material-tier-label">
                          {materialType}
                        </span>

                        <strong style={{ color: tierColors[tier] }}>
                          {stars}
                        </strong>
                      </div>
                    )
                  })}
                </div>
              </div>

            </div>
          </section>

          <h2 className="section-title">PRICE INFORMATION</h2>

          <div className="price-status-grid">
            <div className="price-status-card">

              <h3>INGREDIENTS</h3>
              <p>
                Status:{' '}
                <span
                  style={{
                    color:
                      ingredientPriceStatus === 'SUCCESS'
                        ? '#36B879'
                        : ingredientPriceStatus === 'PARTIAL'
                          ? '#F5C542'
                          : ingredientPriceStatus === 'ERROR'
                            ? '#F06464'
                            : '#A0A0A0',
                    fontWeight: 'bold',
                  }}
                >
                  {ingredientPriceStatus}
                </span>
              </p>

              <p>
                Last Retrieved:{' '}
                {formatRetrievedTime(ingredientPriceUpdatedAt)}
              </p>
            </div>

            <div className="price-status-card">
              <h3>MATERIAL PRICES</h3>

              <p>
                Status:{' '}
                <span
                  style={{
                    color:
                      materialPriceStatus === 'SUCCESS'
                        ? '#36B879'
                        : materialPriceStatus === 'PARTIAL'
                          ? '#F5C542'
                          : materialPriceStatus === 'ERROR'
                            ? '#F06464'
                            : '#A0A0A0',
                    fontWeight: 'bold',
                  }}
                >
                  {materialPriceStatus}
                </span>
              </p>

              <p>
                Last Retrieved:{' '}
                {formatRetrievedTime(materialPriceUpdatedAt)}
              </p>
            </div>
          </div>

          <h3 className="section-title ingredient-title">INGREDIENTS</h3>
          {groupedIngredients.map((ingredient: any) => {
            const subtotal =
              ingredient.unitPrice != null
                ? ingredient.unitPrice * ingredient.amount
                : null

            return (
              <div className="price-item ingredient-item" key={ingredient.name}>
                <div className="price-item-info">
                  <strong>{ingredient.name}</strong>
                </div>

                <div className="price-item-cost">
                  {ingredient.unitPrice != null ? (
                  <>
                    <strong>{subtotal!.toLocaleString()} e</strong>
                    <span>
                      {ingredient.unitPrice.toLocaleString()} e × {ingredient.amount} = {subtotal!.toLocaleString()} e
                    </span>
                  </>
                  ) : (
                    <strong className="price-unavailable">
                      ⚠ PRICE UNAVAILABLE
                    </strong>
                  )}
                </div>
              </div>
            )
          })}

          <div className="subtotal-card ingredient-subtotal">
            <span>INGREDIENT COST</span>
            {ingredientHasMissingPrice ? (
              <strong className="price-unavailable">
                ⚠ PRICE UNAVAILABLE
              </strong>
            ) : (

              <strong>
                {ingredientTotalCost.toLocaleString()} e
                <span
                  style={{
                    color: '#36B879',
                    display: 'block',
                    marginTop: '5px',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  ({(ingredientTotalCost / 4096).toFixed(1)}le)
                </span>
              </strong>

            )}
          </div>

          <h3 className="section-title material-title">MATERIALS</h3>

          {materialPrices.map((material, index) => {
            const subtotal =
              material.medianPrice != null
                ? material.medianPrice * material.amount
                : null

            const tierColors: Record<number, string> = {
              1: '#F5C542',
              2: '#E88AC7',
              3: '#55D9E8',
            }

            const stars = '★'.repeat(material.tier) + '☆'.repeat(3 - material.tier)
            const tierColor = tierColors[material.tier] ?? '#FFFFFF'
            
            return (
              <div className="price-item material-item" key={index}>
                <div className="price-item-info">
                  <strong>
                    {material.name.replace(/^Refined /, '')}{' '}
                    <span style={{ color: tierColor }}>{stars}</span>
                  </strong>
                </div>

                <div className="price-item-cost">
                  {material.medianPrice != null ? (
                  <>
                    <strong>{subtotal!.toLocaleString()} e</strong>
                    <span>
                      {material.medianPrice.toLocaleString()} e × {material.amount} = {subtotal!.toLocaleString()} e
                    </span>
                  </>
                  ) : (
                    <strong className="price-unavailable">
                      ⚠ PRICE UNAVAILABLE
                    </strong>
                  )}
                </div>
              </div>
            )
          })}

          <div className="subtotal-card material-subtotal">
            <span>MATERIAL COST</span>
            {materialHasMissingPrice ? (
              <strong className="price-unavailable">
                ⚠ PRICE UNAVAILABLE
              </strong>
            ) : (

              <strong>
                {materialTotalCost.toLocaleString()} e
                <span
                  style={{
                    color: '#36B879',
                    display: 'block',
                    marginTop: '5px',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  ({(materialTotalCost / 4096).toFixed(1)}le)
                </span>
              </strong>

            )}
          </div>

        </div>
      )}

      <footer className="footer">
        <span>© 2026 WYNNCRAFT CRAFTING COST CALCULATOR</span>
        <span>UNOFFICIAL COMMUNITY TOOL · NOT AFFILIATED WITH WYNNCRAFT</span>
      </footer>

    </main>
  )
}

export default App
