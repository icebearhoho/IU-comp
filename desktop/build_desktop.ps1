$ErrorActionPreference = "Stop"

$DesktopDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $DesktopDir
$BackendDir = Join-Path $RepoRoot "backend"
$FrontendDir = Join-Path $RepoRoot "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    throw "Missing backend venv at $VenvPython. Create it with: py -3.11 -m venv backend\.venv"
}

Write-Host "==> Building frontend production bundle (VITE_API_MODE=http)..."
Push-Location $FrontendDir
try {
    $prevMode = $env:VITE_API_MODE
    $prevBase = $env:VITE_API_BASE_URL
    $env:VITE_API_MODE = "http"
    $env:VITE_API_BASE_URL = ""
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed" }
} finally {
    $env:VITE_API_MODE = $prevMode
    $env:VITE_API_BASE_URL = $prevBase
    Pop-Location
}

Write-Host "==> Installing desktop packaging dependencies into backend/.venv..."
& $VenvPython -m pip install -r (Join-Path $DesktopDir "requirements-desktop.txt")
if ($LASTEXITCODE -ne 0) { throw "pip install desktop requirements failed" }

Write-Host "==> Generating ONE MORE application icon..."
& $VenvPython (Join-Path $DesktopDir "make_icon.py")
if ($LASTEXITCODE -ne 0) { throw "Icon generation failed" }

Write-Host "==> Running PyInstaller..."
$FrontendDist = Join-Path $FrontendDir "dist"
$IconPath = Join-Path $DesktopDir "onemore.ico"
$EntryPath = Join-Path $DesktopDir "onemore_desktop.py"
Push-Location $RepoRoot
try {
    & $VenvPython -m PyInstaller `
        --onedir `
        --windowed `
        --noconfirm `
        --clean `
        --name ONE-MORE `
        --icon $IconPath `
        --paths $BackendDir `
        --add-data "${FrontendDist};frontend_dist" `
        --collect-all shapely `
        --collect-all cv2 `
        --collect-submodules uvicorn `
        --collect-submodules solver `
        --hidden-import app.main `
        --hidden-import solver.cli `
        --hidden-import solver.baseline `
        --hidden-import solver.checker `
        --hidden-import solver.one_more `
        --hidden-import solver.one_more.adapter `
        --hidden-import solver.one_more.analytic `
        --hidden-import solver.one_more.dynamic `
        --hidden-import solver.one_more.engine `
        --distpath (Join-Path $DesktopDir "dist") `
        --workpath (Join-Path $DesktopDir "build") `
        --specpath $DesktopDir `
        $EntryPath
    if ($LASTEXITCODE -ne 0) { throw "PyInstaller build failed" }
} finally {
    Pop-Location
}

Write-Host "==> Done! Executable: $DesktopDir\dist\ONE-MORE\ONE-MORE.exe"
