# RAI Compliance Analyzer — Azure Deployment Guide

## Architecture Overview

```
Browser (index.html)
    │  POST /api/analyze  (multipart files)
    ▼
Azure Static Web Apps
    ├── /public/index.html        ← Frontend UI
    ├── /public/staticwebapp.config.json
    └── /api/analyze/index.js     ← Azure Function (Node 18)
            │
            ▼
    Azure OpenAI (GPT-4o)
            │  JSON compliance report
            ▼
    Browser renders results
```

---

## STEP 1 — Create Azure OpenAI Resource

1. Go to https://portal.azure.com
2. Search for **"Azure OpenAI"** → Click **Create**
3. Fill in:
   - **Resource group**: Create new → `rg-rai-analyzer`
   - **Region**: East US (or your preferred region)
   - **Name**: `openai-rai-analyzer`
   - **Pricing tier**: Standard S0
4. Click **Review + create** → **Create**
5. Once deployed, go to the resource → **Keys and Endpoint**
6. Copy:
   - **Endpoint**: `https://openai-rai-analyzer.openai.azure.com/`
   - **KEY 1**: (your API key — keep this secret)

### Deploy a GPT-4o Model
1. In your Azure OpenAI resource → click **Go to Azure OpenAI Studio**
2. Click **Deployments** → **Create new deployment**
3. Model: `gpt-4o` | Deployment name: `gpt-4o`
4. Click **Create**
5. Note your deployment name (default: `gpt-4o`)

---

## STEP 2 — Upload Files to GitHub

Create a new GitHub repository and upload these files maintaining this structure:

```
rai-analyzer/
├── public/
│   ├── index.html                    ← Main frontend
│   └── staticwebapp.config.json      ← Routing config
└── api/
    ├── package.json                  ← Node dependencies
    └── analyze/
        ├── index.js                  ← The API endpoint
        └── function.json             ← Function binding
```

**Quick way using GitHub web UI:**
1. Go to github.com → New repository → Name: `rai-analyzer` → Public → Create
2. Click **Add file** → **Upload files**
3. Upload each file to the correct folder path

---

## STEP 3 — Create Azure Static Web Apps

1. In Azure Portal → search **"Static Web Apps"** → **Create**
2. Fill in:
   - **Resource group**: `rg-rai-analyzer`
   - **Name**: `rai-analyzer-app`
   - **Hosting plan**: Free (or Standard for custom domains)
   - **Region**: East US 2
   - **Source**: GitHub
3. Click **Sign in with GitHub** → Authorize Azure
4. Select:
   - **Organization**: your GitHub username
   - **Repository**: `rai-analyzer`
   - **Branch**: `main`
5. **Build Details**:
   - Build Preset: **Custom**
   - App location: `/public`
   - Api location: `/api`
   - Output location: *(leave blank)*
6. Click **Review + create** → **Create**

Azure will automatically add a GitHub Actions workflow to your repo and trigger the first deployment.

---

## STEP 4 — Add Azure OpenAI Credentials

Once your Static Web App is created:

1. Go to your Static Web App resource in Azure Portal
2. Left menu → **Configuration**
3. Click **+ Add** for each of these Application Settings:

| Name | Value |
|------|-------|
| `AZURE_OPENAI_ENDPOINT` | `https://openai-rai-analyzer.openai.azure.com/` |
| `AZURE_OPENAI_KEY` | `your-key-from-step-1` |
| `AZURE_OPENAI_DEPLOYMENT` | `gpt-4o` |

4. Click **Save**

---

## STEP 5 — Verify Deployment

1. In your Static Web App → **Overview** → copy the **URL**
   (e.g., `https://lively-stone-0a1b2c3.azurestaticapps.net`)
2. Open the URL in your browser
3. Upload a `.txt` or `.docx` design document
4. Click **Submit for Analysis**
5. You should see the compliance report appear in ~10-15 seconds

---

## STEP 6 — Custom Domain (Optional)

1. Static Web App → **Custom domains** → **+ Add**
2. Enter your domain (e.g., `rai-analyzer.yourcompany.com`)
3. Follow the DNS CNAME instructions provided
4. Azure automatically provisions an SSL certificate

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "Azure OpenAI not configured" error | Check App Settings in Step 4 — all 3 vars required |
| 500 error on submit | Check Azure Function logs: Static Web App → Functions → analyze → Monitor |
| Deployment fails | Check GitHub Actions tab in your repo for error details |
| CORS error | Already handled by staticwebapp.config.json — ensure it's deployed |
| Files not parsing | Only plain-text files (TXT, MD) work without extra parsing; DOCX/PDF need mammoth/pdf-parse packages added to api/package.json |

---

## Adding PDF/DOCX Parsing (Optional Enhancement)

To extract text from PDFs and DOCX files, add these to `api/package.json`:

```json
"dependencies": {
  "@azure/openai": "^1.0.0",
  "busboy": "^1.6.0",
  "mammoth": "^1.6.0",
  "pdf-parse": "^1.1.1"
}
```

Then in `api/analyze/index.js`, detect file type by extension and use:
- `mammoth.extractRawText({ buffer })` for .docx
- `pdfParse(buffer)` for .pdf

---

## Cost Estimate

| Service | Tier | Monthly Cost |
|---------|------|-------------|
| Azure Static Web Apps | Free | $0 |
| Azure OpenAI (GPT-4o) | ~100 analyses/month | ~$2–5 |
| Total | | ~$2–5/month |

---

## File Summary

| File | Purpose |
|------|---------|
| `public/index.html` | Complete frontend UI — upload, progress, results |
| `public/staticwebapp.config.json` | Routes /api/* to Functions, sets security headers |
| `api/analyze/index.js` | Azure Function that calls Azure OpenAI and returns JSON |
| `api/analyze/function.json` | HTTP trigger binding config |
| `api/package.json` | Node.js dependencies for the Function |
