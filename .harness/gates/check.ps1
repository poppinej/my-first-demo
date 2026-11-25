# 门禁包装脚本（Windows）
# 等价于：node .harness/gates/check.mjs
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
node (Join-Path $root ".harness\gates\check.mjs") @args
exit $LASTEXITCODE
