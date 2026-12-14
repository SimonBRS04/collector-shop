# Creates the ticketing setup for Collector.shop on GitHub:
# labels, milestones, issues (from backlog.json) and a GitHub Projects board.
# Safe to re-run: existing labels are updated, existing milestones and issues are skipped.
# Prerequisites: gh authenticated with the "project" scope (gh auth refresh -s project).
# Run from the repository root: powershell -ExecutionPolicy Bypass -File scripts/github/setup-ticketing.ps1
$ErrorActionPreference = 'Continue'

# gh prints UTF-8: decode it as UTF-8 so accented titles compare correctly
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8
$utf8NoBom = New-Object System.Text.UTF8Encoding $false

$owner        = 'SimonBRS04'
$repo         = "$owner/collector-shop"
$projectTitle = 'Collector.shop - POC'
$data         = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'backlog.json') | ConvertFrom-Json

function Step([string]$label) { Write-Host "`n==> $label" -ForegroundColor Cyan }

Step 'Labels: removing GitHub defaults, creating project labels'
foreach ($default in @('bug', 'documentation', 'duplicate', 'enhancement', 'good first issue', 'help wanted', 'invalid', 'question', 'wontfix')) {
    gh label delete $default --repo $repo --yes 2>&1 | Out-Null
}
foreach ($label in $data.labels) {
    gh label create $label.name --repo $repo --color $label.color --description $label.description --force | Out-Null
    Write-Host "label   $($label.name)"
}

Step 'Milestones'
$existingMilestones = (gh api "repos/$repo/milestones?state=all&per_page=100" | ConvertFrom-Json) | ForEach-Object { $_.title }
foreach ($milestone in $data.milestones) {
    if ($existingMilestones -contains $milestone.title) { Write-Host "exists  $($milestone.title)"; continue }
    gh api "repos/$repo/milestones" -f "title=$($milestone.title)" -f "description=$($milestone.description)" | Out-Null
    Write-Host "created $($milestone.title)"
}

Step 'Issues'
$existingIssues = (gh issue list --repo $repo --state all --limit 500 --json title | ConvertFrom-Json) | ForEach-Object { $_.title }
$bodyFile = [IO.Path]::GetTempFileName()
foreach ($issue in $data.issues) {
    if ($existingIssues -contains $issue.title) { Write-Host "exists  $($issue.title)"; continue }
    [IO.File]::WriteAllText($bodyFile, $issue.body, $utf8NoBom)
    $arguments = @('issue', 'create', '--repo', $repo, '--title', $issue.title, '--body-file', $bodyFile, '--milestone', $issue.milestone)
    foreach ($label in $issue.labels) { $arguments += @('--label', $label) }
    $url = & gh @arguments
    Write-Host "created $url  $($issue.title)"
}
Remove-Item $bodyFile

Step 'Project board'
$projects = (gh project list --owner $owner --format json | ConvertFrom-Json).projects
$project  = $projects | Where-Object { $_.title -eq $projectTitle } | Select-Object -First 1
if (-not $project) {
    $project = gh project create --owner $owner --title $projectTitle --format json | ConvertFrom-Json
    Write-Host "created project #$($project.number)"
}
gh project link $project.number --owner $owner --repo $repo 2>&1 | Out-Null

$allIssues = gh issue list --repo $repo --state all --limit 500 --json url | ConvertFrom-Json
foreach ($item in $allIssues) {
    gh project item-add $project.number --owner $owner --url $item.url | Out-Null
}
Write-Host "added $($allIssues.Count) issues to project #$($project.number)"

Write-Host "`nDone." -ForegroundColor Green
Write-Host "Issues : https://github.com/$repo/issues"
Write-Host "Board  : https://github.com/users/$owner/projects/$($project.number)"
