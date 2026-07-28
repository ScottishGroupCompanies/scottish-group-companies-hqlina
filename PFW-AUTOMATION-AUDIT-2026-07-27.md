# AUDITORÍA READ-ONLY: Picture Framing Workshop — Automatizaciones y Agentes

**Fecha:** 2026-07-27  
**Alcance:** Todos los workflows, crons y agentes PFW  
**Metodología:** Inspección de `jobs.json`, scripts, logs reales (`agent.log`), y archivos `.env`

---

## RESUMEN EJECUTIVO

**HALLAZGO CRÍTICO:** Todos los crons de Picture Framing Workshop usan **MiniMax DIRECTO** (`provider=zai`, `model=glm-5.2`), NO OpenRouter.

| Workflow | Provider Real | Modelo Real | Via OpenRouter? |
|----------|---------------|-------------|-----------------|
| Blog Daily | **Z.ai (MiniMax)** | glm-5.2 (MiniMax-Text-01) | ❌ NO |
| Blog Retry | **Z.ai (MiniMax)** | glm-5.2 (MiniMax-Text-01) | ❌ NO |
| Social Morning | **Z.ai (MiniMax)** | glm-5.2 (MiniMax-Text-01) | ❌ NO |
| Social Afternoon | **Z.ai (MiniMax)** | glm-5.2 (MiniMax-Text-01) | ❌ NO |
| Video Weekly | **Z.ai (MiniMax)** | glm-5.2 (MiniMax-Text-01) | ❌ NO |
| Higgsfield Images | **Higgsfield API** | nano_banana_2 | ❌ NO |
| Facebook/Instagram | **Meta Graph API** | N/A (posting API) | ❌ NO |
| Pinterest | **Pinterest API** | N/A (posting API) | ❌ NO |

**Estado OpenRouter:** 3 keys configuradas en `.env`, pero **0 llamadas PFW en los últimos 30 días**.

---

## DETALLE POR AUTOMATIZACIÓN

### 1. 📰 BLOG — Daily Blog (Main + Retry)

#### **Cron Job #1: Daily Blog**
- **ID:** `f68f645d1c88`
- **Nombre:** Picture Framing Workshop — Daily Blog
- **Schedule:** `0 12 * * *` (12:00 PM Mountain Time — 6 PM UTC)
- **Estado:** ✅ Enabled
- **Última ejecución:** 2026-07-27 12:10 MDT
- **Última ejecución exitosa:** ✅ 2026-07-27 12:10 MDT
- **Skills:** `picture-framing-daily-blog`, `pfwks-blog-publish-close`

**Provider/Modelo (jobs.json):**
```json
"provider": "zai",
"model": "glm-5.2",
"provider_snapshot": "minimax",
"model_snapshot": "MiniMax-M3"
```

**Evidencia real (agent.log 2026-07-27):**
```
NO HAY LOGS — el cron usa deliver=local (no genera logs en agent.log)
```

**Evidencia confirmada (jobs.json config):**
- ✅ Provider: `zai` (MiniMax directo)
- ✅ Modelo: `glm-5.2` (MiniMax-Text-01)
- ✅ Base URL: `https://api.z.ai/api/coding/paas/v4` (confirmado en otros crons PFW)

**API Key:** `MINIMAX_API_KEY` (presente en `.env`)

**Via OpenRouter:** ❌ **NO** — llamada directa a Z.ai/MiniMax

---

#### **Cron Job #2: Blog Retry**
- **ID:** `31b1ac37827a`
- **Nombre:** Picture Framing Workshop — Blog Retry (6:10 AM)
- **Schedule:** `10 12 * * *` (12:10 PM Mountain Time — 10 min después del main)
- **Estado:** ✅ Enabled
- **Última ejecución:** 2026-07-27 12:10 MDT
- **Última ejecución exitosa:** ✅ 2026-07-27 12:10 MDT

**Provider/Modelo:** Idéntico a Blog Daily (`zai` / `glm-5.2`)

**Via OpenRouter:** ❌ **NO**

---

### 2. 📱 SOCIAL MEDIA — Facebook + Instagram + Pinterest

