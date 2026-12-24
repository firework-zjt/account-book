Option Explicit

Dim fso, shell, scriptDir, url, rc, i, browser, edgePaths, chromePaths, nodeExe, serverScript, tries, http
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = scriptDir

nodeExe = scriptDir & "\runtime\node.exe"
serverScript = scriptDir & "\server.js"

If fso.FileExists(nodeExe) Then
  shell.Run """" & nodeExe & """ """ & serverScript & """", 0, False
Else
  rc = shell.Run("cmd /c where node >nul 2>nul", 0, True)
  If rc <> 0 Then
    MsgBox "Node.js was not found and runtime\node.exe is missing. Please copy the complete Account Book folder again.", vbExclamation, "Account Book"
    WScript.Quit 1
  End If
  shell.Run "cmd /c node server.js", 0, False
End If

url = "http://127.0.0.1:3210"

' Wait until the local server is ready (up to about 6 seconds)
tries = 0
Do While tries < 30
  On Error Resume Next
  Set http = CreateObject("MSXML2.XMLHTTP")
  http.Open "GET", url & "/api/state", False
  http.Send
  If Err.Number = 0 Then
    If http.Status = 200 Then
      On Error GoTo 0
      Exit Do
    End If
  End If
  Err.Clear
  On Error GoTo 0
  WScript.Sleep 200
  tries = tries + 1
Loop

edgePaths = Array( _
  "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", _
  "C:\Program Files\Microsoft\Edge\Application\msedge.exe")

chromePaths = Array( _
  "C:\Program Files\Google\Chrome\Application\chrome.exe", _
  "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe")

browser = ""
For i = 0 To UBound(edgePaths)
  If fso.FileExists(edgePaths(i)) Then
    browser = edgePaths(i)
    Exit For
  End If
Next

If browser = "" Then
  For i = 0 To UBound(chromePaths)
    If fso.FileExists(chromePaths(i)) Then
      browser = chromePaths(i)
      Exit For
    End If
  Next
End If

If browser <> "" Then
  shell.Run """" & browser & """ --app=" & url, 1, False
Else
  shell.Run url, 1, False
End If
