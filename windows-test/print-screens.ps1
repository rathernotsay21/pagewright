# Test only: prints the pictures in the log, since the log is what can be read from here.
Get-ChildItem screens -Include *.jpg, *.png -Recurse | ForEach-Object {
  Add-Type -AssemblyName System.Drawing
  $p = [System.Drawing.Image]::FromFile($_.FullName)
  $m = New-Object System.IO.MemoryStream
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
  $q = New-Object System.Drawing.Imaging.EncoderParameters 1
  $q.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 70L
  $p.Save($m, $codec, $q)
  Write-Output "IMG:$($_.BaseName):$([Convert]::ToBase64String($m.ToArray()))"
}
