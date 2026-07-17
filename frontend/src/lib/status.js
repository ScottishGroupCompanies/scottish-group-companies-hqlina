/**
 * Centralized status → label / color / icon mapping.
 * Single source of truth for all UI badges, indicators and tooltips.
 */

export const STATUS = {
  IDLE:            { label: 'Idle',            color: 'neutral', icon: '○' },
  INBOX:           { label: 'Inbox',           color: 'neutral', icon: '○' },
  READY:           { label: 'Ready',           color: 'info',    icon: '◌' },
  PLANNING:        { label: 'Planning',        color: 'info',    icon: '◇' },
  WORKING:         { label: 'Working',         color: 'ok',      icon: '●' },
  COLLABORATING:   { label: 'Collaborating',   color: 'ok',      icon: '⇄' },
  QA_REVIEW:       { label: 'QA Review',       color: 'warn',    icon: '✓?' },
  KAREL_APPROVAL:  { label: 'Needs Approval',  color: 'warn',    icon: '?' },
  NEEDS_APPROVAL:  { label: 'Needs Approval',  color: 'warn',    icon: '?' },
  BLOCKED:         { label: 'Blocked',         color: 'danger',  icon: '!' },
  FAILED:          { label: 'Failed',          color: 'danger',  icon: '✕' },
  COMPLETED:       { label: 'Completed',       color: 'ok',      icon: '✓' },
  ARCHIVED:        { label: 'Archived',        color: 'neutral', icon: '∥' },
  SCHEDULED:       { label: 'Scheduled',       color: 'info',    icon: '⌚' },
  OFFLINE:         { label: 'Offline',         color: 'neutral', icon: '◌' },
};

export const STATUS_COLORS_CSS = {
  neutral: { bg: 'var(--neutral-soft)', fg: 'var(--neutral)', ring: 'rgba(100,116,139,.35)' },
  ok:      { bg: 'var(--ok-soft)',      fg: 'var(--ok)',      ring: 'rgba(16,185,129,.45)' },
  warn:    { bg: 'var(--warn-soft)',    fg: 'var(--warn)',    ring: 'rgba(245,158,11,.45)' },
  danger:  { bg: 'var(--danger-soft)',  fg: 'var(--danger)',  ring: 'rgba(239,68,68,.45)' },
  info:    { bg: 'var(--info-soft)',    fg: 'var(--info)',    ring: 'rgba(59,130,246,.45)' },
};

export function normalizeStatus(raw) {
  if (!raw) return 'OFFLINE';
  const k = String(raw).toUpperCase();
  return STATUS[k] ? k : 'OFFLINE';
}

export function statusInfo(raw) {
  const key = normalizeStatus(raw);
  return STATUS[key] || STATUS.OFFLINE;
}