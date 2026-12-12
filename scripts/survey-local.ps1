$surveyRuntime = Join-Path $runtime 'survey-ai'
$surveyModelName = 'qwen2.5-1.5b-instruct-q4_k_m.gguf'
$surveyModel = Join-Path $surveyRuntime $surveyModelName
$surveyBinaryDir = Join-Path $surveyRuntime 'llama-b12898'
$surveyExe = Join-Path $surveyBinaryDir 'llama-server.exe'
$surveyPort = 11435

function Get-SurveyAsset($url, $path, $sha256) {
    $temp = "$path.partial"
    & curl.exe --fail --location --retry 2 --retry-delay 2 --silent --show-error --output $temp $url
    if ($LASTEXITCODE -ne 0) { throw "Khong tai duoc: $url" }
    if ((Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash -ne $sha256) {
        throw "Ma SHA-256 khong khop: $path"
    }
    Move-Item -LiteralPath $temp -Destination $path -Force
}

function Prepare-SurveyAI {
    New-Item -ItemType Directory -Path $surveyRuntime -Force | Out-Null
    if (!(Test-Path -LiteralPath $surveyExe)) {
        Say 'Tai llama.cpp cho Windows x64 (~25 MB)...'
        $zip = Join-Path $surveyRuntime 'llama-b12898-win-cpu-x64.zip'
        Get-SurveyAsset 'https://github.com/ggml-org/llama.cpp/releases/download/b12898/llama-b12898-bin-win-cpu-x64.zip' $zip 'e0dd0ba5843d846f65bc7bcc3cc403153c4bb6a07ed51da601df119912dc79a4'
        Expand-Archive -LiteralPath $zip -DestinationPath $surveyBinaryDir -Force
        Remove-Item -LiteralPath $zip
        if (!(Test-Path -LiteralPath $surveyExe)) { throw 'Khong tim thay llama-server.exe sau khi giai nen.' }
    }
    if (!(Test-Path -LiteralPath $surveyModel)) {
        Say 'Tai model Qwen2.5 1.5B Q4 (~1.12 GB, chi lan dau)...'
        Get-SurveyAsset 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf' $surveyModel '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'
    }
}

function Start-SurveyAI {
    if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $surveyPort) {
        throw "Cong AI $surveyPort dang duoc su dung."
    }
    $threads = [Math]::Min(4, [Environment]::ProcessorCount)
    $arguments = "--model `"$surveyModel`" --host 127.0.0.1 --port $surveyPort --ctx-size 4096 --parallel 1 --threads $threads --n-gpu-layers 0"
    $script:surveyProcess = Start-Process -FilePath $surveyExe -ArgumentList $arguments -WorkingDirectory $surveyBinaryDir -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $surveyRuntime 'server.log') -RedirectStandardError (Join-Path $surveyRuntime 'server-error.log')
    [AutoPhoneProcessJob]::Assign($processJob, $script:surveyProcess.Handle)
    for ($i = 0; $i -lt 60; $i++) {
        if ($script:surveyProcess.HasExited) { break }
        try {
            $status = Invoke-RestMethod "http://127.0.0.1:$surveyPort/health" -UseBasicParsing -TimeoutSec 2
            if ($status.status -eq 'ok') {
                $env:SURVEY_LLAMACPP_PORT = [string]$surveyPort
                Say 'AI local san sang (Qwen2.5 1.5B Q4).'
                return
            }
        } catch {}
        Start-Sleep -Seconds 1
    }
    throw 'AI local khong khoi dong duoc. Xem .runtime/survey-ai/server-error.log.'
}
