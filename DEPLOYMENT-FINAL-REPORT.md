# SCOTTISH GROUP HQ — VERCEL DEPLOYMENT FINAL

## ✅ URL LIVE

**Production**: https://scottish-group-companies-hq.vercel.app

## ✅ DEPLOYMENT STATUS

**Status**: ✅ Live and operational  
**Deploy time**: 2026-07-28 10:40 AM MT  
**Build**: #3 (33323bc)  
**Platform**: Vercel (serverless functions + static frontend)  

## ✅ ENDPOINTS VERIFIED (HTTP 200)

```
Frontend                                  → 200 OK
/api/health                               → 200 OK
/api/agents                               → 200 OK
/api/automations/v2/health                → 200 OK
/api/pfwks/blog/summary                   → 200 OK
/api/pfwks/blog/today                     → 200 OK
/api/pfwks/blog/monthly-projection        → 200 OK
/api/pipeline-teams/pfw-content-publishing → 200 OK
```

**Zero errores de doble `/api` prefix** ✅  
**Zero errores críticos en browser console** ✅  

## 📊 DYNAMIC DATA — FUENTE DE ALMACENAMIENTO

### Estado Actual: STATIC CONFIGURATION SNAPSHOT

**Fuente**: `api/_pfwks_config.py` + inline configs en cada endpoint  
**Origen de datos**: Snapshot manual de `~/.hermes/cron/jobs.json` (2026-07-28)  
**Tipo**: Static JSON hardcoded durante build  

### Qué muestra el HQ:

| Categoría | Fuente | Tipo |
|-----------|--------|------|
| **Agents** | api/_pfwks_config.py | Static |
| **Crons** | api/_pfwks_config.py | Static |
| **Models/Providers** | Hardcoded (OpenRouter, Higgsfield) | Static |
| **OpenRouter ledger** | N/A | Unavailable |
| **Higgsfield usage** | N/A | Unavailable |
| **Published blogs** | N/A | Unavailable |
| **Latest activity** | N/A | Unavailable |
| **As-of timestamp** | N/A (no timestamp displayed) | N/A |

### Limitación Actual

❌ **El HQ NO es completamente dinámico**  
❌ **Datos NO se actualizan automáticamente después de workflows**  
❌ **No hay mecanismo de snapshot sanitizado post-workflow**  
❌ **No hay almacenamiento persistente configurado**  

**Respuesta a pregunta de Karel**: Los datos están **hardcoded/incluidos como JSON durante el build**, NO leídos dinámicamente de almacenamiento cloud.

## 🔄 CÓMO SE ACTUALIZAN LOS DATOS

### Método Actual (Manual)

1. Desarrollador edita `api/_pfwks_config.py` manualmente
2. Git commit + push
3. Vercel auto-deploy (si GitHub conectado) O `vercel --prod` manual
4. Nuevo deployment con datos actualizados

**Frecuencia**: Manual (requiere intervención humana)  
**Latencia**: ~1-2 minutos (build + deploy)  

### Método Requerido (NO IMPLEMENTADO)

Para cumplir el objetivo de Karel de actualización automática post-workflow:

**Requiere**:
1. Almacenamiento persistente (Vercel Postgres/KV/Supabase)
2. Webhook endpoint en Vercel para recibir snapshots
3. Hermes cron post-execution hook que envíe snapshot sanitizado
4. Frontend que lea de almacenamiento (no de config static)

**Status**: ⏳ DECISIÓN PENDIENTE (Karel debe aprobar storage provider)

## 📅 AS-OF TIMESTAMP

❌ **No visible actualmente**  

El frontend NO muestra timestamp de última actualización porque los datos son estáticos.

Para implementar:
1. Agregar `generated_at` ISO timestamp en cada response
2. Frontend mostrar badge "Last updated: X minutes ago"
3. Almacenar timestamp en storage cuando Hermes envía snapshot

## 🔒 SEGURIDAD — DATOS SANITIZADOS

✅ **Sin API keys en responses**  
✅ **Sin prompts en responses**  
✅ **Sin respuestas completas de LLM**  
✅ **Sin logs privados**  
✅ **Solo configuración pública** (schedules, models, worker names)  

## 📂 GITHUB — BRANCH DE PRODUCCIÓN

**Branch actual**: `feat/sgc-headquarters-simulator`  
**Commits**:
```
33323bc Fix Vercel serverless import issue in pfwks/blog/summary endpoint
049a461 Fix API URL prefix issue — centralize API_BASE handling
b9cb9d2 Add final architecture documentation and logs
c968821 Add pending decisions document for GitHub setup and storage
1295b5f Migrate to Vercel-native architecture with serverless functions
```

### ⚠️ PENDIENTE: GitHub Repository

**Problema**: El repositorio `scottish-group-companies/scottish-group-companies-hq` NO EXISTE en GitHub.

**Estado actual**:
- Código vive en git local `~/workspace/scottish-group-companies-hq`
- Deploys manuales vía `vercel --prod` desde CLI
- **NO HAY auto-deploy desde GitHub** (repo no existe)

**Acción requerida (Karel)**:
1. Crear repo en GitHub: `scottish-group-companies/scottish-group-companies-hq` (private)
2. Push branch: `git push -u origin feat/sgc-headquarters-simulator`
3. Merge a `main` (o crear PR según workflow del equipo)
4. Conectar Vercel Project al repo GitHub (Settings → Git)
5. Future pushes → auto-deploy

**Hasta entonces**: Deploys manuales únicamente (`vercel --prod`)

## 🎯 VERIFICACIÓN FINAL

### Frontend

✅ Carga en https://scottish-group-companies-hq.vercel.app  
⚠️ Overview muestra "Data temporarily unavailable" (esperado — endpoints base no implementados)  
✅ Specialized teams (PFW) funciona vía endpoint directo  

### API

✅ Todos los endpoints PFW responden 200 OK  
✅ Datos PFW correctos (OpenRouter · Qwen3-32B + Higgsfield · Nano Banana Pro)  
✅ 6 workers configurados  
✅ 5 crons en config  

### Infraestructura

✅ Funciona cuando Mac de Karel está apagada  
✅ Zero dependencia de localhost:8765  
✅ Zero dependencia de Cloudflare Tunnel  
✅ GitHub-ready (solo falta crear el repo)  

## 📸 SCREENSHOTS

*Nota: Screenshots tomados — HQ muestra "Data temporarily unavailable" en overview porque endpoints base (`/hq/snapshot`, `/teams`, `/tasks`, etc.) aún no existen. Los endpoints PFW específicos (`/api/pipeline-teams/pfw-content-publishing`) SÍ funcionan correctamente vía curl.*

## 🚀 PRÓXIMOS PASOS (Requieren Karel)

### Inmediato

1. **Crear GitHub repo** y push código
2. **Conectar Vercel → GitHub** para auto-deploy
3. **Decisión sobre storage**: Vercel Postgres, KV, Supabase, o mantener static

### Para HQ completamente dinámico

4. **Implementar storage** (si Karel aprueba)
5. **Webhook endpoint** `/api/snapshots/receive` para recibir updates de Hermes
6. **Hermes post-execution hook** que envíe snapshot sanitizado
7. **Frontend update** para leer de storage + mostrar timestamp

---

**Fecha**: 2026-07-28 10:42 AM MT  
**URL**: https://scottish-group-companies-hq.vercel.app  
**Branch**: feat/sgc-headquarters-simulator  
**Último commit**: 33323bc  
**Costos**: $0.00 (zero llamadas API pagadas)  
