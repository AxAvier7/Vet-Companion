import type { JSX } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  History,
  MapPin,
  PawPrint,
  Phone,
  Plus,
  Stethoscope,
  UserRound,
  Users
} from 'lucide-react'
import type { PatientProfile } from '../../../shared/types'
import { displayDate, initials, sexLabel, speciesClass } from '../utils/format'
import { Badge } from './Badge'
import { ConsultationTable } from './ConsultationTable'

interface PatientViewProps {
  profile: PatientProfile
  onBack: () => void
  onOpenHistory: (id: string) => void
  onOpenPatient: (id: string) => void
  onOpenTutor: () => void
  onNewConsultation: () => void
}

export function PatientView({
  profile,
  onBack,
  onOpenHistory,
  onOpenPatient,
  onOpenTutor,
  onNewConsultation
}: PatientViewProps): JSX.Element {
  const { patient, tutor, histories, otherPatients, stats } = profile

  return (
    <section className="stack detail-page">
      <button className="back-button" onClick={onBack}>
        <ArrowLeft size={17} />
        Volver
      </button>

      <div className="detail-hero">
        <div className="detail-identity">
          <div className="detail-avatar">{initials(patient.name)}</div>
          <div>
            <div className="detail-title-row">
              <h2>{patient.name}</h2>
              <Badge tone="slate" className={speciesClass(patient.species)}>
                {patient.species}
              </Badge>
              <Badge tone="slate">{sexLabel(patient.sex)}</Badge>
            </div>
            <p className="detail-subtitle">
              <UserRound size={15} />
              Tutor: <strong>{tutor.name}</strong>
            </p>
            <p className="detail-source">
              <PawPrint size={14} />
              Ficha del paciente · {histories.length} consulta(s) registrada(s)
            </p>
          </div>
        </div>

        <div className="detail-actions">
          <button className="button button-ghost" onClick={onOpenTutor}>
            <Users size={16} />
            Ficha del tutor
          </button>
          <button className="button button-primary" onClick={onNewConsultation}>
            <Plus size={16} />
            Nueva consulta
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-icon blue">
            <Stethoscope size={20} />
          </span>
          <div>
            <strong>{stats.totalHistories}</strong>
            <span>Consultas</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon green">
            <History size={20} />
          </span>
          <div>
            <strong>{stats.totalFollowUps}</strong>
            <span>Seguimientos</span>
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
            <CalendarDays size={20} />
          </span>
          <div>
            <strong>{stats.nextReviewDate ? displayDate(stats.nextReviewDate) : '—'}</strong>
            <span>Próxima revisión</span>
          </div>
        </div>
      </div>

      <div className="profile-columns">
        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Datos del paciente</h3>
              <p>Información registrada en sus historias clínicas.</p>
            </div>
            {stats.issueCount > 0 && (
              <Badge tone="amber">
                <AlertTriangle size={12} />
                {stats.issueCount} incidencia(s)
              </Badge>
            )}
          </header>
          <div className="field-grid">
            <div className="field-value">
              <span className="field-label">Especie</span>
              <div className="field-content">{patient.species}</div>
            </div>
            <div className="field-value">
              <span className="field-label">Sexo</span>
              <div className="field-content">{sexLabel(patient.sex)}</div>
            </div>
            <div className="field-value">
              <span className="field-label">Raza</span>
              <div className="field-content">{patient.breed || '—'}</div>
            </div>
            <div className="field-value">
              <span className="field-label">Edad</span>
              <div className="field-content">{patient.age || '—'}</div>
            </div>
            <div className="field-value">
              <span className="field-label">Peso</span>
              <div className="field-content">{patient.weight || '—'}</div>
            </div>
            <div className="field-value">
              <span className="field-label">Condición corporal</span>
              <div className="field-content">{patient.bodyCondition || '—'}</div>
            </div>
          </div>
        </article>

        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Tutor</h3>
              <p>Contacto asociado al paciente.</p>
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
            <button className="button button-secondary profile-contact-button" onClick={onOpenTutor}>
              <Users size={16} />
              Ver ficha del tutor
            </button>
          </div>
        </article>
      </div>

      <article className="record-card">
        <header className="record-card-header">
          <div>
            <h3>Consultas del paciente</h3>
            <p>Todas las historias clínicas asociadas a {patient.name}.</p>
          </div>
          <div className="profile-header-badges">
            <Badge tone="blue">{histories.length} consulta(s)</Badge>
            {stats.firstVisit && <Badge tone="slate">Desde {displayDate(stats.firstVisit)}</Badge>}
          </div>
        </header>
        <ConsultationTable histories={histories} onOpen={onOpenHistory} />
      </article>

      {otherPatients.length > 0 && (
        <article className="record-card">
          <header className="record-card-header">
            <div>
              <h3>Otros pacientes del mismo tutor</h3>
              <p>Animales registrados a nombre de {tutor.name}.</p>
            </div>
            <Badge tone="slate">{otherPatients.length}</Badge>
          </header>
          <div className="patient-mini-grid">
            {otherPatients.map((other) => (
              <button
                className="patient-mini-card"
                key={other.id}
                onClick={() => onOpenPatient(other.id)}
              >
                <span className="patient-mini-avatar">
                  <PawPrint size={17} />
                </span>
                <div>
                  <strong>{other.name}</strong>
                  <span className="patient-mini-meta">
                    {other.species} · {sexLabel(other.sex)}
                    {other.breed ? ` · ${other.breed}` : ''}
                  </span>
                  <span className="patient-mini-meta">
                    <ClipboardList size={12} />
                    {other.historyCount} consulta(s)
                    {other.lastVisit ? ` · última ${displayDate(other.lastVisit)}` : ''}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </article>
      )}
    </section>
  )
}
