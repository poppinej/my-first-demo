<#
.SYNOPSIS
  从上游 obra/superpowers 同步技能到 .qoder/skills/。

.DESCRIPTION
  以 vendored 方式锁定技能版本。默认不覆盖已存在的技能目录；
  使用 -Force 时覆盖（本地改动会丢失，请先提交）。

.PARAMETER Ref
  上游分支或 tag，默认 main。建议锁定 tag 以保证可复现。

.PARAMETER Proxy
  下载代理，例如 http://127.0.0.1:10090。

.PARAMETER Force
  覆盖已存在的技能目录。

.EXAMPLE
  .\sync-superpowers.ps1 -Proxy http://127.0.0.1:10090

.EXAMPLE
  .\sync-superpowers.ps1 -Ref v1.0.0 -Force
#>
param(
  [string]$Ref = "main",
  [string]$Proxy = "",
  [switch]$Force
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$skillsDir = Join-Path $repoRoot ".qoder\skills"
$tmp = Join-Path $env:TEMP ("sp-sync-" + [guid]::NewGuid().ToString("N"))

if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
  throw "需要 curl.exe（Windows 10 及以上自带）。"
}

New-Item -ItemType Directory -Force $tmp | Out-Null
$archive = Join-Path $tmp "sp.tar.gz"
$url = "https://codeload.github.com/obra/superpowers/tar.gz/refs/heads/$Ref"
if ($Ref -match '^v\d') {
  $url = "https://codeload.github.com/obra/superpowers/tar.gz/refs/tags/$Ref"
}

$curlArgs = @("-L", "-s", "--fail", "--max-time", "180", $url, "-o", $archive)
if ($Proxy) { $curlArgs = @("-x", $Proxy) + $curlArgs }

Write-Host "[sync] 下载 $url"
& curl.exe @curlArgs
if ($LASTEXITCODE -ne 0) { throw "下载失败（exit $LASTEXITCODE）。如网络受限，请传 -Proxy。" }

tar -xzf $archive -C $tmp --strip-components=1
if ($LASTEXITCODE -ne 0) { throw "解压失败。" }

New-Item -ItemType Directory -Force $skillsDir | Out-Null
$copied = 0
$skipped = 0
foreach ($skill in Get-ChildItem (Join-Path $tmp "skills") -Directory) {
  $target = Join-Path $skillsDir $skill.Name
  if ((Test-Path $target) -and -not $Force) {
    Write-Host "[sync] 跳过已存在：$($skill.Name)（使用 -Force 覆盖）"
    $skipped++
    continue
  }
  Copy-Item $skill.FullName -Destination $skillsDir -Recurse -Force
  $copied++
}

Remove-Item $tmp -Recurse -Force
Write-Host "[sync] 完成：复制 $copied 个，跳过 $skipped 个。"
Write-Host "[sync] 提示：技能内容变更后请在 docs/decisions/ 记录版本与原因。"
