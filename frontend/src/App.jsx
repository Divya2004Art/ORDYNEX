
import { useState } from 'react'

import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  RefreshCw,
  Activity,
  Database,
  Server,
  Code2,
  Menu,
  X,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  AlertCircle,
  Boxes,
  CircleHelp,
} from 'lucide-react'

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'

import { useDashboard } from './hooks/useDashboard'
import OrdersPanel from './components/OrdersPanel'
import InventoryPanel from './components/InventoryPanel'
import SagaRecovery from './components/SagaRecovery'

import './App.css'

// ========================================
// NAVIGATION
// ========================================

const navigation = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Orders', icon: ShoppingCart },
  { name: 'Inventory', icon: Package },
  { name: 'Saga Recovery', icon: RefreshCw },
  { name: 'System Health', icon: Activity },
  { name: 'API Explorer', icon: Code2 },
]

// ========================================
// DASHBOARD METRICS
// ========================================

const metrics = [
  {
    title: 'Total Orders',
    icon: ShoppingCart,
    color: 'copper',
    description: 'Order transaction volume',
  },
  {
    title: 'Confirmed Orders',
    icon: CheckCircle2,
    color: 'green',
    description: 'Successfully completed',
  },
  {
    title: 'Pending Orders',
    icon: Clock3,
    color: 'amber',
    description: 'Orders awaiting completion',
  },
  {
    title: 'Failed Orders',
    icon: AlertCircle,
    color: 'red',
    description: 'Unsuccessful transactions',
  },
]

const services = [
  {
    name: 'Inventory Service',
    technology: 'Java · Spring Boot',
    port: '8081',
    icon: Server,
    healthKey: 'inventory',
  },
  {
    name: 'Order Service',
    technology: 'Python · FastAPI',
    port: '8083',
    icon: Boxes,
    healthKey: 'order',
  },
  {
    name: 'PostgreSQL',
    technology: 'Database infrastructure',
    port: '5434',
    icon: Database,
    healthKey: 'database',
  },
]

const STATUS_COLORS = {
  CONFIRMED: '#4ac994',
  PENDING: '#e8b65b',
  FAILED: '#e57373',
  CANCELLED: '#9c9187',
  RESERVED: '#dc9a65',
  PROCESSING: '#78a9d8',
  UNKNOWN: '#9c9187',
}

// ========================================
// METRIC CARD
// ========================================

function MetricCard({ metric, value, loading, error }) {
  const Icon = metric.icon

  return (
    <article className="metric-card">
      <div className="metric-top">
        <span>{metric.title}</span>

        <div className={`metric-icon ${metric.color}`}>
          <Icon size={21} />
        </div>
      </div>

      <h2>{value}</h2>

      <p>{metric.description}</p>

      <div className="metric-footer">
        <span
          className={`neutral-dot ${
            error
              ? 'dot-danger'
              : loading
                ? 'dot-warning'
                : 'dot-success'
          }`}
        />

        {error
          ? 'Data unavailable or stale'
          : loading
            ? 'Refreshing data...'
            : 'Live backend data'}
      </div>
    </article>
  )
}

// ========================================
// SYSTEM HEALTH
// ========================================

function SystemHealth({ health }) {
  return (
    <section className="panel health-panel">
      <div className="panel-header">
        <div>
          <h2>System Health</h2>
          <p>Distributed service infrastructure</p>
        </div>

        <Activity size={21} className="accent-icon" />
      </div>

      {services.map((service) => {
        const Icon = service.icon

        const status =
          health?.[service.healthKey] || 'UNKNOWN'

        return (
          <div className="service-row" key={service.name}>
            <div className="service-icon">
              <Icon size={22} />
            </div>

            <div className="service-details">
              <h3>{service.name}</h3>
              <p>{service.technology}</p>
              <small>Port {service.port}</small>
            </div>

            <span
              className={`status-badge status-${status.toLowerCase()}`}
            >
              {status.replaceAll('_', ' ')}
            </span>
          </div>
        )
      })}
    </section>
  )
}

// ========================================
// TRANSACTION ANALYTICS
// ========================================

function TransactionAnalytics({
  distribution,
  lastUpdated,
  error,
}) {
  return (
    <section className="panel analytics-panel">
      <div className="panel-header">
        <div>
          <h2>Transaction Analytics</h2>
          <p>Order status distribution</p>
        </div>

        <Activity size={22} className="accent-icon" />
      </div>

      {distribution.length > 0 ? (
        <div className="transaction-chart">
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={distribution}
                dataKey="value"
                nameKey="name"
                innerRadius="52%"
                outerRadius="78%"
                paddingAngle={3}
                stroke="none"
              >
                {distribution.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={
                      STATUS_COLORS[entry.name] || '#9c9187'
                    }
                  />
                ))}
              </Pie>

              <Tooltip
                contentStyle={{
                  background: '#292725',
                  border: '1px solid #594333',
                  borderRadius: 8,
                  color: '#f5eee7',
                }}
                itemStyle={{
                  color: '#f5eee7',
                }}
              />

              <Legend
                wrapperStyle={{
                  fontSize: 12,
                  paddingTop: 15,
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="empty-state">
          <Activity size={46} strokeWidth={1.2} />

          <h3>
            {error
              ? 'Order data unavailable'
              : lastUpdated
                ? 'No orders yet'
                : 'Awaiting transaction data'}
          </h3>

          <p>
            Transaction analytics are generated from actual
            order records.
          </p>
        </div>
      )}
    </section>
  )
}

