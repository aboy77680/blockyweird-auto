# ============================================================
# BlockyWeird Auto — GitHub Push Script
# Run this AFTER Git is installed
# Double-click ya PowerShell mein: .\push_to_github.ps1
# ============================================================

$ErrorActionPreference = "Stop"
$REPO_DIR = "D:\usa\blockyweird-auto"
$GITHUB_USER = "aboy77680"
$REPO_NAME = "blockyweird-auto"
$REMOTE_URL = "https://github.com/$GITHUB_USER/$REPO_NAME.git"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  BlockyWeird GitHub Push Script" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check Git
try {
    $gitVer = git --version
    Write-Host "[OK] Git found: $gitVer" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Git nahi mila! Pehle install karo:" -ForegroundColor Red
    Write-Host "  https://git-scm.com/download/win" -ForegroundColor Yellow
    pause
    exit 1
}

# 2. Go to repo
Set-Location $REPO_DIR
Write-Host "[OK] Repo folder: $REPO_DIR" -ForegroundColor Green

# 3. Git config (global)
git config --global user.name "aboy77680"
git config --global user.email "blockyweird@gmail.com"
Write-Host "[OK] Git user configured" -ForegroundColor Green

# 4. Init if not already
if (-not (Test-Path ".git")) {
    git init
    Write-Host "[OK] Git initialized" -ForegroundColor Green
} else {
    Write-Host "[OK] Git already initialized" -ForegroundColor Green
}

# 5. Set remote
$existingRemote = git remote 2>&1
if ($existingRemote -match "origin") {
    git remote set-url origin $REMOTE_URL
    Write-Host "[OK] Remote updated: $REMOTE_URL" -ForegroundColor Green
} else {
    git remote add origin $REMOTE_URL
    Write-Host "[OK] Remote added: $REMOTE_URL" -ForegroundColor Green
}

# 6. Verify .gitignore is protecting secrets
Write-Host ""
Write-Host "Checking .gitignore..." -ForegroundColor Yellow
$ignoreContent = Get-Content ".gitignore" -Raw
if ($ignoreContent -match "token.json") {
    Write-Host "[OK] .gitignore protecting secrets" -ForegroundColor Green
} else {
    Write-Host "[WARNING] token.json not in .gitignore — adding now" -ForegroundColor Red
    Add-Content ".gitignore" "`ntoken.json`nclient_secrets.json`n*.json.bak"
}

# 7. Stage all files
Write-Host ""
Write-Host "Staging files..." -ForegroundColor Yellow
git add .
$status = git status --short
Write-Host $status
Write-Host ""

# 8. Commit
$commitMsg = "feat: initial BlockyWeird automated pipeline - cloud + local"
git commit -m $commitMsg 2>&1 | Tee-Object -Variable commitOut
if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] Committed!" -ForegroundColor Green
} elseif ($commitOut -match "nothing to commit") {
    Write-Host "[OK] Nothing new to commit (already up to date)" -ForegroundColor Yellow
} else {
    Write-Host "[ERROR] Commit failed" -ForegroundColor Red
    Write-Host $commitOut
    pause
    exit 1
}

# 9. Rename branch to main
git branch -M main
Write-Host "[OK] Branch set to main" -ForegroundColor Green

# 10. Push
Write-Host ""
Write-Host "Pushing to GitHub..." -ForegroundColor Yellow
Write-Host "(Browser window khul sakta hai login ke liye — login karo GitHub se)" -ForegroundColor Cyan
Write-Host ""
git push -u origin main

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  SUCCESS! Files GitHub pe pohonch gaye!" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "  Repo URL: https://github.com/$GITHUB_USER/$REPO_NAME" -ForegroundColor Cyan
    Write-Host "  Actions:  https://github.com/$GITHUB_USER/$REPO_NAME/actions" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Ab Actions tab mein ja aur 'Run workflow' click karo test ke liye!" -ForegroundColor Yellow
} else {
    Write-Host ""
    Write-Host "[ERROR] Push fail hua. Common fixes:" -ForegroundColor Red
    Write-Host "  1. GitHub pe repo 'blockyweird-auto' exist karta hai? (Private)" -ForegroundColor Yellow
    Write-Host "  2. GitHub login screen aya tha? Login kiya?" -ForegroundColor Yellow
    Write-Host "  3. Dobara try: git push -u origin main" -ForegroundColor Yellow
}

Write-Host ""
pause
