# Captures 1920x1080 PNG stills of the prototype for the slide deck, using headless Microsoft Edge.
# Run from MindAlly/prototype while the local server is running on port 8765:
#   powershell -ExecutionPolicy Bypass -File tools/shots.ps1
# Output: out/screens/MindAlly-<name>.png

$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$outDir = Join-Path $PSScriptRoot '..\out\screens'
New-Item -ItemType Directory -Force $outDir | Out-Null
$outDir = (Resolve-Path $outDir).Path

$shots = @('pairing', 'roleplay', 'crisis', 'debrief', 'support')
foreach ($name in $shots) {
  $file = Join-Path $outDir "MindAlly-$name.png"
  # A separate profile folder keeps this run apart from your normal Edge.
  $profile = Join-Path $env:TEMP "mindally-shot-profile"
  & $edge --headless=new --disable-gpu --hide-scrollbars --window-size=1920,1080 `
    --user-data-dir="$profile" --virtual-time-budget=4000 `
    --screenshot="$file" "http://localhost:8765/?shot=$name" 2>$null | Out-Null
  Write-Output "Saved $file"
}
