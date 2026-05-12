import { MoonStar, SunMedium } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'

export default function TopBar() {
  const { theme, toggleTheme } = useTheme()

  return (
    <header
      className="h-12 flex items-center justify-between px-4 flex-shrink-0"
      style={{
        borderBottom: '1px solid var(--border)',
        background: 'var(--bg-elev)',
      }}
    >
      {/* Left: engine status */}
      <div className="flex items-center gap-3">
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs"
          style={{ background: 'var(--bg-soft)', color: 'var(--muted)' }}
        >
          <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--muted)', opacity: 0.6 }} />
          引擎
        </div>
      </div>

      {/* Right: WS + theme toggle */}
      <div className="flex items-center gap-2">
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs"
          style={{ background: 'var(--bg-soft)', color: 'var(--muted)' }}
        >
          <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--muted)', opacity: 0.6 }} />
          WS
        </div>

        <button
          onClick={toggleTheme}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 hover:scale-105 active:scale-95"
          style={{
            background: 'var(--bg-soft)',
            border: '1px solid var(--border)',
            color: 'var(--muted)',
          }}
          aria-label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
          title={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
        >
          {theme === 'dark'
            ? <SunMedium className="w-3.5 h-3.5 text-amber-400" />
            : <MoonStar className="w-3.5 h-3.5 text-indigo-500" />
          }
          <span>{theme === 'dark' ? '浅色' : '深色'}</span>
        </button>
      </div>
    </header>
  )
}
