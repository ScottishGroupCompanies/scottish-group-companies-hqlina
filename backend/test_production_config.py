import sqlite3
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

import main
from production_config import (
    CORS_HEADERS,
    CORS_METHODS,
    ProductionConfigurationError,
    RuntimePaths,
    parse_allowed_origins,
    validate_production_configuration,
)
from readiness import _launchd_gateway_supervised, readiness_status


PROJECT_URL = "https://project-one.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_public_test_value"
AUTHORIZED_SUBJECT = "11111111-1111-4111-8111-111111111111"


class ProductionConfigurationTests(unittest.TestCase):
    def runtime(self, root: Path) -> RuntimePaths:
        kanban = root / "kanban.db"
        connection = sqlite3.connect(kanban)
        connection.execute("CREATE TABLE tasks (id TEXT)")
        connection.close()
        profile = root / "profile"
        profile.mkdir()
        (profile / "profile.yaml").write_text("name: test\n")
        workspace = root / "workspace"
        workspace.mkdir()
        hermes = root / "hermes"
        executable = hermes / "venv" / "bin" / "hermes"
        executable.parent.mkdir(parents=True)
        executable.touch()
        executable.chmod(0o700)
        return RuntimePaths(kanban, profile, workspace, hermes)

    def production_environment(self):
        return {
            "SGC_HQ_ENV": "production",
            "SUPABASE_URL": PROJECT_URL,
            "SUPABASE_PUBLISHABLE_KEY": PUBLISHABLE_KEY,
            "HQ_CONTROL_AUTHORIZED_SUBJECTS": AUTHORIZED_SUBJECT,
            "SGC_HQ_ALLOWED_ORIGINS": "https://hq.example.test",
        }

    def test_production_configuration_accepts_complete_exact_configuration(self):
        with tempfile.TemporaryDirectory() as directory:
            validate_production_configuration(self.runtime(Path(directory)), self.production_environment())

    def test_production_configuration_fails_closed_for_every_required_boundary(self):
        with tempfile.TemporaryDirectory() as directory:
            paths = self.runtime(Path(directory))
            for key in (
                "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY",
                "HQ_CONTROL_AUTHORIZED_SUBJECTS", "SGC_HQ_ALLOWED_ORIGINS",
            ):
                environment = self.production_environment()
                environment[key] = ""
                with self.subTest(key=key), self.assertRaises(ProductionConfigurationError):
                    validate_production_configuration(paths, environment)

    def test_production_configuration_fails_closed_for_runtime_boundaries(self):
        mutations = (
            lambda paths: paths.kanban_db.unlink(),
            lambda paths: (paths.profile_dir / "profile.yaml").unlink(),
            lambda paths: paths.workspace_dir.rmdir(),
            lambda paths: (paths.hermes_root / "venv" / "bin" / "hermes").chmod(0o600),
        )
        for index, mutate in enumerate(mutations):
            with self.subTest(boundary=index), tempfile.TemporaryDirectory() as directory:
                paths = self.runtime(Path(directory))
                mutate(paths)
                with self.assertRaises(ProductionConfigurationError):
                    validate_production_configuration(paths, self.production_environment())

    def test_production_origins_are_exact_https_origins(self):
        self.assertEqual(
            parse_allowed_origins("https://hq.example.test,https://preview.example.test/", production=True),
            ("https://hq.example.test", "https://preview.example.test"),
        )
        for value in (
            "*", "http://hq.example.test", "https://*.example.test",
            "https://hq.example.test/path", "https://user@hq.example.test",
            "https://hq.example.test:invalid",
        ):
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_allowed_origins(value, production=True)

    def test_cors_has_no_wildcards_or_credentials(self):
        middleware = next(item for item in main.app.user_middleware if item.cls.__name__ == "CORSMiddleware")
        self.assertEqual(tuple(middleware.kwargs["allow_methods"]), CORS_METHODS)
        self.assertEqual(tuple(middleware.kwargs["allow_headers"]), CORS_HEADERS)
        self.assertFalse(middleware.kwargs["allow_credentials"])
        self.assertNotIn("*", middleware.kwargs["allow_origins"])

    def test_readiness_reports_components_without_paths_or_secrets(self):
        with tempfile.TemporaryDirectory() as directory:
            paths = self.runtime(Path(directory))
            ready, checks = readiness_status(
                paths,
                supabase_url=PROJECT_URL,
                supabase_publishable_key=PUBLISHABLE_KEY,
                authorized_subjects=AUTHORIZED_SUBJECT,
                gateway_check=lambda _root: True,
            )
            self.assertTrue(ready)
            self.assertEqual(set(checks), {
                "process", "kanban", "profile", "workspace", "gateway",
                "authentication", "authorization",
            })
            self.assertNotIn(str(paths.workspace_dir), str(checks))
            not_ready, failed = readiness_status(
                paths,
                supabase_url=PROJECT_URL,
                supabase_publishable_key=PUBLISHABLE_KEY,
                authorized_subjects=AUTHORIZED_SUBJECT,
                gateway_check=lambda _root: False,
            )
            self.assertFalse(not_ready)
            self.assertEqual(failed["gateway"], "unavailable")

    def test_launchd_readiness_requires_the_official_running_service(self):
        with tempfile.TemporaryDirectory() as directory:
            home = Path(directory)
            agents = home / "Library" / "LaunchAgents"
            agents.mkdir(parents=True)
            service = agents / "ai.hermes.gateway.plist"
            service.write_text(
                '<?xml version="1.0" encoding="UTF-8"?>\n'
                '<plist version="1.0"><dict><key>Label</key>'
                '<string>ai.hermes.gateway</string></dict></plist>\n'
            )
            running = lambda *args, **kwargs: SimpleNamespace(
                returncode=0, stdout="state = running\npid = 123", stderr="",
            )
            stopped = lambda *args, **kwargs: SimpleNamespace(
                returncode=0, stdout="state = exited", stderr="",
            )
            self.assertTrue(_launchd_gateway_supervised(home=home, runner=running))
            self.assertFalse(_launchd_gateway_supervised(home=home, runner=stopped))

    def test_cloudflare_access_authentication_path_is_removed(self):
        source = Path(main.__file__).read_text()
        for forbidden in ("CF_ACCESS_TEAM_DOMAIN", "Cf-Access-Jwt-Assertion", "validate_cf_jwt", "require_cf_auth"):
            self.assertNotIn(forbidden, source)

    def test_launchd_uses_bash_for_the_bash_launcher(self):
        template = Path(__file__).resolve().parents[1] / "ops" / "macos" / "com.scottishgroupcompanies.hq-control-backend.plist.template"
        source = template.read_text()
        self.assertIn("<string>/bin/bash</string>", source)
        self.assertNotIn("<string>/bin/zsh</string>", source)


if __name__ == "__main__":
    unittest.main()
