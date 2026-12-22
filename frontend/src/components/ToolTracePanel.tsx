import { useState } from 'react'
import { Activity, AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, ShieldBan, Wrench } from 'lucide-react'
import type { ToolTraceEntry } from '../types'

export function ToolTracePanel({ entries }: { entries: ToolTraceEntry[] }) {
  const [expanded, setExpanded] = useState<number | null>(null)

  return (
    <div className="flex flex-col rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3 bg-stone-50/70">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-700">
          <Activity className="h-3.5 w-3.5 text-brand-600" />
          Tool-Call Trace
        </div>
        <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
          {entries.length} call{entries.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="max-h-64 overflow-y-auto p-3 space-y-2">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-stone-400">
            <Wrench className="h-5 w-5 mb-1.5 opacity-60" />
            <p>MCP tool calls will appear here live</p>
          </div>
        ) : (
          entries.map((entry, idx) => {
            const isOpen = expanded === idx
            const badge =
              entry.status === 'ok' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              ) : entry.status === 'blocked' ? (
                <ShieldBan className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
              )
            return (
              <div
                key={`${entry.tool}-${idx}`}
                className={`rounded-xl border text-xs overflow-hidden transition ${
                  entry.status === 'blocked'
                    ? 'border-amber-200 bg-amber-50/50'
                    : entry.status === 'error'
                      ? 'border-red-200 bg-red-50/50'
                      : 'border-stone-200 bg-stone-50/50'
                }`}
              >
                <button
                  onClick={() => setExpanded(isOpen ? null : idx)}
                  className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-white/60"
                >
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-stone-400 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 text-stone-400 shrink-0" />}
                  {badge}
                  <code className="font-mono font-semibold text-stone-800 truncate">{entry.tool}</code>
                  <span className="ml-auto shrink-0 text-[10px] text-stone-500">{entry.duration_ms}ms</span>
                </button>
                {entry.summary && (
                  <p className="px-3 pb-2 text-[11px] text-stone-600 leading-snug">{entry.summary}</p>
                )}
                {isOpen && (
                  <div className="border-t border-stone-200/70 bg-stone-900 p-2.5 text-[10px] font-mono text-stone-200 overflow-x-auto space-y-1.5">
                    <div>
                      <span className="text-brand-500">args: </span>
                      {JSON.stringify(entry.arguments)}
                    </div>
                    {entry.result_preview !== undefined && (
                      <div>
                        <span className="text-emerald-400">result: </span>
                        {JSON.stringify(entry.result_preview)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
