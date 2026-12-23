
import { useState, useEffect, useCallback, useRef } from 'react'

import {
  getOrders,
  getInventoryHealth,
  getOrderHealth,
  getErrorMessage,
} from '../services/api'

export function useDashboard() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

  const [health, setHealth] = useState({
    inventory: 'UNKNOWN',
    order: 'UNKNOWN',
    database: 'UNKNOWN',
  })

  const mounted = useRef(false)
  const requestInProgress = useRef(false)

  const refresh = useCallback(async () => {
    if (requestInProgress.current) return

    requestInProgress.current = true
    setLoading(true)

    try {
      const results = await Promise.allSettled([
        getOrders(),
        getInventoryHealth(),
        getOrderHealth(),
      ])

      if (!mounted.current) return

      const [orderResult, inventoryResult, healthResult] = results

      if (orderResult.status === 'fulfilled') {
        setOrders(orderResult.value)
        setLastUpdated(new Date())
        setError(null)
      } else {
        setError(getErrorMessage(orderResult.reason))
      }

      setHealth({
        inventory:
          inventoryResult.status === 'fulfilled'
            ? inventoryResult.value.status === 'UP'
              ? 'UP'
              : 'DOWN'
            : 'UNREACHABLE',

        order:
          healthResult.status === 'fulfilled' &&
          healthResult.value.reachable
            ? 'REACHABLE'
            : 'UNREACHABLE',

        database: 'NOT_CHECKED',
      })
    } finally {
      requestInProgress.current = false

      if (mounted.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    mounted.current = true

    refresh()

    const timer = setInterval(refresh, 15000)

    return () => {
      mounted.current = false
      clearInterval(timer)
    }
  }, [refresh])

  const stats = {
    total: orders.length,

    confirmed: orders.filter(
      (order) => order.status === 'CONFIRMED'
    ).length,

    pending: orders.filter(
      (order) => order.status === 'PENDING'
    ).length,

    failed: orders.filter(
      (order) => order.status === 'FAILED'
    ).length,
  }

  const distribution = Object.entries(
    orders.reduce((counts, order) => {
      const status = order.status || 'UNKNOWN'

      counts[status] = (counts[status] || 0) + 1

      return counts
    }, {})
  ).map(([name, value]) => ({
    name,
    value,
  }))

  const recentOrders = [...orders]
    .sort(
      (a, b) =>
        new Date(b.created_at) -
        new Date(a.created_at)
    )
    .slice(0, 10)

  return {
    orders,
    stats,
    distribution,
    recentOrders,
    health,
    loading,
    error,
    lastUpdated,
    refresh,
  }
}
