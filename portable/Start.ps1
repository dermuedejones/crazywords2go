$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Test-NodeVersion {
    if (-not (Get-Command node -CommandType Application -ErrorAction SilentlyContinue)) {
        return $false
    }
    node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
    return $LASTEXITCODE -eq 0
}

if (-not (Test-NodeVersion)) {
    if (-not (Get-Command fnm -CommandType Application -ErrorAction SilentlyContinue)) {
        throw 'Node.js 22+ is required. Run winget install Schniz.fnm, reopen PowerShell and run this script again.'
    }
    $activation = fnm env --shell powershell
    if ($LASTEXITCODE -ne 0) { throw 'fnm env failed.' }
    $activation | Out-String | Invoke-Expression
    fnm use 24 2>$null
    if ($LASTEXITCODE -ne 0) {
        fnm install 24
        if ($LASTEXITCODE -ne 0) { throw 'fnm could not install Node.js 24.' }
        fnm use 24
        if ($LASTEXITCODE -ne 0) { throw 'fnm could not activate Node.js 24.' }
    }
}

node server.js @args
exit $LASTEXITCODE
