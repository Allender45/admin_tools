$ErrorActionPreference = 'Continue'
$dst = 'C:\Temp\BrowserTest'
New-Item -Path $dst -ItemType Directory -Force | Out-Null

# Пароль в скрипте не храним: '*' — net use спросит пароль интерактивно.
# Скрипт должен запускаться под учёткой с правами администратора на целевом ПК.
net use '\\38.217.56.102\C$' /user:'RAZ\Администратор' * 2>&1 | Out-String | Write-Output

$profile = '\\38.217.56.102\C$\Users\Администратор\AppData\Local\Google\Chrome\User Data\Default'
"Profile exists: " + (Test-Path $profile)

function Copy-Shared([string]$src, [string]$dstFile) {
    try {
        $in = [System.IO.File]::Open($src, 'Open', 'Read', 'ReadWrite')
        $out = [System.IO.File]::Create($dstFile)
        $in.CopyTo($out)
        $out.Close(); $in.Close()
        "OK $src -> $([math]::Round((Get-Item $dstFile).Length/1KB)) KB"
    } catch {
        "FAIL $src : $($_.Exception.Message)"
    }
}

Copy-Shared "$profile\History" "$dst\History"
$sessDir = "$profile\Sessions"
if (Test-Path $sessDir) {
    Get-ChildItem $sessDir -File | ForEach-Object { Copy-Shared $_.FullName (Join-Path $dst $_.Name) }
} else { "NO Sessions dir" }

net use '\\38.217.56.102\C$' /delete 2>&1 | Out-String | Write-Output
Get-ChildItem $dst | Select-Object Name, Length
