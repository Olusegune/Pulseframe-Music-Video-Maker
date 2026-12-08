# Run once, on your own computer. Makes the key that signs app updates and puts its PUBLIC half into the app.
# The private half stays on your computer (and in a GitHub secret you paste yourself). Never commit it or send it to anyone.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
$key = Join-Path $HOME ".tauri\pulseframe-update.key"
if (Test-Path $key) { throw "A key already exists at $key. A new one would stop installed copies from accepting updates." }
New-Item -ItemType Directory -Force (Split-Path $key) | Out-Null
npx tauri signer generate -w $key
if (-not (Test-Path "$key.pub")) { throw "No key was made." }
$pub = (Get-Content "$key.pub" -Raw).Trim()
$conf = "src-tauri/tauri.conf.json"
$path = (Resolve-Path $conf).Path
$text = [IO.File]::ReadAllText($path)
[IO.File]::WriteAllText($path, $text.Replace('"pubkey": ""', '"pubkey": "' + $pub + '"'))
Write-Host ""
Write-Host "Public key written to $conf. Commit that change."
Write-Host "Now add two secrets on GitHub (Settings > Secrets and variables > Actions):"
Write-Host "  TAURI_SIGNING_PRIVATE_KEY           the whole contents of $key"
Write-Host "  TAURI_SIGNING_PRIVATE_KEY_PASSWORD  the password you just chose"
Write-Host "Back up the key file and password. Without them, installed copies cannot be updated again."
