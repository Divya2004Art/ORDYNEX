
import axios from 'axios'

// Order microservice
const orderClient = axios.create({
  baseURL: '/order-api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Inventory microservice
const inventoryClient = axios.create({
  baseURL: '/inventory-api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Normalize API error messages
export function getErrorMessage(error) {
  const data = error.response?.data

  if (typeof data?.detail === 'string') {
    return data.detail
  }

  if (Array.isArray(data?.detail)) {
    return data.detail
      .map((item) => item.msg)
      .join(', ')
  }

  return (
    data?.message ||
    error.message ||
    'An unexpected error occurred'
  )
}

// Retrieve orders
export async function getOrders() {
  const response = await orderClient.get('/api/orders')

  const data = response.data

  if (Array.isArray(data)) {
    return data
  }

  if (Array.isArray(data?.value)) {
    return data.value
  }

  throw new Error('Unexpected order response format')
}

// Retrieve a specific order
export async function getOrder(orderId) {
  const response = await orderClient.get(
    `/api/orders/${encodeURIComponent(orderId)}`
  )

  return response.data
}

// Create a new order
export async function createOrder(payload) {
  const response = await orderClient.post(
    '/api/orders',
    payload
  )

  return response.data
}

// Request manual reconciliation
export async function reconcileOrder(orderId) {
  const response = await orderClient.post(
    `/api/orders/${encodeURIComponent(orderId)}/reconcile`
  )

  return response.data
}

// Inventory health check
export async function getInventoryHealth() {
  const response = await inventoryClient.get(
    '/actuator/health'
  )

  return response.data
}

// Order API availability check
export async function getOrderHealth() {
  const response = await orderClient.get(
    '/openapi.json'
  )

  return {
    reachable: Boolean(response.data?.openapi),
  }
}
// Retrieve all inventory products
export async function getInventory() {
  const response = await inventoryClient.get('/api/inventory')

  const data = response.data

  if (Array.isArray(data)) {
    return data
  }

  if (Array.isArray(data?.value)) {
    return data.value
  }

  throw new Error('Unexpected inventory response format')
}

// Register a new inventory product
export async function createInventory(payload) {
  const response = await inventoryClient.post(
    '/api/inventory',
    payload
  )

  return response.data
}