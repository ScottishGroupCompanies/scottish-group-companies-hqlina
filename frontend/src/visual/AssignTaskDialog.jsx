import { useState } from 'react';
import { Api } from '../lib/api.js';

const AGENT_CHOICES = [
  { id: 'sgc-director',               label: 'Scottish Group Director' },
  { id: 'web-builder',                label: 'Web Builder' },
  { id: 'content-seo',                label: 'SEO & Content' },
  { id: 'qa-controller',              label: 'Quality Control' },
  { id: 'ssg-brand-lead',             label: 'Scottish Stained Glass' },
  { id: 'ssg-church-restoration',     label: 'Church Restoration' },
  { id: 'ssg-classes',                label: 'SSG Classes' },
  { id: 'swt-brand-lead',             label: 'Scottish Window Film' },
  { id: 'shi-brand-lead',             label: 'Scottish Home Improvements' },
  { id: 'picture-framing-brand-lead', label: 'Picture Framing Workshop' },
  { id: 'pfwks-seo-creator',          label: 'PFW SEO Content Creator' },
  { id: 'pfwks-hero-generator',       label: 'PFW Hero Image Generator' },
  { id: 'pfwks-fb-poster',            label: 'PFW Facebook Poster' },
  { id: 'pfwks-ig-poster',            label: 'PFW Instagram Poster' },
  { id: 'pfwks-pin-poster',           label: 'PFW Pinterest Poster' },
  { id: 'pfwks-video-producer',       label: 'PFW Video Producer' },
];

const PRIORITY_CHOICES = [
  { value: 'low',    label: 'Low (P0)' },
  { value: 'normal', label: 'Normal (P5)' },
  { value: 'high',   label: 'High (P10)' },
];

const TASK_TYPE_CHOICES = [
  { value: 'research',          label: 'Research' },
  { value: 'blog_writing',      label: 'Blog writing' },
  { value: 'social_post',       label: 'Social post' },
  { value: 'image_generation',  label: 'Image generation' },
  { value: 'video_production',  label: 'Video production' },
  { value: 'website_update',    label: 'Website update' },
  { value: 'seo',               label: 'SEO' },
  { value: 'qa_review',         label: 'QA review' },
  { value: 'publish',           label: 'Publish' },
  { value: 'general',           label: 'General task' },
];

const APPROVAL_CHOICES = [
  { value: 'none',       label: 'None — auto-run' },
  { value: 'brand_lead', label: 'Brand lead approval' },
  { value: 'director',   label: 'Director approval' },
  { value: 'owner',      label: 'Owner approval' },
];

