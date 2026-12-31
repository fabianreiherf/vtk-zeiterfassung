# VTK-Zeiterfassung: Installation auf dem Windows-PC. Start über INSTALLIEREN.bat
# Lädt Node.js (nodejs.org) und das Programm (GitHub), prüft beide und richtet den Autostart ein.
# Ein zweiter Start aktualisiert die Installation. Der Ordner "daten" bleibt dabei immer unberührt.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Ziel    = 'C:\VTK-Zeiterfassung'
$Quelle  = 'https://raw.githubusercontent.com/fabianreiherf/vtk-zeiterfassung/main/'
$NodeUrl = 'https://nodejs.org/dist/latest-v24.x/'
$Aufgabe = 'VTK-Zeiterfassung Server'
$TermZiel = Join-Path $env:ProgramFiles 'VTK-Terminal'

function Schritt($t) { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }
function Lade($url, $datei) {
  for ($i = 1; ; $i++) {
    try { Invoke-WebRequest -Uri $url -OutFile $datei -UseBasicParsing; return }
    catch { if ($i -ge 3) { throw "Download fehlgeschlagen: $url ($($_.Exception.Message))" }; Start-Sleep -Seconds 3 }
  }
}
function Pruefe($datei, $soll) {
  $ist = (Get-FileHash -Path $datei -Algorithm SHA256).Hash
  if ($ist -ne $soll) { throw "Die Datei $(Split-Path $datei -Leaf) ist nicht in Ordnung (Prüfsumme). Bitte in 10 Minuten noch einmal versuchen." }
}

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
# Darf das Dienstkonto die Datei wirklich starten?
function DienstDarf($datei) {
  $sid = New-Object Security.Principal.SecurityIdentifier 'S-1-5-19'
  $regeln = (Get-Acl $datei).GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])
  return [bool]($regeln | Where-Object { $_.IdentityReference -eq $sid -and $_.AccessControlType -eq 'Allow' -and ($_.FileSystemRights -band [Security.AccessControl.FileSystemRights]::ReadAndExecute) -eq [Security.AccessControl.FileSystemRights]::ReadAndExecute })
}
# Ist der Port frei? Erkennt auch von Windows gesperrte Ports
function Frei($port) {
  $l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Any, $port)
  $l.ExclusiveAddressUse = $true
  try { $l.Start(); return $true } catch { return $false } finally { $l.Stop() }
}
function PortWahl($wunsch, $ausser) {
  foreach ($p in @($wunsch) + (8090..8120)) { if ($p -ne $ausser -and (Frei $p)) { return $p } }
  throw 'Es wurde kein freier Port gefunden.'
}
# Antwortet der Server? 127.0.0.1 statt localhost, weil Windows sonst zuerst vergeblich IPv6 versucht
function Antwortet($port) {
  try { $q = [Net.WebRequest]::Create("http://127.0.0.1:$port/terminal.html"); $q.Proxy = $null; $q.Timeout = 5000; $a = $q.GetResponse(); $ok = [int]$a.StatusCode -eq 200; $a.Close(); return $ok }
  catch { return $false }
}

