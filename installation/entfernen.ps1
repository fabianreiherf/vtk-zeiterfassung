# VTK-Zeiterfassung entfernen. Start über ENTFERNEN.bat. Die gestempelten Zeiten bleiben erhalten.
$ErrorActionPreference = 'Stop'
$Ziel = 'C:\VTK-Zeiterfassung'
try {
  if ((Read-Host 'VTK-Zeiterfassung von diesem PC entfernen? Der Ordner "daten" bleibt erhalten. (J/N)') -notmatch '^[jJ]') { return }
  if (Get-ScheduledTask -TaskName 'VTK-Zeiterfassung Server' -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName 'VTK-Zeiterfassung Server'
    Unregister-ScheduledTask -TaskName 'VTK-Zeiterfassung Server' -Confirm:$false
  }
  Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$Ziel\node.exe" } | Stop-Process -Force
  Start-Sleep -Seconds 2
  Get-NetFirewallRule -DisplayName 'VTK-Zeiterfassung' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  $desktop = [Environment]::GetFolderPath('CommonDesktopDirectory'); $auto = [Environment]::GetFolderPath('CommonStartup')
  foreach ($p in "$desktop\VTK Verwaltung.lnk", "$desktop\VTK Terminal.lnk", "$auto\VTK Terminal.lnk", "$Ziel\programm", "$Ziel\programm-alt", "$Ziel\programm-neu", "$Ziel\programm-fehler", "$Ziel\node.exe", "$Ziel\starter.js") {
    if (Test-Path $p) { Remove-Item $p -Recurse -Force }
  }
  Write-Host "Entfernt. Die Daten liegen weiter in $Ziel\daten" -ForegroundColor Green
}
catch { Write-Host "Es hat nicht geklappt: $($_.Exception.Message)" -ForegroundColor Red }
Read-Host 'Mit Enter schließen' | Out-Null
