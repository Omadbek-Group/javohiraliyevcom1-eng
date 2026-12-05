# Copies the backend into a Hugging Face Space repo and pushes it.
# Usage: powershell -File deploy/hf-space/push.ps1 -Space <username>/usta360-api
param([Parameter(Mandatory = $true)][string]$Space)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot/../.."
$work = Join-Path $env:TEMP "usta360-space"
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
git clone "https://huggingface.co/spaces/$Space" $work
Copy-Item "$PSScriptRoot/Dockerfile", "$PSScriptRoot/README.md", "$root/backend/requirements.txt" $work
robocopy "$root/backend/app" "$work/app" /E /XD __pycache__ | Out-Null
Push-Location $work
git add -A
git commit -m "deploy USTA360 backend"
git push
Pop-Location
