import { useRef, useState } from 'react'

import {
  ShoppingCart,
  Search,
  RefreshCw,
  Plus,
  Eye,
  X,
  Package,
  CheckCircle2,
  AlertCircle,
  Clock3,
} from 'lucide-react'

import {
  createOrder,
  reconcileOrder,
  getErrorMessage,
} from '../services/api'

import './OrdersPanel.css'

const STATUSES = [
  'ALL',
  'PENDING',
  'RESERVED',
  'CONFIRMED',
  'FAILED',
  'CANCELLED',
  'RECONCILIATION_REQUIRED',
]

function StatusBadge({ status }) {
  return (
    <span className={`orders-badge ${status.toLowerCase()}`}>
      {status.replaceAll('_', ' ')}
    </span>
  )
}

function formatDate(value) {
  return value
    ? new Date(value).toLocaleString()
    : '—'
}

export default function OrdersPanel({ dashboard }) {
  const {
    orders,
    loading,
    error,
    refresh,
  } = dashboard

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('ALL')

  const [sku, setSku] = useState('')
  const [quantity, setQuantity] = useState('1')

  const [submitting, setSubmitting] = useState(false)
  const [reconciling, setReconciling] = useState(false)

  const [feedback, setFeedback] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [latestOrder, setLatestOrder] = useState(null)
  const [retryLocked, setRetryLocked] = useState(false)
  const [retryKey, setRetryKey] = useState('')

  const attempt = useRef(null)
  const busy = useRef(false)

  const mergedOrders = [...orders]

  if (latestOrder) {
    const index = mergedOrders.findIndex(
      (order) => order.id === latestOrder.id
    )

    if (index === -1) {
      mergedOrders.unshift(latestOrder)
    } else if (
      new Date(latestOrder.updated_at) >
      new Date(mergedOrders[index].updated_at)
    ) {
      mergedOrders[index] = latestOrder
    }
  }

  const selectedOrder = mergedOrders.find(
    (order) => order.id === selectedId
  )

  const filteredOrders = mergedOrders
    .filter((order) => {
      const query = search.trim().toLowerCase()

      const matchesSearch = [
        order.id,
        order.sku,
        order.idempotency_key,
        order.reservation_id,
      ].some((value) =>
        String(value || '').toLowerCase().includes(query)
      )

      const matchesStatus =
        filter === 'ALL' || order.status === filter

      return matchesSearch && matchesStatus
    })
    .sort(
      (a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
    )

  const confirmed = mergedOrders.filter(
    (order) => order.status === 'CONFIRMED'
  ).length

  const failed = mergedOrders.filter(
    (order) => order.status === 'FAILED'
  ).length

  const recovery = mergedOrders.filter(
    (order) => order.status === 'RECONCILIATION_REQUIRED'
  ).length

  async function handleCreateOrder(event) {
    event.preventDefault()

    if (busy.current) return

    const normalizedSku = sku.trim()
    const normalizedQuantity = Number(quantity)

    if (
      !normalizedSku ||
      !Number.isInteger(normalizedQuantity) ||
      normalizedQuantity <= 0 ||
      normalizedQuantity > 2147483647
    ) {
      setFeedback({
        type: 'error',
        message: 'Enter a valid SKU and positive quantity.',
      })
      return
    }

    if (!attempt.current) {
      attempt.current = {
        sku: normalizedSku,
        quantity: normalizedQuantity,
        idempotency_key: crypto.randomUUID(),
      }
    }

    busy.current = true
    setSubmitting(true)
    setFeedback(null)

    try {
      const order = await createOrder(attempt.current)

      setLatestOrder(order)
      setSelectedId(order.id)

      setFeedback({
        type:
          order.status === 'CONFIRMED'
            ? 'success'
            : 'warning',
        message: `Order recorded: ${order.status.replaceAll('_', ' ')}.`,
      })

      setSku('')
      setQuantity('1')
      setRetryLocked(false)

      attempt.current = null

      await refresh()
    } catch (error) {
      setRetryKey(attempt.current?.idempotency_key || '')
      setRetryLocked(true)

      setFeedback({
        type: 'error',
        message:
          `${getErrorMessage(error)}. ` +
          'Retrying this submission will reuse the same idempotency key.',
      })
    } finally {
      busy.current = false
      setSubmitting(false)
    }
  }

  async function handleReconcile(orderId) {
    if (busy.current) return

    busy.current = true
    setReconciling(true)
    setFeedback(null)

    try {
      const order = await reconcileOrder(orderId)

      setLatestOrder(order)
      setSelectedId(order.id)

      setFeedback({
        type:
          order.status === 'CONFIRMED'
            ? 'success'
            : 'warning',
        message: `Reconciliation result: ${order.status.replaceAll('_', ' ')}.`,
      })

      await refresh()
    } catch (error) {
      setFeedback({
        type: 'error',
        message: getErrorMessage(error),
      })
    } finally {
      busy.current = false
      setReconciling(false)
    }
  }

  function discardAttempt() {
    const confirmedDiscard = window.confirm(
      'The previous request may already have created an order. ' +
      'Check your order history before starting a new submission. Continue?'
    )

    if (!confirmedDiscard) return

    attempt.current = null
    setRetryLocked(false)
    setFeedback(null)
  }

  return (
    <div className="orders-page">

      <div className="orders-heading">
        <div>
          <h2>Order Management</h2>
          <p>
            Create, monitor and reconcile distributed orders.
          </p>
        </div>

        <button
          className="orders-button secondary"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? 'orders-spin' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="orders-metrics">
        {[
          {
            label: 'Loaded Orders',
            value: mergedOrders.length,
            icon: ShoppingCart,
            color: 'copper',
          },
          {
            label: 'Confirmed',
            value: confirmed,
            icon: CheckCircle2,
            color: 'green',
          },
          {
            label: 'Failed',
            value: failed,
            icon: AlertCircle,
            color: 'red',
          },
          {
            label: 'Awaiting Recovery',
            value: recovery,
            icon: Clock3,
            color: 'purple',
          },
        ].map((metric) => {
          const Icon = metric.icon

          return (
            <div
              className="orders-metric"
              key={metric.label}
            >
              <div className={`orders-metric-icon ${metric.color}`}>
                <Icon size={22} />
              </div>

              <div>
                <span>{metric.label}</span>
                <h3>{metric.value}</h3>
              </div>
            </div>
          )
        })}
      </div>

      <section className="orders-card" data-ordynex-mutation="true">

        <div className="orders-card-heading">
          <Package size={21} />
          <h3>Create New Order</h3>
        </div>

        <form
          className="orders-form"
          onSubmit={handleCreateOrder}
        >
          <label>
            Product SKU
            <input
              type="text"
              value={sku}
              placeholder="ORD-1001"
              maxLength={100}
              disabled={submitting || retryLocked}
              onChange={(event) => setSku(event.target.value)}
              required
            />
          </label>

          <label>
            Quantity
            <input
              type="number"
              value={quantity}
              min="1"
              max="2147483647"
              step="1"
              disabled={submitting || retryLocked}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </label>

          <button
            className="orders-button primary"
            type="submit"
            disabled={submitting || reconciling}
          >
            {submitting
              ? <RefreshCw size={18} className="orders-spin" />
              : <Plus size={18} />
            }

            {submitting
              ? 'Processing...'
              : retryLocked
                ? 'Retry Order'
                : 'Create Order'}
          </button>
        </form>

        <p className="orders-note">
          Each new submission uses a unique idempotency key
          to protect against duplicate orders.
        </p>

        {retryLocked && (
          <div className="orders-retry">
            <p>Request key: {retryKey}</p>

            <button
              className="orders-button secondary"
              onClick={discardAttempt}
              disabled={submitting}
            >
              Start a different order
            </button>
          </div>
        )}

        {feedback && (
          <div
            className={`orders-feedback ${feedback.type}`}
            role="status"
          >
            {feedback.message}
          </div>
        )}

      </section>

      <section className="orders-card">

        <div className="orders-card-heading">
          <ShoppingCart size={21} />
          <h3>Order Transactions</h3>
        </div>

        <div className="orders-toolbar">

          <div className="orders-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search order ID, SKU or reservation..."
              aria-label="Search orders"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label="Filter orders by status"
          >
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status === 'ALL'
                  ? 'All Statuses'
                  : status.replaceAll('_', ' ')}
              </option>
            ))}
          </select>

        </div>

        {error && (
          <div className="orders-feedback error">
            Unable to refresh orders: {error}.
            Previously loaded records may be outdated.
          </div>
        )}

        <div className="orders-table-wrapper">
          <table className="orders-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>SKU</th>
                <th>Quantity</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Details</th>
              </tr>
            </thead>

            <tbody>
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td
                    className="orders-id"
                    title={order.id}
                  >
                    {order.id.slice(0, 8)}...
                  </td>

                  <td>{order.sku}</td>
                  <td>{order.quantity}</td>

                  <td>
                    <StatusBadge status={order.status} />
                  </td>

                  <td>{formatDate(order.created_at)}</td>

                  <td>
                    <button
                      className="orders-view-button"
                      onClick={() => setSelectedId(order.id)}
                      aria-label={`View order ${order.id}`}
                      title="View order details"
                    >
                      <Eye size={18} />
                    </button>
                  </td>
                </tr>
              ))}

              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="orders-empty">
                    {loading
                      ? 'Loading orders...'
                      : 'No matching orders found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="orders-table-footer">
          Showing {filteredOrders.length} of {mergedOrders.length} loaded orders
        </div>

      </section>

      {selectedOrder && (
        <section className="orders-card orders-details">

          <div className="orders-details-header">
            <div className="orders-card-heading">
              <Eye size={21} />
              <h3>Transaction Details</h3>
            </div>

            <button
              className="orders-view-button"
              onClick={() => setSelectedId(null)}
              aria-label="Close transaction details"
            >
              <X size={21} />
            </button>
          </div>

          <div className="orders-detail-grid">

            <div>
              <span>Order ID</span>
              <p>{selectedOrder.id}</p>
            </div>

            <div>
              <span>Status</span>
              <p>
                <StatusBadge status={selectedOrder.status} />
              </p>
            </div>

            <div>
              <span>Product SKU</span>
              <p>{selectedOrder.sku}</p>
            </div>

            <div>
              <span>Quantity</span>
              <p>{selectedOrder.quantity}</p>
            </div>

            <div>
              <span>Reservation ID</span>
              <p>{selectedOrder.reservation_id || 'Not assigned'}</p>
            </div>

            <div>
              <span>Idempotency Key</span>
              <p>{selectedOrder.idempotency_key}</p>
            </div>

            <div>
              <span>Created At</span>
              <p>{formatDate(selectedOrder.created_at)}</p>
            </div>

            <div>
              <span>Last Updated</span>
              <p>{formatDate(selectedOrder.updated_at)}</p>
            </div>

          </div>

          {selectedOrder.failure_reason && (
            <div className="orders-feedback warning">
              Failure reason: {selectedOrder.failure_reason}
            </div>
          )}

          {selectedOrder.status === 'RECONCILIATION_REQUIRED' && (
            <button
              className="orders-button primary"
              data-ordynex-mutation="true" onClick={() => handleReconcile(selectedOrder.id)}
              disabled={reconciling || submitting}
            >
              <RefreshCw
                size={17}
                className={reconciling ? 'orders-spin' : ''}
              />

              {reconciling
                ? 'Reconciling...'
                : 'Reconcile Order'}
            </button>
          )}

        </section>
      )}

    </div>
  )
}