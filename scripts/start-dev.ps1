$ErrorActionPreference = 'Stop'

# Ensure Docker CLI is on PATH even in shells opened before Docker Desktop PATH refresh
$dockerCandidates = @(
  "$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin",
  "C:\Program Files\Docker\Docker\resources\bin"
)
foreach ($dir in $dockerCandidates) {
  if ((Test-Path (Join-Path $dir 'docker.exe')) -and ($env:Path -notlike "*$dir*")) {
    $env:Path = "$dir;$env:Path"
  }
}

Write-Host '[SkillSwap] Checking Docker Engine...' -ForegroundColor Cyan
docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw 'Docker Engine is not running. Please open Docker Desktop and wait until it is ready.'
}

Write-Host '[SkillSwap] Starting PostgreSQL & Mailpit containers...' -ForegroundColor Cyan
docker compose up -d
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '[SkillSwap] Waiting for PostgreSQL health check...' -ForegroundColor Cyan
for ($i = 0; $i -lt 30; $i++) {
  $status = docker inspect --format '{{.State.Health.Status}}' skillswap-postgres 2>$null
  if ($status -eq 'healthy') { break }
  Start-Sleep -Seconds 1
}
if ($status -ne 'healthy') {
  throw 'PostgreSQL container did not become healthy in time.'
}

Write-Host '[SkillSwap] Applying database migrations...' -ForegroundColor Cyan
npm run db:migrate
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '[SkillSwap] Starting API (http://localhost:4000) and Web (http://localhost:5173)...' -ForegroundColor Green
npm run dev