$portNetz = 8080; $portLokal = 8081
try {
  $ich = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  if (-not $ich.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Bitte INSTALLIEREN.bat mit Rechtsklick "Als Administrator ausführen" starten.' }
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'Es wird ein 64-Bit-Windows gebraucht.' }

  if (-not (Test-Path (Join-Path $PSScriptRoot 'terminal-start.ps1'))) { throw 'Die Datei terminal-start.ps1 fehlt. Bitte die ZIP-Datei komplett entpacken.' }

  Write-Host 'VTK-Zeiterfassung wird eingerichtet.' -ForegroundColor Green
  $antwort = Read-Host 'Ist das der PC, der als Terminal im Lager hängt? (J/N, zum Ausprobieren N)'
  $terminal = $antwort -match '^[jJ]'

  Schritt 'Dateien laden'
  $tmp = Join-Path $env:TEMP ('vtk-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path "$tmp\programm" -Force | Out-Null
  Lade ($NodeUrl + 'SHASUMS256.txt') "$tmp\summen.txt"
  $zeile = Get-Content "$tmp\summen.txt" | Where-Object { $_ -match '\swin-x64/node\.exe$' } | Select-Object -First 1
  if (-not $zeile) { throw 'Die Prüfsumme von Node.js wurde nicht gefunden.' }
  Lade ($NodeUrl + 'win-x64/node.exe') "$tmp\node.exe"
  Pruefe "$tmp\node.exe" (($zeile -split '\s+')[0])
  if ((Get-AuthenticodeSignature "$tmp\node.exe").Status -ne 'Valid') { throw 'Die Signatur von Node.js ist nicht gültig.' }

  Lade ($Quelle + 'version.json') "$tmp\version.json"
  $info = Get-Content "$tmp\version.json" -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($d in $info.files.PSObject.Properties) {
    if ($d.Name -notmatch '^[\w-][\w.-]*$') { throw 'Unerlaubter Dateiname.' }
    Lade ($Quelle + $d.Name) "$tmp\programm\$($d.Name)"
    Pruefe "$tmp\programm\$($d.Name)" $d.Value
  }
  Write-Host "Version $($info.version) geladen und geprüft."

  Schritt 'Installieren'
  if (Get-ScheduledTask -TaskName $Aufgabe -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $Aufgabe
    Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$Ziel\node.exe" } | Stop-Process -Force
    Start-Sleep -Seconds 2
  }
  New-Item -ItemType Directory -Path $Ziel -Force | Out-Null
  Rechte $Ziel
  New-Item -ItemType Directory -Path "$Ziel\daten" -Force | Out-Null
  if (Test-Path "$Ziel\programm") { Remove-Item "$Ziel\programm" -Recurse -Force }
  Copy-Item "$tmp\programm" "$Ziel\programm" -Recurse
  Copy-Item "$tmp\programm\starter.js" "$Ziel\starter.js" -Force
  Copy-Item "$tmp\node.exe" "$Ziel\node.exe" -Force
  Rechte $Ziel
  foreach ($d in "$Ziel\node.exe", "$Ziel\starter.js", "$Ziel\programm\server.js") { if (-not (DienstDarf $d)) { throw "Dem Dienstkonto fehlen Rechte für $d" } }

  # Belegt ein anderes Programm die Ports, wird auf freie ausgewichen
  $cfgDatei = "$Ziel\daten\einstellungen.json"
  $cfg = if (Test-Path $cfgDatei) { [IO.File]::ReadAllText($cfgDatei) | ConvertFrom-Json } else { New-Object PSObject }
  if ($cfg.portNetz) { $portNetz = [int]$cfg.portNetz }
  if ($cfg.portLokal) { $portLokal = [int]$cfg.portLokal }
  $portNetz = PortWahl $portNetz 0
  $portLokal = PortWahl $portLokal $portNetz
  $cfg | Add-Member -NotePropertyName portNetz -NotePropertyValue $portNetz -Force
  $cfg | Add-Member -NotePropertyName portLokal -NotePropertyValue $portLokal -Force
  [IO.File]::WriteAllText($cfgDatei, ($cfg | ConvertTo-Json))
  if ($portNetz -ne 8080 -or $portLokal -ne 8081) { Write-Host "Die üblichen Ports sind belegt, benutzt werden $portNetz und $portLokal." -ForegroundColor Yellow }

  Schritt 'Autostart einrichten'
  # Läuft unter dem eingeschränkten Konto "Lokaler Dienst", auch wenn niemand angemeldet ist
  $aktion = New-ScheduledTaskAction -Execute "$Ziel\node.exe" -Argument 'starter.js' -WorkingDirectory $Ziel
  $start  = New-ScheduledTaskTrigger -AtStartup
  $konto  = New-ScheduledTaskPrincipal -UserId 'LOCALSERVICE' -LogonType ServiceAccount
  $regeln = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 99 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
  Register-ScheduledTask -TaskName $Aufgabe -Action $aktion -Trigger $start -Principal $konto -Settings $regeln -Force | Out-Null
  Get-NetFirewallRule -DisplayName 'VTK-Zeiterfassung' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName 'VTK-Zeiterfassung' -Direction Inbound -Protocol TCP -LocalPort $portNetz -Action Allow -Profile Private -RemoteAddress LocalSubnet | Out-Null
  Start-ScheduledTask -TaskName $Aufgabe

  Schritt 'Verknüpfungen anlegen'
  $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  $shell = New-Object -ComObject WScript.Shell
  function Link($pfad, $argumente) { $l = $shell.CreateShortcut($pfad); $l.TargetPath = $edge; $l.Arguments = $argumente; $l.Save() }
  $desktop = [Environment]::GetFolderPath('CommonDesktopDirectory')
  $auto    = Join-Path ([Environment]::GetFolderPath('CommonStartup')) 'VTK Terminal.lnk'
  if ($edge) {
    Link "$desktop\VTK Verwaltung.lnk" "--app=http://127.0.0.1:$portLokal/admin.html"
    Link "$desktop\VTK Terminal.lnk"   "--app=http://127.0.0.1:$portLokal/terminal.html"
    if ($terminal) {
      # Startet das Terminal beim Anmelden im Vollbild, wartet auf den Server und öffnet es nach einem Absturz neu.
      # Liegt unter Programme, damit auch ein normales Windows-Konto es starten, aber nicht verändern kann.
      New-Item -ItemType Directory -Path $TermZiel -Force | Out-Null
      Copy-Item (Join-Path $PSScriptRoot 'terminal-start.ps1') "$TermZiel\terminal-start.ps1" -Force
      foreach ($pfad in $auto, "$desktop\VTK Terminal.lnk") {
        $l = $shell.CreateShortcut($pfad); $l.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
        $l.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""$TermZiel\terminal-start.ps1"" -Port $portLokal"
        $l.WindowStyle = 7; $l.IconLocation = "$edge,0"; $l.Save()
      }
    }
    else { if (Test-Path $auto) { Remove-Item $auto }; if (Test-Path $TermZiel) { Remove-Item $TermZiel -Recurse -Force } }
  } else { Write-Host 'Microsoft Edge wurde nicht gefunden, es gibt keine Verknüpfungen.' -ForegroundColor Yellow }
  if ($terminal) { & powercfg.exe /change standby-timeout-ac 0; & powercfg.exe /change hibernate-timeout-ac 0; & powercfg.exe /change monitor-timeout-ac 0 }

  Schritt 'Prüfen'
  $laeuft = $false
  for ($i = 0; $i -lt 45 -and -not $laeuft; $i++) { $laeuft = Antwortet $portLokal; if (-not $laeuft) { Start-Sleep -Seconds 1 } }
  if (-not $laeuft) { throw 'Der Server antwortet nicht.' }
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

  $ip = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address.IPAddress } | Select-Object -First 1
  Write-Host ''
  Write-Host 'Fertig. Der Server läuft und startet mit Windows.' -ForegroundColor Green
  Write-Host 'Als Nächstes öffnet sich die Verwaltung. Lege dort dein Admin-Passwort fest.'
  Write-Host "Adresse für Handys im selben WLAN: http://${ip}:$portNetz"
  if ($terminal) { Write-Host 'Das Terminal öffnet sich ab jetzt nach jeder Windows-Anmeldung im Vollbild. Schließen mit Alt+F4.'; Write-Host 'Damit das auch nach einem Stromausfall allein klappt, fehlen noch zwei Einstellungen. Sie stehen in "Terminal-PC Anleitung.txt".' -ForegroundColor Yellow }
  Start-Process "http://127.0.0.1:$portLokal/admin.html"
}
catch {
  Write-Host ''
  Write-Host "Es hat nicht geklappt: $($_.Exception.Message)" -ForegroundColor Red
  # Bericht zum Weiterschicken, ohne Namen, Zeiten oder Passwörter
  $b = @("Fehler: $($_.Exception.Message)", "Zeile: $($_.InvocationInfo.ScriptLineNumber)", "Windows: $([Environment]::OSVersion.Version)", "Ports: $portNetz / $portLokal")
  try { $b += "Aufgabe: $((Get-ScheduledTask -TaskName $Aufgabe).State), Ergebnis $((Get-ScheduledTaskInfo -TaskName $Aufgabe).LastTaskResult)" } catch { $b += 'Aufgabe: nicht vorhanden' }
  try { $b += "Node-Prozesse: $(@(Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$Ziel\node.exe" }).Count)" } catch { }
  if (Test-Path "$Ziel\daten\server.log") { $b += 'Protokoll:'; $b += Get-Content "$Ziel\daten\server.log" -Tail 15 -Encoding UTF8 } else { $b += 'Protokoll: keine Datei' }
  $b | ForEach-Object { Write-Host $_ }
  try { $bericht = Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'VTK-Fehlerbericht.txt'; $b | Out-File $bericht -Encoding UTF8; Write-Host "Der Bericht liegt auch auf dem Desktop: VTK-Fehlerbericht.txt" -ForegroundColor Yellow } catch { }
}
Read-Host 'Mit Enter schließen' | Out-Null
