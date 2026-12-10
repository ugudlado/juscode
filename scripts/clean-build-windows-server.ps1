# juscode: builds the headless JusCode server for this Windows PC (win32-x64) from this checkout
# and installs it as the `juscode` command, the Windows twin of clean-build-mac-server.sh. The
# fork's releases carry no Windows archive, and the in-app "Update server" button cannot reach a
# private repo, so a Windows machine updates by building here.
#
#   powershell -ExecutionPolicy Bypass -File scripts\clean-build-windows-server.ps1 [-Restart]
#
# Without -Restart the background service keeps the old version until you run
# `juscode service install` and `juscode service restart`. -Restart does that in a detached,
# hidden PowerShell -RestartDelaySeconds later, so an agent running inside the service can
# report first. Needs node and pnpm at the versions package.json pins (from mise, or the
# vite-plus shims), cargo with the x86_64-pc-windows-msvc target, git and python.
param(
  [switch] $Restart,
  [int] $RestartDelaySeconds = 20
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$repo = (Get-Location).Path

$package = Get-Content package.json -Raw | ConvertFrom-Json
$nodeVersion = $package.engines.node
$pnpmVersion = $package.packageManager -replace "^pnpm@", ""

# The build steps spawn `vp`, which this repo provides.
$env:PATH = "$repo\node_modules\.bin;$env:PATH"
$useMise = [bool](Get-Command mise -ErrorAction SilentlyContinue)
if (-not $useMise) {
  $vitePlus = Join-Path $env:LOCALAPPDATA "vite-plus\bin"
  if (Test-Path $vitePlus) { $env:PATH = "$vitePlus;$env:PATH" }
  # The vite-plus node shim reads the nearest package.json's engines.node. apps/server has a
  # range there, which picks the newest installed Node; pin the whole build to the root's.
  $env:VP_NODE_VERSION = $nodeVersion
}
function Run {
  param([Parameter(ValueFromRemainingArguments = $true)] [string[]] $Command)
  if ($useMise) { & mise x "node@$nodeVersion" "pnpm@$pnpmVersion" -- @Command }
  else { & $Command[0] @($Command | Select-Object -Skip 1) }
  if ($LASTEXITCODE -ne 0) { throw "failed ($LASTEXITCODE): $($Command -join ' ')" }
}
$haveNode = ([string](Run node --version | Select-Object -Last 1)).Trim().TrimStart("v")
if ($haveNode -ne $nodeVersion) { throw "node is $haveNode, package.json wants $nodeVersion (install mise or vite-plus)" }

$work = Join-Path ([System.IO.Path]::GetTempPath()) ("juscode-build-" + [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Force -Path "$work\monitor\win32-x64", "$work\out", "$work\mirror" | Out-Null
$mirror = $null
try {
  Run node scripts/clean-guard.mjs

  $base = (Get-Content apps/server/package.json -Raw | ConvertFrom-Json).version -replace "-.*$", ""
  $parts = $base.Split(".")
  $version = "$($parts[0]).$($parts[1]).$([int]$parts[2] + 1)-clean.local$(Get-Date -Format yyyyMMddHHmm)"

  Run pnpm install --frozen-lockfile
  Run node scripts/juscode-brand.mjs apply --strict
  Run node scripts/update-release-package-versions.ts $version
  Run pnpm exec vp run build:desktop:bundle
  & cargo build --locked --release --manifest-path native/resource-monitor/Cargo.toml --target x86_64-pc-windows-msvc
  if ($LASTEXITCODE -ne 0) { throw "cargo build of the resource monitor failed" }
  Run node scripts/apply-web-brand-assets.ts production apps/server/dist/client
  Run node scripts/juscode-brand.mjs check apps/server/dist
  Run node apps/server/scripts/cli.ts build-exe
  Copy-Item native/resource-monitor/target/x86_64-pc-windows-msvc/release/t3-resource-monitor.exe "$work\monitor\win32-x64\"
  Run node scripts/build-cli-archive.ts --platform win --arch x64 --version $version `
    --resource-monitor-dir "$work\monitor" --output-dir "$work\out"
  $archive = Get-ChildItem "$work\out\*.zip" | Select-Object -First 1
  Run node scripts/smoke-cli-archive.ts --archive $archive.FullName --expect-version $version

  # install.ps1 downloads over HTTP, so serve the archive and its checksum over loopback.
  $release = New-Item -ItemType Directory -Force -Path "$work\mirror\v$version"
  Copy-Item $archive.FullName $release
  $hash = (Get-FileHash -Algorithm SHA256 $archive.FullName).Hash.ToLowerInvariant()
  [System.IO.File]::WriteAllText("$release\SHA256SUMS", "$hash  $($archive.Name)`n")
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
  $listener.Start(); $port = $listener.LocalEndpoint.Port; $listener.Stop()
  # Skip the Microsoft Store stub in WindowsApps, which runs nothing.
  $python = Get-Command python -CommandType Application -ErrorAction SilentlyContinue |
    Where-Object { $_.Source -notlike "*\WindowsApps\*" } | Select-Object -First 1
  $python = if ($python) { $python.Source } else { "py" }
  $mirror = Start-Process $python -ArgumentList "-m", "http.server", $port, "--bind", "127.0.0.1", "--directory", "`"$work\mirror`"" `
    -WindowStyle Hidden -PassThru
  Start-Sleep -Seconds 1

  $env:T3CODE_RELEASE_BASE_URL = "http://127.0.0.1:$port"
  $env:T3CODE_VERSION = $version
  & powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1
  if ($LASTEXITCODE -ne 0) { throw "install.ps1 failed" }
} finally {
  # Each cleanup runs on its own, so one failing neither skips the rest nor hides the build's error.
  if ($mirror) {
    # With the `py` launcher the server is a child process.
    Get-CimInstance Win32_Process -Filter "ParentProcessId=$($mirror.Id)" -ErrorAction SilentlyContinue |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Stop-Process -Id $mirror.Id -Force -ErrorAction SilentlyContinue
  }
  Remove-Item Env:T3CODE_RELEASE_BASE_URL, Env:T3CODE_VERSION -ErrorAction SilentlyContinue
  try { Run node scripts/juscode-brand.mjs restore } catch { Write-Warning "branding restore failed: $_" }
  try { & git checkout -q -- "*package.json" } catch { Write-Warning "package.json restore failed: $_" }
  Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}

# The command is `juscode`; install.ps1 names it upstream's `t3` and lists that shim as a launcher.
$binDir = if ($env:T3CODE_INSTALL_BIN_DIR) { $env:T3CODE_INSTALL_BIN_DIR } else { Join-Path $HOME ".local\bin" }
$t3Home = if ($env:T3CODE_HOME) { $env:T3CODE_HOME } else { Join-Path $HOME ".t3" }
$binDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($binDir)
$t3Shim = Join-Path $binDir "t3.cmd"
$juscode = Join-Path $binDir "juscode.cmd"
Move-Item -Force $t3Shim $juscode
$launchers = Join-Path $t3Home "runtime\launchers"
if (Test-Path $launchers) {
  # BOM-less UTF-8, which Windows PowerShell's Get-Content would read as ANSI.
  $lines = @([System.IO.File]::ReadAllLines($launchers, [System.Text.Encoding]::UTF8) | Where-Object { $_ -and $_ -ne $t3Shim })
  if ($lines -notcontains $juscode) { $lines += $juscode }
  [System.IO.File]::WriteAllText($launchers, (($lines -join "`r`n") + "`r`n"), (New-Object System.Text.UTF8Encoding $false))
}
Write-Output "Installed JusCode ${version}: $(& $juscode --version)"

if ($Restart) {
  $quoted = "'" + $juscode.Replace("'", "''") + "'"
  $command = "Start-Sleep $RestartDelaySeconds; & $quoted service install; if (`$LASTEXITCODE -eq 0) { & $quoted service restart }"
  Start-Process powershell -WindowStyle Hidden -ArgumentList "-NoProfile", "-Command", $command | Out-Null
  Write-Output "The service restarts on $version in $RestartDelaySeconds s."
} else {
  Write-Output "Run 'juscode service install' and 'juscode service restart' to switch the service to it."
}
