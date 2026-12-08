'use client'

// ============================================================
// BTC NEXUS — dashboard shell (Phase 2b Wave 1).
//
// The 2386-line monolith was decomposed: shared logic -> src/lib/dashboard.ts,
// reusable inline helpers -> src/components/legacy, each tab -> src/tabs/*.
// This shell keeps the original state + 60s fetch loop + refresh logic intact,
// and swaps the inline header/tab-bar chrome for the ui/ <Header> + <Tabs>.
// ============================================================

import { useState, useEffect, useCallback } from 'react'
import {
  ChartLineUp,
  Pulse,
  Waveform,
  ArrowsLeftRight,
  Globe,
  ClockCounterClockwise,
  Flame,
  ChartBar,
  Crosshair,
  TrendUp,
  Robot,
  type Icon,
} from '@phosphor-icons/react'
import { Header, Tabs, ErrorState, MetricSkeleton, TableSkeleton, type TabItem } from '@/components/ui'
import { fetchLatest } from '../lib/api'
import { TABS } from '../lib/dashboard'

import { TabOverview } from '../tabs/TabOverview'
import { TabFROI } from '../tabs/TabFROI'
import { TabVol } from '../tabs/TabVol'
import { TabFlow } from '../tabs/TabFlow'
import { TabMacro } from '../tabs/TabMacro'
import { TabHistory } from '../tabs/TabHistory'
import { TabLiq } from '../tabs/TabLiq'
import { TabTech } from '../tabs/TabTech'
import { TabLiqMap } from '../tabs/TabLiqMap'
import { TabChanges } from '../tabs/TabChanges'
import { AiTradeTab } from '../tabs/AiTradeTab'

// Phosphor icon per tab id (no emoji / no em-dash per house rules).
const TAB_ICONS: Record<string, Icon> = {
  overview: ChartLineUp,
  fr:       Pulse,
  vol:      Waveform,
  flow:     ArrowsLeftRight,
  macro:    Globe,
  history:  ClockCounterClockwise,
  liq:      Flame,
  tech:     ChartBar,
  liqmap:   Crosshair,
  changes:  TrendUp,
  ai_trade: Robot,
}

