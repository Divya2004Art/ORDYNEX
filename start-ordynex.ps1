
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Wait-Endpoint {
    param(
        [string]$Url,
        [string]$Name
    )

    for ($i = 1; $i -le 30; $i++) {
        try {
            $result = Invoke-RestMethod `
                -Uri $Url -TimeoutSec 3

            if ($Name -eq "Inventory Service" -and
                $result.status -ne "UP") {
                throw "Inventory is not ready"
            }

            Write-Host "$Name is ready" -ForegroundColor Green
            return
        }
        catch {
            Start-Sleep -Seconds 2
        }
    }

    throw "$Name failed readiness verification"
}

try {
    Write-Host ""
    Write-Host "=== ORDYNEX STARTUP ===" -ForegroundColor Cyan

    # Verify Docker
    docker info --format '{{.ServerVersion}}' | Out-Null

    if ($LASTEXITCODE -ne 0) {
        throw "Docker Desktop is not running"
    }

    # Verify existing database container
    $container = docker inspect ordynex-postgres |
        ConvertFrom-Json

    if ($LASTEXITCODE -ne 0 -or -not $container) {
        throw "Existing PostgreSQL container not found"
    }

    # Start database without recreating it
    if (-not $container.State.Running) {
        docker start ordynex-postgres | Out-Null

        if ($LASTEXITCODE -ne 0) {
            throw "PostgreSQL startup failed"
        }
    }

    # Load existing database password
    $passwordEntry = $container.Config.Env |
        Where-Object { $_ -like "POSTGRES_PASSWORD=*" } |
        Select-Object -First 1

    if (-not $passwordEntry) {
        throw "Database password not found"
    }

    $env:ORDYNEX_DB_PASSWORD = $passwordEntry.Substring(
        "POSTGRES_PASSWORD=".Length
    )

    # Verify PostgreSQL readiness
    $dbReady = $false

    for ($i = 1; $i -le 30; $i++) {
        docker exec ordynex-postgres pg_isready `
            -U ordynex_admin `
            -d ordynex_inventory | Out-Null

        if ($LASTEXITCODE -eq 0) {
            $dbReady = $true
            break
        }

        Start-Sleep -Seconds 2
    }

    if (-not $dbReady) {
        throw "PostgreSQL is not ready"
    }

    Write-Host "PostgreSQL is ready" -ForegroundColor Green

    # Verify Docker network
    docker network inspect ordynex-network | Out-Null

    if ($LASTEXITCODE -ne 0) {
        throw "ORDYNEX Docker network not found"
    }

    # Verify order service environment file
    if (-not (Test-Path ".\order-service-python\.env")) {
        throw "Order service .env file not found"
    }

    # Validate Compose configuration
    docker compose config --quiet

    if ($LASTEXITCODE -ne 0) {
        throw "Invalid Docker Compose configuration"
    }

    # Start inventory service
    docker compose up -d --no-build inventory-service

    if ($LASTEXITCODE -ne 0) {
        throw "Inventory service startup failed"
    }

    Wait-Endpoint `
        -Url "http://localhost:8081/actuator/health" `
        -Name "Inventory Service"

    # Start order service
    docker compose up -d --no-build order-service

    if ($LASTEXITCODE -ne 0) {
        throw "Order service startup failed"
    }

    Wait-Endpoint `
        -Url "http://localhost:8083/openapi.json" `
        -Name "Order Service"

    Write-Host ""
    docker compose ps

    Write-Host ""
    Write-Host "ORDYNEX STARTUP SUCCESSFUL" -ForegroundColor Green
    Write-Host "Inventory: http://localhost:8081"
    Write-Host "Order API: http://localhost:8083"
    Write-Host "Swagger:   http://localhost:8083/docs"
}
catch {
    Write-Host ""
    Write-Host "STARTUP FAILED: $_" -ForegroundColor Red
    exit 1
}
