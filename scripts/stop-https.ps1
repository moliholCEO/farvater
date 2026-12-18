$ErrorActionPreference = 'Stop'
$labState = Join-Path (Split-Path -Parent $PSScriptRoot) '.local/https-run.json'
if (-not (Test-Path -LiteralPath $labState)) {
    Write-Output 'Активный запуск Lab не найден.'
    return
}
$labRun = Get-Content -LiteralPath $labState -Raw | ConvertFrom-Json
foreach ($labEntry in @($labRun.tunnel, $labRun.app)) {
    $labProcess = Get-Process -Id $labEntry.id -ErrorAction SilentlyContinue
    if ($labProcess -and $labProcess.StartTime.ToUniversalTime().Ticks.ToString() -eq $labEntry.start) {
        if ($labEntry.id -eq $labRun.app.id) {
            & taskkill.exe /PID $labProcess.Id /T /F
            if ($LASTEXITCODE -ne 0 -and (Get-Process -Id $labProcess.Id -ErrorAction SilentlyContinue)) {
                throw 'Сервер Lab не остановлен.'
            }
        } else {
            Stop-Process -Id $labProcess.Id
        }
    }
}
Remove-Item -LiteralPath $labState
Write-Output 'Сервер Lab и туннель остановлены.'
