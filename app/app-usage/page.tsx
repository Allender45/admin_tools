'use client'

import { useCallback, useEffect, useState } from 'react'

interface AppStat {
    appName: string
    displayName: string
    runningSec: number
    activeSec: number
}

function formatDuration(sec: number): string {
    if (sec <= 0) return '—'
    if (sec < 60) return '< 1 мин'
    const h = Math.floor(sec / 3600)
    const m = Math.floor((sec % 3600) / 60)
    if (h === 0) return `${m} мин`
    return m > 0 ? `${h} ч ${m} мин` : `${h} ч`
}

function todayLocal(): string {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function AppUsagePage() {
    const [date, setDate] = useState(todayLocal())
    const [pc, setPc] = useState('')
    const [user, setUser] = useState('')
    const [apps, setApps] = useState<AppStat[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const load = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            const params = new URLSearchParams({ date })
            if (pc.trim()) params.set('pc', pc.trim())
            if (user.trim()) params.set('user', user.trim())
            const res = await fetch(`/api/app-usage?${params}`)
            const data = await res.json()
            if (!res.ok) throw new Error(data.error ?? 'Ошибка сервера')
            setApps(data.apps)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }, [date, pc, user])

    useEffect(() => {
        // Первичная загрузка за сегодня; setState — только асинхронно, в .then
        let cancelled = false
        fetch(`/api/app-usage?date=${todayLocal()}`)
            .then(async res => {
                const data = await res.json()
                if (!res.ok) throw new Error(data.error ?? 'Ошибка сервера')
                return data
            })
            .then(data => { if (!cancelled) { setApps(data.apps); setLoading(false) } })
            .catch(e => { if (!cancelled) { setError(e.message); setLoading(false) } })
        return () => { cancelled = true }
    }, [])

    return (
        <div className="card">
            <div className="card-header">
                <h3 className="card-title">Статистика запущенных приложений</h3>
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
                        <label className="form-label mb-1">Пользователь</label>
                        <input type="text" className="form-control" placeholder="Все" value={user}
                               onChange={(e) => setUser(e.target.value)}/>
                    </div>
                    <div className="col-auto">
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? 'Загрузка...' : 'Показать'}
                        </button>
                    </div>
                </form>

                {error && <div className="alert alert-danger py-2">{error}</div>}

                {!loading && !error && apps.length === 0 && (
                    <p className="text-muted">Данных за выбранный день нет.</p>
                )}

                {apps.length > 0 && (
                    <table className="table table-striped table-hover">
                        <thead>
                        <tr>
                            <th>Приложение</th>
                            <th style={{width: 200}}>Активное время</th>
                            <th style={{width: 200}}>Всего запущено</th>
                        </tr>
                        </thead>
                        <tbody>
                        {apps.map(a => (
                            <tr key={a.appName}>
                                <td>{a.displayName}</td>
                                <td>{formatDuration(a.activeSec)}</td>
                                <td>{formatDuration(a.runningSec)}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                )}
                <small className="text-muted">
                    Активное время — окно приложения было на переднем плане, а пользователь не в простое
                    (больше 5 минут без ввода — не считается). Всего запущено — процесс существовал,
                    даже в свёрнутом виде.
                </small>
            </div>
        </div>
    )
}
