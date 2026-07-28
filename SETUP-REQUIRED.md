# VERCEL AUTO-DEPLOY FIX + STORAGE SETUP

## AUTO-DEPLOY ISSUE

**Síntoma**: Pushes a `main` disparan deployments que quedan en UNKNOWN status.

**Causa probable**: Root Directory no configurado en Vercel dashboard.

### FIX REQUERIDO (Acción de Karel)

1. Ir a: https://vercel.com/scottish-group-companies/scottish-group-companies-hq/settings/git
2. Verificar **Git Repository** está conectado a:
   - `ScottishGroupCompanies/scottish-group-companies-hqlina`
   - Production Branch: `main`

3. Ir a: https://vercel.com/scottish-group-companies/scottish-group-companies-hq/settings/general
4. Configurar **Root Directory**:
   - Dejar vacío o `.` (NO `frontend/`)
   - El `vercel.json` ya maneja el subdirectorio

5. **Build & Development Settings**:
   - Framework Preset: `Other`
   - Build Command: `cd frontend && npm run build`
   - Output Directory: `frontend/dist`
   - Install Command: `cd frontend && npm install`

6. Guardar y hacer un push de prueba a `main`.

### Verificación

Después del push:
```bash
vercel ls scottish-group-companies-hq
```

El deployment debe mostrar `● Ready` en lugar de `UNKNOWN`.

---

## STORAGE SETUP — VERCEL KV

**Selección**: Vercel KV (Redis-based key-value)

**Justificación**:
- Ideal para snapshots JSON pequeños (<10KB cada uno)
- Free tier: 256MB storage, 10K commands/day (suficiente para 100+ actualizaciones diarias)
- API simple: set/get con TTL
- Latencia ultra-baja (<10ms)

### Acción Requerida (Karel)

1. Ir a: https://vercel.com/scottish-group-companies/scottish-group-companies-hq/stores
2. Click **Create Database**
3. Seleccionar **KV (Key-Value)**
4. Database Name: `sgc-hq-snapshots`
5. Region: `US East (Virginia)` (cercano a Denver)
6. Plan: **Free** (256MB, 10K commands/day)
7. Click **Create**

8. Conectar a proyecto:
   - Select project: `scottish-group-companies-hq`
   - Environment: `Production`, `Preview`, `Development`
   - Click **Connect**

9. Vercel auto-crea environment variables:
   ```
   KV_REST_API_URL
   KV_REST_API_TOKEN
   KV_REST_API_READ_ONLY_TOKEN
   ```

### Verificación

Después de conectar:
```bash
vercel env ls
```

Debe mostrar las 3 variables KV_*.

---

## INGESTION ENDPOINT — AUTHENTICATION

**Endpoint**: `/api/hermes/snapshot`  
**Method**: POST  
**Auth**: Bearer token

### Token Generation

Karel debe generar un token seguro:

```bash
# Generar token aleatorio
openssl rand -hex 32
```

Ejemplo output: `a1b2c3d4e5f6...` (64 caracteres)

### Configurar en Vercel

```bash
# Agregar HERMES_INGEST_TOKEN a Vercel
vercel env add HERMES_INGEST_TOKEN production
# Pegar el token generado
```

### Configurar en Hermes

Agregar a `~/.hermes/.env`:
```bash
SGC_HQ_INGEST_URL=https://scottish-group-companies-hq.vercel.app/api/hermes/snapshot
SGC_HQ_INGEST_TOKEN=a1b2c3d4e5f6...  # El mismo token
```

---

## NEXT STEPS

Después de completar estas 3 acciones:

1. ✅ Auto-deploy configurado
2. ✅ Vercel KV conectado
3. ✅ Tokens configurados

→ Implementaré el endpoint de ingestión y el hook post-workflow en Hermes.
