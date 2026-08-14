import { useRef, useState } from 'react';

import { controlApi } from '../api/controlApi.js';
import {
  CONTEXT_MAX_LENGTH,
  createIdempotencyKey,
  safeControlError,
  TOPIC_MAX_LENGTH,
  validateKeywordResearchInput,
} from '../api/keywordResearchControl.js';
import { useOperations } from '../app/OperationsProvider.js';
import { useAuth } from '../auth/AuthProvider.jsx';

export default function KeywordResearchDialog({ onClose }) {
  const auth = useAuth();
  const operations = useOperations();
  const submitLock = useRef(false);
  const [topic, setTopic] = useState('');
  const [researchContext, setResearchContext] = useState('');
  const [state, setState] = useState({ name: 'idle', message: '', taskId: null });

  async function submit(event) {
    event.preventDefault();
    if (submitLock.current) return;
    const validated = validateKeywordResearchInput(topic, researchContext);
    if (!validated.valid) {
      setState({ name: 'validation_error', message: validated.message, taskId: null });
      return;
    }
    submitLock.current = true;
    setState({ name: 'submitting', message: '', taskId: null });
    try {
      const accessToken = await auth.accessToken();
      if (!accessToken) {
        setState({ name: 'authentication_error', message: 'Your secure session has expired. Sign in again.', taskId: null });
        await auth.signOut();
        return;
      }
      const result = await controlApi.requestKeywordResearch({
        topic: validated.topic,
        researchContext: validated.researchContext,
        accessToken,
        idempotencyKey: createIdempotencyKey(),
      });
      const name = result?.duplicate ? 'duplicate' : 'accepted';
      setState({
        name,
        message: result?.duplicate ? 'This request was already accepted.' : 'Keyword research was accepted.',
        taskId: result?.task_id || null,
      });
      await operations.refresh().catch(() => {});
    } catch (error) {
      const safe = safeControlError(error);
      setState({ name: safe.state, message: safe.message, taskId: null });
      if (safe.state === 'authentication_error') await auth.signOut();
    } finally {
      submitLock.current = false;
    }
  }

  const complete = state.name === 'accepted' || state.name === 'duplicate';
  return <div className="control-dialog-backdrop" role="presentation"><section className="control-dialog" role="dialog" aria-modal="true" aria-labelledby="keyword-research-title"><header><div><span>SSG Classes</span><h2 id="keyword-research-title">Run Keyword Research</h2></div><button type="button" onClick={onClose} aria-label="Close keyword research dialog">Close</button></header>{complete ? <div className={`control-result control-result--${state.name}`} role="status"><strong>{state.message}</strong>{state.taskId && <p>Task ID <code>{state.taskId}</code></p>}<small>Execution status will appear through canonical Operations data.</small><button type="button" className="control-primary" onClick={onClose}>Done</button></div> : <form onSubmit={submit}><div className="control-agent"><span>Fixed agent</span><strong>SSG Keyword Research</strong><small>Read-only research worker</small></div><label>Topic or seed keyword<input autoFocus value={topic} maxLength={TOPIC_MAX_LENGTH + 1} onChange={event => setTopic(event.target.value)} aria-describedby="topic-limit" required /><small id="topic-limit">{topic.length}/{TOPIC_MAX_LENGTH} characters</small></label><label>Research context <span>Optional</span><textarea value={researchContext} maxLength={CONTEXT_MAX_LENGTH + 1} onChange={event => setResearchContext(event.target.value)} rows="5" /><small>{researchContext.length}/{CONTEXT_MAX_LENGTH} characters</small></label>{state.message && <div className="control-error" role="alert">{state.message}</div>}<footer><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="control-primary" disabled={state.name === 'submitting' || !topic.trim()}>{state.name === 'submitting' ? 'Submitting' : 'Run Keyword Research'}</button></footer></form>}</section></div>;
}