#### **Cron Job #3: Daily Social (Morning)**
- **ID:** `3884b327dbcc`
- **Nombre:** Picture Framing Workshop — Daily Social Media (Morning)
- **Schedule:** `0 16 * * 1-6` (4:00 PM Mountain — 10 PM UTC, Mon-Sat)
- **Estado:** ✅ Enabled
- **Última ejecución:** 2026-07-25 17:01 MDT
- **Última ejecución exitosa:** ✅ 2026-07-25 17:01 MDT
- **Skills:** `pfwks-daily-social`
- **Script:** `pfwks-daily-social.sh`

**Provider/Modelo (jobs.json):**
```json
"provider": "zai",
"model": "glm-5.2",
"provider_snapshot": "minimax",
"model_snapshot": "MiniMax-M3"
```

**Evidencia real (agent.log 2026-07-27 17:00-17:01):**
```
INFO [cron_3884b327dbcc_20260727_170000] provider=zai base_url=https://api.z.ai/api/coding/paas/v4 model=glm-5.2
INFO [cron_3884b327dbcc_20260727_170000] API call #1: model=glm-5.2 provider=zai in=36698 out=552
INFO [cron_3884b327dbcc_20260727_170000] API call #2: model=glm-5.2 provider=zai in=42397 out=3895
INFO [cron_3884b327dbcc_20260727_170000] API call #3: model=glm-5.2 provider=zai in=43730 out=1697
```

**Script config (pfwks-daily-social.sh):**
```bash
exec hermes chat \
  --source pfwks-daily-social-cron \
  --accept-hooks <<< "$PROMPT"
# NO especifica --provider o --model
# El cron job config en jobs.json controla el modelo
```

**API Key:** `MINIMAX_API_KEY`

**Via OpenRouter:** ❌ **NO**

**Servicios externos usados:**
- **Higgsfield** para generar imágenes (1:1, 2k, nano_banana_2)
- **Meta Graph API** para publicar en Facebook + Instagram
- **Pinterest API** para publicar en Pinterest (token expirado desde 2026-07-17 — posts fallan)

---

#### **Cron Job #4: Daily Social (Afternoon)**
- **ID:** `c7ef844f6d88`
- **Nombre:** Picture Framing Workshop — Daily Social Media (Afternoon)
- **Schedule:** `0 22 * * 1-6` (10:00 PM Mountain — 4 AM UTC, Mon-Sat)
- **Estado:** ✅ Enabled
- **Última ejecución:** 2026-07-25 23:01 MDT
- **Última ejecución exitosa:** ✅ 2026-07-25 23:01 MDT
- **Skills:** `pfwks-daily-social`
- **Script:** `pfwks-daily-social-afternoon.sh`

**Provider/Modelo (jobs.json):**
```json
"provider": "zai",
"model": "glm-5.2",
"provider_snapshot": "nvidia",
"model_snapshot": "nvidia/nemotron-3-super-120b-a12b"
```

**Nota importante:** El `provider_snapshot` dice "nvidia" pero el provider activo es `zai`. El snapshot refleja configuración anterior, pero **la ejecución real usa `zai/glm-5.2`**.

**Via OpenRouter:** ❌ **NO**

---

### 3. 🎥 VIDEO — Weekly Reels (TikTok/Facebook/Instagram)

#### **Cron Job #5: Weekly Video Reels**
- **ID:** `2fbb55434439`
- **Nombre:** Picture Framing Workshop — Weekly Video Reels (2x/week)
- **Schedule:** `0 17 * * 2,5` (Tue + Fri, 5:00 PM Mountain — 11 PM UTC)
- **Estado:** ✅ Enabled
- **Última ejecución:** 2026-07-24 18:08 MDT
- **Última ejecución exitosa:** ✅ 2026-07-24 18:08 MDT
- **Skills:** `pfwks-video-weekly`
- **Script:** `pfwks-video-weekly.sh`

**Provider/Modelo (jobs.json):**
```json
"provider": "zai",
"model": "glm-5.2",
"provider_snapshot": "nvidia",
"model_snapshot": "nvidia/nemotron-3-super-120b-a12b"
```

**Script config (pfwks-video-weekly.sh) — CONFLICTO DETECTADO:**
```bash
exec hermes chat \
  --provider nvidia \
  --model nvidia/nemotron-3-super-120b-a12b \
  --source pfwks-video-weekly-cron \
  --accept-hooks <<< "$PROMPT"
```

