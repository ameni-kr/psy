# Lance le backend (port 8000) et le frontend (port 5173) dans deux nouvelles fenetres PowerShell.
# Usage (depuis la racine du depot) : powershell -ExecutionPolicy Bypass -File .\scripts\start-dev.ps1
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

if (-not (Test-Path (Join-Path $backend "venv\Scripts\python.exe"))) {
    Write-Host "backend\venv introuvable. Creez-le :" -ForegroundColor Red
    Write-Host "  cd backend; python -m venv venv; .\venv\Scripts\python.exe -m pip install -r requirements.txt"
    exit 1
}
if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Write-Host "frontend\node_modules introuvable. Executez : cd frontend; npm ci" -ForegroundColor Red
    exit 1
}
if (-not (Test-Path (Join-Path $backend ".env"))) {
    Write-Host "Attention : backend\.env absent, valeurs par defaut utilisees (Copy-Item backend\.env.example backend\.env)." -ForegroundColor Yellow
}

# Ollama : demarre le serveur s'il ne repond pas
$ollamaUp = $true
try { Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -TimeoutSec 3 | Out-Null } catch { $ollamaUp = $false }
if (-not $ollamaUp) {
    if (Get-Command ollama -ErrorAction SilentlyContinue) {
        Write-Host "Ollama ne repond pas : demarrage de 'ollama serve'..." -ForegroundColor Yellow
        Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Minimized
        Start-Sleep -Seconds 3
    } else {
        Write-Host "Ollama introuvable : la generation de rapports echouera (winget install -e --id Ollama.Ollama)." -ForegroundColor Yellow
    }
}

$backendCmd = "Set-Location '$backend'; & .\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
$frontendCmd = "Set-Location '$frontend'; npm run dev"

Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $backendCmd
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $frontendCmd

Write-Host ""
Write-Host "Backend  : http://localhost:8000  (docs : http://localhost:8000/docs)" -ForegroundColor Green
Write-Host "Frontend : http://localhost:5173" -ForegroundColor Green
Write-Host "Fermez les deux fenetres pour arreter."
