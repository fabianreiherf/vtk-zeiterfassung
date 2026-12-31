# VTK-Zeiterfassung entfernen. Start über ENTFERNEN.bat. Die gestempelten Zeiten bleiben erhalten.
$ErrorActionPreference = 'Stop'
$Ziel = 'C:\VTK-Zeiterfassung'
# Rechte: Nur Administratoren, System und das Dienstkonto "Lokaler Dienst" dürfen in den Ordner (Personaldaten).
# Die Rechte werden nur am Hauptordner gesetzt, alles darunter erbt sie. Repariert auch ältere, falsch gesetzte Rechte.
function Rechte($ordner) {
  & icacls.exe $ordner /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-19:(OI)(CI)M' /Q | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Die Rechte für den Ordner konnten nicht gesetzt werden.' }
  if (-not (Get-ChildItem $ordner -Force)) { return }
  & cmd.exe /c "icacls ""$ordner\*"" /reset /T /C /Q >nul 2>&1"
  if ($LASTEXITCODE -ne 0) {
    & cmd.exe /c "takeown /F ""$ordner"" /R /A /D J >nul 2>&1 || takeown /F ""$ordner"" /R /A /D Y >nul 2>&1"
    & cmd.exe /c "icacls ""$ordner\*"" /reset /T /C /Q >nul 2>&1"
    if ($LASTEXITCODE -ne 0) { throw 'Die Rechte im Ordner C:\VTK-Zeiterfassung ließen sich nicht reparieren.' }
  }
}
try {
  if ((Read-Host 'VTK-Zeiterfassung von diesem PC entfernen? Der Ordner "daten" bleibt erhalten. (J/N)') -notmatch '^[jJ]') { return }
  if (Get-ScheduledTask -TaskName 'VTK-Zeiterfassung Server' -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName 'VTK-Zeiterfassung Server'
    Unregister-ScheduledTask -TaskName 'VTK-Zeiterfassung Server' -Confirm:$false
  }
  Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$Ziel\node.exe" } | Stop-Process -Force
  Start-Sleep -Seconds 2
  if (Test-Path $Ziel) { Rechte $Ziel }
  Get-NetFirewallRule -DisplayName 'VTK-Zeiterfassung' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  $desktop = [Environment]::GetFolderPath('CommonDesktopDirectory'); $auto = [Environment]::GetFolderPath('CommonStartup')
  foreach ($p in "$desktop\VTK Verwaltung.lnk", "$desktop\VTK Terminal.lnk", "$auto\VTK Terminal.lnk", (Join-Path $env:ProgramFiles 'VTK-Terminal'), "$Ziel\programm", "$Ziel\programm-alt", "$Ziel\programm-neu", "$Ziel\programm-fehler", "$Ziel\node.exe", "$Ziel\starter.js") {
    if (Test-Path $p) { Remove-Item $p -Recurse -Force }
  }
  Write-Host "Entfernt. Die Daten liegen weiter in $Ziel\daten" -ForegroundColor Green
}
catch { Write-Host "Es hat nicht geklappt: $($_.Exception.Message)" -ForegroundColor Red }
Read-Host 'Mit Enter schließen' | Out-Null