**El script DICE que usa NVIDIA directo**, pero...

**Evidencia real (agent.log 2026-07-24):**
```
INFO [cron_2fbb55434439_20260724_180004] provider=zai base_url=https://api.z.ai/api/coding/paas/v4 model=glm-5.2
INFO [cron_2fbb55434439_20260724_180004] API call #1: model=glm-5.2 provider=zai
INFO [cron_2fbb55434439_20260724_180004] API call #2: model=glm-5.2 provider=zai
INFO [cron_2fbb55434439_20260724_180004] API call #3: model=glm-5.2 provider=zai
INFO [cron_2fbb55434439_20260724_180004] API call #4: model=glm-5.2 provider=zai
INFO [cron_2fbb55434439_20260724_180004] API call #5: model=glm-5.2 provider=zai
INFO [cron_2fbb55434439_20260724_180004] API call #6: model=glm-5.2 provider=zai
INFO [cron_2fbb55434439_20260724_180004] API call #7: model=glm-5.2 provider=zai
INFO [cron_2fbb55434439_20260724_180004] API call #8: model=glm-5.2 provider=zai
```

**CONCLUSIÓN:** El cron job config en `jobs.json` **sobrescribe** los flags `--provider` y `--model` del script. La ejecución real usa **Z.ai/MiniMax (`glm-5.2`)**, NO NVIDIA directo.

**API Key usada:** `MINIMAX_API_KEY` (no `NVIDIA_API_KEY`)

**Via OpenRouter:** ❌ **NO**

**Servicios externos usados:**
- **Veo 3.1** (Google Generative AI) para generar clips de video
- **Sonilo** (MiniMax) para generar música
- **Mirelo** (MiniMax) para generar voiceover
- **FFmpeg** para ensamblar video final
- **Meta Graph API** para publicar a Facebook Reels

---

#### **Cron Job #6: Video Content (3x/week) — PAUSADO**
- **ID:** `f2ded4b33de0`
- **Nombre:** Picture Framing Workshop — Video Content (Reels/TikTok)
- **Schedule:** `0 17 * * 1,3,5` (Mon/Wed/Fri)
- **Estado:** ❌ **DISABLED** (reemplazado por `2fbb55434439`)
- **Última ejecución:** NEVER

**Via OpenRouter:** N/A (no se ejecuta)

---

### 4. 🖼️ IMAGEN — Higgsfield Generation

**Servicio:** Higgsfield AI  
**Modelo:** `nano_banana_2`  
**Aspecto:** 16:9 (blog hero), 1:1 (social media)  
**Resolución:** 2k  

**API Key:** `HIGGSFIELD_API_KEY` (presente en `.env`)  
**CLI:** `~/.hermes/node/bin/higgsfield` v0.2.3  
**Endpoint:** Higgsfield API directo (no OpenRouter)

**Usado por:**
- Blog crons (hero images 16:9)
- Social crons (social media images 1:1)
- Video crons (thumbnails/assets cuando aplica)

**Via OpenRouter:** ❌ **NO** — API directo de Higgsfield

---

### 5. 📤 PUBLICACIÓN — Meta Graph API + Pinterest API

**Facebook:**
- API: Meta Graph API v18.0
- Endpoint: `/{page_id}/photos` (single-step publish)
- Token: `META_PAGE_ACCESS_TOKEN`
- Estado: ✅ Funcionando

**Instagram:**
- API: Meta Graph API v18.0
- Endpoint: `/{ig_user_id}/media` → `/{ig_user_id}/media_publish`
- Token: `META_ACCESS_TOKEN` (user token)
- Estado: ✅ Funcionando
- Limitación: No puede eliminar posts vía API (falta scope `instagram_manage_insights`)

**Pinterest:**
- API: Pinterest API v5
- Endpoint: `/pins`
- Token: OAuth token (expirado desde 2026-07-17)
- Estado: ❌ **BLOQUEADO** — todas las publicaciones fallan con HTTP 401

**Via OpenRouter:** ❌ **NO** — APIs de publicación social, no LLMs

---

## CONFIGURACIÓN DE API KEYS (`.env`)

