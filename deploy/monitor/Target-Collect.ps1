$ErrorActionPreference = 'Continue'
# Пароль в скрипте не храним: '*' — net use спросит пароль интерактивно.
net use '\\DC\C$' /user:'RAZ\Администратор' * | Out-Null
$dst = '\\DC\C$\Temp\BrowserTest'
New-Item -Path $dst -ItemType Directory -Force | Out-Null

$profile = 'C:\Users\Администратор\AppData\Local\Google\Chrome\User Data\Default'

function Copy-Shared([string]$src, [string]$dstFile) {
    try {
        $in = [System.IO.File]::Open($src, 'Open', 'Read', 'ReadWrite')
        $out = [System.IO.File]::Create($dstFile)
        $in.CopyTo($out)
        $out.Close(); $in.Close()
    } catch {
        "FAIL $src : $($_.Exception.Message)" | Out-File "$dst\errors.txt" -Append
    }
}

Copy-Shared "$profile\History" "$dst\History"
Get-ChildItem "$profile\Sessions" -File -ErrorAction SilentlyContinue | ForEach-Object {
    Copy-Shared $_.FullName (Join-Path $dst $_.Name)
}
net use '\\DC\C$' /delete | Out-Null
