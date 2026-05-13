import { useState, useEffect, useCallback } from 'react'
import { configApi } from '@/api/client'
import type { FieldMeta, ConfigGroup } from '@/api/client'

/* ── Inline PasswordField ─────────────────────────────────────── */

function PasswordField({
  value, placeholder, onChange,
}: {
  value: string
  placeholder: string
  onChange: (v: string) => void
}) {
  const [show, setShow] = useState(false)
  const isRedacted = value === '***'
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        className="input-base w-64 pr-9"
        placeholder={placeholder || (isRedacted ? '已设置，点击修改...' : '')}
        value={isRedacted ? '' : value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-200"
        onClick={() => setShow(!show)}
      >
        {show ? '隐藏' : '显示'}
      </button>
    </div>
  )
}

/* ── GitHub Token 组件 ─────────────────────────────────────── */

function GitHubTokenField({
  currentToken, onSave,
}: {
  currentToken: string
  onSave: (token: string) => Promise<void>
}) {
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const isSet = currentToken === '***'

  const handleSave = async () => {
    if (!value) return
    setSaving(true)
    setMsg('')
    try {
      await onSave(value)
      setMsg('已保存！')
      setValue('')
      setTimeout(() => setMsg(''), 3000)
    } catch {
      setMsg('保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-3 w-full">
      <input
        type="password"
        className="input-base flex-1"
        placeholder={isSet ? '已设置，输入新值覆盖...' : '输入 GitHub Personal Access Token'}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="button"
        onClick={handleSave}
        disabled={!value || saving}
        className={`px-4 py-1.5 text-xs rounded font-medium whitespace-nowrap ${
          value && !saving
            ? 'bg-indigo-600 text-white hover:bg-indigo-500'
            : 'bg-gray-700 text-gray-400 cursor-not-allowed'
        }`}
      >
        {saving ? '保存中...' : (isSet ? '更新' : '保存')}
      </button>
      {isSet && !value && (
        <span className="text-xs text-green-500 font-semibold">已配置</span>
      )}
      {msg && <span className="text-xs text-green-500 font-semibold">{msg}</span>}
    </div>
  )
}

/* ── Inline field renderer ────────────────────────────────────── */

function FieldInput({
  meta, value, onChange,
}: {
  meta: FieldMeta
  value: unknown
  onChange: (v: unknown) => void
}) {
  switch (meta.type) {
    case 'password':
      return (
        <PasswordField
          value={String(value ?? '')}
          placeholder={meta.placeholder ?? ''}
          onChange={(v) => onChange(v || (meta.required ? '' : null))}
        />
      )
    case 'boolean':
      return (
        <input
          type="checkbox"
          className="toggle"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked)}
        />
      )
    case 'int':
    case 'float':
      return (
        <input
          type="number"
          className="input-base w-64"
          min={meta.min}
          max={meta.max}
          step={meta.type === 'float' ? (meta.step ?? 0.1) : 1}
          value={value as number ?? 0}
          onChange={(e) => {
            const v = meta.type === 'int' ? parseInt(e.target.value, 10) : parseFloat(e.target.value)
            onChange(Number.isNaN(v) ? 0 : v)
          }}
        />
      )
    case 'select':
      return (
        <select
          className="input-base w-64"
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
        >
          {(meta.options ?? []).map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      )
    default:
      return (
        <input
          type="text"
          className="input-base w-64"
          placeholder={meta.placeholder}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
        />
      )
  }
}

/* ── Resolve dotted key from nested object ────────────────────── */

function resolveValue(obj: Record<string, unknown>, key: string): unknown {
  const parts = key.split('.')
  let cur: unknown = obj
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[p]
    } else {
      return undefined
    }
  }
  return cur
}

/* ── Page component ───────────────────────────────────────────── */

