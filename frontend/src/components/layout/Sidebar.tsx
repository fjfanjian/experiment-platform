import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, ListOrdered, TestTubeDiagonal, FlaskConical,
  Server, ScrollText, Settings, Plug, PanelLeftClose, PanelLeft,
} from 'lucide-react'

const navItems = [
  { to: '/', icon: LayoutDashboard, label: '仪表盘' },
  { to: '/queue', icon: ListOrdered, label: '队列' },
  { to: '/pipeline', icon: TestTubeDiagonal, label: '管线' },
  { to: '/experiments', icon: FlaskConical, label: '实验' },
  { to: '/resources', icon: Server, label: '资源' },
  { to: '/logs', icon: ScrollText, label: '日志' },
  { to: '/services', icon: Plug, label: '集成服务' },
  { to: '/settings', icon: Settings, label: '设置' },
]

export default function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={`flex-shrink-0 flex flex-col transition-all duration-300 ease-in-out ${collapsed ? 'w-16' : 'w-56'}`}
      style={{
        borderRight: '1px solid var(--border)',
        background: 'var(--bg-elev)',
      }}
    >
      {/* Logo */}
      <div
        className="flex items-center gap-3 px-4 py-[14px] flex-shrink-0 transition-all duration-300"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm"
          style={{ background: 'linear-gradient(135deg, var(--primary), var(--primary-strong))' }}
        >
          <span className="text-white font-bold text-xs select-none">EP</span>
        </div>
        <div
          className={`overflow-hidden transition-all duration-300 ${collapsed ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}
        >
          <div className="font-bold text-sm leading-tight whitespace-nowrap" style={{ color: 'var(--text)' }}>
            实验平台
          </div>
          <div className="text-[10px] leading-tight whitespace-nowrap" style={{ color: 'var(--muted)' }}>
            Unified Platform
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto overflow-x-hidden">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            title={collapsed ? label : undefined}
            style={({ isActive }) =>
              isActive
                ? {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: collapsed ? 'center' : undefined,
                    gap: '0.75rem',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.75rem',
                    fontSize: '0.875rem',
                    fontWeight: '600',
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    textDecoration: 'none',
                  }
                : {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: collapsed ? 'center' : undefined,
                    gap: '0.75rem',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.75rem',
                    fontSize: '0.875rem',
                    fontWeight: '500',
                    color: 'var(--muted)',
                    textDecoration: 'none',
                    transition: 'background 150ms ease, color 150ms ease',
                  }
            }
            onMouseEnter={(e) => {
              const el = e.currentTarget
              if (!el.style.background.includes('primary-soft')) {
                el.style.background = 'var(--bg-soft)'
                el.style.color = 'var(--text)'
              }
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget
              if (!el.style.background.includes('primary-soft')) {
                el.style.background = ''
                el.style.color = 'var(--muted)'
              }
            }}
          >
            {({ isActive }) => (
              <>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span
                  className={`flex-1 whitespace-nowrap transition-all duration-300 ${collapsed ? 'w-0 opacity-0 hidden' : 'w-auto opacity-100'}`}
                >
                  {label}
                </span>
                {isActive && !collapsed && (
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ background: 'var(--primary)' }}
                  />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={onToggle}
        className={`mx-2 mb-2 flex items-center justify-center gap-2 py-2 rounded-lg transition-all duration-200 hover:scale-[1.02] active:scale-95 ${collapsed ? 'px-0' : 'px-3'}`}
        style={{
          background: 'var(--bg-soft)',
          border: '1px solid var(--border)',
          color: 'var(--muted)',
        }}
        title={collapsed ? '展开侧边栏' : '收起侧边栏'}
        aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
      >
        {collapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        {!collapsed && <span className="text-xs font-medium whitespace-nowrap">收起</span>}
      </button>

      {/* Footer */}
      <div
        className={`px-4 py-2 flex-shrink-0 transition-all duration-300 ${collapsed ? 'opacity-0 h-0 py-0 overflow-hidden' : 'opacity-100'}`}
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <p className="text-xs" style={{ color: 'var(--muted)' }}>v0.1.0</p>
      </div>
    </aside>
  )
}
