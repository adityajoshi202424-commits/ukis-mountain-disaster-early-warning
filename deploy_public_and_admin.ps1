# UKIS 2026 P-011 — Deploy BOTH Public Citizen App & Standalone Uttarakhand Gov Admin Website to Vercel
# Usage: .\deploy_public_and_admin.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host " 1/2 Deploying Public Citizen Website (frontend/) to Vercel..." -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan
Push-Location (Join-Path $Root "frontend")
try {
    npx vercel --prod --yes
} finally {
    Pop-Location
}

Write-Host ""
Write-Host "=================================================================" -ForegroundColor Yellow
Write-Host " 2/2 Deploying Standalone Uttarakhand Gov Admin Portal (admin-portal/)..." -ForegroundColor Yellow
Write-Host "=================================================================" -ForegroundColor Yellow
Push-Location (Join-Path $Root "admin-portal")
try {
    npx vercel --prod --yes --env UKIS_PUBLIC_API_URL=https://frontend-rosy-phi-23.vercel.app --build-env NEXT_PUBLIC_PUBLIC_APP_URL=https://frontend-rosy-phi-23.vercel.app
} finally {
    Pop-Location
}

Write-Host ""
Write-Host "BOTH WEBSITES DEPLOYED!" -ForegroundColor Green
Write-Host "  Public Citizen Website:  https://frontend-rosy-phi-23.vercel.app" -ForegroundColor White
Write-Host "  Gov Admin Website:       See the deployed *.vercel.app URL printed above." -ForegroundColor White
