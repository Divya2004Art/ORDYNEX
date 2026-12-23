import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react'

import {
  Package,
  Boxes,
  Warehouse,
  AlertTriangle,
  Search,
  RefreshCw,
  Plus,
} from 'lucide-react'

import {
  getInventory,
  createInventory,
  getErrorMessage,
} from '../services/api'

import './OrdersPanel.css'
import './InventoryPanel.css'

const LOW_STOCK_THRESHOLD = 10

const STOCK_FILTERS = [
  ['ALL', 'All Products'],
  ['IN_STOCK', 'In Stock'],
  ['LOW_STOCK', 'Low Stock'],
  ['OUT_OF_STOCK', 'Out of Stock'],
]

function getStockStatus(quantity) {
  if (quantity === 0) {
    return 'OUT_OF_STOCK'
  }

  if (quantity <= LOW_STOCK_THRESHOLD) {
    return 'LOW_STOCK'
  }

  return 'IN_STOCK'
}

function formatDate(value) {
  return value
    ? new Date(value).toLocaleString()
    : '—'
}

export default function InventoryPanel() {
  const [inventory, setInventory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('ALL')

  const [sku, setSku] = useState('')
  const [productName, setProductName] = useState('')
  const [quantity, setQuantity] = useState('0')

  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

  const requestVersion = useRef(0)
  const submittingRef = useRef(false)

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current

    try {
      const products = await getInventory()

      if (version !== requestVersion.current) return

      setInventory(products)
      setError(null)
      setLastUpdated(new Date())
    } catch (error) {
      if (version !== requestVersion.current) return

      setError(getErrorMessage(error))
    } finally {
      if (version === requestVersion.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
  const initialLoad = setTimeout(refresh, 0)
  const timer = setInterval(refresh, 15000)

  return () => {
    clearTimeout(initialLoad)
    clearInterval(timer)
    requestVersion.current += 1
  }
}, [refresh])

  const totalProducts = inventory.length

  const availableUnits = inventory.reduce(
    (total, item) => total + item.availableQuantity,
    0
  )

  const reservedUnits = inventory.reduce(
    (total, item) => total + item.reservedQuantity,
    0
  )

  const lowStockProducts = inventory.filter(
    (item) => item.availableQuantity <= LOW_STOCK_THRESHOLD
  ).length

  const filteredInventory = inventory
    .filter((item) => {
      const query = search.trim().toLowerCase()

      const matchesSearch =
        item.sku.toLowerCase().includes(query) ||
        item.productName.toLowerCase().includes(query)

      const matchesFilter =
        filter === 'ALL' ||
        getStockStatus(item.availableQuantity) === filter

      return matchesSearch && matchesFilter
    })
    .sort((a, b) => a.sku.localeCompare(b.sku))

  const metrics = [
    {
      label: 'Total Products',
      value: totalProducts,
      icon: Package,
      color: 'copper',
    },
    {
      label: 'Available Units',
      value: availableUnits,
      icon: Warehouse,
      color: 'green',
    },
    {
      label: 'Reserved Units',
      value: reservedUnits,
      icon: Boxes,
      color: 'purple',
    },
    {
      label: 'Low / Zero Stock',
      value: lowStockProducts,
      icon: AlertTriangle,
      color: 'red',
    },
  ]

  async function handleCreateInventory(event) {
    event.preventDefault()

    if (submittingRef.current) return

    const normalizedSku = sku.trim()
    const normalizedName = productName.trim()
    const normalizedQuantity = Number(quantity)

    if (
      !normalizedSku ||
      !normalizedName ||
      quantity.trim() === '' ||
      !Number.isInteger(normalizedQuantity) ||
      normalizedQuantity < 0 ||
      normalizedQuantity > 2147483647
    ) {
      setFeedback({
        type: 'error',
        message: 'Enter valid product information and quantity.',
      })

      return
    }

    if (
      inventory.some(
        (item) => item.sku === normalizedSku
      )
    ) {
      setFeedback({
        type: 'error',
        message: 'A product with this SKU already exists.',
      })

      return
    }

    submittingRef.current = true
    setSubmitting(true)
    setFeedback(null)

    try {
      await createInventory({
        sku: normalizedSku,
        productName: normalizedName,
        availableQuantity: normalizedQuantity,
      })

      setFeedback({
        type: 'success',
        message: `Product ${normalizedSku} registered successfully.`,
      })

      setSku('')
      setProductName('')
      setQuantity('0')

      await refresh()
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          `${getErrorMessage(error)}. ` +
          'Check the inventory list before retrying.',
      })

      await refresh()
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <div className="orders-page inventory-page">

      <div className="orders-heading">
        <div>
          <h2>Inventory Management</h2>
          <p>
            Monitor stock availability and register products.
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

      {error && (
        <div className="orders-feedback error">
          Inventory refresh failed: {error}.
          Previously loaded data may be outdated.
        </div>
      )}

      <section className="orders-card" data-ordynex-mutation="true">

        <div className="orders-card-heading">
          <Package size={21} />
          <h3>Register New Product</h3>
        </div>

        <form
          className="inventory-form"
          onSubmit={handleCreateInventory}
        >
          <label>
            Product SKU
            <input
              value={sku}
              placeholder="ORD-1002"
              maxLength={100}
              onChange={(event) => setSku(event.target.value)}
              disabled={submitting}
              required
            />
          </label>

          <label>
            Product Name
            <input
              value={productName}
              placeholder="Mechanical Keyboard"
              maxLength={255}
              onChange={(event) =>
                setProductName(event.target.value)
              }
              disabled={submitting}
              required
            />
          </label>

          <label>
            Initial Stock
            <input
              type="number"
              min="0"
              max="2147483647"
              step="1"
              value={quantity}
              onChange={(event) =>
                setQuantity(event.target.value)
              }
              disabled={submitting}
              required
            />
          </label>

          <button
            type="submit"
            className="orders-button primary"
            disabled={submitting}
          >
            {submitting
              ? <RefreshCw size={17} className="orders-spin" />
              : <Plus size={17} />
            }

            {submitting
              ? 'Registering...'
              : 'Add Product'}
          </button>
        </form>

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
          <Boxes size={21} />
          <h3>Inventory Records</h3>
        </div>

        <div className="orders-toolbar">

          <div className="orders-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search SKU or product name..."
              aria-label="Search inventory"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={filter}
            aria-label="Filter stock availability"
            onChange={(event) =>
              setFilter(event.target.value)
            }
          >
            {STOCK_FILTERS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

        </div>

        <div className="orders-table-wrapper">

          <table className="orders-table inventory-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Available</th>
                <th>Reserved</th>
                <th>Status</th>
                <th>Version</th>
                <th>Last Updated</th>
              </tr>
            </thead>

            <tbody>
              {filteredInventory.map((item) => {
                const status = getStockStatus(
                  item.availableQuantity
                )

                return (
                  <tr key={item.id}>

                    <td className="orders-id">
                      {item.sku}
                    </td>

                    <td>{item.productName}</td>

                    <td>
                      <strong className="inventory-available">
                        {item.availableQuantity}
                      </strong>
                    </td>

                    <td>
                      <strong className="inventory-reserved">
                        {item.reservedQuantity}
                      </strong>
                    </td>

                    <td>
                      <span
                        className={`inventory-stock-badge ${status.toLowerCase()}`}
                      >
                        {status.replaceAll('_', ' ')}
                      </span>
                    </td>

                    <td>{item.version}</td>

                    <td>{formatDate(item.updatedAt)}</td>

                  </tr>
                )
              })}

              {filteredInventory.length === 0 && (
                <tr>
                  <td colSpan={7} className="orders-empty">
                    {loading
                      ? 'Loading inventory...'
                      : 'No matching products found.'}
                  </td>
                </tr>
              )}

            </tbody>
          </table>

        </div>

        <div className="inventory-footer">

          <span>
            Showing {filteredInventory.length} of {totalProducts} products
          </span>

          <span>
            Last synced: {formatDate(lastUpdated)}
          </span>

        </div>

      </section>

      <section className="inventory-policy">

        <div>
          <h3>Stock Classification</h3>
          <p>
            Stock indicators based on available inventory.
          </p>
        </div>

        <div className="inventory-policy-items">

          <span className="inventory-stock-badge in_stock">
            IN STOCK: Above 10
          </span>

          <span className="inventory-stock-badge low_stock">
            LOW STOCK: 1–10
          </span>

          <span className="inventory-stock-badge out_of_stock">
            OUT OF STOCK: 0
          </span>

        </div>

      </section>

    </div>
  )
}