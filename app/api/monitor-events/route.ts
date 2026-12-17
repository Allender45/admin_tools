import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db'

// Приём событий мониторинга (проект «Безопасность»).
// Форвардится приёмником на DC. Авторизация — x-api-key (тот же APP_USAGE_API_KEY);
// POST открыт в proxy.ts без сессии.
//
// Форматы агентов:
//   процессы: { agent:'proc', pc:'PC-01', events:[{t, pc, type:'proc', user, name, pid, path}] }
//   браузер:  { agent:'browser', events:[{t, type:'tab-open'|'nav'|'tab-close', url, title, tabId}] }
// Приёмник может добавить src (IP источника) — используем как pcName, если pc нет.

const BROWSER_TYPES = new Set(['tab-open', 'nav', 'tab-close'])
const MAX_BATCH = 1000

interface RawEvent {
    t?: string
    pc?: string
    type?: string
    user?: string
    name?: string
    pid?: number
    path?: string
    url?: string
    title?: string
}

function parseEventTime(t: unknown): Date {
    const d = t ? new Date(String(t)) : new Date()
    return isNaN(d.getTime()) ? new Date() : d
}

export async function POST(req: NextRequest) {
    try {
        const apiKey = req.headers.get('x-api-key')
        if (!process.env.APP_USAGE_API_KEY || apiKey !== process.env.APP_USAGE_API_KEY) {
            return NextResponse.json({ error: 'Недействительный API-ключ' }, { status: 401 })
        }

        const body = await req.json().catch(() => null)
        if (!body || typeof body !== 'object') {
            return NextResponse.json({ error: 'Некорректный JSON' }, { status: 400 })
        }
        const agent = body.agent === 'proc' ? 'proc' : body.agent === 'browser' ? 'browser' : null
        if (!agent) {
            return NextResponse.json({ error: 'agent должен быть proc или browser' }, { status: 400 })
        }

        const events: RawEvent[] = Array.isArray(body.events) ? body.events.slice(0, MAX_BATCH) : []
        const srcPc = typeof body.pc === 'string' && body.pc.trim() ? body.pc.trim()
            : typeof body.src === 'string' && body.src.trim() ? body.src.trim()
            : 'unknown'

        const rows = events
            .filter(e => e && typeof e === 'object')
            .map(e => {
                const type = agent === 'proc' ? 'proc-start' : String(e.type ?? '')
                if (agent === 'browser' && !BROWSER_TYPES.has(type)) return null
                return {
                    pcName: String(e.pc || srcPc).slice(0, 100),
                    userName: e.user ? String(e.user).slice(0, 150) : null,
                    kind: agent,
                    type,
                    name: e.name ? String(e.name).slice(0, 255) : null,
                    path: e.path ? String(e.path) : null,
                    url: e.url ? String(e.url) : null,
                    title: e.title ? String(e.title) : null,
                    pid: typeof e.pid === 'number' ? e.pid : null,
                    eventTime: parseEventTime(e.t),
                }
            })
            .filter((r): r is NonNullable<typeof r> => r !== null)

        if (rows.length > 0) {
            await prisma.monitorEvent.createMany({ data: rows })
        }
        return NextResponse.json({ received: rows.length }, { status: 201 })
    } catch (error) {
        console.error('[POST /api/monitor-events]', error)
        return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
    }
}

// Лента событий за день: GET /api/monitor-events?date=YYYY-MM-DD&pc=...&kind=proc|browser&limit=500
export async function GET(req: NextRequest) {
    try {
        const sp = req.nextUrl.searchParams
        const dateStr = sp.get('date')
        const pcName = sp.get('pc')?.trim()
        const kind = sp.get('kind')
        const limit = Math.min(Math.max(Number(sp.get('limit')) || 500, 1), 2000)

        const start = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
            ? new Date(`${dateStr}T00:00:00`)
            : new Date()
        start.setHours(0, 0, 0, 0)
        const end = new Date(start)
        end.setDate(end.getDate() + 1)

        const events = await prisma.monitorEvent.findMany({
            where: {
                eventTime: { gte: start, lt: end },
                ...(pcName ? { pcName: { equals: pcName, mode: 'insensitive' as const } } : {}),
                ...(kind === 'proc' || kind === 'browser' ? { kind } : {}),
            },
            orderBy: { eventTime: 'desc' },
            take: limit,
        })

        return NextResponse.json({ events })
    } catch (error) {
        console.error('[GET /api/monitor-events]', error)
        return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
    }
}
