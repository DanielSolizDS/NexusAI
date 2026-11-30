param([Parameter(Mandatory=$true)][int]$ProcessId)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$root = [System.Windows.Automation.AutomationElement]::RootElement
$scope = [System.Windows.Automation.TreeScope]::Descendants
function Find-Control([string]$Name) {
  $condition = [System.Windows.Automation.PropertyCondition]::new(
    [System.Windows.Automation.AutomationElement]::NameProperty, $Name)
  for ($i=0; $i -lt 25; $i++) {
    $process = Get-Process -Id $ProcessId
    $element = [System.Windows.Automation.AutomationElement]::FromHandle($process.MainWindowHandle)
    $found = $element.FindFirst($scope,$condition)
    if ($found) { return $found }
    Start-Sleep -Milliseconds 250
  }
  throw "Controle ausente: $Name"
}
function Invoke-Control([string]$Name) {
  $element = Find-Control $Name
  if (!$element.Current.IsEnabled) { throw "Controle indisponivel: $Name" }
  $pattern = $element.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
  $pattern.Invoke()
}
Invoke-Control 'Iniciar robô'
$stop = Find-Control 'Parar'
for ($i=0; $i -lt 20 -and !$stop.Current.IsEnabled; $i++) { Start-Sleep -Milliseconds 200 }
Invoke-Control 'Parar'
Invoke-Control 'Consultar histórico'
Write-Output 'Installed UI verified: start, stop and local history.'
