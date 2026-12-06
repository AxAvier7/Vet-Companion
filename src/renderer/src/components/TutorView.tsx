import type { JSX } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  MapPin,
  PawPrint,
  Phone,
  Stethoscope,
  UserRound
} from 'lucide-react'
import type { TutorProfile } from '../../../shared/types'
import { displayDate, initials, sexLabel, speciesClass } from '../utils/format'
import { Badge } from './Badge'
import { ConsultationTable } from './ConsultationTable'

interface TutorViewProps {
  profile: TutorProfile
  onBack: () => void
  onOpenHistory: (id: string) => void
  onOpenPatient: (id: string) => void
}

export function TutorView({
  profile,
  onBack,
  onOpenHistory,
  onOpenPatient
}: TutorViewProps): JSX.Element {
  const { tutor, patients, histories, stats } = profile

  return (
    <section className="stack detail-page">
      <button className="back-button" onClick={onBack}>
        <ArrowLeft size={17} />
        Volver
      </button>

      <div className="detail-hero">
        <div className="detail-identity">
          <div className="detail-avatar detail-avatar-tutor">{initials(tutor.name)}</div>
          <div>
            <div className="detail-title-row">
              <h2>{tutor.name}</h2>
              <Badge tone="slate">
                <UserRound size={12} />
                Tutor
              </Badge>
            </div>
            <p className="detail-subtitle">
              <PawPrint size={15} />
              {stats.totalPatients} paciente(s)
              <span className="dot-separator">·</span>
              {stats.totalHistories} consulta(s)
            </p>
            <p className="detail-source">
              <ClipboardList size={14} />
              Ficha del tutor · datos de contacto y pacientes asociados
            </p>
          </div>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-icon blue">
            <PawPrint size={20} />
          </span>
          <div>
            <strong>{stats.totalPatients}</strong>
            <span>Pacientes</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon green">
            <Stethoscope size={20} />
          </span>
          <div>
            <strong>{stats.totalHistories}</strong>
            <span>Consultas</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon purple">
            <CalendarDays size={20} />
          </span>
          <div>
            <strong>{stats.lastVisit ? displayDate(stats.lastVisit) : '—'}</strong>
            <span>Última consulta</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon amber">
            <AlertTriangle size={20} />
          </span>
          <div>
            <strong>{stats.issueCount}</strong>
            <span>Incidencias abiertas</span>
          </div>
        </div>
      </div>

      <div className="profile-columns">
        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Datos de contacto</h3>
              <p>Información registrada por el tutor.</p>
            </div>
          </header>
          <div className="profile-contact">
            <div className="profile-contact-row">
              <UserRound size={16} />
              <div>
                <span>Nombre</span>
                <strong>{tutor.name}</strong>
              </div>
            </div>
            <div className="profile-contact-row">
              <Phone size={16} />
              <div>
                <span>Teléfono</span>
                <strong>{tutor.phone || '—'}</strong>
              </div>
            </div>
            <div className="profile-contact-row">
              <MapPin size={16} />
              <div>
                <span>Dirección</span>
                <strong>{tutor.address || '—'}</strong>
              </div>
            </div>
          </div>
        </article>

        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Resumen</h3>
              <p>Actividad clínica registrada.</p>
            </div>
          </header>
          <div className="profile-contact">
            <div className="profile-contact-row">
              <CalendarDays size={16} />
              <div>
                <span>Primera consulta</span>
                <strong>{stats.firstVisit ? displayDate(stats.firstVisit) : '—'}</strong>
              </div>
            </div>
            <div className="profile-contact-row">
              <CalendarDays size={16} />
              <div>
                <span>Última consulta</span>
                <strong>{stats.lastVisit ? displayDate(stats.lastVisit) : '—'}</strong>
              </div>
            </div>
          </div>
        </article>
      </div>

      <article className="record-card">
        <header className="record-card-header">
          <div>
            <h3>Pacientes del tutor</h3>
            <p>Selecciona un paciente para ver su ficha y todas sus consultas.</p>
          </div>
          <Badge tone="slate">{patients.length}</Badge>
        </header>
        {patients.length === 0 ? (
          <div className="empty-inline">Este tutor no tiene pacientes registrados.</div>
        ) : (
          <div className="patient-mini-grid">
            {patients.map((patient) => (
              <button
                className="patient-mini-card"
                key={patient.id}
                onClick={() => onOpenPatient(patient.id)}
              >
                <span className="patient-mini-avatar">
                  <PawPrint size={17} />
                </span>
                <div>
                  <strong>{patient.name}</strong>
                  <span className="patient-mini-meta">
                    <Badge tone="slate" className={speciesClass(patient.species)}>
                      {patient.species}
                    </Badge>
                    <Badge tone="slate">{sexLabel(patient.sex)}</Badge>
                    {patient.breed ? ` · ${patient.breed}` : ''}
                  </span>
                  <span className="patient-mini-meta">
                    <ClipboardList size={12} />
                    {patient.historyCount} consulta(s)
                    {patient.lastVisit ? ` · última ${displayDate(patient.lastVisit)}` : ''}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </article>

      <article className="record-card">
        <header className="record-card-header">
          <div>
            <h3>Consultas del tutor</h3>
            <p>Todas las historias clínicas de sus pacientes.</p>
          </div>
          <Badge tone="blue">{histories.length} consulta(s)</Badge>
        </header>
        <ConsultationTable histories={histories} showPatient onOpen={onOpenHistory} />
      </article>
    </section>
  )
}