export default function AssignTaskDialog({
  initialAgent,
  agents = [],
  onClose,
  onCreated,
}) {
  const [form, setForm] = useState({
    agent_id: initialAgent || 'content-seo',
    company: '',
    title: '',
    instructions: '',
    task_type: 'general',
    priority: 'normal',
    due_at: '',
    model: '',
    approval_required: false,
    approval_level: 'none',
    files: '',
    related_urls: '',
    output_destination: '',
    publish_destination: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);  // success | error
  const [error, setError] = useState(null);

  const update = (k, v) => setForm(f => ({ ...f, [k]: v }));

  /* Auto-fill company from selected agent */
  function applyAgentMeta(id) {
    const a = agents.find(x => x.profile_id === id);
    if (!a) { update('agent_id', id); return; }
    update('agent_id', id);
    if (!form.company) update('company', a.brand || '');
  }

  async function submit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const body = {
        ...form,
        related_urls: (form.related_urls || '')
          .split(/[\n,]+/).map(s => s.trim()).filter(Boolean),
      };
      const res = await apiFetchJSON('/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.detail || `Backend returned ${res.status}`);
      } else {
        setResult(json);
        onCreated?.(json);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed', inset: 0,
      background: 'rgba(15,23,42,.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 100,
    }}>
      <form onSubmit={submit} style={{
        background: 'var(--bg-elevated)',
        borderRadius: 'var(--radius-lg)',
        width: 560, maxWidth: '95vw',
        maxHeight: '90vh', overflowY: 'auto',
        boxShadow: 'var(--shadow-xl)',
        padding: 'var(--sp-5)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Assign Task
          </h2>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: 18 }}>✕</button>
        </div>

        {result ? (
          <SuccessPanel result={result} onClose={onClose} />
        ) : (
          <>
            {error && (
              <div style={{
                marginBottom: 12, padding: '10px 12px',
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                border: '1px solid rgba(239,68,68,.3)',
                borderRadius: 8, fontSize: 'var(--fs-sm)',
              }}>
                {error}
              </div>
            )}
            <div style={{ display: 'grid', gap: 12 }}>
              <Field label="Agent">
                <select style={{ width: '100%' }} value={form.agent_id} onChange={e => applyAgentMeta(e.target.value)} required>
                  {AGENT_CHOICES.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
                </select>
              </Field>
              <Field label="Company">
                <input style={{ width: '100%' }} value={form.company} onChange={e => update('company', e.target.value)} placeholder="e.g. picture-framing-workshop" />
              </Field>
              <Field label="Task title">
                <input style={{ width: '100%' }} value={form.title} onChange={e => update('title', e.target.value)} required minLength={3} />
              </Field>
              <Field label="Task type">
                <select style={{ width: '100%' }} value={form.task_type} onChange={e => update('task_type', e.target.value)}>
                  {TASK_TYPE_CHOICES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </Field>
              <Field label="Detailed instructions">
                <textarea style={{ width: '100%', minHeight: 100 }} value={form.instructions} onChange={e => update('instructions', e.target.value)} />
              </Field>
              <div style={{ display: 'flex', gap: 8 }}>
                <Field label="Priority" style={{ flex: 1 }}>
                  <select style={{ width: '100%' }} value={form.priority} onChange={e => update('priority', e.target.value)}>
                    {PRIORITY_CHOICES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </Field>
                <Field label="Due date" style={{ flex: 1 }}>
                  <input type="date" style={{ width: '100%' }} value={form.due_at} onChange={e => update('due_at', e.target.value)} />
                </Field>
              </div>
              <Field label="Preferred model">
                <input style={{ width: '100%' }} value={form.model} onChange={e => update('model', e.target.value)} placeholder="e.g. zai/glm-5.2 (leave blank for default)" />
              </Field>
              <Field label="Approval requirement">
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    <input
                      type="checkbox"
                      checked={form.approval_required}
                      onChange={e => update('approval_required', e.target.checked)}
                    />
                    Requires human approval before run
                  </label>
                  {form.approval_required && (
                    <select style={{ flex: 1 }} value={form.approval_level} onChange={e => update('approval_level', e.target.value)}>
                      {APPROVAL_CHOICES.filter(a => a.value !== 'none').map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                  )}
                </div>
              </Field>
              <Field label="Related context / files">
                <textarea style={{ width: '100%', minHeight: 60 }} value={form.files} onChange={e => update('files', e.target.value)} placeholder="Paths, links, references…" />
              </Field>
              <Field label="Related URLs (one per line)">
                <textarea style={{ width: '100%', minHeight: 50 }} value={form.related_urls} onChange={e => update('related_urls', e.target.value)} placeholder="https://example.com/article1&#10;https://example.com/article2" />
              </Field>
              <Field label="Output destination">
                <input style={{ width: '100%' }} value={form.output_destination} onChange={e => update('output_destination', e.target.value)} placeholder="e.g. pfw-blog, sgc-workspace/picture-framing-workshop/drafts/" />
              </Field>
              <Field label="Publish destination">
                <input style={{ width: '100%' }} value={form.publish_destination} onChange={e => update('publish_destination', e.target.value)} placeholder="e.g. pictureframingworkshop.com/blog/…" />
              </Field>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" onClick={onClose}>Cancel</button>
              <button type="submit"
                disabled={submitting || !form.title.trim()}
                style={{ background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }}>
                {submitting ? 'Creating…' : 'Create task'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

function SuccessPanel({ result, onClose }) {
  return (
    <div style={{ padding: '16px 0' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '10px 14px', borderRadius: 8,
        background: 'var(--ok-soft)', color: 'var(--ok)',
        border: '1px solid rgba(16,185,129,.3)', marginBottom: 12,
      }}>
        <span style={{ fontSize: 18 }}>✓</span>
        <strong>Task created and persisted in kanban.db</strong>
      </div>
      <div style={{ display: 'grid', gap: 6, fontSize: 'var(--fs-sm)' }}>
        <Row label="Task ID" value={<code style={{ fontFamily: 'var(--font-mono)' }}>{result.task_id}</code>} />
        <Row label="Status" value={result.status} />
        <Row label="Assignee" value={result.assignee} />
        <Row label="Created" value={new Date(result.created_at * 1000).toLocaleString()} />
        {result.approval_required && <Row label="Approval" value={`Required (${result.block_kind || 'review'})`} />}
      </div>
      <div style={{ marginTop: 12, fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
        The dispatcher will pick this up via the kanban loop. Refresh the page to see it in the Tasks view.
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" onClick={onClose} style={{ background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }}>Done</button>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '1px dashed var(--border)' }}>
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ color: 'var(--text)' }}>{value}</span>
    </div>
  );
}

function Field({ label, children, style }) {
  return (
    <label style={{ display: 'block', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', ...style }}>
      <div style={{ marginBottom: 4, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      {children}
    </label>
  );
}