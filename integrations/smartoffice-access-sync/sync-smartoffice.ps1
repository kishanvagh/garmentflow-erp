param(
  [switch]$TestOnly
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$configPath = Join-Path $scriptDir "config.json"
$logFile = Join-Path $scriptDir "sync.log"

function Write-Log([string]$msg) {
  $line = "$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss') $msg"
  Write-Host $line
  Add-Content -Path $logFile -Value $line -ErrorAction SilentlyContinue
}

if (-not (Test-Path $configPath)) {
  Write-Error "Missing config.json in $scriptDir. Copy config.example.json to config.json and fill in mdbPath, apiUrl, and syncKey."
  exit 1
}

$config = Get-Content -Raw -Path $configPath | ConvertFrom-Json
$mdbPath = ([string]$config.mdbPath).Trim()
$apiUrl = ([string]$config.apiUrl).Trim().TrimEnd("/")
if ($apiUrl -match "/api/health$") {
  $apiUrl = $apiUrl -replace "/health$", ""
}
if ($apiUrl -and -not $apiUrl.ToLower().EndsWith("/api")) {
  $apiUrl = "$apiUrl/api"
}
$syncKey = [string]$config.syncKey
$deviceName = if ($config.deviceName) { [string]$config.deviceName } else { "SmartOffice Suite 20.71 (MS Access)" }
$lookbackDays = if ($config.lookbackDays) { [int]$config.lookbackDays } else { 7 }

if (-not $mdbPath -or -not (Test-Path $mdbPath)) {
  $searchRoots = @(
    "C:\Program Files (x86)\SmartOffice",
    "C:\Program Files\SmartOffice",
    "C:\SmartOffice",
    "D:\SmartOffice",
    "C:\Program Files (x86)\eSSL",
    "C:\Program Files (x86)\eTimeTrackLite",
    "C:\eTimeTrackLite"
  )
  $foundDb = $null
  foreach ($root in $searchRoots) {
    if (Test-Path $root) {
      $foundDb = Get-ChildItem -Path $root -Recurse -Include *.mdb,*.accdb -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
      if ($foundDb) { break }
    }
  }
  if ($foundDb) {
    $mdbPath = $foundDb.FullName
    Write-Host "[SmartOffice Sync] Auto-detected Access DB: $mdbPath"
  }
}

if (-not $mdbPath -or -not (Test-Path $mdbPath)) {
  Write-Error "SmartOffice MS Access database file not found. Set 'mdbPath' in config.json (e.g. C:\\Program Files (x86)\\SmartOffice\\eTimeTrackLite1.mdb)."
  exit 1
}

# Copy the .mdb/.accdb file to %TEMP% so SmartOffice Desktop is never locked while syncing
$ext = [System.IO.Path]::GetExtension($mdbPath)
$tempMdb = Join-Path $env:TEMP ("smartoffice_sync_snapshot" + $ext)
Copy-Item -Path $mdbPath -Destination $tempMdb -Force

function Open-AccessConnection([string]$filePath) {
  $providers = @(
    "Microsoft.ACE.OLEDB.12.0",
    "Microsoft.ACE.OLEDB.16.0",
    "Microsoft.Jet.OLEDB.4.0"
  )
  foreach ($prov in $providers) {
    try {
      $connStr = "Provider=$prov;Data Source=$filePath;Persist Security Info=False;"
      $conn = New-Object System.Data.OleDb.OleDbConnection($connStr)
      $conn.Open()
      Write-Host "[SmartOffice Sync] Connected using OLEDB provider: $prov"
      return $conn
    } catch {
      # Try next provider
    }
  }
  throw "Could not open Access database with ACE or Jet OLEDB. Make sure this script runs via 32-bit PowerShell (run-sync.bat / test-connection.bat) or install Microsoft Access Database Engine."
}

function Pick-FirstColumn($columns, [string[]]$candidates) {
  foreach ($cand in $candidates) {
    $match = $columns | Where-Object { $_.ToLower() -eq $cand.ToLower() } | Select-Object -First 1
    if ($match) { return $match }
  }
  return $null
}

function Format-TimeHHMM($val) {
  if ($val -is [DBNull] -or $null -eq $val) { return $null }
  if ($val -is [datetime]) {
    $dt = [datetime]$val
    if ($dt.Hour -eq 0 -and $dt.Minute -eq 0 -and $dt.Second -eq 0) { return $null }
    return $dt.ToString("HH:mm")
  }
  $s = ([string]$val).Trim()
  if (-not $s -or $s -eq "00:00" -or $s -eq "00:00:00") { return $null }
  if ($s -match "(\d{1,2}):(\d{2})") {
    return ("{0:D2}:{1:D2}" -f [int]$Matches[1], [int]$Matches[2])
  }
  return $null
}

$conn = $null
try {
  $conn = Open-AccessConnection $tempMdb
  $schemaTables = $conn.GetSchema("Tables")
  $userTables = @()
  foreach ($row in $schemaTables.Rows) {
    if ($row["TABLE_TYPE"] -eq "TABLE") {
      $userTables += [string]$row["TABLE_NAME"]
    }
  }

  if ($TestOnly) {
    Write-Host ""
    Write-Host "Detected MS Access Tables ($($userTables.Count)):"
    $userTables | Sort-Object | ForEach-Object { Write-Host "  - $_" }
  }

  # 1. Locate Employee Table (exact match first so tables like EmployeeAttendanceEntry are skipped)
  $empTable = if ($config.employeeTable) {
    [string]$config.employeeTable
  } else {
    $exactCandidates = @("Employees", "Employee", "UserInfo", "EmpMaster", "tblEmployees", "tblEmployee")
    $picked = $null
    foreach ($cand in $exactCandidates) {
      $picked = $userTables | Where-Object { $_.ToLower() -eq $cand.ToLower() } | Select-Object -First 1
      if ($picked) { break }
    }
    if (-not $picked) {
      $picked = $userTables | Where-Object {
        $_ -match "^(Employees|Employee|UserInfo|EmpMaster|tblEmployee)" -and
        $_ -notmatch "(Attendance|Entry|Log|Shift|Leave|Holiday|Salary|Dept|Department)"
      } | Select-Object -First 1
    }
    $picked
  }

  if (-not $empTable) {
    throw "Could not auto-detect Employee table in Access DB. Set 'employeeTable' in config.json."
  }

  $empAdapter = New-Object System.Data.OleDb.OleDbDataAdapter("SELECT * FROM [$empTable]", $conn)
  $empData = New-Object System.Data.DataTable
  [void]$empAdapter.Fill($empData)
  $empCols = @($empData.Columns | ForEach-Object { $_.ColumnName })

  $empIdCol = Pick-FirstColumn $empCols @("EmployeeId", "UserId", "EmpId", "NumericCode", "ID")
  $empCodeCol = Pick-FirstColumn $empCols @("EmployeeCode", "EmpCode", "Badgenumber", "CardNo", "EmployeeNo", "Code")
  $bioCodeCol = Pick-FirstColumn $empCols @("EmployeeCodeInDevice", "DeviceEmpCode", "BiometricId", "EnrollNumber", "Badgenumber")

  $empByKey = @{}
  foreach ($er in $empData.Rows) {
    $codeVal = if ($empCodeCol) { [string]$er[$empCodeCol] } else { "" }
    $bioVal = if ($bioCodeCol) { [string]$er[$bioCodeCol] } else { $codeVal }
    $idVal = if ($empIdCol) { [string]$er[$empIdCol] } else { "" }
    if ($idVal) {
      $empByKey[$idVal.Trim()] = @{
        employeeId = $codeVal.Trim()
        biometricId = if ($bioVal.Trim()) { $bioVal.Trim() } else { $idVal.Trim() }
      }
    }
    if ($codeVal.Trim()) {
      $empByKey[$codeVal.Trim()] = @{
        employeeId = $codeVal.Trim()
        biometricId = if ($bioVal.Trim()) { $bioVal.Trim() } else { $codeVal.Trim() }
      }
    }
  }

  # 2. Read Processed AttendanceLogs (for SmartOffice T-Duration, InTime, OutTime, Status)
  $cutoff = (Get-Date).Date.AddDays(-$lookbackDays)
  $dailyRecordsByKey = @{}

  $attTable = $userTables | Where-Object { $_ -match "^(AttendanceLogs|ExcelAttendanceLogs_Report)$" } | Select-Object -First 1
  if ($attTable) {
    $attAdapter = New-Object System.Data.OleDb.OleDbDataAdapter("SELECT * FROM [$attTable]", $conn)
    $attData = New-Object System.Data.DataTable
    [void]$attAdapter.Fill($attData)
    $attCols = @($attData.Columns | ForEach-Object { $_.ColumnName })

    $attEmpCol = Pick-FirstColumn $attCols @("EmployeeId", "EmployeeCode", "EmpCode", "UserId", "Badgenumber")
    $attDateCol = Pick-FirstColumn $attCols @("AttendanceDate", "LogDate", "Date", "WorkingDate")
    $attInCol = Pick-FirstColumn $attCols @("InTime", "CheckInTime", "CheckIn", "FirstPunch")
    $attOutCol = Pick-FirstColumn $attCols @("OutTime", "CheckOutTime", "CheckOut", "LastPunch")
    $attStatusCol = Pick-FirstColumn $attCols @("Status", "AttendanceStatus", "StatusCode")
    $attDurCol = if ($config.durationColumn) {
      [string]$config.durationColumn
    } else {
      Pick-FirstColumn $attCols @("TDuration", "T_Duration", "T Duration", "TotalDuration", "TotalDurationInMinutes", "Duration", "WorkDuration", "WorkedHours", "TotalHours", "TotalMinutes")
    }

    if ($TestOnly) {
      Write-Host "AttendanceLogs table [$attTable] columns: $($attCols -join ', ')"
      Write-Host "Selected T-Duration column: $attDurCol"
    }

    if ($attEmpCol -and $attDateCol) {
      foreach ($ar in $attData.Rows) {
        $rawEmp = ([string]$ar[$attEmpCol]).Trim()
        if (-not $rawEmp) { continue }
        $rawDateObj = $ar[$attDateCol]
        if ($rawDateObj -is [DBNull] -or -not $rawDateObj) { continue }

        $dt = [datetime]$rawDateObj
        if ($dt.Date -lt $cutoff) { continue }
        $dateKey = $dt.ToString("yyyy-MM-dd")

        $mapped = $empByKey[$rawEmp]
        $empCodeOut = if ($mapped -and $mapped.employeeId) { $mapped.employeeId } else { $rawEmp }
        $bioOut = if ($mapped -and $mapped.biometricId) { $mapped.biometricId } else { $rawEmp }

        $inStr = if ($attInCol) { Format-TimeHHMM $ar[$attInCol] } else { $null }
        $outStr = if ($attOutCol) { Format-TimeHHMM $ar[$attOutCol] } else { $null }

        $tDurRaw = $null
        if ($attDurCol -and $ar[$attDurCol] -isnot [DBNull] -and $null -ne $ar[$attDurCol]) {
          $tDurRaw = ([string]$ar[$attDurCol]).Trim()
        }

        $statusVal = $null
        if ($attStatusCol -and $ar[$attStatusCol] -isnot [DBNull]) {
          $rawSt = ([string]$ar[$attStatusCol]).Trim()
          if ($rawSt -match "^(P|Present)$") { $statusVal = "Present" }
          elseif ($rawSt -match "^(A|Absent)$") { $statusVal = "Absent" }
          elseif ($rawSt -match "^(HD|Half|1/2|½P)") { $statusVal = "Half Day" }
          elseif ($rawSt -match "^(L|Late)$") { $statusVal = "Late" }
        }

        # Only include rows that actually have a punch or duration
        if (-not $inStr -and -not $outStr -and (-not $tDurRaw -or $tDurRaw -eq "0" -or $tDurRaw -eq "00:00")) {
          continue
        }

        $recKey = "$empCodeOut|$dateKey"
        $recObj = @{
          employeeId = $empCodeOut
          biometricId = $bioOut
          attendanceDate = $dateKey
        }
        if ($inStr) { $recObj["checkInTime"] = $inStr }
        if ($outStr) { $recObj["checkOutTime"] = $outStr }
        if ($statusVal) { $recObj["status"] = $statusVal }
        if ($null -ne $tDurRaw -and $tDurRaw -ne "") {
          $recObj["tDuration"] = $tDurRaw
        } else {
          $recObj["totalWorkingHours"] = 0
        }
        $dailyRecordsByKey[$recKey] = $recObj
      }
    }
  }

  # 3. Also check raw DeviceLogs for today/recent punches not yet processed in AttendanceLogs
  $cutoffYearMonth = @(
    $cutoff.ToString("M_yyyy"),
    $cutoff.ToString("MM_yyyy"),
    (Get-Date).ToString("M_yyyy"),
    (Get-Date).ToString("MM_yyyy")
  ) | Select-Object -Unique

  $logTables = @()
  if ($config.logTablePattern) {
    $logTables = @($userTables | Where-Object { $_ -match $config.logTablePattern })
  } else {
    $monthlyMatches = @($userTables | Where-Object {
      $t = $_
      ($cutoffYearMonth | Where-Object { $t -match "^DeviceLogs_$_$" }).Count -gt 0
    })
    if ($monthlyMatches.Count -gt 0) {
      $logTables = $monthlyMatches
    } else {
      $logTables = @($userTables | Where-Object { $_ -match "^(DeviceLogs|CheckInout|PunchLogs)" } | Sort-Object -Descending | Select-Object -First 3)
    }
  }

  $rawGroups = @{}
  foreach ($tbl in $logTables) {
    $logAdapter = New-Object System.Data.OleDb.OleDbDataAdapter("SELECT * FROM [$tbl]", $conn)
    $logData = New-Object System.Data.DataTable
    [void]$logAdapter.Fill($logData)
    $logCols = @($logData.Columns | ForEach-Object { $_.ColumnName })

    $userKeyCol = Pick-FirstColumn $logCols @("UserId", "EmployeeId", "EmployeeCode", "EmpCode", "EnrollNumber", "Badgenumber")
    $dateCol = Pick-FirstColumn $logCols @("LogDate", "CheckTime", "PunchTime", "AttendanceDate", "PunchDate", "LogDateTime")

    if (-not $userKeyCol -or -not $dateCol) { continue }

    foreach ($lr in $logData.Rows) {
      $rawUser = ([string]$lr[$userKeyCol]).Trim()
      if (-not $rawUser) { continue }
      $rawDateObj = $lr[$dateCol]
      if ($rawDateObj -is [DBNull] -or -not $rawDateObj) { continue }

      $dt = [datetime]$rawDateObj
      if ($dt.Date -lt $cutoff) { continue }

      $mapped = $empByKey[$rawUser]
      $empCodeOut = if ($mapped -and $mapped.employeeId) { $mapped.employeeId } else { $rawUser }
      $bioOut = if ($mapped -and $mapped.biometricId) { $mapped.biometricId } else { $rawUser }
      $dateKey = $dt.ToString("yyyy-MM-dd")
      $recKey = "$empCodeOut|$dateKey"

      if (-not $dailyRecordsByKey.ContainsKey($recKey)) {
        if (-not $rawGroups.ContainsKey($recKey)) {
          $rawGroups[$recKey] = @{
            employeeId = $empCodeOut
            biometricId = $bioOut
            attendanceDate = $dateKey
            times = New-Object System.Collections.ArrayList
          }
        }
        [void]$rawGroups[$recKey].times.Add($dt.ToString("HH:mm"))
      }
    }
  }

  foreach ($rk in $rawGroups.Keys) {
    $g = $rawGroups[$rk]
    $sortedTimes = @($g.times | Sort-Object)
    $recObj = @{
      employeeId = $g.employeeId
      biometricId = $g.biometricId
      attendanceDate = $g.attendanceDate
      checkInTime = $sortedTimes[0]
      totalWorkingHours = 0
    }
    if ($sortedTimes.Count -gt 1 -and $sortedTimes[-1] -ne $sortedTimes[0]) {
      $recObj["checkOutTime"] = $sortedTimes[-1]
    }
    $dailyRecordsByKey[$rk] = $recObj
  }

  $recordsToUpload = @($dailyRecordsByKey.Values)

  Write-Log "[SmartOffice Sync] Employee table: [$empTable] ($($empData.Rows.Count) rows)"
  Write-Log "[SmartOffice Sync] Processed table: [$attTable] | Raw log table(s): $($logTables -join ', ')"
  Write-Log "[SmartOffice Sync] Daily records ready in last $lookbackDays day(s): $($recordsToUpload.Count)"

  if ($TestOnly) {
    if ($recordsToUpload.Count -gt 0) {
      Write-Host "Sample records with T-Duration (first 5):"
      $recordsToUpload | Select-Object -First 5 | ConvertTo-Json -Depth 3 | Write-Host
    }
    Write-Host ""
    Write-Host "Testing connection to GarmentFlow API ($apiUrl/health)..."
    try {
      $health = Invoke-RestMethod -Uri "$apiUrl/health" -Method Get -TimeoutSec 90
      Write-Log "[API Health] Connected! Status: $($health.status), DB: $($health.database.stateLabel)"
    } catch {
      Write-Warning "[API Health] Cannot reach $apiUrl/health -> $($_.Exception.Message)"
    }
    exit 0
  }

  if ($recordsToUpload.Count -eq 0) {
    Write-Log "[SmartOffice Sync] No recent records to upload."
    exit 0
  }

  $endpoint = "$apiUrl/attendance/smartoffice-sync"
  $body = @{
    deviceName = $deviceName
    records = $recordsToUpload
  } | ConvertTo-Json -Depth 4

  $headers = @{
    "x-sync-key" = $syncKey
    "Content-Type" = "application/json"
  }

  $response = Invoke-RestMethod -Uri $endpoint -Method Post -Headers $headers -Body $body -TimeoutSec 90
  $b = $response.batch
  Write-Log "[SmartOffice Sync] Success! Imported: $($b.importedCount), Updated: $($b.updatedCount), Skipped Duplicates: $($b.skippedDuplicates), Errors: $($b.errorCount)"
  if ($b.errorCount -gt 0 -and $b.rowErrors) {
    Write-Log "[SmartOffice Sync] Row warnings: $($b.rowErrors -join ' | ')"
  }
} catch {
  Write-Log "[SmartOffice Sync] ERROR: $($_.Exception.Message)"
  throw
} finally {
  if ($conn) { $conn.Close() }
  if (Test-Path $tempMdb) { Remove-Item -Path $tempMdb -Force -ErrorAction SilentlyContinue }
}
