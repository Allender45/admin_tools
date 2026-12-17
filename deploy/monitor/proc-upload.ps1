# Uploader: rotate spool, POST batches to receiver, delete on success. Runs every minute.
# Обновлено: добавлена авторизация по x-api-key (приёмник на DC требует ключ).
$spool = 'C:\MonitorAgent\spool'
$server = 'http://38.217.66.12:8080/event'
$apiKey = '74f54dacc63fcc19273f2b5878b854facf07f9a598a0d886'  # = APP_USAGE_API_KEY в .env admin_tools
$pc = $env:COMPUTERNAME
$log = 'C:\MonitorAgent\upload-error.log'

$cur = "$spool\proc.jsonl"
if ((Test-Path $cur) -and ((Get-Item $cur).Length -gt 0)) {
    $rot = "$spool\proc-{0}.jsonl" -f (Get-Date -Format 'yyyyMMddHHmmssfff')
    try { Rename-Item $cur $rot -ErrorAction Stop } catch {}
}

Get-ChildItem $spool -Filter 'proc-*.jsonl' -ErrorAction SilentlyContinue | ForEach-Object {
    try {
        $lines = Get-Content $_.FullName -Encoding UTF8 | Where-Object { $_.Trim() }
        if (-not $lines) { Remove-Item $_.FullName -Force; return }
        $body = '{"agent":"proc","pc":"' + $pc + '","events":[' + ($lines -join ',') + ']}'
        Invoke-RestMethod -Method Post -Uri $server -Body ([Text.Encoding]::UTF8.GetBytes($body)) `
            -ContentType 'application/json' -Headers @{ 'x-api-key' = $apiKey } -TimeoutSec 10 -ErrorAction Stop | Out-Null
        Remove-Item $_.FullName -Force
    } catch {
        Add-Content -Path $log -Value ("{0} {1}" -f (Get-Date), $_.Exception.Message) -ErrorAction SilentlyContinue
    }
}
