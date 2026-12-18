param([string]$ConfigPath)
$ErrorActionPreference = 'Stop'

# Discover the desktop configuration, including Microsoft Store installations.
if (-not $ConfigPath) {
    $candidates = @((Join-Path $env:APPDATA 'Claude\claude_desktop_config.json'))
    $packages = Join-Path $env:LOCALAPPDATA 'Packages'
    if (Test-Path $packages) {
        $candidates += @(Get-ChildItem -LiteralPath $packages -Directory -Filter 'Claude_*' | ForEach-Object {
            Join-Path $_.FullName 'LocalCache\Roaming\Claude\claude_desktop_config.json'
        })
    }
    $existing = @($candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
    if ($existing.Count -gt 1) {
        throw 'Multiple Claude config files found. Use Claude Settings > Developer > Edit Config, then supply -ConfigPath with the exact file.'
    }
    if ($existing.Count -eq 1) { $ConfigPath = $existing[0] }
    else {
        $directories = @($candidates | Where-Object { Test-Path -LiteralPath (Split-Path -Parent $_) -PathType Container })
        if ($directories.Count -ne 1) {
            throw 'Open Claude Settings > Developer > Edit Config first, then rerun this script or supply -ConfigPath.'
        }
        $ConfigPath = $directories[0]
    }
}
$ConfigPath = [IO.Path]::GetFullPath($ConfigPath)
$entry = Join-Path $PSScriptRoot 'index.js'
$node = (Get-Command node.exe -ErrorAction Stop).Source
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.env'))) {
    throw 'Missing mcp-server/.env. Configure API keys before connecting Claude.'
}
if (Test-Path -LiteralPath $ConfigPath) {
    $raw = Get-Content -LiteralPath $ConfigPath -Raw
    $config = if ([string]::IsNullOrWhiteSpace($raw)) { [pscustomobject]@{} } else { $raw | ConvertFrom-Json }
    if ($null -eq $config -or $config -isnot [System.Management.Automation.PSCustomObject]) {
        throw 'Invalid Claude configuration; no changes written.'
    }
    $backup = "$ConfigPath.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss-fff')"
    Copy-Item -LiteralPath $ConfigPath -Destination $backup
} else { $config = [pscustomobject]@{} }

# Merge only FashionShop; preserve other MCP servers and settings.
if ($null -eq $config.mcpServers) {
    $config | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) -Force
}
if ($config.mcpServers -isnot [System.Management.Automation.PSCustomObject]) {
    throw 'Invalid mcpServers setting; no changes written.'
}
$config.mcpServers | Add-Member -NotePropertyName fashionshop -NotePropertyValue ([pscustomobject]@{
    command = $node
    args = @($entry)
}) -Force
$parent = Split-Path -Parent $ConfigPath
New-Item -ItemType Directory -Path $parent -Force | Out-Null
# UTF-8 without a BOM for Electron/Node JSON readers.
[IO.File]::WriteAllText($ConfigPath, ($config | ConvertTo-Json -Depth 100), [Text.UTF8Encoding]::new($false))
Write-Host "FashionShop MCP configured: $ConfigPath"
Write-Host 'Quit Claude Desktop completely (including the tray), then open it again.'
