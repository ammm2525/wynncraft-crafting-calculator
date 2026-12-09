
import express from 'express'
import cors from 'cors'
import 'dotenv/config'

const app = express()

app.use(cors({
  origin: [
    'http://localhost:5173',
    process.env.FRONTEND_ORIGIN,
  ].filter(Boolean),
}))

const PORT = process.env.PORT || 3001

async function getIngredientPrice(itemName, apiKey) {
  const firstUrl = new URL(
    'https://wynnventory.com/api/v2/market/listings'
  )

  firstUrl.searchParams.set('item_type', 'ingredient')
  firstUrl.searchParams.set('item_name', itemName)
  firstUrl.searchParams.set('page', '1')
  firstUrl.searchParams.set('page_size', '100')

  const headers = {
    Authorization: `Api-Key ${apiKey}`,
    Accept: 'application/json',
  }

  const firstResponse = await fetch(firstUrl, { headers })
  const firstData = await firstResponse.json()

  if (!firstResponse.ok) {
    throw new Error(`WynnVentory API error: ${firstResponse.status}`)
  }

  const totalPages = firstData.pagination.total_pages
  let listings = [...firstData.data]

  for (let page = 2; page <= totalPages; page++) {
    const url = new URL(firstUrl)
    url.searchParams.set('page', String(page))

    const response = await fetch(url, { headers })
    const data = await response.json()

    if (!response.ok) {
      throw new Error(`WynnVentory API error: ${response.status}`)
    }

    listings.push(...data.data)
  }

  const now = Date.now()
  const oneDay = 24 * 60 * 60 * 1000

  const recentListings = listings.filter((item) => {
    const listingTime = new Date(item.timestamp).getTime()
    return now - listingTime >= 0 && now - listingTime <= oneDay
  })

  const totalAmount = recentListings.reduce(
    (sum, item) => sum + item.amount,
    0
  )

  const totalPrice = recentListings.reduce(
    (sum, item) => sum + item.amount * item.listing_price,
    0
  )

  const prices = recentListings
    .map((item) => item.listing_price)
    .sort((a, b) => a - b)

  const medianPrice = prices.length > 0
    ? prices.length % 2 === 0
      ? (prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2
      : prices[Math.floor(prices.length / 2)]
    : null

  return {
    name: itemName,
    listingCount: recentListings.length,
    totalAmount,
    totalPrice,
    averagePrice: totalAmount > 0 ? totalPrice / totalAmount : null,
    medianPrice,
    lowestPrice: prices.length > 0 ? prices[0] : null,
  }
}

app.get('/api/wynnventory/status', async (_req, res) => {
  const apiKey = process.env.WYNNVENTORY_API_KEY

  if (!apiKey) {
    return res.status(500).json({
      error: 'API key is not configured',
    })
  }

  try {
    const response = await fetch(
      'https://wynnventory.com/api/v2/status',
      {
        headers: {
          Authorization: `Api-Key ${apiKey}`,
          Accept: 'application/json',
        },
      }
    )

    const data = await response.json()
    res.status(response.status).json(data)
  } catch (error) {
    res.status(500).json({
      error: 'Failed to connect to WynnVentory',
    })
  }
})

app.get('/api/wynnventory/price/:name', async (req, res) => {
  const apiKey = process.env.WYNNVENTORY_API_KEY

  if (!apiKey) {
    return res.status(500).json({
      error: 'API key is not configured',
    })
  }

  try {
    const itemName = encodeURIComponent(req.params.name)
    const tier = req.query.tier

    const url = new URL(
      `https://wynnventory.com/api/v2/market/items/${itemName}/price`
    )

    if (tier) {
      url.searchParams.set('tier', String(tier))
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Api-Key ${apiKey}`,
        Accept: 'application/json',
      },
    })

    const data = await response.json()
    res.status(response.status).json(data)
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch item price',
    })
  }
})

app.get('/api/wynnventory/listings', async (req, res) => {
  const apiKey = process.env.WYNNVENTORY_API_KEY

  if (!apiKey) {
    return res.status(500).json({
      error: 'API key is not configured',
    })
  }

  try {
    const url = new URL(
      'https://wynnventory.com/api/v2/market/listings'
    )

    url.searchParams.set('item_type', 'ingredient')
    const itemName = req.query.name || 'Image of a Loved One'
    url.searchParams.set('item_name', itemName)
    url.searchParams.set('page', '1')
    url.searchParams.set('page_size', '100')

    const response = await fetch(url, {
      headers: {
        Authorization: `Api-Key ${apiKey}`,
        Accept: 'application/json',
      },
    })

    const data = await response.json()
    res.status(response.status).json(data)
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch ingredient listings',
    })
  }
})

app.get('/api/wynnventory/ingredient-price/:name', async (req, res) => {
  const apiKey = process.env.WYNNVENTORY_API_KEY

  if (!apiKey) {
    return res.status(500).json({
      error: 'API key is not configured',
    })
  }

  try {
    const result = await getIngredientPrice(req.params.name, apiKey)
    res.json(result)
  } catch (error) {
    res.status(500).json({
      error: 'Failed to calculate ingredient price',
    })
  }
})

app.get('/api/wynnventory/ingredient-prices', async (req, res) => {
  const apiKey = process.env.WYNNVENTORY_API_KEY

  if (!apiKey) {
    return res.status(500).json({
      error: 'API key is not configured',
    })
  }

  try {
    const names = String(req.query.names || '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)

    if (names.length === 0) {
      return res.status(400).json({
        error: 'Ingredient names are required',
      })
    }

    const results = await Promise.all(
      names.map((name) => getIngredientPrice(name, apiKey))
    )

    res.json({
      count: results.length,
      ingredients: results,
    })
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch ingredient prices',
    })
  }
})

app.listen(PORT, () => {
  console.log(`WynnVentory server running on http://localhost:${PORT}`)
})
