# Claude Code runs this to get the Stitch header: the desktop app does not pass the user's STITCH_API_KEY through.
@{ 'X-Goog-Api-Key' = [Environment]::GetEnvironmentVariable('STITCH_API_KEY', 'User') } | ConvertTo-Json -Compress
