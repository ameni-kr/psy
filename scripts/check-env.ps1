# Verifie les prerequis du poste de developpement.
# Usage (depuis la racine du depot) : powershell -ExecutionPolicy Bypass -File .\scripts\check-env.ps1
param(
    [string]$Model = ""
)

$ErrorActionPreference = "Continue"
$script:failures = 0

function Write-Ok([string]$msg) { Write-Host "[OK]    $msg" -ForegroundColor Green }
function Write-Bad([string]$msg) { Write-Host "[ECHEC] $msg" -ForegroundColor Red; $script:failures++ }

function Get-Version([string]$cmd, [string[]]$cmdArgs) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { return $null }
    try { return (& $cmd @cmdArgs 2>&1 | Out-String).Trim() } catch { return $null }
}

$root = Split-Path -Parent $PSScriptRoot
if (-not $Model) {
    $Model = "qwen2.5:1.5b-instruct-q4_K_M"
    $envFile = Join-Path $root "backend\.env"
    if (Test-Path $envFile) {
        $line = Get-Content $envFile | Where-Object { $_ -match '^\s*OLLAMA_MODEL\s*=\s*(.+)$' } | Select-Object -First 1
        if ($line -and $line -match '=\s*(.+)$') { $Model = $Matches[1].Trim() }
    }
}

# Python >= 3.10
$py = Get-Version "python" @("--version")
if ($py -and $py -match 'Python (\d+)\.(\d+)') {
    if ([int]$Matches[1] -ge 3 -and [int]$Matches[2] -ge 10) { Write-Ok "$py" } else { Write-Bad "$py (3.10+ requis)" }
} else { Write-Bad "Python introuvable (winget install -e --id Python.Python.3.11)" }

# Node >= 20
$node = Get-Version "node" @("--version")
if ($node -and $node -match 'v(\d+)\.') {
    if ([int]$Matches[1] -ge 20) { Write-Ok "Node $node" } else { Write-Bad "Node $node (20+ requis)" }
} else { Write-Bad "Node introuvable (winget install -e --id OpenJS.NodeJS.LTS)" }

# FFmpeg
$ff = Get-Version "ffmpeg" @("-version")
if ($ff) { Write-Ok (($ff -split "`n")[0]) } else { Write-Bad "FFmpeg introuvable dans le PATH (winget install -e --id Gyan.FFmpeg)" }

# Ollama + modele
$ol = Get-Version "ollama" @("--version")
if ($ol) { Write-Ok "Ollama : $(($ol -split "`n")[-1])" } else { Write-Bad "Ollama introuvable (winget install -e --id Ollama.Ollama)" }
try {
    $tags = Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -TimeoutSec 5
    Write-Ok "Serveur Ollama joignable sur http://localhost:11434"
    $names = @($tags.models | ForEach-Object { $_.name })
    if ($names -contains $Model -or $names -contains "${Model}:latest") { Write-Ok "Modele $Model present" }
    else { Write-Bad "Modele $Model absent (ollama pull $Model)" }
} catch {
    Write-Bad "Serveur Ollama injoignable (lancez l'application Ollama ou 'ollama serve')"
}

# Environnements projet
if (Test-Path (Join-Path $root "backend\venv\Scripts\python.exe")) { Write-Ok "backend\venv present" } else { Write-Bad "backend\venv absent (voir README, etape backend)" }
if (Test-Path (Join-Path $root "frontend\node_modules")) { Write-Ok "frontend\node_modules present" } else { Write-Bad "frontend\node_modules absent (cd frontend; npm ci)" }
if (Test-Path (Join-Path $root "backend\.env")) { Write-Ok "backend\.env present" } else { Write-Bad "backend\.env absent (Copy-Item backend\.env.example backend\.env)" }

# Ports libres
foreach ($port in 8000, 5173) {
    $used = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($used) {
        $procId = ($used | Select-Object -First 1).OwningProcess
        $name = (Get-Process -Id $procId -ErrorAction SilentlyContinue).ProcessName
        Write-Bad "Port $port occupe par $name (PID $procId)"
    } else { Write-Ok "Port $port libre" }
}

Write-Host ""
if ($script:failures -eq 0) { Write-Host "Tout est pret." -ForegroundColor Green; exit 0 }
Write-Host "$($script:failures) probleme(s) a corriger." -ForegroundColor Red
exit 1