// ========================================
// RECENT TRANSACTIONS
// ========================================

function RecentTransactions({
  recentOrders,
  error,
  lastUpdated,
}) {
  return (
    <section className="panel transactions-panel">
      <div className="panel-header">
        <div>
          <h2>Recent Transactions</h2>
          <p>Latest distributed order activity</p>
        </div>

        <ShoppingCart size={21} className="accent-icon" />
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Product SKU</th>
              <th>Quantity</th>
              <th>Status</th>
              <th>Created At</th>
            </tr>
          </thead>

          <tbody>
            {recentOrders.length > 0 ? (
              recentOrders.map((order) => {
                const status = order.status || 'UNKNOWN'

                return (
                  <tr key={order.id}>
                    <td>
                      <span
                        className="order-id"
                        title={order.id}
                      >
                        {order.id.slice(0, 8)}...
                      </span>
                    </td>

                    <td>{order.sku}</td>

                    <td>{order.quantity}</td>

                    <td>
                      <span
                        className={`status-badge status-${status.toLowerCase()}`}
                      >
                        {status}
                      </span>
                    </td>

                    <td>
                      {new Date(
                        order.created_at
                      ).toLocaleString()}
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={5} className="empty-table">
                  {error
                    ? 'Transaction data unavailable'
                    : lastUpdated
                      ? 'No transactions found'
                      : 'Loading transactions...'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// ========================================
// OVERVIEW DASHBOARD
// ========================================

function Overview({ dashboard }) {
  const {
    stats,
    distribution,
    recentOrders,
    health,
    loading,
    error,
    lastUpdated,
    refresh,
  } = dashboard

  const metricValues = [
    stats.total,
    stats.confirmed,
    stats.pending,
    stats.failed,
  ]

  return (
    <>
      <section className="welcome-banner">
        <div>
          <span className="eyebrow">
            DISTRIBUTED OPERATIONS PLATFORM
          </span>

          <h1>Operations Overview</h1>

          <p>
            Monitor orders, inventory reservations,
            distributed transactions and system recovery
            from a unified control center.
          </p>

          <span className="environment-label">
            Development environment
          </span>
        </div>

        <div className="banner-symbol">
          <img src="/ordynex-logo.svg" alt="ORDYNEX" width={120} height={120} />
        </div>
      </section>

      {/* DASHBOARD CONTROLS */}

      <div className="dashboard-toolbar">
        <div className="sync-information" role="status">
          <span
            className={`neutral-dot ${
              error
                ? 'dot-danger'
                : loading
                  ? 'dot-warning'
                  : 'dot-success'
            }`}
          />

          <span>
            {error
              ? `API error: ${error}`
              : lastUpdated
                ? `Last synchronized: ${lastUpdated.toLocaleTimeString()}`
                : 'Connecting to backend...'}
          </span>
        </div>

        <button
          className="refresh-button"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? 'spinning' : ''}
          />

          {loading ? 'Refreshing...' : 'Refresh Data'}
        </button>
      </div>

      {error && (
        <div className="dashboard-error" role="alert">
          <AlertCircle size={18} />

          <span>
            {lastUpdated
              ? 'Unable to refresh orders. Showing the last successful data.'
              : 'Unable to retrieve orders. Check backend availability.'}
          </span>
        </div>
      )}

      {/* LIVE METRICS */}

      <section className="metrics-grid">
        {metrics.map((metric, index) => (
          <MetricCard
            key={metric.title}
            metric={metric}
            value={
              lastUpdated ? metricValues[index] : '—'
            }
            loading={loading}
            error={error}
          />
        ))}
      </section>

      {/* ANALYTICS AND HEALTH */}

      <div className="dashboard-grid">
        <TransactionAnalytics
          distribution={distribution}
          lastUpdated={lastUpdated}
          error={error}
        />

        <SystemHealth health={health} />
      </div>

      {/* RECENT TRANSACTIONS */}

      <RecentTransactions
        recentOrders={recentOrders}
        lastUpdated={lastUpdated}
        error={error}
      />
    </>
  )
}

// ========================================
// API EXPLORER
// ========================================

function ApiExplorer() {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>API Explorer</h2>
          <p>Local service endpoints</p>
        </div>

        <Code2 className="accent-icon" />
      </div>

      <a
        className="api-link"
        href="http://localhost:8083/docs"
        target="_blank"
        rel="noreferrer"
      >
        Order Service — Swagger UI
        <ArrowUpRight size={18} />
      </a>

      <a
        className="api-link"
        href="http://localhost:8081/actuator/health"
        target="_blank"
        rel="noreferrer"
      >
        Inventory Service — Health Endpoint
        <ArrowUpRight size={18} />
      </a>

      <a
        className="api-link"
        href="http://localhost:8083/openapi.json"
        target="_blank"
        rel="noreferrer"
      >
        Order Service — OpenAPI Specification
        <ArrowUpRight size={18} />
      </a>
    </section>
  )
}

// ========================================
// MODULE PLACEHOLDER
// ========================================

function ModulePlaceholder({ name }) {
  return (
    <section className="panel">
      <div className="empty-state">
        <CircleHelp size={48} strokeWidth={1.2} />

        <h2>{name}</h2>

        <p>
          This module will be enabled during
          backend API integration.
        </p>
      </div>
    </section>
  )
}

// ========================================
// MAIN APPLICATION
// ========================================

function App() {
  const dashboard = useDashboard()

  const [activePage, setActivePage] =
    useState('Overview')

  const [sidebarOpen, setSidebarOpen] =
    useState(false)

  function navigate(page) {
    setActivePage(page)
    setSidebarOpen(false)
  }

  const servicesReachable =
    dashboard.health.inventory === 'UP' &&
    dashboard.health.order === 'REACHABLE'

  const healthChecked =
    dashboard.health.inventory !== 'UNKNOWN' &&
    dashboard.health.order !== 'UNKNOWN'

  const connectionStatus = !healthChecked
    ? 'Checking services'
    : servicesReachable
      ? 'Services reachable'
      : 'Service disruption'

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}

      <aside
        className={`sidebar ${sidebarOpen ? 'open' : ''}`}
      >
        <div className="brand">
          <div className="brand-icon">
            <img src="/ordynex-logo.svg" alt="ORDYNEX" width={48} height={48} />
          </div>

          <div>
            <h2>ORDYNEX</h2>
            <p>Operations Platform</p>
          </div>
        </div>

        <div className="navigation-label">
          WORKSPACE
        </div>

        <nav className="navigation">
          {navigation.map((item) => {
            const Icon = item.icon

            return (
              <button
                key={item.name}
                className={`nav-item ${
                  activePage === item.name ? 'active' : ''
                }`}
                onClick={() => navigate(item.name)}
                aria-current={
                  activePage === item.name
                    ? 'page'
                    : undefined
                }
              >
                <Icon size={20} />

                <span>{item.name}</span>
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="workspace-icon">
            <Database size={20} />
          </div>

          <div>
            <h4>ORDYNEX Workspace</h4>
            <p>Local development</p>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="menu-toggle"
              aria-label="Toggle navigation"
              aria-expanded={sidebarOpen}
              onClick={() =>
                setSidebarOpen(!sidebarOpen)
              }
            >
              {sidebarOpen ? (
                <X size={24} />
              ) : (
                <Menu size={24} />
              )}
            </button>

            <div>
              <span className="breadcrumb">
                Workspace / {activePage}
              </span>

              <h2>{activePage}</h2>
            </div>
          </div>

          <div className="topbar-right">
            <div className="connection-indicator">
              <span
                className={`neutral-dot ${
                  !healthChecked
                    ? 'dot-warning'
                    : servicesReachable
                      ? 'dot-success'
                      : 'dot-danger'
                }`}
              />

              {connectionStatus}
            </div>

            <div className="profile-avatar">O</div>
          </div>
        </header>

        {/* PAGE NAVIGATION */}

        <div className="page-content">
          <div className="ordynex-readonly-banner" role="status">
            <div>
              <strong>Public Read-Only Demo</strong>
              <p>
                Explore orders, inventory and distributed transactions.
                Modification controls are disabled.
              </p>
            </div>
            <span>VIEW ONLY</span>
          </div>

  <div hidden={activePage !== 'Orders'}>
    <OrdersPanel dashboard={dashboard} />
  </div>

  {activePage === 'Orders' ? null
    : activePage === 'Saga Recovery' ? (
      <SagaRecovery dashboard={dashboard} />
    ) : activePage === 'Inventory' ? (
      <InventoryPanel />
    ) : activePage === 'Overview' ? (
      <Overview dashboard={dashboard} />
    ) : activePage === 'System Health' ? (
      <SystemHealth health={dashboard.health} />
    ) : activePage === 'API Explorer' ? (
      <ApiExplorer />
    ) : (
      <ModulePlaceholder name={activePage} />
    )}

</div>
        <footer className="main-footer">
          <span>
            ORDYNEX · Distributed Operations Platform
          </span>

          <span>Development Build</span>
        </footer>

      </main>
    </div>
  )
}

export default App