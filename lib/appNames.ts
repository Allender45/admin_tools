// Человекочитаемые имена приложений для статистики.
// Ключ — ProcessName в нижнем регистре (без расширения .exe).
const APP_NAMES: Record<string, string> = {
    telegram: 'Telegram',
    whatsapp: 'WhatsApp',
    chrome: 'Google Chrome',
    msedge: 'Microsoft Edge',
    firefox: 'Mozilla Firefox',
    opera: 'Opera',
    browser: 'Яндекс Браузер',
    winword: 'Microsoft Word',
    excel: 'Microsoft Excel',
    powerpnt: 'Microsoft PowerPoint',
    outlook: 'Microsoft Outlook',
    onenote: 'OneNote',
    teams: 'Microsoft Teams',
    '1cv8': '1С:Предприятие',
    '1cv8c': '1С:Предприятие (тонкий клиент)',
    code: 'VS Code',
    devenv: 'Visual Studio',
    explorer: 'Проводник',
    notepad: 'Блокнот',
    mspaint: 'Paint',
    calculatorapp: 'Калькулятор',
    calc: 'Калькулятор',
    acrobat: 'Adobe Acrobat',
    acrord32: 'Adobe Acrobat Reader',
    zoom: 'Zoom',
    discord: 'Discord',
    slack: 'Slack',
    vlc: 'VLC',
    spotify: 'Spotify',
    powershell: 'PowerShell',
    pwsh: 'PowerShell',
    cmd: 'Командная строка',
    windowsterminal: 'Терминал Windows',
    putty: 'PuTTY',
}

export function displayAppName(processName: string): string {
    return APP_NAMES[processName.toLowerCase()] ?? processName
}
