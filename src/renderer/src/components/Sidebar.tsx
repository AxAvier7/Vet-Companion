import type { JSX } from 'react'
import {
  Database,
  FileSearch,
  FolderUp,
  Settings,
  ShieldCheck,
  Stethoscope
} from 'lucide-react'
import type { AppStatus } from '../../../shared/types'

interface SidebarProps {
  active: string
  status: AppStatus | null
  onNavigate: (name: 'list' | 'import' | 'settings') => void
}

const items = [
  { id: 'list', label: 'Historias clínicas', icon: FileSearch },
  { id: 'import', label: 'Importación', icon: FolderUp },
  { id: 'settings', label: 'Ajustes', icon: Settings }
] as const

export function Sidebar({ active, status, onNavigate }: SidebarProps): JSX.Element {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Stethoscope size={23} />
        </div>
        <div>
          <strong>Vet Companion</strong>
          <span>Historias clínicas</span>
        </div>
      </div>

      <nav className="nav">
        {items.map((item) => {
          const Icon = item.icon
          const isActive = active === item.id
          const showIssues = item.id === 'import' && (status?.issueCount ?? 0) > 0
          return (
            <button
              key={item.id}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
              {showIssues && <em className="nav-badge">{status?.issueCount}</em>}
            </button>
          )
        })}
      </nav>

      <div className="sidebar-spacer" />

      <div className="sidebar-card">
        <div className="sidebar-card-icon">
          <Database size={17} />
        </div>
        <div>
          <strong>Base local</strong>
          <p>Los datos se guardan en este equipo.</p>
        </div>
      </div>

      <div className="sidebar-footer">
        <ShieldCheck size={15} />
        <span>Sin conexión · Datos privados</span>
      </div>
    </aside>
  )
}
