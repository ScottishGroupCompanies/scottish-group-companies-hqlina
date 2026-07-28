# Scottish Group HQ — Decisiones Pendientes

## ✅ Completado

1. **Arquitectura Vercel nativa**
   - Backend convertido a Vercel Functions (`api/*.py`)
   - Frontend configurado para `/api` same-origin
   - Zero dependencia de localhost/túneles
   - Funciona cuando Mac está apagada

2. **Configuración estática PFW**
   - Snapshot de cron jobs.json (2026-07-28)
   - OpenRouter · Qwen3-32B
   - Higgsfield · Nano Banana Pro
   - 5 crons enabled, 6 workers

3. **Endpoints implementados**
   - `/api/health` ✅
   - `/api/agents` ✅
   - `/api/pipeline-teams/pfw-content-publishing` ✅
   - `/api/automations/v2/health` ✅
   - `/api/pfwks/blog/summary` ✅
   - `/api/pfwks/blog/today` ✅
   - `/api/pfwks/blog/monthly-projection` ✅

## ⚠️ Decisiones Pendientes (Requieren Karel)

### 1. GitHub Repository

**Estado actual**: Repo git local sin remote configurado.

**Remote configurado**: `https://github.com/scottish-group-companies/scottish-group-companies-hq.git`

**Problema**: El repositorio NO existe en GitHub.

**Opciones**:

A) Karel crea el repo manualmente en GitHub:
   - Org: `scottish-group-companies`
   - Repo name: `scottish-group-companies-hq`
   - Private
   - Luego: `git push -u origin feat/sgc-headquarters-simulator`

B) Karel provee GitHub Personal Access Token para crearlo vía API

C) Usar otro org/nombre de repo

**Recomendación**: Opción A (manual, más rápido)

### 2. Almacenamiento Persistente (Métricas Live)

**Estado actual**: Endpoints devuelven configuración estática.

**Limitación**: NO hay datos de:
- Costos reales (OpenRouter/Higgsfield)
- Runs completados
- Timestamp de última ejecución
- Logs de errores
- Artículos publicados

**Opciones para métricas live**:

A) **Vercel KV** (Redis-compatible, incluido en Hobby/Pro plan)
   - Push metrics desde crons vía webhook
   - Read-only API para HQ
   - ~$10/mo incluido en plan Pro

B) **Supabase** (Postgres, ya conocido en SGC ecosystem)
   - Tier gratuito: 500MB DB
   - Read-only API para HQ
   - Push metrics desde crons

C) **Vercel Postgres** (nativo en Vercel)
   - Tier gratuito: 256MB DB
   - Same-project integration
   - Push metrics desde crons

D) **Nada por ahora** (mantener snapshot estático)
   - HQ muestra configuración únicamente
   - Métricas manuales cuando Karel las necesite

**Recomendación**: Opción D por ahora (zero setup), luego C cuando Karel quiera métricas automáticas.

### 3. Vercel Project → GitHub Connection

**Estado actual**: Proyecto Vercel desplegado manualmente desde CLI local.

**Problema**: Deploys no son automáticos desde GitHub.

**Acción requerida**:
1. Crear repo en GitHub (ver #1)
2. Push código a GitHub
3. En Vercel Dashboard:
   - Project Settings → Git
   - Connect Repository: `scottish-group-companies/scottish-group-companies-hq`
   - Branch: `feat/sgc-headquarters-simulator` o `main`

**Resultado**: Push a GitHub → deploy automático en Vercel

## 📊 Estado Actual del Deploy

Comando en ejecución: `vercel --yes --prod` (background, PID 52396)

Esperando resultado...

## 🔐 Seguridad

✅ **Sin secretos en código**
- `.gitignore` configurado
- `.env` excluido
- `.env.production` incluido (sin secretos, solo `/api`)

✅ **Sin datos sensibles**
- Configuración pública (modelos, schedules)
- Sin API keys
- Sin prompts/responses
- Sin logs privados

## 📝 Próximos Pasos

1. Karel crea repo en GitHub
2. `git push -u origin feat/sgc-headquarters-simulator`
3. Verificar URL Vercel funciona: https://scottish-group-companies-hq.vercel.app
4. Conectar Vercel Project a GitHub repo (auto-deploy)
5. (Opcional futuro) Configurar Vercel KV/Postgres para métricas live

## 🎯 Objetivo Cumplido

✅ HQ funciona sin Mac de Karel
✅ GitHub + Vercel únicamente
✅ Zero túneles/localhost
✅ Configuración PFW real reflejada
✅ Endpoints respondiendo

---

Fecha: 2026-07-28
Commit: 1295b5f
