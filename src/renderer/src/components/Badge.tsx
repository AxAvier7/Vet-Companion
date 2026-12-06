import type { JSX, ReactNode } from 'react'

type Tone = 'green' | 'blue' | 'amber' | 'red' | 'slate' | 'purple'

interface BadgeProps {
  children: ReactNode
  tone?: Tone
  className?: string
}

export function Badge({ children, tone = 'slate', className = '' }: BadgeProps): JSX.Element {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>
}
