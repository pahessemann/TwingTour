@echo off
cd /d "%~dp0"
if "%EUROTWINGO_PYTHON%"=="" set "EUROTWINGO_PYTHON=python"
"%EUROTWINGO_PYTHON%" -u app.py > server.out.log 2> server.err.log