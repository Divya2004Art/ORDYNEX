$ErrorActionPreference = "Stop"

Push-Location $PSScriptRoot

try {

    Write-Host "=== ORDYNEX PORTABLE DEPLOYMENT ===" -ForegroundColor Cyan

    docker info --format "{{.ServerVersion}}" | Out-Null

    if ($LASTEXITCODE -ne 0) {
        throw "Start Docker Desktop before running this script."
    }

    $envPath = Join-Path $PSScriptRoot "deploy\demo\.env"

    if (-not (Test-Path $envPath)) {

        git check-ignore --quiet deploy/demo/.env

        if ($LASTEXITCODE -ne 0) {
            throw "Demo environment file is not protected by Git ignore rules."
        }

        $password = [guid]::NewGuid().ToString("N") +
                    [guid]::NewGuid().ToString("N")

        $utf8 = New-Object System.Text.UTF8Encoding($false)

        [System.IO.File]::WriteAllText(
            $envPath,
            "ORDYNEX_DEMO_DB_PASSWORD=$password",
            $utf8
        )

        Write-Host "Local demo credentials generated securely."
    }

    docker compose -f compose.demo.yaml --env-file $envPath config --quiet

    if ($LASTEXITCODE -ne 0) {
        throw "Invalid Docker Compose configuration."
    }

    docker compose -f compose.demo.yaml --env-file $envPath up -d --build

    if ($LASTEXITCODE -ne 0) {
        throw "Deployment failed. Check container logs."
    }

    docker compose -f compose.demo.yaml --env-file $envPath ps -a

    Write-Host ""
    Write-Host "ORDYNEX DEMO DEPLOYMENT STARTED" -ForegroundColor Green
    Write-Host "Dashboard: http://localhost:5174"

} finally {
    Pop-Location
}
