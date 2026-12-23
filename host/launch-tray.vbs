Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
ps = sh.ExpandEnvironmentStrings("%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe")
cmd = """" & ps & """ -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & dir & "\pulse-tray.ps1"" -NoLaunchCodex"
If WScript.Arguments.Count = 1 Then
  If LCase(WScript.Arguments(0)) = "--desktop" Then cmd = cmd & " -DesktopLaunch"
End If
sh.Run cmd, 0, False