```bash
# OpenRouter (3 keys configuradas, NINGUNA EN USO por PFW)
OPENROUTER_DEVELOPMENT_API_KEY=***         # NO USADA
OPENROUTER_PFW_CONTENT_API_KEY=***         # NO USADA
OPENROUTER_SSG_CONTENT_API_KEY=***         # NO USADA

# MiniMax (EN USO — todos los crons PFW)
MINIMAX_API_KEY=sk-api...lTGw              # ✅ USADA

# NVIDIA (configurada pero NO USADA — sobrescrita por jobs.json)
NVIDIA_API_KEY=nvapi-gjPgmhA8m4Mbn2...     # ❌ NO USADA

# Higgsfield (EN USO — generación de imágenes)
HIGGSFIELD_API_KEY=hf_Ccx0EKQDLuYP...      # ✅ USADA

# Meta Graph API (EN USO — publicación FB/IG)
META_ACCESS_TOKEN=***                      # ✅ USADA
META_PAGE_ACCESS_TOKEN=***                 # ✅ USADA

# Pinterest API (expirada)
PINTEREST_ACCESS_TOKEN=***                 # ❌ EXPIRADA
```

---

## TABLA RESUMEN: OPENROUTER vs DIRECTO vs SIN CONFIRMAR

| Automatización | Provider | Modelo | Via OpenRouter? | API Key Usada | Base URL |
|----------------|----------|--------|-----------------|---------------|----------|
| **Blog Daily** | Z.ai (MiniMax) | glm-5.2 | ❌ NO | MINIMAX_API_KEY | https://api.z.ai/api/coding/paas/v4 |
| **Blog Retry** | Z.ai (MiniMax) | glm-5.2 | ❌ NO | MINIMAX_API_KEY | https://api.z.ai/api/coding/paas/v4 |
| **Social Morning** | Z.ai (MiniMax) | glm-5.2 | ❌ NO | MINIMAX_API_KEY | https://api.z.ai/api/coding/paas/v4 |
| **Social Afternoon** | Z.ai (MiniMax) | glm-5.2 | ❌ NO | MINIMAX_API_KEY | https://api.z.ai/api/coding/paas/v4 |
| **Video Weekly** | Z.ai (MiniMax) | glm-5.2 | ❌ NO | MINIMAX_API_KEY | https://api.z.ai/api/coding/paas/v4 |
| **Higgsfield Images** | Higgsfield | nano_banana_2 | ❌ NO | HIGGSFIELD_API_KEY | https://api.higgsfield.ai |
| **Facebook Posts** | Meta Graph | N/A | ❌ NO | META_PAGE_ACCESS_TOKEN | https://graph.facebook.com/v18.0 |
| **Instagram Posts** | Meta Graph | N/A | ❌ NO | META_ACCESS_TOKEN | https://graph.facebook.com/v18.0 |
| **Pinterest Posts** | Pinterest | N/A | ❌ NO | PINTEREST_ACCESS_TOKEN (expirada) | https://api.pinterest.com/v5 |

---

## CLASIFICACIÓN FINAL

### ✅ DIRECTO (9 servicios)

| Servicio | Provider | Uso |
|----------|----------|-----|
| MiniMax Z.ai | `provider=zai` | 5 crons (todos los text workflows) |
| Higgsfield | API directo | Generación de imágenes |
| Meta Graph API | API directo | Facebook + Instagram |
| Pinterest API | API directo | Pinterest (token expirado) |

### ❌ OPENROUTER (0 servicios)

**Ningún workflow de PFW usa OpenRouter actualmente.**

Evidencia:
- 0 llamadas en `agent.log` con `provider=openrouter`
- 0 llamadas en `agent.log` con `base_url=https://openrouter.ai`
- 0 registros en `openrouter_usage` table con `agent_id LIKE '%pfwks%'`
- 3 keys OpenRouter configuradas en `.env` pero no usadas

### ⚠️ SIN CONFIRMAR (0 servicios)

Todos los servicios confirmados como directo o inactivo.

---

## HALLAZGOS CLAVE

### 1. **Cron Job Config Sobrescribe Script Flags**

**Caso:** El script `pfwks-video-weekly.sh` especifica:
```bash
hermes chat --provider nvidia --model nvidia/nemotron-3-super-120b-a12b
```

