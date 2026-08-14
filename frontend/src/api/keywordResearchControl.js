import { API_ERROR_CATEGORIES } from './apiErrors.js';

export const KEYWORD_RESEARCH_AGENT_ID = 'ssg-classes-keyword-research';
export const TOPIC_MAX_LENGTH = 160;
export const CONTEXT_MAX_LENGTH = 500;

export function validateKeywordResearchInput(topic, researchContext = '') {
  const normalizedTopic = String(topic || '').trim();
  const normalizedContext = String(researchContext || '').trim();
  if (!normalizedTopic) return { valid: false, field: 'topic', message: 'Enter a topic or seed keyword.' };
  if (normalizedTopic.length > TOPIC_MAX_LENGTH) return { valid: false, field: 'topic', message: `Topic must be ${TOPIC_MAX_LENGTH} characters or fewer.` };
  if (normalizedContext.length > CONTEXT_MAX_LENGTH) return { valid: false, field: 'research_context', message: `Research context must be ${CONTEXT_MAX_LENGTH} characters or fewer.` };
  return { valid: true, topic: normalizedTopic, researchContext: normalizedContext };
}

export function createIdempotencyKey() {
  const unique = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `hq-keyword-research-${unique}`;
}

export function safeControlError(error) {
  if (error?.status === 401 || error?.status === 403) return { state: 'authentication_error', message: 'Your secure session has expired. Sign in again.' };
  if (error?.status === 400 || error?.status === 422) return { state: 'validation_error', message: 'The request was rejected. Review the topic and context.' };
  if (error?.category === API_ERROR_CATEGORIES.UNAVAILABLE || error?.category === API_ERROR_CATEGORIES.NETWORK || error?.category === API_ERROR_CATEGORIES.TIMEOUT) return { state: 'backend_failure', message: 'The control service is unavailable. No working state was assumed.' };
  return { state: 'backend_rejection', message: 'The request could not be accepted. No working state was assumed.' };
}
