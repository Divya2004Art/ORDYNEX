<div align="center">

<img src="frontend/public/ordynex-logo.svg" width="100" alt="ORDYNEX Logo"/>

# ORDYNEX

### Distributed Order & Inventory Management System

A full-stack distributed operations platform designed to demonstrate
transactional inventory management, concurrency control, idempotency,
Saga orchestration and failure recovery.

![Java](https://img.shields.io/badge/Java-21-E76F00?style=for-the-badge)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-Inventory-6DB33F?style=for-the-badge)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge)
![FastAPI](https://img.shields.io/badge/FastAPI-Order_Service-009688?style=for-the-badge)
![React](https://img.shields.io/badge/React-Frontend-61DAFB?style=for-the-badge)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge)
![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?style=for-the-badge)

**Project Status: Locally Functional | Cloud Deployment Planned**

</div>

---

## Overview

ORDYNEX models a distributed order processing and inventory management
system in which independent microservices collaborate to process orders,
reserve inventory and recover from partial failures.

The application addresses engineering problems commonly encountered
in distributed commerce systems:

- Concurrent stock reservations
- Inventory overselling prevention
- Duplicate request protection
- Distributed transaction coordination
- Partial service failures
- Eventual consistency through reconciliation
- Operational visibility through a live dashboard

Unlike a basic CRUD application, ORDYNEX includes transactional business
logic, database locking, idempotent operations and automated recovery.

---

## Key Features

### Inventory Management

- Product registration and SKU-based inventory retrieval
- Transactional stock reservation
- Pessimistic database row locking
- Entity version tracking
- Overselling prevention
- Idempotent reservation requests
- Reservation confirmation and release
- Stock availability monitoring

### Order Management

- UUID-based order identification
- Unique idempotency keys
- Duplicate request detection
- Conflicting payload detection
- Persistent order lifecycle management
- Integration with Inventory Service over REST

### Distributed Transaction Management

- Orchestrated Saga workflow
- Inventory reservation followed by confirmation
- Structured insufficient-stock error handling
- Reconciliation of uncertain transaction outcomes
- Automatic recovery worker
- Manual reconciliation endpoint
- Retry intervals with backoff

### Operations Dashboard

- Live order statistics
- Order creation and transaction inspection
- Inventory registration and monitoring
- Stock availability filters
- Saga recovery queue
- Service availability monitoring
- API Explorer
- Automatic data refresh
- Responsive Obsidian and Copper interface
- Custom ORDYNEX branding

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Visualization | Recharts |
| HTTP Client | Axios, HTTPX |
| Icons | Lucide React |
| Inventory Service | Java 21, Spring Boot |
| Order Service | Python 3.12, FastAPI |
| ORM | Spring Data JPA, Hibernate, SQLAlchemy |
| Database | PostgreSQL 16 |
| Schema Migrations | Flyway, Alembic |
| Communication | REST APIs |
| Containerization | Docker, Docker Compose |
| Automation | Windows PowerShell |
| Version Control | Git |

---

## System Architecture

```mermaid
flowchart TD
    U[Operations Dashboard]
    P[Vite Development Proxy]

    U --> P

    P --> O[FastAPI Order Service]
    P --> I[Spring Boot Inventory Service]

    O --> S[Saga Orchestrator]
    S --> I

    O --> R[Reconciliation Worker]
    R --> I

    O --> OD[(ordynex_orders)]
    I --> ID[(ordynex_inventory)]

    subgraph PostgreSQL Instance
        OD
        ID
    end
```

The Inventory Service and Order Service maintain separate logical
databases within the same PostgreSQL instance in the local deployment.

Each service owns its business logic and associated database schema.

Service-to-service communication occurs through REST APIs rather than
direct access to the other service's database.

---

## Service Configuration

| Component | Local Port |
|---|---:|
| React Dashboard | 5173 |
| Inventory Service | 8081 |
| Order Service | 8083 |
| PostgreSQL | 5434 |
| PostgreSQL Internal Container Port | 5432 |

The original Java Order Service prototype was replaced by the active
Python FastAPI implementation.

Port 8082 is not required by the current application.

Docker containers communicate using an internal Docker network.

---

## Order Processing Workflow

```mermaid
sequenceDiagram
    participant UI as React Dashboard
    participant OS as Order Service
    participant ODB as Orders Database
    participant IS as Inventory Service
    participant IDB as Inventory Database

    UI->>OS: Create order with idempotency key
    OS->>ODB: Persist pending order
    OS->>IS: Reserve inventory
    IS->>IDB: Lock inventory row
    IS->>IDB: Update available and reserved stock
    IS-->>OS: Return reservation ID
    OS->>IS: Confirm reservation
    IS->>IDB: Finalize reserved stock
    IS-->>OS: Confirmation result
    OS->>ODB: Persist confirmed order
    OS-->>UI: Return order status
```

### Order Lifecycle

```mermaid
flowchart TD
    P[PENDING] --> R[RESERVED]
    R --> C[CONFIRMED]
    P --> F[FAILED]
    P --> Q[RECONCILIATION_REQUIRED]
    R --> Q
    Q --> C
    Q --> F
    Q --> X[CANCELLED]
    Q --> Q
```

Not every transition represents a separately committed database state.

The reserved state is used during orchestration. Intermediate durability
depends on the transaction boundaries of the implementation.

---

## Concurrency Control

Inventory reservation operations acquire an exclusive database row
lock for the relevant SKU before modifying stock quantities.

This serializes competing stock updates and prevents transactions from
reserving more units than are available.

The inventory entity also tracks a version field for optimistic
concurrency detection.

Inventory updates are performed within database transactions.

For duplicate reservations, the original order identifier and inventory
identity are used to identify existing reservations.

---

## Idempotency

The Order Service accepts a unique idempotency key alongside each
order request.

When a request is repeated:

- Matching request details return the existing order.
- Different details using the same key produce a conflict.
- Duplicate reservations reuse the existing reservation.
- Repeated confirmation does not deduct stock twice.

The frontend generates an idempotency key for each new order submission
and reuses that key when retrying an uncertain submission within the
same page session.

---

## Saga Recovery

A distributed transaction may experience a failure after an inventory
reservation or confirmation has been committed but before the Order
Service receives the response.

ORDYNEX records uncertain outcomes as:

`RECONCILIATION_REQUIRED`

The reconciliation service reuses the original order ID to recover the
reservation state.

Depending on the reservation result:

- Pending reservations can be confirmed.
- Confirmed reservations can be recognized without deducting stock again.
- Released reservations can result in a cancelled order.
- Retryable failures remain eligible for recovery.
- Recognized insufficient-stock errors are treated as business failures.

The automatic reconciliation worker retries eligible orders.

The operations dashboard also exposes manual reconciliation.

---

## API Reference

### Inventory Service

Base URL: `http://localhost:8081`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/inventory` | Retrieve inventory products |
| GET | `/api/inventory/{sku}` | Retrieve product by SKU |
| POST | `/api/inventory` | Register a product |
| POST | `/api/reservations` | Reserve stock |
| POST | `/api/reservations/confirm` | Confirm reservation |
| POST | `/api/reservations/release` | Release reservation |
| GET | `/actuator/health` | Service health |
| GET | `/actuator/metrics` | Application metrics |

### Order Service

Base URL: `http://localhost:8083`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/orders` | Create an order |
| GET | `/api/orders` | List orders with pagination parameters |
| GET | `/api/orders/{order_id}` | Retrieve order details |
| POST | `/api/orders/{order_id}/reconcile` | Manual reconciliation |
| GET | `/health` | Service health |
| GET | `/health/db` | Database connectivity |
| GET | `/docs` | Swagger API documentation |

### Create Inventory Request

```json
{
  "sku": "ORD-1002",
  "productName": "Mechanical Keyboard",
  "availableQuantity": 50
}
```

### Create Order Request

```json
{
  "sku": "ORD-1002",
  "quantity": 2,
  "idempotency_key": "unique-client-generated-key"
}
```

Each new logical order requires a unique idempotency key.

---

## Validation and Test Results

The following results were observed during local development.

| Test Scenario | Observed Result |
|---|---|
| 50 concurrent reservations against 20 available units | 20 accepted, 30 rejected |
| 50 duplicate reservation requests | Same reservation ID returned |
| Concurrent confirmation and release | Consistent reservation outcome |
| Insufficient inventory | Order classified as FAILED |
| Inventory Service interruption | Order marked for reconciliation |
| Inventory Service restoration | Eligible order recovered to CONFIRMED |
| Duplicate recovered order submission | No additional stock deduction |
| Frontend order creation | CONFIRMED |
| Inventory registration through frontend | Successful |
| ESLint validation | Zero errors and warnings |
| Vite production build | Successful |

These are observed development and manual integration tests, not a
claim of production-scale load testing or comprehensive automated
test coverage.

---

## Observability

ORDYNEX provides operational visibility through:

- Spring Boot Actuator
- FastAPI health endpoints
- Database connectivity checks
- Service container logs
- Order status inspection
- Inventory quantity monitoring
- Live reconciliation queue
- Transaction failure reason inspection

---

## Repository Structure

```text
ORDYNEX/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── OrdersPanel.jsx
│   │   │   ├── InventoryPanel.jsx
│   │   │   └── SagaRecovery.jsx
│   │   ├── hooks/
│   │   ├── services/
│   │   └── App.jsx
│   ├── package.json
│   └── vite.config.js
│
├── inventory-service/
│   ├── src/
│   ├── pom.xml
│   └── Dockerfile
│
├── order-service-python/
│   ├── app/
│   │   ├── clients/
│   │   ├── models/
│   │   ├── routers/
│   │   ├── schemas/
│   │   └── services/
│   ├── alembic/
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
│
├── compose.yaml
├── start-ordynex.ps1
└── README.md
```

---

## Local Development

### Prerequisites

- Docker Desktop
- Node.js and npm
- Windows PowerShell
- Git
- Configured PostgreSQL databases
- Local database environment variables

### Existing Configured Environment

Start Docker Desktop.

From the ORDYNEX root directory, run:

```powershell
.\start-ordynex.ps1
```

The startup script coordinates the existing PostgreSQL environment,
backend containers and readiness checks.

Start the frontend separately:

```powershell
cd frontend
npm ci
npm run dev
```

Open:

```text
http://localhost:5173
```

### Build Backend Images

From the root directory:

```powershell
docker build -t ordynex-inventory:local ./inventory-service

docker build -t ordynex-order:local ./order-service-python
```

The current Docker Compose configuration expects these local images.

### Database Requirements

The local configuration requires:

- PostgreSQL container: `ordynex-postgres`
- Network: `ordynex-network`
- Inventory database: `ordynex_inventory`
- Orders database: `ordynex_orders`
- Database username: `ordynex_admin`

The Inventory Service applies its schema migrations through Flyway.

The Order Service uses Alembic migrations. These must be applied to
the orders database before first use.

The existing Compose configuration assumes the external PostgreSQL
container and Docker network have already been provisioned.

Fresh-clone database bootstrap automation is a future improvement.

---

## Environment Configuration

The application uses environment-based database configuration.

Create the Order Service environment file locally using:

```powershell
Copy-Item .\order-service-python\.env.example .\order-service-python\.env
```

Configure the required database credentials locally.

The Inventory Service uses the `ORDYNEX_DB_PASSWORD` environment variable.

Real environment files, generated build artifacts, virtual environments
and database credentials must not be committed to Git.

---

## Frontend Validation

```powershell
cd frontend

npm run lint

npm run build
```

The frontend currently passes both checks.

The production bundle produces a non-blocking chunk-size warning.
Lazy loading and code splitting are planned improvements.

---

## Engineering Trade-offs

ORDYNEX intentionally uses synchronous REST-based microservice
communication to make transaction behavior and recovery mechanisms
explicit and easier to study.

The current local environment uses one PostgreSQL instance with
separate databases for service ownership.

Database row locking prioritizes stock consistency over maximum
parallel throughput for requests competing on the same SKU.

The reconciliation mechanism handles selected partial failure scenarios
without requiring a distributed two-phase commit protocol.

---

## Known Limitations and Roadmap

- Improve permanent-error classification for nonexistent SKUs.
- Recover stale PENDING orders after unexpected process termination.
- Persist frontend retry keys across browser reloads.
- Add dashboard pagination beyond the current loaded order limit.
- Expand automated integration and fault-injection test coverage.
- Automate database provisioning for fresh installations.
- Add authentication and role-based authorization.
- Add rate limiting and restricted public API access.
- Add distributed tracing.
- Improve production container configuration.
- Deploy to a cloud environment.

ORDYNEX is a locally functional engineering project and is not
represented as a production-ready commercial system.

---

## Author

**Baddipudi Sai Divya Sree**

B.Tech — Computer Science and Engineering
(Artificial Intelligence and Data Science)

Interests:

- Software Engineering
- Backend Development
- Distributed Systems
- Full-Stack Development
- System Design

GitHub: https://github.com/Divya2004Art

---

<div align="center">

**ORDYNEX**

Reliable transactions. Consistent inventory. Recoverable workflows.

</div>