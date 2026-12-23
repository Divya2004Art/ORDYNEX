#!/bin/bash

set -Eeuo pipefail

: "${NEON_DB_HOST:?Database host required}"
: "${NEON_DB_USER:?Database user required}"
: "${NEON_DB_PASSWORD:?Database password required}"

export APP_PORT=8083

export DB_HOST="$NEON_DB_HOST"
export DB_PORT=5432
export DB_NAME=ordynex_orders
export DB_USER="$NEON_DB_USER"
export DB_PASSWORD="$NEON_DB_PASSWORD"

export PGSSLMODE=verify-full
export PGSSLROOTCERT=/etc/ssl/certs/ca-certificates.crt

export INVENTORY_SERVICE_URL=http://127.0.0.1:8081

export SPRING_DATASOURCE_URL="jdbc:postgresql://${NEON_DB_HOST}:5432/ordynex_inventory?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory"

export SPRING_DATASOURCE_USERNAME="$NEON_DB_USER"
export SPRING_DATASOURCE_PASSWORD="$NEON_DB_PASSWORD"
export ORDYNEX_DB_PASSWORD="$NEON_DB_PASSWORD"

export SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=3
export SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=0

pids=()

cleanup() {
    for pid in "${pids[@]}"; do
        kill "$pid" 2>/dev/null || true
    done
    wait || true
}

trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

wait_for_service() {
    local url="$1"
    local pid="$2"

    for ((i=1; i<=120; i++)); do

        if ! kill -0 "$pid" 2>/dev/null; then
            echo "Service exited unexpectedly"
            return 1
        fi

        if curl -fsS --max-time 3 "$url" >/dev/null 2>&1; then
            return 0
        fi

        sleep 2
    done

    echo "Service readiness timeout"
    return 1
}

echo "Running order database migrations..."

cd /opt/ordynex/order

alembic upgrade head

echo "Starting Inventory Service..."

java \
    -Xms32m \
    -Xmx128m \
    -Xss512k \
    -XX:MaxMetaspaceSize=160m \
    -XX:ReservedCodeCacheSize=48m \
    -XX:+UseSerialGC \
    -XX:+ExitOnOutOfMemoryError \
    -XX:ActiveProcessorCount=1 \
    -jar /opt/ordynex/inventory.jar \
    --server.address=127.0.0.1 \
    --server.tomcat.threads.max=12 \
    --server.tomcat.threads.min-spare=2 &

pids+=("$!")

wait_for_service \
    http://127.0.0.1:8081/actuator/health \
    "${pids[0]}"

echo "Inventory Service ready"

echo "Starting Order Service..."

uvicorn app.main:app \
    --host 127.0.0.1 \
    --port 8083 \
    --workers 1 &

pids+=("$!")

wait_for_service \
    http://127.0.0.1:8083/health/db \
    "${pids[1]}"

echo "Order Service ready"

nginx -t
nginx -g 'daemon off;' &

pids+=("$!")

echo "ORDYNEX public read-only gateway started"

wait -n "${pids[@]}" || true

echo "A supervised service stopped"
exit 1