export default function SettingsPage() {
  const [simpleConfig, setSimpleConfig] = useState<Record<string, unknown> | null>(null)
  const [fullConfig, setFullConfig] = useState<Record<string, unknown> | null>(null)
  const [configPath, setConfigPath] = useState('')
  const [fieldMeta, setFieldMeta] = useState<Record<string, FieldMeta>>({})
  const [groups, setGroups] = useState<ConfigGroup[]>([])
  const [activeGroup, setActiveGroup] = useState('')
  const [dirtyFields, setDirtyFields] = useState<Record<string, unknown>>({})
  const [saving, setSaving] = useState(false)
  const [useRichMode, setUseRichMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [savedMsg, setSavedMsg] = useState(false)
  const [githubTokenDisplay, setGithubTokenDisplay] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [fieldsRes, fullRes] = await Promise.all([
        configApi.fields().catch(() => null),
        configApi.full().catch(() => null),
      ])
      if (fieldsRes && fullRes && fieldsRes.fields && Object.keys(fieldsRes.fields).length > 0) {
        setFieldMeta(fieldsRes.fields)
        setGroups(fieldsRes.groups ?? [])
        setFullConfig(fullRes.config)
        setConfigPath(fullRes.config_path)
        setUseRichMode(true)
      } else {
        // Fall back to simple config
        const data = await configApi.get()
        setSimpleConfig(data)
        setUseRichMode(false)
        setGithubTokenDisplay((data.github_token as string) || '')
      }
    } catch {
      try {
        const data = await configApi.get()
        setSimpleConfig(data)
        setUseRichMode(false)
        setGithubTokenDisplay((data.github_token as string) || '')
      } catch { /* ignore */ }
    } finally {
      setLoading(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadData() }, [loadData])

  // Set the first group as active once groups are loaded
  useEffect(() => {
    if (groups.length > 0 && !activeGroup) {
      setActiveGroup(groups[0].key)
    }
  }, [groups]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleFieldChange = useCallback((key: string, value: unknown) => {
    setDirtyFields((prev) => {
      const next = { ...prev }
      if (value === undefined || value === null || value === '') {
        delete next[key]
      } else {
        next[key] = value
      }
      return next
    })
  }, [])

  const handleSave = async () => {
    if (Object.keys(dirtyFields).length === 0) return
    setSaving(true)
    try {
      await configApi.save(dirtyFields)
      setSavedMsg(true)
      setTimeout(() => setSavedMsg(false), 3000)
      setDirtyFields({})
      const fullRes = await configApi.full()
      setFullConfig(fullRes.config)
    } catch { /* ignore */ } finally {
      setSaving(false)
    }
  }

  const handleSimpleSave = async (key: string, value: string) => {
    try {
      await configApi.update({ [key]: value })
      setSavedMsg(true)
      setTimeout(() => setSavedMsg(false), 2000)
    } catch { /* ignore */ }
  }

  const handleTokenSave = async (token: string) => {
    await configApi.save({ github_token: token })
    setGithubTokenDisplay('***')
  }

  /* ── Render: loading ─────────────────────────────────────── */
  if (loading) {
    return (
      <div className="page-shell">
        <h1 className="page-title">设置</h1>
        <p className="muted-text text-sm mt-1">加载中...</p>
      </div>
    )
  }

  /* ── Render: rich mode (ARC config proxy) ─────────────────── */
  if (useRichMode && fullConfig) {
    const dirtyCount = Object.keys(dirtyFields).length

    // Group fields that belong to the active group
    const activeFields = Object.entries(fieldMeta).filter(
      ([_, m]) => m.group === activeGroup,
    )
    activeFields.sort((a, b) => {
      if (a[1].required !== b[1].required) return a[1].required ? -1 : 1
      return a[1].label.localeCompare(b[1].label)
    })

    return (
      <div className="page-shell">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title">设置</h1>
            <p className="muted-text text-sm mt-1">
              配置文件: <span className="font-mono text-xs">{configPath || '未加载'}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            {dirtyCount > 0 && (
              <span className="text-xs text-amber-400">{dirtyCount} 项未保存</span>
            )}
            {savedMsg && <span className="text-xs text-green-500 font-semibold">已保存！</span>}
            <button
              onClick={handleSave}
              disabled={dirtyCount === 0 || saving}
              className={`px-4 py-1.5 text-xs rounded font-medium ${
                dirtyCount > 0 && !saving
                  ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                  : 'bg-gray-700 text-gray-400 cursor-not-allowed'
              }`}
            >
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </div>

        {/* Sidebar + Fields */}
        <div className="flex gap-0 mt-4 min-h-0">
          {/* Vertical sidebar */}
          {groups.length > 1 && (
            <div className="w-44 shrink-0 border-r border-gray-700 space-y-0.5 pr-3 overflow-y-auto">
              {groups.map((g) => (
                <button
                  key={g.key}
                  onClick={() => setActiveGroup(g.key)}
                  className={`w-full text-left px-3 py-1.5 text-sm font-medium rounded-l-md border-l-2 transition-colors ${
                    activeGroup === g.key
                      ? 'border-indigo-500 bg-gray-700/50 text-gray-100'
                      : 'border-transparent text-gray-400 hover:text-gray-200 hover:bg-gray-800/30'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}

          {/* Fields */}
          <div className="flex-1 pl-4 min-w-0">
            <div className="panel p-4 space-y-4">
              {activeFields.length === 0 && (
                <p className="text-sm text-gray-400 italic">此分组暂无配置项</p>
              )}
              {activeFields.map(([key, meta]) => {
                const isDirty = key in dirtyFields
                const rawValue = dirtyFields[key] ?? resolveValue(fullConfig, key) ?? meta.default ?? ''
                return (
                  <div key={key} className="flex items-start justify-between py-2 border-b border-gray-800">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <label htmlFor={key} className="text-sm font-medium">
                          {meta.label}
                          {meta.required && <span className="text-red-400 ml-0.5">*</span>}
                        </label>
                        {isDirty && <span className="text-xs text-amber-400">(已修改)</span>}
                      </div>
                      {meta.placeholder && (
                        <p className="text-xs text-gray-500 mt-0.5">{meta.placeholder}</p>
                      )}
                    </div>
                    <FieldInput
                      meta={meta}
                      value={rawValue}
                      onChange={(v) => handleFieldChange(key, v)}
                    />
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* System info */}
        <div className="panel p-4 mt-4">
          <h2 className="text-sm font-semibold mb-2">系统信息</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="muted-text">版本</dt>
              <dd>{String(fullConfig.app_version ?? fullConfig.version ?? 'N/A')}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="muted-text">配置路径</dt>
              <dd className="font-mono text-xs">{configPath || 'N/A'}</dd>
            </div>
          </dl>
        </div>
      </div>
    )
  }

  /* ── Render: simple mode (platform config) ────────────────── */
  return (
    <div className="page-shell">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">设置</h1>
          <p className="muted-text text-sm mt-1">平台配置</p>
        </div>
        {savedMsg && <span className="text-xs text-green-500 font-semibold">已保存！</span>}
      </div>

      {/* GitHub Token 专用配置项 */}
      <div className="panel p-4 mt-4">
        <h2 className="text-sm font-semibold mb-2">GitHub Token</h2>
        <p className="text-xs muted-text mb-3">
          用于 AutoResearchClaw 代码搜索阶段，提升 GitHub API 调用额度（30 req/min → 5000 req/hr）
        </p>
        <div className="flex items-center gap-3">
          <GitHubTokenField
            currentToken={githubTokenDisplay}
            onSave={handleTokenSave}
          />
        </div>
      </div>

      <div className="panel p-4 space-y-4">
        {simpleConfig && Object.entries(simpleConfig).map(([key, value]) => (
          <div
            key={key}
            className="flex items-center justify-between py-2"
            style={{ borderBottom: '1px solid var(--border)' }}
          >
            <div>
              <div className="text-sm">{key}</div>
              <div className="text-xs muted-text">{typeof value}</div>
            </div>
            <input
              type="text"
              defaultValue={String(value)}
              onBlur={(e) => handleSimpleSave(key, e.target.value)}
              className="input-base w-64"
            />
          </div>
        ))}
      </div>

      <div className="panel p-4">
        <h2 className="text-sm font-semibold mb-2">系统信息</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="muted-text">版本</dt>
            <dd>{String((simpleConfig as any)?.version || '0.1.0')}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
