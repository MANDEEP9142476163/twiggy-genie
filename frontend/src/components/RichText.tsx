import React from 'react'

/** Minimal safe inline formatter (**bold**, `code`, bullet lists) with no dangerouslySetInnerHTML. */
export function RichText({ text }: { text: string }) {
  const lines = text.split('\n')

  const renderInline = (line: string, keyPrefix: string): React.ReactNode[] => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={`${keyPrefix}-${i}`} className="font-semibold text-stone-900">
            {tok.slice(2, -2)}
          </strong>
        )
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return (
          <code
            key={`${keyPrefix}-${i}`}
            className="rounded bg-stone-200/80 px-1 py-0.5 font-mono text-[11px] text-stone-800"
          >
            {tok.slice(1, -1)}
          </code>
        )
      }
      return <React.Fragment key={`${keyPrefix}-${i}`}>{tok}</React.Fragment>
    })
  }

  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={idx} className="h-1" />
        if (trimmed.startsWith('- ')) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
              <span>{renderInline(trimmed.slice(2), `b-${idx}`)}</span>
            </div>
          )
        }
        return <p key={idx}>{renderInline(line, `p-${idx}`)}</p>
      })}
    </div>
  )
}