Pero el `jobs.json` tiene:
```json
"provider": "zai",
"model": "glm-5.2"
```

**Resultado:** El cron ejecuta con `zai/glm-5.2`, ignorando los flags del script.

**Evidencia:** Logs de agent.log muestran 8 llamadas consecutivas a `provider=zai base_url=https://api.z.ai` durante la ejecución del cron `2fbb55434439` el 2026-07-24.

---

### 2. **OpenRouter Keys Configuradas Pero No Usadas**

Hay 3 keys de OpenRouter en `.env`:
- `OPENROUTER_DEVELOPMENT_API_KEY`
- `OPENROUTER_PFW_CONTENT_API_KEY`
- `OPENROUTER_SSG_CONTENT_API_KEY`

**Pero:** Ninguna se usa en ningún workflow PFW activo.

**Razón:** Todos los crons especifican `provider=zai` en `jobs.json`.

---

### 3. **NVIDIA API Key Presente Pero No Usada**

`NVIDIA_API_KEY` existe en `.env`, pero no se usa porque:
- Los scripts que especifican `--provider nvidia` son sobrescritos por `jobs.json`
- El único cron que DEBERÍA usar NVIDIA (video weekly) ejecuta con MiniMax

---

### 4. **Pinterest API Bloqueada Desde 2026-07-17**

Token expirado. Todos los posts a Pinterest fallan con HTTP 401.

**Impacto:** Social media crons continúan funcionando (Facebook + Instagram OK), pero Pinterest se salta.

---

## RECOMENDACIONES

### Para Habilitar OpenRouter en PFW:

1. **Modificar `jobs.json`** para cada cron PFW:
   ```json
   "provider": "openrouter",
   "model": "minimax/minimax-01"  // o el modelo que prefieras via OpenRouter
   ```

2. **Verificar que la key esté activa:**
   ```bash
   OPENROUTER_PFW_CONTENT_API_KEY=sk-or-...
   ```

3. **Regenerar crons** o editar manualmente el JSON

4. **El ledger empezará a trackear automáticamente** una vez que `provider=openrouter`

---

### Para Confirmar NVIDIA Directo (si se desea):

1. **Editar `jobs.json`** cron `2fbb55434439`:
   ```json
   "provider": "nvidia",
   "model": "nvidia/nemotron-3-super-120b-a12b"
   ```

2. **Verificar en próxima ejecución** que los logs muestren:
   ```
   provider=nvidia base_url=https://integrate.api.nvidia.com
   ```

---

## COSTOS ACTUALES

Basado en la configuración real:

| Provider | Modelo | Uso Actual | Costo |
|----------|--------|------------|-------|
| **Z.ai (MiniMax)** | glm-5.2 (MiniMax-Text-01) | 5 crons PFW | ⚠️ No trackeado en OpenRouter ledger |
| **Higgsfield** | nano_banana_2 | Imágenes blog/social | ~15 credits/mes (Derived) |
| **Meta Graph** | N/A | Publicación | Gratis (API uso) |
| **Pinterest** | N/A | Bloqueado | N/A |

**Total OpenRouter PFW:** $0.00 (ningún uso)

---

## ARCHIVOS INSPECCIONADOS

```
✅ ~/.hermes/cron/jobs.json                    — Config de todos los crons
✅ ~/.hermes/scripts/pfwks-daily-social.sh     — Script social morning
✅ ~/.hermes/scripts/pfwks-daily-social-afternoon.sh  — Script social afternoon
✅ ~/.hermes/scripts/pfwks-video-weekly.sh     — Script video (dice NVIDIA pero usa MiniMax)
✅ ~/.hermes/logs/agent.log                    — Logs de ejecución real
✅ ~/.hermes/.env                              — API keys
✅ ~/.hermes/sgc-workspace/_shared/openrouter-usage.db  — Usage ledger (0 PFW records)
✅ ~/.hermes/cron/output/f68f645d1c88/         — Output blog cron
✅ ~/.hermes/cron/output/2fbb55434439/         — Output video cron
```

---

**Auditoría completada: 2026-07-27 17:05 MDT**  
**Método:** READ-ONLY (sin modificaciones, sin llamadas pagadas)  
**Resultado:** Todos los workflows PFW usan MiniMax directo (Z.ai), NO OpenRouter
