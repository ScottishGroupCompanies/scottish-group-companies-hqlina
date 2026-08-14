"""Explicit server-side authorization and capability policy for HQ controls."""
from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID


AUTHORIZED_SUBJECTS_ENV = "HQ_CONTROL_AUTHORIZED_SUBJECTS"
KEYWORD_RESEARCH_CAPABILITY = "keyword-research"


class ControlAuthorizationError(Exception):
    def __init__(self, status_code: int, code: str):
        super().__init__(code)
        self.status_code = status_code
        self.code = code


@dataclass(frozen=True)
class ControlPolicy:
    capability: str
    risk_class: str
    agent_id: str
    external_writes: bool


CONTROL_POLICIES = {
    KEYWORD_RESEARCH_CAPABILITY: ControlPolicy(
        capability=KEYWORD_RESEARCH_CAPABILITY,
        risk_class="read_only",
        agent_id="ssg-classes-keyword-research",
        external_writes=False,
    ),
}


def _authorized_subjects(value: str) -> frozenset[str]:
    raw = str(value or "").strip()
    if not raw:
        raise ControlAuthorizationError(503, "authorization_configuration_missing")
    subjects: set[str] = set()
    try:
        for item in raw.split(","):
            subject = str(UUID(item.strip()))
            subjects.add(subject)
    except (ValueError, AttributeError) as exc:
        raise ControlAuthorizationError(503, "authorization_configuration_invalid") from exc
    if not subjects:
        raise ControlAuthorizationError(503, "authorization_configuration_missing")
    return frozenset(subjects)


def authorize_control(
    claims: dict,
    capability: str,
    *,
    authorized_subjects: str,
) -> ControlPolicy:
    """Authorize one declared capability; unknown capabilities always fail closed."""
    policy = CONTROL_POLICIES.get(capability)
    if policy is None or policy.external_writes or policy.risk_class != "read_only":
        raise ControlAuthorizationError(403, "control_capability_not_allowed")

    # The existing machine-local token remains an explicit local operator
    # credential only when Supabase mode is not configured.
    if claims.get("mode") == "local":
        return policy

    subject = str(claims.get("sub") or "").strip()
    if not subject:
        raise ControlAuthorizationError(403, "operator_not_authorized")
    if subject not in _authorized_subjects(authorized_subjects):
        raise ControlAuthorizationError(403, "operator_not_authorized")
    return policy
