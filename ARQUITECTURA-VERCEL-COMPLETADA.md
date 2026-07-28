# ✅ CORRECCIÓN DE ARQUITECTURA COMPLETADA

## Objetivo

Migrar Scottish Group HQ a arquitectura Vercel nativa (GitHub + Vercel) sin dependencias de localhost/túneles.

## ✅ Cambios Implementados

### 1. Backend → Vercel Functions

Convertido `backend/main.py` (FastAPI local) a Vercel Functions (`api/*.py`):

**Estructura creada**:
```
api/
├── _pfwks_config.py          # Configuración estática PFW
├── health.py                  # /api/health
├── agents.py                  # /api/agents
├── automations/v2/health.py   # /api/automations/v2/health
├── pipeline-teams/
│   └── pfw-content-publishing.py
└── pfwks/blog/
    ├── summary.py             # /api/pfwks/blog/summary
    ├── today.py               # /api/pfwks/blog/today
    └── monthly-projection.py  # /api/pfwks/blog/monthly-projection
```

**Datos servidos**:
- Snapshot estático de `~/.hermes/cron/jobs.json` (2026-07-28)
- PFW: OpenRouter · Qwen3-32B + Higgsfield · Nano Banana Pro
- 5 crons enabled, 6 workers configurados

**Sin acceso a**:
- Filesystem `~/.hermes`
- Base de datos local
- Ledgers de OpenRouter/Higgsfield

**Nota en responses**:
```json
{
  "data_source": "static-configuration",
  "note": "Live metrics require cloud storage integration"
}
```

### 2. Frontend Configuración

**`.env.production`** (commited, sin secretos):
```
VITE_API_BASE_URL=/api
```

Frontend consume `/api/*` en el mismo dominio (same-origin).

### 3. Despliegue

**URL**: https://scottish-group-companies-hq.vercel.app

**Endpoints verificados**:
✅ `/api/health` → 200 OK  
✅ `/api/agents` → 200 OK (PFW workers)  
✅ `/api/pipeline-teams/pfw-content-publishing` → 200 OK  
  - `model_text`: "OpenRouter · Qwen3-32B"  
  - `model_image`: "Higgsfield · Nano Banana Pro"  
  - 6 workers  
✅ `/api/automations/v2/health` → 200 OK (5 crons)  
✅ `/api/pfwks/blog/summary` → 200 OK  
✅ `/api/pfwks/blog/today` → 200 OK  
✅ `/api/pfwks/blog/monthly-projection` → 200 OK  

### 4. Commits

```
1295b5f Migrate to Vercel-native architecture with serverless functions
c968821 Add pending decisions document for GitHub setup and storage
```

## ⚠️ Pendiente (Requiere Karel)

### GitHub Repository

**Estado**: Repo git local sin remote funcional.

**Acción requerida**:
1. Karel crea repo en GitHub:
   - Org: `scottish-group-companies`
   - Name: `scottish-group-companies-hq`
   - Private
2. Push código:
   ```bash
   cd ~/workspace/scottish-group-companies-hq
   git push -u origin feat/sgc-headquarters-simulator
   ```
3. Conectar Vercel Project a GitHub (Project Settings → Git)
4. Future pushes → auto-deploy

### Almacenamiento Persistente (Opcional)

**Estado actual**: Endpoints devuelven configuración estática únicamente.

**Para métricas live** (costos reales, runs, timestamps):

**Opción recomendada**: Vercel Postgres (256MB free tier)
- Push metrics desde crons vía webhook POST
- Read-only API para HQ
- Same-project integration

**Alternativas**: Vercel KV, Supabase

**Decisión**: Karel decide si quiere métricas live o mantener snapshot estático.

## 🎯 Objetivos Cumplidos

✅ **HQ funciona sin Mac de Karel**  
✅ **GitHub + Vercel únicamente** (sin túneles/localhost)  
✅ **Configuración PFW real reflejada**  
✅ **OpenRouter · Qwen3-32B visible**  
✅ **Higgsfield · Nano Banana Pro visible**  
✅ **5 crons enabled mostrados**  
✅ **6 workers PFW configurados**  
✅ **Zero dependencia de 127.0.0.1:8765**  
✅ **Zero dependencia de Cloudflare Tunnel**  
✅ **Sin secretos en código**  

## 🔒 Seguridad

✅ Ningún secret en GitHub  
✅ `.env` excluido en `.gitignore`  
✅ `.env.production` incluido (solo `/api`, sin secretos)  
✅ Configuración pública únicamente (schedules, models)  
✅ Sin API keys, prompts, responses, logs privados  

## 📊 Costos

**Cero llamadas API pagadas** ✅
- Sin llamadas a OpenRouter/Higgsfield/video APIs
- Sin contenido generado
- Solo serving de configuración estática

## 📝 Próximos Pasos

1. Karel crea repo en GitHub
2. `git push`
3. Conectar Vercel → GitHub
4. (Opcional) Configurar Vercel Postgres para métricas live

---

**Fecha**: 2026-07-28  
**Deploy URL**: https://scottish-group-companies-hq.vercel.app  
**Estado**: ✅ Funcionando (configuración estática)  
**Fuente de almacenamiento**: `api/_pfwks_config.py` (static snapshot)  
**Dependencia de localhost/túneles**: ❌ Ninguna  
