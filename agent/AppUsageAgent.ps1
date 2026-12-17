# AppUsageAgent.ps1 — агент сбора статистики запущенных приложений (прототип).
#
# Принцип: раз в $PollSeconds секунд смотрит список процессов и активное окно,
# накапливает два счётчика по каждому процессу:
#   runningSec — процесс существовал (в т.ч. свёрнутый / в трее);
#   activeSec  — окно процесса было на переднем плане И пользователь не в простое
#                (нет ввода с клавиатуры/мыши дольше $IdleThresholdSeconds — не считается).
# Раз в $FlushSeconds накопленное отправляется пачкой в админку (POST /api/app-usage).
# Если отправка не удалась — данные НЕ теряются, уйдут со следующей пачкой.
#
# ЗАПУСК ДЛЯ ТЕСТА (в обычной сессии пользователя, НЕ от SYSTEM —
# иначе активное окно и простой определить нельзя):
#   powershell -ExecutionPolicy Bypass -File .\AppUsageAgent.ps1
# Остановить: Ctrl+C. Автозапуск на постоянку: задача в планировщике «при входе пользователя».

# ============================ НАСТРОЙКИ ============================
$ServerUrl            = 'http://38.217.66.20:84'   # адрес админки (виртуалка с проектом)
$ApiKey               = '74f54dacc63fcc19273f2b5878b854facf07f9a598a0d886'  # = APP_USAGE_API_KEY в .env сервера
$PollSeconds          = 5    # как часто опрашивать процессы/окно
$FlushSeconds         = 300   # как часто отправлять накопленное на сервер
$IdleThresholdSeconds = 300   # простой без ввода, после которого «активность» не идёт
# ==================================================================

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class AppUsageWin32 {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
    [StructLayout(LayoutKind.Sequential)]
    public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
    public static uint GetIdleSeconds() {
        LASTINPUTINFO li = new LASTINPUTINFO();
        li.cbSize = (uint)Marshal.SizeOf(li);
        GetLastInputInfo(ref li);
        // TickCount и dwTime — мс с загрузки; unchecked — на случай переполнения uint
        return (uint)unchecked(Environment.TickCount - (int)li.dwTime) / 1000;
    }
}
"@

$stats = @{}                 # ProcessName -> @{ running = int; active = int }
$windowStart = Get-Date      # начало накапливаемого окна
$lastFlush = Get-Date

Write-Host "AppUsageAgent: опрос каждые $PollSeconds c, отправка каждые $FlushSeconds c на $ServerUrl" -ForegroundColor Green

while ($true) {
    $now = Get-Date

    # Все живые процессы (ProcessName без расширения: "Telegram", "chrome", ...)
    $running = @{}
    foreach ($p in Get-Process) {
        if ($p.ProcessName) { $running[$p.ProcessName] = $true }
    }

    # Процесс, владеющий окном на переднем плане
    $fgPid = 0
    [AppUsageWin32]::GetWindowThreadProcessId([AppUsageWin32]::GetForegroundWindow(), [ref]$fgPid) | Out-Null
    $fgName = $null
    if ($fgPid -ne 0) {
        try { $fgName = (Get-Process -Id $fgPid -ErrorAction Stop).ProcessName } catch { $fgName = $null }
    }
    $isActive = ($fgName -ne $null) -and ([AppUsageWin32]::GetIdleSeconds() -lt $IdleThresholdSeconds)

    foreach ($name in $running.Keys) {
        if (-not $stats.ContainsKey($name)) { $stats[$name] = @{ running = 0; active = 0 } }
        $stats[$name].running += $PollSeconds
        if ($isActive -and $name -eq $fgName) { $stats[$name].active += $PollSeconds }
    }

    if ((New-TimeSpan -Start $lastFlush -End $now).TotalSeconds -ge $FlushSeconds) {
        $samples = @()
        foreach ($name in $stats.Keys) {
            $samples += @{
                appName    = $name
                runningSec = [int]$stats[$name].running
                activeSec  = [int]$stats[$name].active
            }
        }

        if ($samples.Count -gt 0) {
            $body = @{
                pcName      = $env:COMPUTERNAME
                userName    = $env:USERNAME
                windowStart = $windowStart.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
                windowEnd   = $now.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
                samples     = $samples
            } | ConvertTo-Json -Depth 5 -Compress

            try {
                $resp = Invoke-RestMethod -Uri "$ServerUrl/api/app-usage" -Method Post `
                    -Body $body -ContentType 'application/json; charset=utf-8' `
                    -Headers @{ 'x-api-key' = $ApiKey } -TimeoutSec 30
                Write-Host "$($now.ToString('HH:mm:ss')) отправлено: $($resp.received) приложений"
                $stats = @{}            # очищаем только после успешной отправки
                $windowStart = $now
            } catch {
                Write-Warning "$($now.ToString('HH:mm:ss')) не отправлено ($($_.Exception.Message)); данные сохранены до следующей пачки"
            }
        }
        $lastFlush = $now
    }

    Start-Sleep -Seconds $PollSeconds
}
