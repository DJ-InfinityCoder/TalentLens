$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$local = Join-Path $root '.local-verification'

$listeners = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -in 3000, 8000, 6379 }
foreach ($listener in $listeners) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    if ($process.CommandLine -match 'next/dist/bin/next start|uvicorn app\.main:app' -or
        ($process.CommandLine -like "*$root*" -and $process.CommandLine -like '*local_redis.py*')) {
        Stop-Process -Id $listener.OwningProcess
    }
}

Get-CimInstance Win32_Process -Filter "Name='python.exe'" |
    Where-Object { $_.CommandLine -like "*$root*" -and
        $_.CommandLine -like '*celery -A app.tasks:celery_app worker --pool=solo*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }

if (Test-Path (Join-Path $local 'pgdata/postmaster.pid')) {
    & (Join-Path $local 'package/native/bin/pg_ctl.exe') -D (Join-Path $local 'pgdata') -w stop
    if ($LASTEXITCODE -ne 0) { throw 'Local PostgreSQL did not stop.' }
}
