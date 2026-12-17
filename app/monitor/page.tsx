'use client'

import { useCallback, useEffect, useState } from 'react'

interface MonitorEvent {
    id: number
    pcName: string
    userName: string | null
    kind: 'proc' | 'browser'
    type: string
    name: string | null
    path: string | null
    url: string | null
    title: string | null
    pid: number | null
    eventTime: string
}

const TYPE_LABELS: Record<string, string> = {
    'proc-start': 'Запуск процесса',
    'tab-open': 'Открыта вкладка',
    'nav': 'Переход по URL',
    'tab-close': 'Закрыта вкладка',
}

function todayLocal(): string {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatTime(iso: string): string {
    return new Date(iso).toLocaleTimeString('ru-RU')
}

export default function MonitorPage() {
    const [date, setDate] = useState(todayLocal())
    const [pc, setPc] = useState('')
    const [kind, setKind] = useState('')
    const [events, setEvents] = useState<MonitorEvent[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const load = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            const params = new URLSearchParams({ date })
            if (pc.trim()) params.set('pc', pc.trim())
            if (kind) params.set('kind', kind)
            const res = await fetch(`/api/monitor-events?${params}`)
            const data = await res.json()
            if (!res.ok) throw new Error(data.error ?? 'Ошибка сервера')
            setEvents(data.events)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }, [date, pc, kind])

    useEffect(() => {
        // Первичная загрузка за сегодня; setState — только асинхронно, в .then
        let cancelled = false
        fetch(`/api/monitor-events?date=${todayLocal()}`)
            .then(async res => {
                const data = await res.json()
                if (!res.ok) throw new Error(data.error ?? 'Ошибка сервера')
                return data
            })
            .then(data => { if (!cancelled) { setEvents(data.events); setLoading(false) } })
            .catch(e => { if (!cancelled) { setError(e.message); setLoading(false) } })
        return () => { cancelled = true }
    }, [])

    return (
        <div className="card">
            <div className="card-header">
                <h3 className="card-title">События мониторинга (процессы и вкладки браузера)</h3>
            </div>
            <div className="card-body">
                <form className="row g-2 align-items-end mb-3" onSubmit={(e) => { e.preventDefault(); load() }}>
                    <div className="col-auto">
                        <label className="form-label mb-1">Дата</label>
                        <input type="date" className="form-control" value={date}
                               onChange={(e) => setDate(e.target.value)}/>
                    </div>
                    <div className="col-auto">
                        <label className="form-label mb-1">Компьютер</label>
                        <input type="text" className="form-control" placeholder="Все" value={pc}
                               onChange={(e) => setPc(e.target.value)}/>
                    </div>
                    <div className="col-auto">
                        <label className="form-label mb-1">Источник</label>
                        <select className="form-select" value={kind} onChange={(e) => setKind(e.target.value)}>
                            <option value="">Все</option>
                            <option value="proc">Процессы</option>
                            <option value="browser">Браузер</option>
                        </select>
                    </div>
                    <div className="col-auto">
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? 'Загрузка...' : 'Показать'}
                        </button>
                    </div>
                </form>

                {error && <div className="alert alert-danger py-2">{error}</div>}

                {!loading && !error && events.length === 0 && (
                    <p className="text-muted">Событий за выбранный день нет.</p>
                )}

                {events.length > 0 && (
                    <div className="table-responsive">
                        <table className="table table-striped table-hover">
                            <thead>
                            <tr>
                                <th style={{width: 100}}>Время</th>
                                <th style={{width: 150}}>Тип</th>
                                <th style={{width: 140}}>Компьютер</th>
                                <th style={{width: 160}}>Пользователь</th>
                                <th>Детали</th>
                            </tr>
                            </thead>
                            <tbody>
                            {events.map(e => (
                                <tr key={e.id}>
                                    <td className="font-monospace">{formatTime(e.eventTime)}</td>
                                    <td>
                                        <span className={`badge ${e.kind === 'proc' ? 'text-bg-secondary' : 'text-bg-info'}`}>
                                            {TYPE_LABELS[e.type] ?? e.type}
                                        </span>
                                    </td>
                                    <td>{e.pcName}</td>
                                    <td>{e.userName ?? '—'}</td>
                                    <td style={{wordBreak: 'break-all'}}>
                                        {e.kind === 'proc' ? (
                                            <>
                                                <strong>{e.name}</strong>
                                                {e.pid != null && <span className="text-muted"> (PID {e.pid})</span>}
                                                {e.path && <div><small className="text-muted">{e.path}</small></div>}
                                            </>
                                        ) : (
                                            <>
                                                {e.title && <div><strong>{e.title}</strong></div>}
                                                {e.url
                                                    ? <a href={e.url} target="_blank" rel="noreferrer"><small>{e.url}</small></a>
                                                    : <span className="text-muted">—</span>}
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <small className="text-muted">Показаны последние 500 событий за день.</small>
            </div>
        </div>
    )
}
