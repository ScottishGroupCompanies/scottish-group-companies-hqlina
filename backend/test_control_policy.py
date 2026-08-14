import unittest

from control_policy import (
    KEYWORD_RESEARCH_CAPABILITY,
    ControlAuthorizationError,
    authorize_control,
)


AUTHORIZED_SUBJECT = "11111111-1111-4111-8111-111111111111"


class ControlPolicyTests(unittest.TestCase):
    def assert_code(self, code, callback):
        with self.assertRaises(ControlAuthorizationError) as caught:
            callback()
        self.assertEqual(caught.exception.code, code)

    def test_authenticated_authorized_operator_is_allowed(self):
        policy = authorize_control(
            {"sub": AUTHORIZED_SUBJECT, "role": "authenticated"},
            KEYWORD_RESEARCH_CAPABILITY,
            authorized_subjects=AUTHORIZED_SUBJECT,
        )
        self.assertEqual(policy.risk_class, "read_only")
        self.assertFalse(policy.external_writes)
        self.assertEqual(policy.agent_id, "ssg-classes-keyword-research")

    def test_authenticated_unauthorized_operator_is_rejected(self):
        self.assert_code("operator_not_authorized", lambda: authorize_control(
            {"sub": "22222222-2222-4222-8222-222222222222", "role": "authenticated"},
            KEYWORD_RESEARCH_CAPABILITY,
            authorized_subjects=AUTHORIZED_SUBJECT,
        ))

    def test_missing_or_invalid_allowlist_fails_closed(self):
        self.assert_code("authorization_configuration_missing", lambda: authorize_control(
            {"sub": AUTHORIZED_SUBJECT}, KEYWORD_RESEARCH_CAPABILITY, authorized_subjects="",
        ))
        self.assert_code("authorization_configuration_invalid", lambda: authorize_control(
            {"sub": AUTHORIZED_SUBJECT}, KEYWORD_RESEARCH_CAPABILITY, authorized_subjects="not-a-uuid",
        ))

    def test_undeclared_and_external_write_capabilities_are_rejected(self):
        for capability in ("publishing", "messaging", "email", "deployment", "destructive-write"):
            with self.subTest(capability=capability):
                self.assert_code("control_capability_not_allowed", lambda: authorize_control(
                    {"sub": AUTHORIZED_SUBJECT}, capability, authorized_subjects=AUTHORIZED_SUBJECT,
                ))

    def test_valid_local_operator_credential_is_explicitly_authorized(self):
        policy = authorize_control(
            {"mode": "local"}, KEYWORD_RESEARCH_CAPABILITY, authorized_subjects="",
        )
        self.assertEqual(policy.capability, KEYWORD_RESEARCH_CAPABILITY)


if __name__ == "__main__":
    unittest.main()
