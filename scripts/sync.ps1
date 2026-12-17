param(
  [string]$Message = "",
  [switch]$Watch,
  [int]$IntervalSeconds = 10
)

$ErrorActionPreference = "Stop"
$PluginRoot = Split-Path -Parent $PSScriptRoot

function Invoke-SyncOnce {
  param([string]$CommitMessage)
  if (-not (Test-Path (Join-Path $PluginRoot ".git"))) {
    throw "写作频道插件目录尚未初始化 Git 仓库: $PluginRoot"
  }

  $status = git -C $PluginRoot status --porcelain
  if ($status) {
    if (-not $CommitMessage) {
      $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
      $CommitMessage = "chore(writing-channel): sync updates ($ts)"
    }
    git -C $PluginRoot add -A
    git -C $PluginRoot commit -m $CommitMessage
    Write-Host ">> 已提交本地变更: $CommitMessage" -ForegroundColor Green
  } else {
    Write-Host ">> 插件目录无未提交变更。" -ForegroundColor Gray
  }

  $remotes = git -C $PluginRoot remote
  if (-not ($remotes -contains "origin")) {
    Write-Host ">> 尚未配置远程仓库 origin。请先执行: git -C `"$PluginRoot`" remote add origin https://github.com/AuburnVincent/writing-channel.git" -ForegroundColor Yellow
    return
  }

  $remoteUrl = (git -C $PluginRoot remote get-url origin).Trim()
  $branch = (git -C $PluginRoot rev-parse --abbrev-ref HEAD).Trim()
  Write-Host ">> 正在推送到 GitHub ($remoteUrl [$branch])..." -ForegroundColor Cyan
  git -C $PluginRoot push -u origin $branch
  if ($LASTEXITCODE -ne 0) {
    throw "GitHub 推送失败 (exit code $LASTEXITCODE)。请确认远程仓库已创建且有推送权限: $remoteUrl"
  }
  Write-Host ">> 同步完成！" -ForegroundColor Green
}

if ($Watch) {
  Write-Host ">> 已启动写作频道插件自动同步监听（每 $IntervalSeconds 秒检查一次变更，Ctrl+C 退出）..." -ForegroundColor Cyan
  while ($true) {
    try {
      $pending = git -C $PluginRoot status --porcelain
      if ($pending) {
        Invoke-SyncOnce -CommitMessage $Message
      }
    } catch {
      Write-Host ">> 同步失败: $($_.Exception.Message)" -ForegroundColor Red
    }
    Start-Sleep -Seconds $IntervalSeconds
  }
} else {
  Invoke-SyncOnce -CommitMessage $Message
}
