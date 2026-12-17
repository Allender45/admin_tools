import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { displayAppName } from '@/lib/appNames'

// Приём статистики от агента на ПК. Авторизация — по x-api-key,
// в proxy.ts этот POST открыт без сессии (как /api/requests от бота).
export async function POST(req: NextRequest) {
    try {
        const apiKey = req.headers.get('x-api-key')
        if (!process.env.APP_USAGE_API_KEY || apiKey !== process.env.APP_USAGE_API_KEY) {
            return NextResponse.json({ error: 'Недействительный API-ключ' }, { status: 401 })
        }

        const body = await req.json()
        const pcName = typeof body.pcName === 'string' ? body.pcName.trim() : ''
        const userName = typeof body.userName === 'string' ? body.userName.trim() : ''
        const samples = Array.isArray(body.samples) ? body.samples : []

        if (!pcName || !userName) {
            return NextResponse.json({ error: 'Обязательные поля: pcName, userName' }, { status: 400 })
        }
        if (samples.length === 0) {
            return NextResponse.json({ received: 0 })
        }

        const windowStart = new Date(body.windowStart)
        const windowEnd = new Date(body.windowEnd)
        if (isNaN(windowStart.getTime()) || isNaN(windowEnd.getTime())) {
            return NextResponse.json({ error: 'Некорректные windowStart/windowEnd' }, { status: 400 })
        }

        const rows = samples
            .filter((s: { appName?: unknown; runningSec?: unknown }) =>
                s && typeof s.appName === 'string' && s.appName.trim() !== '' && Number(s.runningSec) > 0)
            .map((s: { appName: string; runningSec: number; activeSec?: number }) => {
                const runningSec = Math.min(Math.round(Number(s.runningSec)), 24 * 3600)
                const activeSec = Math.max(0, Math.min(Math.round(Number(s.activeSec) || 0), runningSec))
                return {
                    pcName: pcName.slice(0, 100),
                    userName: userName.slice(0, 100),
                    appName: s.appName.trim().slice(0, 150),
                    windowStart,
                    windowEnd,
                    runningSec,
                    activeSec,
                }
            })

        if (rows.length > 0) {
            await prisma.appUsageSample.createMany({ data: rows })
        }
        return NextResponse.json({ received: rows.length }, { status: 201 })
    } catch (error) {
        console.error('[POST /api/app-usage]', error)
        return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
    }
}

// Агрегация за день: приложение -> суммарное время запуска и активности.
// GET /api/app-usage?date=YYYY-MM-DD&pc=...&user=...
export async function GET(req: NextRequest) {
    try {
        const sp = req.nextUrl.searchParams
        const dateStr = sp.get('date')
        const pcName = sp.get('pc')?.trim()
        const userName = sp.get('user')?.trim()

        const start = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
            ? new Date(`${dateStr}T00:00:00`)
            : new Date()
        start.setHours(0, 0, 0, 0)
        const end = new Date(start)
        end.setDate(end.getDate() + 1)

        const grouped = await prisma.appUsageSample.groupBy({
            by: ['appName'],
            where: {
                windowStart: { gte: start, lt: end },
                ...(pcName ? { pcName: { equals: pcName, mode: 'insensitive' as const } } : {}),
                ...(userName ? { userName: { equals: userName, mode: 'insensitive' as const } } : {}),
            },
            _sum: { runningSec: true, activeSec: true },
        })

        const apps = grouped
            .map(r => ({
                appName: r.appName,
                displayName: displayAppName(r.appName),
                runningSec: r._sum.runningSec ?? 0,
                activeSec: r._sum.activeSec ?? 0,
            }))
            .sort((a, b) => b.activeSec - a.activeSec || b.runningSec - a.runningSec)

        const y = start.getFullYear()
        const m = String(start.getMonth() + 1).padStart(2, '0')
        const d = String(start.getDate()).padStart(2, '0')
        return NextResponse.json({ apps, date: `${y}-${m}-${d}` })
    } catch (error) {
        console.error('[GET /api/app-usage]', error)
        return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
    }
}
