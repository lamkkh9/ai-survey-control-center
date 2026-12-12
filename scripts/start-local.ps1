param([switch]$CheckOnly, [switch]$PrepareOnly)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$runtime = Join-Path $root '.runtime'
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
if (!$env:BACKEND_BASE_URL) { $env:BACKEND_BASE_URL = 'http://192.168.100.6/api/v1' }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function Say($message) { Write-Host "[SETUP] $message" -ForegroundColor Cyan }
. (Join-Path $PSScriptRoot 'survey-local.ps1')
function File-Hash($file) {
    $stream = [IO.File]::OpenRead($file)
    $algorithm = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-','') }
    finally { $stream.Dispose(); $algorithm.Dispose() }
}
function Run($exe, [string[]]$arguments) {
    & $exe @arguments
    if ($LASTEXITCODE -ne 0) { throw "Lenh that bai (ma $LASTEXITCODE): $exe $($arguments -join ' ')" }
}
function Python-Works($exe) {
    if (!$exe) { return $false }
    try {
        & $exe -c 'import sys,venv; assert (3,11) <= sys.version_info[:2] < (3,15)' 2>$null | Out-Null
        return $LASTEXITCODE -eq 0
    } catch { return $false }
}
function Find-Python {
    $candidates = @("$root\.venv\Scripts\python.exe", "$runtime\python\python.exe")
    $command = Get-Command python.exe -ErrorAction SilentlyContinue
    if ($command -and $command.Source -notmatch 'WindowsApps') { $candidates += $command.Source }
    if (Get-Command py.exe -ErrorAction SilentlyContinue) {
        foreach ($version in @('3.13','3.14','3.12','3.11')) {
            try { $found = & py.exe "-$version" -c 'import sys; print(sys.executable)' 2>$null; if ($LASTEXITCODE -eq 0) { $candidates += $found } } catch {}
        }
    }
    foreach ($candidate in $candidates) { if (Python-Works $candidate) { return $candidate } }
    return $null
}
function Find-Node {
    $candidates = @("$runtime\node\node.exe")
    $command = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($command) { $candidates += $command.Source }
    foreach ($candidate in $candidates) {
        if (!(Test-Path -LiteralPath $candidate)) { continue }
        try {
            & $candidate -e 'const [a,b]=process.versions.node.match(/[0-9]+/g).map(Number); process.exit(a>22 || (a===22 && b>=12) ? 0 : 1)' 2>$null
            if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath (Join-Path (Split-Path $candidate) 'npm.cmd'))) { return $candidate }
        } catch {}
    }
    return $null
}
function Install-Python {
    Say 'Thieu Python. Tai Python 3.13 tu python.org, cai cho tai khoan hien tai...'
    $index = (Invoke-WebRequest 'https://www.python.org/ftp/python/' -UseBasicParsing).Content
    $version = [regex]::Matches($index, 'href="(3\.13\.\d+)/"') | ForEach-Object { [version]$_.Groups[1].Value } | Sort-Object -Descending | Select-Object -First 1
    if (!$version) { throw 'Khong tim duoc bo cai Python chinh thuc.' }
    $installer = Join-Path $runtime 'python-installer.exe'
    Invoke-WebRequest "https://www.python.org/ftp/python/$version/python-$version-amd64.exe" -OutFile $installer -UseBasicParsing
    $signature = Get-AuthenticodeSignature -LiteralPath $installer
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Python Software Foundation') { throw 'Chu ky bo cai Python khong hop le.' }
    $target = Join-Path $runtime 'python'
    $process = Start-Process -FilePath $installer -ArgumentList "/quiet InstallAllUsers=0 TargetDir=`"$target`" Include_pip=1 Include_launcher=0 Include_test=0 Shortcuts=0 PrependPath=0" -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -notin @(0,3010)) { throw "Cai Python that bai: $($process.ExitCode)." }
    if (!(Python-Works "$target\python.exe")) { throw 'Python chua san sang sau khi cai dat.' }
    return "$target\python.exe"
}
function Install-Node {
    Say 'Tai Node.js 24 LTS rieng cho du an, khong can quyen Admin...'
    $release = (Invoke-RestMethod 'https://nodejs.org/dist/index.json') | Where-Object { $_.lts -and $_.version -match '^v24\.' } | Select-Object -First 1
    if (!$release) { throw 'Khong tim duoc Node.js LTS chinh thuc.' }
    $name = "node-$($release.version)-win-x64.zip"
    $base = "https://nodejs.org/dist/$($release.version)"
    $zip = Join-Path $runtime $name
    Invoke-WebRequest "$base/$name" -OutFile $zip -UseBasicParsing
    $checksums = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content
    $match = [regex]::Match($checksums, "(?m)^([a-fA-F0-9]{64})\s+" + [regex]::Escape($name) + '\s*$')
    if (!$match.Success -or (File-Hash $zip) -ne $match.Groups[1].Value) { throw 'Ma kiem tra Node.js khong khop.' }
    Expand-Archive -LiteralPath $zip -DestinationPath $runtime -Force
    # Both fixed paths resolve inside this project's .runtime directory.
    if (Test-Path -LiteralPath "$runtime\node") { Move-Item -LiteralPath "$runtime\node" -Destination "$runtime\node-backup-$([DateTime]::Now.ToString('yyyyMMddHHmmss'))" }
    Move-Item -LiteralPath "$runtime\node-$($release.version)-win-x64" -Destination "$runtime\node"
    return "$runtime\node\node.exe"
}
function Dependencies-Work($python) {
    $code = @"
import importlib.metadata as m
from pip._vendor.packaging.requirements import Requirement
from pathlib import Path
for line in Path('requirements.txt').read_text().splitlines():
    if not line.strip() or line.lstrip().startswith('#'): continue
    r = Requirement(line)
    if r.marker and not r.marker.evaluate(): continue
    assert m.version(r.name) in r.specifier, r.name
import fastapi, uvicorn, sqlalchemy, pydantic, apscheduler, requests, jsonschema
assert hasattr(pydantic.BaseModel, 'model_validate'), 'Can Pydantic 2'
from apscheduler.schedulers.background import BackgroundScheduler
"@
    try { & $python -c $code 2>$null | Out-Null; return $LASTEXITCODE -eq 0 } catch { return $false }
}
function Backend-Ready {
    try {
        $api = Invoke-RestMethod 'http://127.0.0.1:80/openapi.json' -TimeoutSec 3
        return ($api.info.title -eq 'AutoPhone Control Center API' -or $api.info.title -eq 'TikTok Auto View Control Center API') -and $api.paths.PSObject.Properties.Name -contains '/api/v1/video/uncompleted'
    } catch { return $false }
}
$mutex = $null; $ownsMutex = $false; $backend = $null; $checker = $null; $surveyProcess = $null; $processJob = $null
try {
    $python = Find-Python
    $node = Find-Node
    if ($CheckOnly) {
        Say "Python: $python"
        Say "Node.js: $node"
        if (!$python -or !$node) { throw 'Thieu runtime. Chay run_all.bat de tu cai dat.' }
        if (!(Dependencies-Work $python)) { throw 'Thieu thu vien Python. Chay run_all.bat de tu cai dat.' }
        Run $python @('-m','pip','check')
        Say "Web da build: $(Test-Path -LiteralPath "$root\dist\index.html")"
        Say "AI local da tai: $((Test-Path -LiteralPath $surveyExe) -and (Test-Path -LiteralPath $surveyModel))"
        Say "Backend dang san sang: $(Backend-Ready)"
        Say 'Kiem tra xong. Khong thay doi du lieu va khong khoi dong dich vu.'
        exit 0
    }
    if (![Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { throw 'Bo cai tu dong nay danh cho Windows x64.' }
    New-Item -ItemType Directory -Path $runtime -Force | Out-Null
    $hash = [Security.Cryptography.SHA256]::Create()
    $key = [BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($root.ToLowerInvariant()))).Replace('-','')
    $hash.Dispose()
    $mutex = New-Object Threading.Mutex($false, "Local\AutoPhone-$key")
    try { $ownsMutex = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $ownsMutex = $true }
    if (!$ownsMutex) { throw 'Du an da duoc mo bang run_all.bat trong cua so khac.' }
    if (!$python) { $python = Install-Python }
    $venv = Join-Path $root '.venv\Scripts\python.exe'
    if (!(Python-Works $venv)) {
        # Preserve a copied/broken environment; never remove customer files.
        if (Test-Path -LiteralPath "$root\.venv") { Move-Item -LiteralPath "$root\.venv" -Destination "$root\.venv-backup-$([DateTime]::Now.ToString('yyyyMMddHHmmss'))" }
        Say 'Tao moi truong Python rieng cho du an...'
        Run $python @('-m','venv',"$root\.venv")
    }
    $python = $venv
    if (!(Dependencies-Work $python)) {
        Say 'Cai cac thu vien Python con thieu...'
        Run $python @('-m','ensurepip','--upgrade')
        Run $python @('-m','pip','install','--disable-pip-version-check','-r',"$root\requirements.txt")
    }
    if (!(Dependencies-Work $python)) { throw 'Thu vien Python khong tuong thich; xem loi phia tren.' }
    Run $python @('-m','pip','check')
    if (!$node) { $node = Install-Node }
    $env:PATH = "$(Split-Path $node);$env:PATH"
    $npm = Join-Path (Split-Path $node) 'npm.cmd'
    $lockHash = File-Hash "$root\package-lock.json"
    $stamp = Join-Path $runtime 'npm-lock.sha256'
    $savedHash = if (Test-Path -LiteralPath $stamp) { (Get-Content -LiteralPath $stamp -Raw).Trim() } else { '' }
    $npmHealthy = $false
    if (Test-Path -LiteralPath "$root\node_modules") { & $npm ls --depth=0 --silent *> $null; $npmHealthy = $LASTEXITCODE -eq 0 }
    if (!$npmHealthy -or ($savedHash -and $savedHash -ne $lockHash)) {
        Say 'Cai thu vien web theo package-lock.json...'
        Run $npm @('ci','--no-audit','--no-fund')
    }
    Set-Content -LiteralPath $stamp -Value $lockHash -Encoding ASCII
    Say 'Build giao dien web...'
    Run $npm @('run','build')
    if (!(Test-Path -LiteralPath "$root\dist\index.html")) { throw 'Build web chua tao dist/index.html.' }
    if ($PrepareOnly) { Prepare-SurveyAI; Say 'Cai dat va build hoan tat. Chua khoi dong server/tool.'; exit 0 }
    Add-Type -Path (Join-Path $PSScriptRoot 'AutoPhoneProcessJob.cs')
    $processJob = [AutoPhoneProcessJob]::Create()
    if (Backend-Ready) { Say 'Server da chay dung tren cong 80; su dung lai. AI local duoc gan khi run_all khoi dong server.' }
    else {
        if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 80) { throw 'Cong 80 dang duoc ung dung khac su dung. Khong tu dong tat ung dung do.' }
        Prepare-SurveyAI
        Start-SurveyAI
        Say 'Khoi dong server...'
        $backend = Start-Process -FilePath $python -ArgumentList '-m uvicorn main:app --host 0.0.0.0 --port 80' -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput "$root\backend.log" -RedirectStandardError "$root\backend-error.log"
        [AutoPhoneProcessJob]::Assign($processJob, $backend.Handle)
        $ready = $false
        for ($i=0; $i -lt 30; $i++) {
            if (Backend-Ready) { $ready = $true; break }
            if ($backend.HasExited) { break }
            Start-Sleep -Seconds 1
        }
        if (!$ready) { throw 'Server khong khoi dong duoc. Xem backend-error.log.' }
    }
    $checkerPath = Join-Path $root 'tool_check_view.py'
    $runningProcesses = if (Get-Command Get-CimInstance -ErrorAction SilentlyContinue) { Get-CimInstance Win32_Process -ErrorAction SilentlyContinue } else { @() }
    $existingChecker = @($runningProcesses | Where-Object {
        $_.Name -match '^python(w)?\.exe$' -and $_.CommandLine -and
        ($_.CommandLine.Contains($checkerPath) -or
            ($_.ExecutablePath -eq $python -and $_.CommandLine -match '(?:^|[\s"\\/])tool_check_view\.py(?:[\s"]|$)'))
    })
    if (!$existingChecker.Count) {
        Say 'Khoi dong tool check view...'
        $checker = Start-Process -FilePath $python -ArgumentList "-u `"$checkerPath`"" -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput "$root\check-view.log" -RedirectStandardError "$root\check-view-error.log"
        [AutoPhoneProcessJob]::Assign($processJob, $checker.Handle)
    } else { Say 'Tool check view cua du an da chay; khong mo them.' }
    Write-Host "`nWEB: http://localhost:80`nAPI: http://localhost:80/docs" -ForegroundColor Green
    [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object OperationalStatus -eq 'Up' | ForEach-Object { $_.GetIPProperties().UnicastAddresses } | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and $_.Address.IPAddressToString -notmatch '^(127\.|169\.254\.)' } | ForEach-Object { Write-Host "LAN: http://$($_.Address.IPAddressToString)" }
    Say 'Giu cua so nay mo. Ctrl+C de dung cac tien trinh do cua so nay khoi dong.'
    Say 'Log: backend.log, backend-error.log, check-view.log, check-view-error.log'
    while ($true) {
        Start-Sleep -Seconds 2
        if ($backend -and $backend.HasExited) { throw 'Server da dung bat thuong. Xem backend-error.log.' }
        if ($surveyProcess -and $surveyProcess.HasExited) { throw 'AI local da dung bat thuong. Xem .runtime/survey-ai/server-error.log.' }
        if ($checker -and $checker.HasExited) { throw 'Tool check view da dung bat thuong. Xem check-view-error.log.' }
    }
} catch {
    Write-Host "`nLOI: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'Lan dau can Internet de tai bo cai va thu vien. Du lieu tai khoan/kich ban duoc giu nguyen.'
    exit 1
} finally {
    if ($processJob) { $processJob.Dispose() }
    foreach ($process in @($checker,$backend,$surveyProcess)) {
        if ($process -and !$process.HasExited) {
            # The Windows venv launcher may own a child Python process.
            # Only terminate trees rooted at processes created by this invocation.
            & taskkill.exe /PID $process.Id /T /F 2>$null | Out-Null
        }
    }
    if ($ownsMutex) { $mutex.ReleaseMutex() }
    if ($mutex) { $mutex.Dispose() }
}
