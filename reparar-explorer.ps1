# reparar-explorer.ps1
# Diagnostico e reparo de lentidao / travamento do Windows Explorer.
# Como usar: clique com o botao direito no Iniciar > "Terminal (Admin)" e rode:
#   Set-ExecutionPolicy -Scope Process Bypass -Force; & "$HOME\Downloads\reparar-explorer.ps1"
# Nao apaga arquivos pessoais. Gera um relatorio na Area de Trabalho.

$ErrorActionPreference = 'SilentlyContinue'
$relatorio = Join-Path ([Environment]::GetFolderPath('Desktop')) "relatorio-pc-$(Get-Date -f yyyyMMdd-HHmm).txt"
function Log($t) { $t | Tee-Object -FilePath $relatorio -Append }

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')) {
    Write-Host "Rode este script como ADMINISTRADOR." -ForegroundColor Red; exit 1
}

Log "===== 1. DIAGNOSTICO ====="
$os = Get-CimInstance Win32_OperatingSystem
Log ("RAM livre: {0:N1} GB de {1:N1} GB" -f ($os.FreePhysicalMemory/1MB), ($os.TotalVisibleMemorySize/1MB))
Log "`nEspaco em disco:"
Get-PSDrive -PSProvider FileSystem | ForEach-Object {
    if ($_.Used + $_.Free -gt 0) { Log ("  {0}: {1:N1} GB livres de {2:N1} GB" -f $_.Name, ($_.Free/1GB), (($_.Used+$_.Free)/1GB)) }
}
Log "`nSaude dos discos:"
Get-PhysicalDisk | ForEach-Object { Log "  $($_.FriendlyName) [$($_.MediaType)] -> $($_.HealthStatus)" }
Log "`nTop 10 processos por memoria:"
Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 10 |
    ForEach-Object { Log ("  {0,-30} {1,8:N0} MB" -f $_.Name, ($_.WorkingSet64/1MB)) }
Log "`nTop 10 processos por CPU (acumulado):"
Get-Process | Sort-Object CPU -Descending | Select-Object -First 10 |
    ForEach-Object { Log ("  {0,-30} {1,8:N0} s" -f $_.Name, $_.CPU) }
Log "`nProgramas na inicializacao:"
Get-CimInstance Win32_StartupCommand | ForEach-Object { Log "  $($_.Name)  ->  $($_.Command)" }
Log "`nExtensoes de menu de contexto de terceiros (causa comum de travar o Explorer):"
'HKCR:\*\shellex\ContextMenuHandlers','HKCR:\Directory\shellex\ContextMenuHandlers' | ForEach-Object {
    New-PSDrive -Name HKCR -PSProvider Registry -Root HKEY_CLASSES_ROOT | Out-Null
    Get-ChildItem $_ | ForEach-Object { Log "  $($_.PSChildName)" }
}
Log "`nUltimos travamentos do Explorer (Event Log):"
Get-WinEvent -FilterHashtable @{LogName='Application'; Id=1000,1002} -MaxEvents 200 |
    Where-Object { $_.Message -match 'explorer.exe' } | Select-Object -First 5 |
    ForEach-Object { Log "  $($_.TimeCreated)  $($_.Message.Split("`n")[0..3] -join ' | ')" }

Log "`n===== 2. REPAROS ====="
Log "Parando o Explorer..."
Stop-Process -Name explorer -Force; Start-Sleep 2

Log "Limpando cache de miniaturas e icones..."
Remove-Item "$env:LOCALAPPDATA\Microsoft\Windows\Explorer\thumbcache_*.db" -Force
Remove-Item "$env:LOCALAPPDATA\Microsoft\Windows\Explorer\iconcache_*.db" -Force
Remove-Item "$env:LOCALAPPDATA\IconCache.db" -Force

Log "Limpando historico do Acesso Rapido (itens recentes corrompidos travam o Explorer)..."
Remove-Item "$env:APPDATA\Microsoft\Windows\Recent\AutomaticDestinations\*" -Force
Remove-Item "$env:APPDATA\Microsoft\Windows\Recent\CustomDestinations\*" -Force

Log "Limpando arquivos temporarios..."
Remove-Item "$env:TEMP\*" -Recurse -Force
Remove-Item "$env:WINDIR\Temp\*" -Recurse -Force

Log "Reiniciando o Explorer..."
Start-Process explorer.exe

Log "Reparando imagem do Windows (DISM) - pode demorar 10-20 min..."
DISM /Online /Cleanup-Image /RestoreHealth | Out-File $relatorio -Append
Log "Verificando arquivos do sistema (SFC)..."
sfc /scannow | Out-File $relatorio -Append
Log "Verificando o disco C: (somente leitura)..."
chkdsk C: /scan | Out-File $relatorio -Append

Log "`n===== FIM ====="
Log "Relatorio salvo em: $relatorio"
Log "Reinicie o computador para concluir."
