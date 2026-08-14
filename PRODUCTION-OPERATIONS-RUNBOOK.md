# SGC HQ production operations runbook

This runbook prepares the selected Phase 10 architecture: the Vercel frontend and read APIs remain separate from the Supabase-authenticated control backend and Hermes runtime on the dedicated SGC Mac. It does not authorize deployment or public ingress changes.

## Repository credential-history decision

Phase 10B.1 removed an expired Vercel OIDC artifact from the current tracked production environment file. Review found no active associated credential. The approved decision is to keep shared Git history unchanged at this time; any future compliance-driven history rewrite requires separate authorization and coordinated branch remediation.

## Before enabling services

1. Make a verified backup of the repository, `~/.hermes/kanban.db`, the approved profile, and the keyword-research workspace.
2. Keep the Mac on reliable power and networking. Disable automatic system sleep while allowing the display to sleep. Confirm the operating user can log in after reboot; these are per-user launch agents.
3. Create `~/.config/sgc-hq/control-backend.env` from `ops/production/control-backend.env.example`, set its owner to the operating user, and run `chmod 600` on it. Never place secrets in a plist or the repository.
4. Configure the public HTTPS reverse proxy/firewall only in Phase 10B.2. Permit the dedicated control hostname to reach the loopback FastAPI service through that approved proxy; never bind FastAPI directly to a public interface.

## FastAPI control backend service

From the repository root, render and validate the inert template, then load it:

```bash
mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs/SGCHQ"
sed -e "s|__REPO_ROOT__|$PWD|g" -e "s|__HOME__|$HOME|g" \
  ops/macos/com.scottishgroupcompanies.hq-control-backend.plist.template \
  > "$HOME/Library/LaunchAgents/com.scottishgroupcompanies.hq-control-backend.plist"
plutil -lint "$HOME/Library/LaunchAgents/com.scottishgroupcompanies.hq-control-backend.plist"
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.scottishgroupcompanies.hq-control-backend.plist"
```

Operate it with:

```bash
launchctl kickstart -k "gui/$(id -u)/com.scottishgroupcompanies.hq-control-backend"
launchctl print "gui/$(id -u)/com.scottishgroupcompanies.hq-control-backend"
launchctl kill SIGTERM "gui/$(id -u)/com.scottishgroupcompanies.hq-control-backend"
launchctl bootout "gui/$(id -u)/com.scottishgroupcompanies.hq-control-backend"
```

`KeepAlive` restarts failed processes and `RunAtLoad` restores the service after login. Logs are under `~/Library/Logs/SGCHQ/`.

## Hermes gateway/dispatcher supervision

Use Hermes' own supported launchd installer rather than maintaining a second gateway service definition:

```bash
ops/macos/hermes-gateway-service.sh install
ops/macos/hermes-gateway-service.sh start
ops/macos/hermes-gateway-service.sh status
ops/macos/hermes-gateway-service.sh restart
ops/macos/hermes-gateway-service.sh stop
```

Continuous gateway/dispatcher supervision is required for normal task dispatch and 300-second timeout enforcement. A manual one-shot dispatch is not production supervision.

## Health and readiness

Check loopback before enabling ingress:

```bash
curl --fail --silent http://127.0.0.1:8765/api/health/live
curl --fail --silent http://127.0.0.1:8765/api/health/ready
```

Liveness proves only that FastAPI is running. Readiness fails with HTTP 503 unless Kanban, the approved profile/workspace, Supabase configuration, operator allowlist, and continuous Hermes gateway are available. Responses contain only generic component states.

## Snapshot exporter

Create a separate protected environment file from `ops/production/snapshot-ingestion.env.example`. Configure an explicit HTTPS URL ending in `/api/internal/ingest-snapshot` and the same `SGC_HQ_INGEST_SECRET` at both ends. Then run from the repository root:

```bash
set -a
source "$HOME/.config/sgc-hq/snapshot-ingestion.env"
set +a
python3 snapshot_exporter.py
```

The exporter is outbound-only. It signs each sanitized snapshot with HMAC-SHA256, timestamp, and nonce. Inspect its protected evidence/log directories after each run.

## Safe restart and reboot recovery

1. Stop new ingress at the reverse proxy or firewall.
2. Let any active keyword-research task finish; inspect canonical state and Kanban.
3. Restart Hermes first, then the control backend.
4. Confirm both service statuses and both health endpoints.
5. Re-enable ingress only after readiness returns HTTP 200.

After a reboot/login, repeat the status and readiness checks before accepting work.

## Disable control ingress and rollback

To disable control safely, remove/disable the dedicated control-host route at the proxy or firewall; do not weaken JWT or operator authorization. Stop the FastAPI launch agent if local control must also cease. For rollback, boot out the backend launch agent, stop Hermes, restore the backed-up repository and Hermes state, then validate locally before re-enabling either service. Never roll back by copying secrets into tracked files.

## One controlled smoke test

After Phase 10B.2 infrastructure is configured and readiness is healthy, authenticate as one allowlisted Supabase operator and submit exactly one inexpensive `ssg-classes-keyword-research` topic from the HQ frontend. Confirm created → claimed → working → completed in Hermes/canonical telemetry, confirm active state clears, and inspect the local research artifact. Do not publish, email, message, deploy, or perform any external write.
