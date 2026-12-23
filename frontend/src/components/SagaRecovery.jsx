import { useRef, useState } from 'react'

import {
  RefreshCw,
  AlertTriangle,
  Clock3,
  CheckCircle2,
  Activity,
  Eye,
} from 'lucide-react'

import {
  reconcileOrder,
  getErrorMessage,
} from '../services/api'

import './OrdersPanel.css'

const FILTERS = [
  ['RECONCILIATION_REQUIRED', 'Recovery Required'],
  ['PENDING', 'Pending'],
  ['RESERVED', 'Reserved'],
  ['FAILED', 'Failed'],
  ['ALL', 'All Orders'],
]

function formatDate(value) {
  return value
    ? new Date(value).toLocaleString()
    : '—'
}

function StatusBadge({ status }) {
  return (
    <span className={`orders-badge ${status.toLowerCase()}`}>
      {status.replaceAll('_', ' ')}
    </span>
  )
}

export default function SagaRecovery({ dashboard }) {
  const {
    orders,
    loading,
    error,
    refresh,
    lastUpdated,
  } = dashboard

  const [filter, setFilter] = useState(
    'RECONCILIATION_REQUIRED'
  )

  const [selectedId, setSelectedId] = useState(null)
  const [processingId, setProcessingId] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [latestOrder, setLatestOrder] = useState(null)

  const busy = useRef(false)

  const currentOrders = [...orders]

  if (latestOrder) {
    const index = currentOrders.findIndex(
      (order) => order.id === latestOrder.id
    )

    if (index === -1) {
      currentOrders.unshift(latestOrder)
    } else if (
      new Date(latestOrder.updated_at) >
      new Date(currentOrders[index].updated_at)
    ) {
      currentOrders[index] = latestOrder
    }
  }

  const recoveryRequired = currentOrders.filter(
    (order) =>
      order.status === 'RECONCILIATION_REQUIRED'
  )

  const inProgress = currentOrders.filter(
    (order) =>
      order.status === 'PENDING' ||
      order.status === 'RESERVED'
  )

  const failed = currentOrders.filter(
    (order) => order.status === 'FAILED'
  )

  const confirmed = currentOrders.filter(
    (order) => order.status === 'CONFIRMED'
  )

  const filteredOrders = currentOrders
    .filter(
      (order) =>
        filter === 'ALL' || order.status === filter
    )
    .sort(
      (a, b) =>
        new Date(b.updated_at) - new Date(a.updated_at)
    )

  const selectedOrder = currentOrders.find(
    (order) => order.id === selectedId
  )

  const metrics = [
    {
      label: 'Recovery Required',
      value: recoveryRequired.length,
      icon: RefreshCw,
      color: 'purple',
    },
    {
      label: 'In Progress',
      value: inProgress.length,
      icon: Clock3,
      color: 'copper',
    },
    {
      label: 'Failed Transactions',
      value: failed.length,
      icon: AlertTriangle,
      color: 'red',
    },
    {
      label: 'Confirmed Orders',
      value: confirmed.length,
      icon: CheckCircle2,
      color: 'green',
    },
  ]

  async function handleReconcile(order) {
    if (
      busy.current ||
      order.status !== 'RECONCILIATION_REQUIRED'
    ) {
      return
    }

    busy.current = true

    setProcessingId(order.id)
    setSelectedId(order.id)
    setFeedback(null)

    try {
      const result = await reconcileOrder(order.id)

      setLatestOrder(result)

      setFeedback({
        type:
          result.status === 'CONFIRMED'
            ? 'success'
            : 'warning',

        message:
          `Reconciliation result: ` +
          result.status.replaceAll('_', ' ') +
          (result.failure_reason
            ? `. ${result.failure_reason}`
            : ''),
      })

      await refresh()
    } catch (error) {
      setFeedback({
        type: 'error',
        message: getErrorMessage(error),
      })
    } finally {
      busy.current = false
      setProcessingId(null)
    }
  }

  return (
    <div className="orders-page">

      <div className="orders-heading">
        <div>
          <h2>Saga Recovery</h2>

          <p>
            Monitor distributed transaction failures and
            reconciliation.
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

        {metrics.map((metric) => {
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

      <section className="orders-card">

        <div className="orders-card-heading">
          <Activity size={21} />
          <h3>Reconciliation Queue</h3>
        </div>

        <p className="orders-note">
          The backend reconciliation worker retries eligible
          unresolved transactions. Manual recovery is also
          available for reconciliation-required orders.
        </p>

        {error && (
          <div className="orders-feedback error">
            Unable to refresh orders: {error}.
            Displayed records may be outdated.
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

        <div
          className="orders-toolbar"
          style={{ marginTop: 20 }}
        >

          <label htmlFor="recovery-filter">
            Transaction Status
          </label>

          <select
            id="recovery-filter"
            value={filter}
            onChange={(event) =>
              setFilter(event.target.value)
            }
          >
            {FILTERS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

        </div>

        <div className="orders-table-wrapper">

          <table className="orders-table">

            <thead>
              <tr>
                <th>Order ID</th>
                <th>SKU</th>
                <th>Quantity</th>
                <th>Status</th>
                <th>Last Updated</th>
                <th>Action</th>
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

                  <td>
                    {formatDate(order.updated_at)}
                  </td>

                  <td>

                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                      }}
                    >

                      <button
                        className="orders-view-button"
                        aria-label={`View order ${order.id}`}
                        title="View transaction"
                        onClick={() =>
                          setSelectedId(order.id)
                        }
                      >
                        <Eye size={18} />
                      </button>

                      {order.status === 'RECONCILIATION_REQUIRED' && (
                        <button
                          className="orders-button secondary"
                          disabled={Boolean(processingId)}
                          onClick={() =>
                            handleReconcile(order)
                          }
                        >
                          <RefreshCw
                            size={15}
                            className={
                              processingId === order.id
                                ? 'orders-spin'
                                : ''
                            }
                          />

                          {processingId === order.id
                            ? 'Processing'
                            : 'Reconcile'}
                        </button>
                      )}

                    </div>

                  </td>

                </tr>
              ))}

              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="orders-empty">
                    {loading
                      ? 'Loading transactions...'
                      : 'No transactions match this status.'}
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

        <div className="orders-table-footer">
          Showing {filteredOrders.length} of {currentOrders.length}
          {' '}loaded orders · Last sync: {formatDate(lastUpdated)}
        </div>

      </section>

      {selectedOrder && (

        <section className="orders-card">

          <div className="orders-card-heading">
            <Eye size={21} />
            <h3>Transaction Inspection</h3>
          </div>

          <div className="orders-detail-grid">

            <div>
              <span>Order ID</span>
              <p>{selectedOrder.id}</p>
            </div>

            <div>
              <span>Current Status</span>
              <p>
                <StatusBadge status={selectedOrder.status} />
              </p>
            </div>

            <div>
              <span>Product SKU</span>
              <p>{selectedOrder.sku}</p>
            </div>

            <div>
              <span>Requested Quantity</span>
              <p>{selectedOrder.quantity}</p>
            </div>

            <div>
              <span>Reservation ID</span>
              <p>
                {selectedOrder.reservation_id || 'Not assigned'}
              </p>
            </div>

            <div>
              <span>Idempotency Key</span>
              <p>{selectedOrder.idempotency_key}</p>
            </div>

          </div>

          {selectedOrder.failure_reason && (
            <div className="orders-feedback warning">
              <strong>Failure Reason</strong>
              <p>{selectedOrder.failure_reason}</p>
            </div>
          )}

          <button
            className="orders-button secondary"
            onClick={() => setSelectedId(null)}
          >
            Close Details
          </button>

        </section>

      )}

      <section className="orders-card">

        <div className="orders-card-heading">
          <RefreshCw size={21} />
          <h3>Saga Recovery Workflow</h3>
        </div>

        <div className="orders-detail-grid">

          <div>
            <span>01 — Detect</span>
            <p>
              Identify orders requiring reconciliation.
            </p>
          </div>

          <div>
            <span>02 — Retry</span>
            <p>
              Reuse the original order ID and check the
              inventory reservation.
            </p>
          </div>

          <div>
            <span>03 — Resolve</span>
            <p>
              Confirm pending reservations or classify
              terminal business errors.
            </p>
          </div>

          <div>
            <span>04 — Synchronize</span>
            <p>
              Persist the result and refresh the dashboard.
            </p>
          </div>

        </div>

      </section>

    </div>
  )
}