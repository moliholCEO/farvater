param([ValidateSet('auto', 'http2', 'quic')][string] $Protocol = 'auto')

$ErrorActionPreference = 'Stop'
$labRoot = Split-Path -Parent $PSScriptRoot
$labLocal = Join-Path $labRoot '.local'
$labState = Join-Path $labLocal 'https-run.json'
$labPython = Join-Path $labRoot '.venv/Scripts/python.exe'
$labConnector = Join-Path $labLocal 'cloudflared.exe'
if (-not (Test-Path -LiteralPath $labConnector)) {
    $labConnector = (Get-Command cloudflared -ErrorAction Stop).Source
}
if (Test-Path -LiteralPath $labState) {
    throw 'Сначала остановите предыдущий запуск командой scripts/stop-https.ps1.'
}
if (-not (Test-Path -LiteralPath (Join-Path $labRoot 'dist/index.html'))) {
    throw 'Сначала соберите Frontend командой node build.cjs.'
}
New-Item -ItemType Directory -Force -Path $labLocal | Out-Null
$labOldPublic = $env:PUBLIC_HTTPS
$labOldHosts = $env:PUBLIC_HOSTS
$labTunnel = $null
$labApp = $null
Push-Location -LiteralPath $labRoot
try {
    $labPort = & $labPython -c "import os; from dotenv import load_dotenv, set_key; from secrets import token_hex; from pathlib import Path; env=Path('.env'); load_dotenv(env); secret=os.getenv('SECRET_KEY'); (set_key(env, 'SECRET_KEY', token_hex(32)) if not secret else None); print(int(os.getenv('BACKEND_PORT', '5517')))"
    if ($LASTEXITCODE -ne 0 -or $labPort -notmatch '^\d{1,5}$') { throw 'Проверьте настройки .env.' }
    if (Get-NetTCPConnection -LocalPort $labPort -State Listen -ErrorAction SilentlyContinue) {
        throw "Порт $labPort уже занят. Остановите локальный сервер Lab или выберите другой BACKEND_PORT."
    }
    & $labPython -m flask --app backend.main db-upgrade
    if ($LASTEXITCODE -ne 0) { throw 'Миграции базы данных завершились с ошибкой.' }
    $labLog = Join-Path $labLocal 'cloudflared.log'
    $labTunnelOptions = @{
        FilePath = $labConnector; WorkingDirectory = $labRoot; WindowStyle = 'Hidden'; PassThru = $true
        ArgumentList = @('tunnel', '--no-autoupdate', '--protocol', $Protocol, '--url', "http://127.0.0.1:$labPort")
        RedirectStandardError = $labLog
        RedirectStandardOutput = (Join-Path $labLocal 'cloudflared.stdout.log')
    }
    $labTunnel = Start-Process @labTunnelOptions
    $labUrl = $null
    for ($i = 0; $i -lt 50; $i++) {
        $labTunnel.Refresh()
        if ($labTunnel.HasExited) { break }
        Start-Sleep -Milliseconds 500
        $labMatch = [regex]::Match([string](Get-Content -LiteralPath $labLog -Raw), 'https://[a-z0-9-]+\.trycloudflare\.com')
        if ($labMatch.Success) { $labUrl = $labMatch.Value; break }
    }
    if (-not $labUrl) { throw "Quick Tunnel не выдал ссылку. Журнал: $labLog" }
    $env:PUBLIC_HOSTS = ([uri] $labUrl).Host
    $env:PUBLIC_HTTPS = '1'
    $labAppOptions = @{
        FilePath = $labPython; WorkingDirectory = $labRoot; WindowStyle = 'Hidden'; PassThru = $true
        ArgumentList = @('-m', 'backend.main')
        RedirectStandardError = (Join-Path $labLocal 'https-app.log')
        RedirectStandardOutput = (Join-Path $labLocal 'https-app.stdout.log')
    }
    $labApp = Start-Process @labAppOptions
    $labReady = $false
    for ($i = 0; $i -lt 16; $i++) {
        $labApp.Refresh()
        if ($labApp.HasExited) { break }
        try {
            $labHealth = Invoke-WebRequest "http://127.0.0.1:$labPort/api/auth/me" -TimeoutSec 2
            if ($labHealth.StatusCode -eq 200 -and $labHealth.Headers['Strict-Transport-Security']) {
                $labReady = $true
                break
            }
        } catch { Start-Sleep -Milliseconds 300 }
    }
    if (-not $labReady) { throw 'Сервер Waitress не запустился. Проверьте .local/https-app.log.' }
    $labReachable = $false
    for ($i = 0; $i -lt 14; $i++) {
        try {
            $labHealth = Invoke-WebRequest "$labUrl/api/auth/me" -TimeoutSec 2
            if ($labHealth.StatusCode -eq 200 -and $labHealth.Headers['Strict-Transport-Security']) {
                $labReachable = $true
                break
            }
        } catch { Start-Sleep -Seconds 1 }
    }
    if (-not $labReachable) { throw "Cloudflare выдал адрес, но HTTPS-проверка не прошла. Журнал: $labLog" }
    @{
        url = $labUrl
        port = [int] $labPort
        app = @{ id = $labApp.Id; start = $labApp.StartTime.ToUniversalTime().Ticks.ToString() }
        tunnel = @{ id = $labTunnel.Id; start = $labTunnel.StartTime.ToUniversalTime().Ticks.ToString() }
    } | ConvertTo-Json | Set-Content -LiteralPath $labState -Encoding UTF8
    $labUrl
} catch {
    if ($labTunnel -and -not $labTunnel.HasExited) { Stop-Process -Id $labTunnel.Id }
    if ($labApp -and -not $labApp.HasExited) { & taskkill.exe /PID $labApp.Id /T /F | Out-Null }
    throw
} finally {
    $env:PUBLIC_HTTPS = $labOldPublic
    $env:PUBLIC_HOSTS = $labOldHosts
    Pop-Location
}
