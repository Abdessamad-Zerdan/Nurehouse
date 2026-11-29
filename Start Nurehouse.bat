@echo off
cd /d "%~dp0"
if not exist node_modules\electron (
  echo Nurehouse ilk kez kuruluyor...
  call npm install
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
