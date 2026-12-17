# Monitor receiver on DC. Listens :8080.
# Обновлено:
#   1) POST /event требует заголовок x-api-key;
#   2) события СРАЗУ форвардятся в admin_tools (Postgres), а не складываются в JSONL;
#   3) если admin_tools недоступен — событие сохраняется в локальный JSONL (резерв),
#      агенты при этом получают успех и не копят спул;
#   4) GET /ext/* — без изменений (раздача расширения для force-install).
$root = 'C:\Monitor'
New-Item -Path "$root\events" -ItemType Directory -Force | Out-Null
New-Item -Path "$root\ext" -ItemType Directory -Force | Out-Null

$adminApi = 'http://38.217.66.20:84/api/monitor-events'
$apiKey = '74f54dacc63fcc19273f2b5878b854facf07f9a598a0d886'  # = APP_USAGE_API_KEY в .env admin_tools

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://+:8080/')
$listener.Start()
"listening"

while ($listener.IsListening) {
    try { $ctx = $listener.GetContext() } catch { break }
    $req = $ctx.Request; $resp = $ctx.Response
    try {
        $path = $req.Url.LocalPath
        Add-Content -Path "$root\requests.log" -Value ("{0} {1} {2} {3}" -f (Get-Date -Format 'HH:mm:ss'), $req.RemoteEndPoint.Address, $req.HttpMethod, $path) -ErrorAction SilentlyContinue
        if ($req.HttpMethod -eq 'POST' -and $path -eq '/event') {
            if ($req.Headers['x-api-key'] -ne $apiKey) {
                $resp.StatusCode = 401
                $buf = [Text.Encoding]::UTF8.GetBytes('{"error":"unauthorized"}')
            } else {
                $reader = New-Object System.IO.StreamReader($req.InputStream, $req.ContentEncoding)
                $body = $reader.ReadToEnd(); $reader.Close()

                # Добавляем src (IP отправителя) в JSON — для браузерных событий,
                # у которых нет имени ПК
                $srcIp = $req.RemoteEndPoint.Address.ToString()
                $bodyWithSrc = $body -replace '^\s*\{', ('{ "src":"' + $srcIp + '", ')

                try {
                    Invoke-RestMethod -Method Post -Uri $adminApi `
                        -Body ([Text.Encoding]::UTF8.GetBytes($bodyWithSrc)) `
                        -ContentType 'application/json' -Headers @{ 'x-api-key' = $apiKey } `
                        -TimeoutSec 15 -ErrorAction Stop | Out-Null
                    $buf = [Text.Encoding]::UTF8.GetBytes('{"ok":1}')
                } catch {
                    # Резерв: admin_tools недоступен — пишем локально, ничего не теряем
                    $day = Get-Date -Format 'yyyy-MM-dd'
                    $wrap = '{"recv":"' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '","src":"' + $srcIp + '","data":' + $body + '}'
                    Add-Content -Path "$root\events\$day.jsonl" -Value $wrap -Encoding UTF8
                    Add-Content -Path "$root\forward-error.log" -Value ("{0} {1}" -f (Get-Date), $_.Exception.Message) -ErrorAction SilentlyContinue
                    $buf = [Text.Encoding]::UTF8.GetBytes('{"ok":1,"queued":1}')
                }
            }
        }
        elseif ($req.HttpMethod -eq 'GET' -and $path -like '/ext/*') {
            $f = Join-Path "$root\ext" ($path.Substring(5) -replace '/','\')
            if (Test-Path $f -PathType Leaf) {
                $buf = [System.IO.File]::ReadAllBytes($f)
                if ($f -like '*.xml') { $resp.ContentType = 'text/xml' }
                elseif ($f -like '*.crx') { $resp.ContentType = 'application/x-chrome-extension' }
            } else { $resp.StatusCode = 404; $buf = [Text.Encoding]::UTF8.GetBytes('nf') }
        }
        else {
            $buf = [Text.Encoding]::UTF8.GetBytes('monitor ok')
        }
        $resp.ContentLength64 = $buf.Length
        $resp.OutputStream.Write($buf, 0, $buf.Length)
    } catch {}
    $resp.Close()
}
