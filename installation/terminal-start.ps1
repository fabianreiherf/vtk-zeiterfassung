# VTK Terminal: öffnet das Terminal im Vollbild, sobald der Server bereit ist, und startet es nach einem Absturz neu.
# Wird beim Anmelden automatisch gestartet. Mit Alt+F4 geschlossen bleibt es zu, bis zum nächsten Start oder über "VTK Terminal" auf dem Desktop.
param([int]$Port = 8081, [string]$Edge = '')
$ErrorActionPreference = 'Stop'
$eins = New-Object Threading.Mutex($false, 'VTK-Terminal-Start')
try { if (-not $eins.WaitOne(0)) { exit } } catch [Threading.AbandonedMutexException] { }

if (-not $Edge) { $Edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1 }
if (-not $Edge) { exit 1 }
# Bildschirmtastatur beim Antippen von Textfeldern zeigen, wenn keine Tastatur angeschlossen ist
try { $k = 'HKCU:\Software\Microsoft\TabletTip\1.7'; if (-not (Test-Path $k)) { New-Item $k -Force | Out-Null }; New-ItemProperty $k -Name EnableDesktopModeAutoInvoke -Value 1 -PropertyType DWord -Force | Out-Null } catch { }

function Bereit {
  try { $q = [Net.WebRequest]::Create("http://127.0.0.1:$Port/terminal.html"); $q.Proxy = $null; $q.Timeout = 3000; $a = $q.GetResponse(); $ok = [int]$a.StatusCode -eq 200; $a.Close(); return $ok }
  catch { return $false }
}
$profil = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'VTK-Terminal'
$argumente = "--kiosk http://127.0.0.1:$Port/terminal.html --edge-kiosk-type=fullscreen --no-first-run --user-data-dir=""$profil"" --hide-crash-restore-bubble --disable-pinch --overscroll-history-navigation=0"
while ($true) {
  while (-not (Bereit)) { Start-Sleep -Seconds 2 }
  $p = Start-Process -FilePath $Edge -ArgumentList $argumente -PassThru
  $null = $p.Handle                       # sonst liefert Windows PowerShell später keinen Rückgabewert
  $p.WaitForExit()
  if ($p.ExitCode -eq 0) { break }        # normal geschlossen
  Start-Sleep -Seconds 3                  # abgestürzt: neu öffnen
}
