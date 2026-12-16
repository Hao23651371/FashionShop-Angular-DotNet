# Run in Windows PowerShell or PowerShell 7. Only child processes receive local credentials.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$api = Join-Path $PSScriptRoot 'src\FashionShop.Api'
$web = Join-Path $root 'frontend'
$logs = Join-Path $env:TEMP ('FashionShop-' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $logs
function Read-PrivateValue([string]$label) {
    $secret = Read-Host $label -AsSecureString
    return [System.Net.NetworkCredential]::new('', $secret).Password
}
function Wait-Shop([string]$url, $process, [string]$name) {
    for ($i=0; $i -lt 90; $i++) {
        if ($process.HasExited) { break }
        try {
            $result = Invoke-RestMethod -Uri $url -TimeoutSec 3
            if ($result.status -eq 'OK' -and $result.databaseConnected -eq $true) {
                Write-Host "$name OK  $url" -ForegroundColor Green
                return
            }
        } catch {
            if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 503) {
                throw "Database unavailable. Check PostgreSQL credentials and database. Logs: $logs"
            }
        }
        Start-Sleep -Seconds 1
    }
    throw "$name did not start. Logs: $logs"
}
foreach ($port in 4200,5000) {
    if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $port) {
        throw "Port $port is already in use. Stop the previous dev server first."
    }
}
dotnet build (Join-Path $PSScriptRoot 'FashionShop.slnx')
if ($LASTEXITCODE -ne 0) { throw 'Build failed. Check NuGet access and the errors above.' }
if (!(Test-Path (Join-Path $web 'node_modules\@angular\cli\bin\ng.js'))) {
    npm.cmd --prefix $web ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
}
$names = @('ConnectionStrings__Shop','Bootstrap__Email','Bootstrap__Password','InitializeDatabase','ASPNETCORE_ENVIRONMENT','ASPNETCORE_URLS','DemoOtp')
$saved = @{}
foreach ($name in $names) { $saved[$name]=[Environment]::GetEnvironmentVariable($name) }
$be = $null
$fe = $null
Write-Host "Local logs: $logs"
try {
    try {
        if (!$env:ConnectionStrings__Shop) {
            $pass = Read-PrivateValue 'PostgreSQL password (postgres, localhost:5432, database fashionshop)'
            $env:ConnectionStrings__Shop = 'Host=localhost;Port=5432;Database=fashionshop;Username=postgres;Password="' + $pass.Replace('"','""') + '";Timeout=3'
            $pass = $null
        }
        $env:ASPNETCORE_ENVIRONMENT = 'Development'
        $env:ASPNETCORE_URLS = 'http://localhost:5000'
        $env:InitializeDatabase = 'true'
        if (!$env:Bootstrap__Email) {
            $env:Bootstrap__Email = Read-Host 'First admin email (Enter to skip if already initialized)'
            if ($env:Bootstrap__Email) {
                $env:Bootstrap__Password = Read-PrivateValue 'New admin password (12+ characters)'
                if ($env:Bootstrap__Password.Length -lt 12) { throw 'Admin password too short' }
            }
        }
        $be = Start-Process dotnet -ArgumentList 'bin\Debug\net10.0\FashionShop.Api.dll' -WorkingDirectory $api -WindowStyle Hidden -PassThru -RedirectStandardOutput "$logs\api.log" -RedirectStandardError "$logs\api.err"
    } finally {
        foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$saved[$name],'Process') }
    }
    Wait-Shop 'http://127.0.0.1:5000/api/v1/health' $be 'PostgreSQL + API'
    $fe = Start-Process node -ArgumentList 'node_modules\@angular\cli\bin\ng.js serve --port 4200' -WorkingDirectory $web -WindowStyle Hidden -PassThru -RedirectStandardOutput "$logs\web.log" -RedirectStandardError "$logs\web.err"
    Wait-Shop 'http://localhost:4200/api/v1/health' $fe 'Angular proxy'
    $products = Invoke-RestMethod 'http://localhost:4200/api/v1/products/latest?page=1&pageSize=1' -TimeoutSec 15
    if ($null -eq $products.totalItems) { throw 'Invalid product response' }
    Write-Host "Connected. Products: $($products.totalItems). Open http://localhost:4200/  Ctrl+C to stop." -ForegroundColor Green
    while (!$be.HasExited -and !$fe.HasExited) { Start-Sleep -Seconds 2 }
    throw "Server exited. Logs: $logs"
} finally {
    foreach ($child in @($be,$fe)) {
        if ($child -and !$child.HasExited) { $child.Kill() }
    }
}