export default function Page() {
  const [data, setData]           = useState<any>(null)
  const [tab, setTab]             = useState<string>('overview')
  const [lastUpdate, setLastUpdate] = useState('')
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState(false)
  // Epoch ms of the snapshot's own collection time (data.timestamp, set by
  // the collector every 5 min). Distinct from the browser fetch time: if the
  // collector stalls, fetches keep succeeding with an old snapshot, and only
  // this value reveals the data is stale.
  const [dataTs, setDataTs]       = useState<number | null>(null)

  // Refresh policy:
  // - `loading` is only raised for the initial load and manual refreshes, so
  //   the 60s background tick no longer flips the header LIVE indicator off
  //   or disables the refresh button every minute.
  // - A failed fetch (fetchLatest returns null) is surfaced via `error`
  //   instead of silently blanking the board to "---"/"—": with no data we
  //   show a full ErrorState; with stale data we keep the board and show a
  //   compact stale-data banner with retry.
  const refresh = useCallback(async (opts?: { manual?: boolean }) => {
    // Initial load is covered by the useState(true) initializer.
    if (opts?.manual) setLoading(true)
    const d = await fetchLatest()
    if (d) {
      setData(d)
      // Show the DATA's collection time, not the fetch time, so a stalled
      // collector can never make old numbers look freshly updated.
      const tsMs = d.timestamp ? Date.parse(d.timestamp) : NaN
      if (!Number.isNaN(tsMs)) {
        setDataTs(tsMs)
        setLastUpdate(new Date(tsMs).toLocaleTimeString('ja-JP'))
      } else {
        setDataTs(null)
        setLastUpdate(new Date().toLocaleTimeString('ja-JP'))
      }
      setError(false)
    } else {
      setError(true)
    }
    setLoading(false)
  }, [])

  const manualRefresh = useCallback(() => { void refresh({ manual: true }) }, [refresh])

  useEffect(() => {
    void refresh({ manual: true })
    const t = setInterval(() => { void refresh() }, 60000)
    return () => clearInterval(t)
  }, [refresh])

  const d    = data || {}
  const tech = d.technical || {}

  // Collector cadence is 5 min; beyond ~12 min the snapshot counts as stale
  // (two missed cycles + jitter). Recomputed on every refresh tick.
  const stale = dataTs != null && Date.now() - dataTs > 12 * 60 * 1000
  const staleMin = dataTs != null ? Math.floor((Date.now() - dataTs) / 60000) : 0

  // Render the active tab's body. Only the active tab mounts (Tabs renders
  // activeItem.content), matching the original `{tab === N && <TabX/>}`.
  const bodyFor = (id: string) => {
    switch (id) {
      case 'overview': return <TabOverview d={d} tech={tech} />
      case 'fr':       return <TabFROI d={d} />
      case 'vol':      return <TabVol d={d} />
      case 'flow':     return <TabFlow d={d} />
      case 'macro':    return <TabMacro d={d} />
      case 'history':  return <TabHistory />
      case 'liq':      return <TabLiq d={d} />
      case 'tech':     return <TabTech d={d} />
      case 'liqmap':   return <TabLiqMap d={d} />
      case 'changes':  return <TabChanges d={d} />
      case 'ai_trade': return <AiTradeTab />
      default:         return null
    }
  }

  const tabItems: TabItem[] = TABS.map(t => {
    const I = TAB_ICONS[t.id]
    return {
      id: t.id,
      label: t.label,
      icon: I ? <I size={14} weight="light" /> : undefined,
      content: t.id === tab ? bodyFor(t.id) : null,
    }
  })

  return (
    <div className="grain-overlay-host">
      <div className="grain-overlay" aria-hidden />

      <Header
        price={d.btc_price ?? null}
        live={data != null && !error}
        lastUpdated={loading && !lastUpdate ? '更新中' : lastUpdate}
        onRefresh={manualRefresh}
        refreshing={loading}
      />

      <main className="mx-auto w-full max-w-[1400px] px-2 pb-10 md:px-3">
        {error && !data ? (
          /* First load failed: explain and offer retry instead of a board of dashes. */
          <div className="glass-card mt-3 px-4">
            <ErrorState
              lastUpdated={lastUpdate || undefined}
              onRetry={manualRefresh}
              retrying={loading}
            />
          </div>
        ) : loading && !data ? (
          /* First load in progress: shape-matched skeletons, not a blank board. */
          <div className="pt-3" aria-busy="true">
            <div className="grid-4">
              <MetricSkeleton />
              <MetricSkeleton />
              <MetricSkeleton />
              <MetricSkeleton />
            </div>
            <div className="glass-card mt-3 px-4 py-3">
              <TableSkeleton rows={6} cols={4} />
            </div>
          </div>
        ) : (
          <>
            {error && data && (
              /* Background refresh failed: keep the (stale) board, say so, offer retry. */
              <div className="glass-card mt-3 px-4">
                <ErrorState
                  compact
                  title="最新のデータを取得できませんでした"
                  message="表示中の数値は前回取得したものです。"
                  lastUpdated={lastUpdate || undefined}
                  onRetry={manualRefresh}
                  retrying={loading}
                />
              </div>
            )}
            {stale && !error && (
              /* Collector stall: fetch succeeded but the snapshot itself is old. */
              <div
                role="status"
                className="mt-3 flex items-center gap-2 rounded-panel border px-4 py-2.5 text-2xs"
                style={{ background: 'var(--accent-soft)', borderColor: 'rgba(247,147,26,0.34)', color: 'var(--text-dim)' }}
              >
                <span aria-hidden style={{ color: 'var(--accent)' }}>●</span>
                <span>
                  データ収集が遅延しています（最終データ: {lastUpdate}、約{staleMin}分前）。表示中の数値は古い可能性があります。
                </span>
              </div>
            )}
            <Tabs
              items={tabItems}
              value={tab}
              onChange={setTab}
              sticky
              stickyOffset={52}
              ariaLabel="ダッシュボード タブ"
              className="pt-3"
            />
            {/* Data provenance: sources + cadence, so viewers can judge credibility. */}
            <p className="mt-6 text-center text-2xs leading-relaxed text-muted2">
              データ出典: Binance・Bybit・OKX など主要取引所の公開API / CoinGecko / Deribit / mempool.space / DefiLlama（5分ごとに自動収集）
              {lastUpdate && <> ・ データ時刻: {lastUpdate}</>}
            </p>
          </>
        )}
      </main>
    </div>
  )
}
