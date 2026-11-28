$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Set-Location $root
$dir="$root/.local-verification"
$cfg=node -p "JSON.stringify(require('node:util').parseEnv(require('node:fs').readFileSync('.env', 'utf8')))" | ConvertFrom-Json
if ($LASTEXITCODE -or $null -eq $cfg) { throw 'Could not read the local .env file.' }
foreach($key in 'NEXTAUTH_SECRET','AGENT_API_KEY','WEBHOOK_SECRET','DEMO_PASSWORD','SHOW_DEMO_CREDENTIALS','GEMINI_API_KEY','GEMINI_MAX_CONCURRENCY','AI_PROVIDER','OPENROUTER_API_KEY','OPENROUTER_MODEL_SMALL','OPENROUTER_MODEL_MID','OPENROUTER_MODEL_FRONTIER','OPENROUTER_MODEL_SKEPTIC','OPENROUTER_FALLBACKS','OPENROUTER_SKEPTIC_FALLBACKS','MODEL_SMALL','MODEL_MID','MODEL_FRONTIER','MODEL_SKEPTIC','SUPABASE_URL','SUPABASE_SECRET_KEY','SUPABASE_STORAGE_BUCKET','MODEL_PRICES_JSON','RETENTION_DAYS'){
    if ($cfg.PSObject.Properties[$key]) {
        [Environment]::SetEnvironmentVariable($key, $cfg.$key, 'Process')
    }
}
$env:DATABASE_URL='postgresql://talentlens@127.0.0.1:55432/postgres'
$env:AUTH_URL='http://localhost:3000'
$env:AGENT_SERVICE_URL='http://127.0.0.1:8000'
$env:CALLBACK_URL='http://127.0.0.1:3000/api/internal/pipeline-events'
$env:REDIS_URL='redis://127.0.0.1:6379/0'
$env:UPLOAD_DIR="$dir/uploads"
$env:OTEL_SDK_DISABLED='true'
$env:CREWAI_DISABLE_TELEMETRY='true'
& "$dir/package/native/bin/pg_ctl.exe" -D "$dir/pgdata" -l "$dir/postgres.log" -o '-h 127.0.0.1 -p 55432' -w start
if($LASTEXITCODE){exit $LASTEXITCODE}
$services = @()
try {
    pnpm.cmd --filter @talentlens/web exec prisma migrate deploy
    if ($LASTEXITCODE) { throw 'Database migration failed.' }
    pnpm.cmd --filter @talentlens/web db:seed
    if ($LASTEXITCODE) { throw 'Demo database seeding failed.' }

    $python = Join-Path $root '.venv/Scripts/python.exe'
    $env:PYTHONUNBUFFERED = '1'
    $aiMode = if ($env:AI_PROVIDER) { $env:AI_PROVIDER } elseif ($env:OPENROUTER_API_KEY -and -not $env:GEMINI_API_KEY) { 'openrouter' } else { 'gemini' }
    $hasFallback = $aiMode -eq 'gemini' -and -not [string]::IsNullOrWhiteSpace($env:OPENROUTER_API_KEY)
    Write-Host "TalentLens AI mode $aiMode. OpenRouter fallback enabled: $hasFallback."

    if (Test-Path "$root/.venv/Lib/site-packages/fakeredis") {
        $redisScript = Join-Path $dir 'local_redis.py'
        @"
from fakeredis import TcpFakeServer
TcpFakeServer(("127.0.0.1", 6379), server_type="redis").serve_forever()
"@ | Set-Content -LiteralPath $redisScript
        $services += Start-Process $python -ArgumentList ('"' + $redisScript + '"') -NoNewWindow -PassThru
        $services += Start-Process $python '-m celery -A app.tasks:celery_app worker --pool=solo --loglevel=INFO' -WorkingDirectory "$root/apps/agent-service" -NoNewWindow -PassThru
    }

    $frontend = Start-Process cmd.exe -ArgumentList '/d /c npm.cmd run dev -- --hostname 127.0.0.1' -WorkingDirectory "$root/apps/web" -NoNewWindow -PassThru
    $services += $frontend
    $services += Start-Process $python '-m uvicorn app.main:app --host 127.0.0.1 --port 8000' -WorkingDirectory "$root/apps/agent-service" -NoNewWindow -PassThru

    Write-Host 'Showing TalentLens logs in this terminal. Press Ctrl+C to stop.'
    while ($true) {
        foreach ($service in $services) {
            if ($service.HasExited) { throw "A TalentLens service exited (PID $($service.Id), exit code $($service.ExitCode))." }
        }
        Start-Sleep -Seconds 1
    }
} finally {
    # Next dev runs a child process under npm.
    if ($frontend -and -not $frontend.HasExited) {
        & taskkill.exe /PID $frontend.Id /T /F | Out-Null
    }
    foreach ($service in $services) {
        if (-not $service.HasExited) {
            Stop-Process -InputObject $service -ErrorAction SilentlyContinue
        }
    }
    if (Test-Path "$dir/pgdata/postmaster.pid") {
        & "$dir/package/native/bin/pg_ctl.exe" -D "$dir/pgdata" -w stop
    }
}
