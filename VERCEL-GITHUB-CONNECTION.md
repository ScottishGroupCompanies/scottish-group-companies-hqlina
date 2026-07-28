# VERCEL + GITHUB CONNECTION GUIDE

## ✅ GitHub Setup Complete

**Repository**: https://github.com/ScottishGroupCompanies/scottish-group-companies-hqlina  
**Visibility**: Private ✅  
**Branches pushed**:
- `main` (7402ae0) — Production
- `feat/sgc-headquarters-simulator` (7402ae0) — Feature branch

## 🔗 Connect Vercel to GitHub

### Via Vercel Dashboard (Recommended)

1. **Navigate to Project Settings**
   - Go to: https://vercel.com/scottish-group-companies/scottish-group-companies-hq/settings
   - Click "Git" tab

2. **Connect Repository**
   - Click "Connect Git Repository"
   - Select "GitHub"
   - Search for: `scottish-group-companies-hqlina`
   - Click "Connect"

3. **Configure Production Branch**
   - Set "Production Branch": `main`
   - Enable "Automatically deploy on push"
   - Save changes

4. **Verify Connection**
   - Git tab should show: `ScottishGroupCompanies/scottish-group-companies-hqlina`
   - Production branch: `main`

### Via Vercel CLI (Alternative)

```bash
cd ~/workspace/scottish-group-companies-hq
vercel git connect
# Follow prompts:
# - Select GitHub
# - Choose scottish-group-companies-hqlina
# - Confirm production branch: main
```

## ✅ Test Auto-Deploy

After connecting, test auto-deploy:

```bash
cd ~/workspace/scottish-group-companies-hq
git checkout main
echo "# Auto-deploy test" >> README.md
git add README.md
git commit -m "Test: Verify GitHub auto-deploy trigger"
git push origin main
```

Watch Vercel dashboard — should see new deployment trigger automatically.

## 🎯 Expected Result

- Push to `main` → Auto-deploy to production (scottish-group-companies-hq.vercel.app)
- Push to feature branches → Auto-deploy to preview URLs
- Manual `vercel --prod` NO LONGER REQUIRED

## 📋 Current Status

✅ GitHub repo created and pushed  
✅ Both branches live in GitHub  
✅ Secret scan complete (.gitignore updated)  
⏳ **Vercel connection pending** (Karel must complete via dashboard)  
⏳ **Auto-deploy verification pending** (after connection)

---

**Project ID**: prj_8k7jPv9gg6cSm4248o6LNVp6iT80  
**Org ID**: team_JUT1UNRBwsOJoRAGGvsuT9ox  
**Current deployment**: Manual (via `vercel --prod`)
