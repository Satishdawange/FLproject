/**
 * Google Apps Script backend code for Satish Servicenow Support Time & Billing Management
 * This code is copied by the user into Extensions > Apps Script in their Google Sheet.
 */
export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * =========================================================================
 * SATISH SERVICENOW SUPPORT - GOOGLE APPS SCRIPT BACKEND
 * =========================================================================
 * 
 * Instructions:
 * 1. Open your Google Sheet.
 * 2. Click Extensions > Apps Script.
 * 3. Delete any default code in Code.gs and replace with this entire code.
 * 4. Click 'Save' (floppy disk icon).
 * 5. Run 'initSheet()' once from the run bar to create the 'Users' tab.
 * 6. Click 'Deploy' > 'New deployment' > Select type: 'Web app'.
 * 7. Set:
 *    - Description: "Satish Servicenow Support API"
 *    - Execute as: "Me" (your email)
 *    - Who has access: "Anyone"
 * 8. Click 'Deploy', authorize the permissions, and copy the Web App URL.
 * 9. Paste the Web App URL into your Satish Servicenow Support settings.
 * =========================================================================
 */

function doGet(e) {
  return handleRequest(e ? e.parameter : {});
}

function doPost(e) {
  var params = {};
  if (e && e.postData && e.postData.contents) {
    try {
      params = JSON.parse(e.postData.contents);
    } catch (err) {
      params = e.parameter || {};
    }
  } else if (e && e.parameter) {
    params = e.parameter;
  }
  return handleRequest(params);
}

function handleRequest(params) {
  var action = params.action || 'ping';
  var output = { success: false, message: 'Invalid request' };

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping' || action === 'test') {
      output = {
        success: true,
        message: 'Google Sheets connected successfully!',
        sheetName: ss.getName(),
        sheets: ss.getSheets().map(function(s) { return s.getName(); })
      };
    } else if (action === 'debug') {
      output = {
        success: true,
        sheetName: ss.getName(),
        sheets: ss.getSheets().map(function(s) {
          var vals = s.getDataRange().getValues();
          return {
            name: s.getName(),
            rows: vals.length,
            header: vals.length > 0 ? vals[0] : []
          };
        })
      };
    } else if (action === 'login') {
      output = handleLogin(ss, params.username, params.password);
    } else if (action === 'getEntries') {
      output = handleGetEntries(ss, params);
    } else if (action === 'addEntry') {
      output = handleAddEntry(ss, params);
    } else if (action === 'updateEntry') {
      output = handleUpdateEntry(ss, params);
    } else if (action === 'getBills') {
      output = handleGetBills(ss, params);
    } else if (action === 'addBill') {
      output = handleAddBill(ss, params);
    } else if (action === 'updateBill') {
      output = handleUpdateBill(ss, params);
    } else if (action === 'getUsers') {
      output = handleGetUsers(ss);
    } else if (action === 'getNotifications') {
      output = handleGetNotifications(ss, params);
    } else if (action === 'addNotification') {
      output = handleAddNotification(ss, params);
    } else if (action === 'updateNotification') {
      output = handleUpdateNotification(ss, params);
    } else if (action === 'deleteNotification') {
      output = handleDeleteNotification(ss, params.id || params.notifId);
    } else if (action === 'markNotificationsViewed') {
      output = handleMarkNotificationsViewed(ss, params.ids);
    } else if (action === 'init') {
      initSheet();
      output = { success: true, message: 'Initialized sheet structure.' };
    }
  } catch (error) {
    output = { success: false, error: error.toString() };
  }

  return ContentService.createTextOutput(JSON.stringify(output))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Initializes the sheet with Users tab and default accounts if missing
 */
function ensureUsersSheet(ss) {
  var userSheet = ss.getSheetByName('Users');
  if (!userSheet) {
    userSheet = ss.insertSheet('Users', 0);
    userSheet.appendRow(['Username', 'Password', 'Role', 'Full Name', 'Created At']);
    
    // Style header row
    var headerRange = userSheet.getRange(1, 1, 1, 5);
    headerRange.setBackground('#0f6b61');
    headerRange.setFontColor('#ffffff');
    headerRange.setFontWeight('bold');
    userSheet.setFrozenRows(1);
    
    // Add default accounts
    userSheet.appendRow(['admin', 'admin123', 'admin', 'Satish Gaikwad', new Date().toISOString()]);
    userSheet.appendRow(['viewer', 'view123', 'read', 'Client Viewer', new Date().toISOString()]);
  }
  return userSheet;
}

function initSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureUsersSheet(ss);
  ensureSingleSessionsTab(ss);
}

/**
 * Validates user credentials against the 'Users' tab
 */
function handleLogin(ss, username, password) {
  var userSheet = ensureUsersSheet(ss);
  var data = userSheet.getDataRange().getValues();

  var cleanUser = String(username || '').trim().toLowerCase();
  var cleanPass = String(password || '').trim();

  for (var i = 1; i < data.length; i++) {
    var u = String(data[i][0]).trim().toLowerCase();
    var p = String(data[i][1]).trim();
    var role = String(data[i][2] || 'read').trim().toLowerCase();
    var name = String(data[i][3] || data[i][0]).trim();

    if (u === cleanUser && p === cleanPass) {
      return {
        success: true,
        user: {
          username: data[i][0],
          name: name,
          role: role === 'admin' ? 'admin' : 'read'
        }
      };
    }
  }

  return { success: false, message: 'Invalid username or password' };
}

/**
 * Returns all registered users from the Users tab
 */
function handleGetUsers(ss) {
  var userSheet = ensureUsersSheet(ss);
  var data = userSheet.getDataRange().getValues();
  var users = [];

  for (var i = 1; i < data.length; i++) {
    var u = String(data[i][0] || '').trim();
    if (!u) continue;
    var role = String(data[i][2] || 'read').trim().toLowerCase();
    var name = String(data[i][3] || data[i][0]).trim();
    users.push({
      username: u,
      name: name,
      fullName: name,
      role: role === 'admin' ? 'admin' : 'read'
    });
  }

  return {
    success: true,
    users: users
  };
}

/**
 * Helper to create a styled 'sessions' tab if missing.
 */
function createSessionsSheet(ss) {
  var sheet = ss.insertSheet('sessions');
  var headers = [
    'ID',
    'Date',
    'Start Time',
    'End Time',
    'Total Time',
    'Total Minutes',
    'Discount (Mins)',
    'Effective Time',
    'Effective Minutes',
    'Rate (₹/hr)',
    'Client',
    'Project',
    'Description',
    'Gross Money (₹)',
    'Discount Money (₹)',
    'Net Final Money (₹)',
    'Created At'
  ];
  sheet.appendRow(headers);
  var headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#0f6b61');
  headerRange.setFontColor('#ffffff');
  headerRange.setFontWeight('bold');
  sheet.setFrozenRows(1);

  // Format numeric columns
  sheet.getRange("J:J").setNumberFormat("₹#,##0.00");
  sheet.getRange("N:P").setNumberFormat("₹#,##0.00");
  return sheet;
}

/**
 * Ensures there is a single 'sessions' tab.
 * Migrates from monthly YYYY-MM tabs: keeps only the current month's tab
 * (renaming it to 'sessions') and deletes all previous monthly session tabs.
 */
function ensureSingleSessionsTab(ss) {
  var existingSessions = ss.getSheetByName('sessions');
  var sheets = ss.getSheets();
  var hasMonthTab = false;
  for (var m = 0; m < sheets.length; m++) {
    if (/^[0-9]{4}-[0-9]{1,2}$/.test(sheets[m].getName().trim())) {
      hasMonthTab = true;
      break;
    }
  }
  if (existingSessions && !hasMonthTab) {
    return existingSessions;
  }

  var lock = LockService.getScriptLock();
  var gotLock = lock.tryLock(5000);
  try {
    var tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';
    var currentMonthKey = Utilities.formatDate(new Date(), tz, 'yyyy-MM');
    sheets = ss.getSheets();
    var sessionsSheet = ss.getSheetByName('sessions');

    // Also check case-insensitively for 'Sessions' if exact 'sessions' doesn't exist
    if (!sessionsSheet) {
      for (var i = 0; i < sheets.length; i++) {
        if (sheets[i].getName().trim().toLowerCase() === 'sessions') {
          sheets[i].setName('sessions');
          sessionsSheet = sheets[i];
          break;
        }
      }
    }

    // If 'sessions' still doesn't exist, rename current month tab (e.g. "2026-12") to 'sessions'
    if (!sessionsSheet) {
      var currentMonthSheet = ss.getSheetByName(currentMonthKey);
      if (currentMonthSheet) {
        currentMonthSheet.setName('sessions');
        sessionsSheet = currentMonthSheet;
      } else {
        sessionsSheet = createSessionsSheet(ss);
      }
    }

    // Delete all remaining monthly tabs matching YYYY-MM (e.g. 2026-10, 2026-11, etc.)
    var refreshedSheets = ss.getSheets();
    for (var j = 0; j < refreshedSheets.length; j++) {
      var s = refreshedSheets[j];
      var sName = s.getName().trim();
      if (/^[0-9]{4}-[0-9]{1,2}$/.test(sName) && sName.toLowerCase() !== 'sessions') {
        if (ss.getSheets().length > 1) {
          ss.deleteSheet(s);
        }
      }
    }

    return sessionsSheet;
  } finally {
    if (gotLock) lock.releaseLock();
  }
}

/**
 * Deletes the oldest session row(s) when total rows reach 990 (1000-row sheet cap buffer).
 * Returns an array of removed entry IDs.
 */
function trimOldestSessionRowsIfNeeded(sheet, maxRows) {
  var limit = maxRows || 990;
  var removedIds = [];

  while (sheet.getLastRow() >= limit && sheet.getLastRow() > 1) {
    var values = sheet.getDataRange().getValues();
    if (values.length <= 1) break;

    var headers = values[0].map(function(h) {
      return String(h || '').trim().toLowerCase();
    });
    var idCol = 0;
    var dateCol = 1;
    var startCol = 2;
    for (var h = 0; h < headers.length; h++) {
      if (headers[h] === 'id' || headers[h].indexOf('session id') !== -1 || headers[h].indexOf('entry id') !== -1) idCol = h;
      if (headers[h].indexOf('date') !== -1) dateCol = h;
      if (headers[h].indexOf('start time') !== -1 || headers[h] === 'start') startCol = h;
    }

    var oldestRowIdx = 2; // 1-indexed sheet row (row 2 is first data row)
    var oldestSortKey = null;

    for (var r = 1; r < values.length; r++) {
      var rawD = values[r][dateCol];
      var dKey = '';
      if (rawD instanceof Date) {
        dKey = Utilities.formatDate(rawD, Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd');
      } else {
        dKey = String(rawD || '').trim().slice(0, 10);
      }
      var rawT = values[r][startCol];
      var tKey = '';
      if (rawT instanceof Date) {
        tKey = Utilities.formatDate(rawT, Session.getScriptTimeZone() || 'Asia/Kolkata', 'HH:mm');
      } else {
        tKey = String(rawT || '').trim();
      }
      var sortKey = (dKey || '9999-99-99') + '|' + (tKey || '99:99');
      if (oldestSortKey === null || sortKey < oldestSortKey) {
        oldestSortKey = sortKey;
        oldestRowIdx = r + 1;
      }
    }

    var remId = values[oldestRowIdx - 1][idCol] ? String(values[oldestRowIdx - 1][idCol]) : '';
    if (remId) removedIds.push(remId);
    sheet.deleteRow(oldestRowIdx);
  }

  return removedIds;
}

/**
 * Adds an entry to the single 'sessions' tab.
 * If the tab has reached 990 rows, deletes the oldest entry first before appending.
 */
function handleAddEntry(ss, data) {
  var dateStr = String(data.date || new Date().toISOString().slice(0, 10));
  var sheet = ensureSingleSessionsTab(ss);

  // Enforce 990-row rolling limit: delete oldest row(s) first, then add new recent row
  var removedIds = trimOldestSessionRowsIfNeeded(sheet, 990);

  var totalMin = Number(data.totalMinutes || 0);
  var discountMin = Number(data.discountMinutes || 0);
  var effectiveMin = Math.max(0, totalMin - discountMin);
  var rate = Number(data.rate || 0);

  var grossMoney = (totalMin / 60) * rate;
  var netMoney = (effectiveMin / 60) * rate;
  var discountMoney = grossMoney - netMoney;

  function fmtTime(mins) {
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return h + 'h ' + (m < 10 ? '0' : '') + m + 'm';
  }

  var row = [
    data.id || String(new Date().getTime()),
    dateStr,
    data.startTime || '',
    data.endTime || '',
    fmtTime(totalMin),
    totalMin,
    discountMin,
    fmtTime(effectiveMin),
    effectiveMin,
    rate,
    data.client || '',
    data.project || '',
    data.description || '',
    Math.round(grossMoney),
    Math.round(discountMoney),
    Math.round(netMoney),
    new Date().toISOString()
  ];

  sheet.appendRow(row);

  return {
    success: true,
    message: 'Entry successfully added to sheet tab sessions',
    tab: 'sessions',
    removedIds: removedIds
  };
}

/**
 * Updates an existing session entry by ID in the 'sessions' tab
 */
function handleUpdateEntry(ss, data) {
  var targetId = String(data.id || '').trim();
  if (!targetId) {
    return { success: false, message: 'Missing session entry id' };
  }

  var sheet = ensureSingleSessionsTab(ss);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return { success: false, message: 'No session entries found' };
  }

  var headers = values[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var idCol = 0;
  for (var h = 0; h < headers.length; h++) {
    if (headers[h] === 'id' || headers[h].indexOf('session id') !== -1 || headers[h].indexOf('entry id') !== -1) {
      idCol = h;
      break;
    }
  }

  var foundRow = -1;
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][idCol] || '').trim() === targetId) {
      foundRow = i + 1;
      break;
    }
  }

  if (foundRow === -1) {
    return { success: false, message: 'Session entry ' + targetId + ' not found in sessions tab' };
  }

  var totalMin = Number(data.totalMinutes || 0);
  var discountMin = Number(data.discountMinutes || 0);
  var effectiveMin = Math.max(0, totalMin - discountMin);
  var rate = Number(data.rate || 0);
  var grossMoney = (totalMin / 60) * rate;
  var netMoney = (effectiveMin / 60) * rate;
  var discountMoney = grossMoney - netMoney;

  function fmtTime(mins) {
    var hr = Math.floor(mins / 60);
    var mn = mins % 60;
    return hr + 'h ' + (mn < 10 ? '0' : '') + mn + 'm';
  }

  var existingCreatedAt = values[foundRow - 1][16] || data.createdAt || new Date().toISOString();
  var updatedRow = [
    targetId,
    String(data.date || ''),
    data.startTime || '',
    data.endTime || '',
    fmtTime(totalMin),
    totalMin,
    discountMin,
    fmtTime(effectiveMin),
    effectiveMin,
    rate,
    data.client || '',
    data.project || '',
    data.description || '',
    Math.round(grossMoney),
    Math.round(discountMoney),
    Math.round(netMoney),
    existingCreatedAt
  ];

  sheet.getRange(foundRow, 1, 1, updatedRow.length).setValues([updatedRow]);

  return {
    success: true,
    message: 'Session entry ' + targetId + ' updated successfully in sessions tab'
  };
}

/**
 * Fetches all session entries from the single 'sessions' tab
 */
function handleGetEntries(ss, paramsOrMonth) {
  var params = (paramsOrMonth && typeof paramsOrMonth === 'object') ? paramsOrMonth : { month: paramsOrMonth };
  var targetMonth = params.month || '';
  var startDate = params.startDate ? String(params.startDate).trim() : '';
  var endDate = params.endDate ? String(params.endDate).trim() : '';
  var limit = params.limit !== undefined && params.limit !== '' ? Number(params.limit) : 0;
  var offset = params.offset !== undefined && params.offset !== '' ? Math.max(0, Number(params.offset)) : 0;

  ensureSingleSessionsTab(ss);
  var sheets = ss.getSheets();
  var entries = [];

  function parseDateValue(rawDate) {
    if (!rawDate && rawDate !== 0) return '';
    if ((rawDate instanceof Date) || (rawDate && typeof rawDate.getTime === 'function')) {
      var yr = rawDate.getFullYear();
      var mo = String(rawDate.getMonth() + 1);
      if (mo.length < 2) mo = '0' + mo;
      var da = String(rawDate.getDate());
      if (da.length < 2) da = '0' + da;
      return yr + '-' + mo + '-' + da;
    }
    var str = String(rawDate).trim();
    var ymd = str.match(/^([0-9]{4})[/-]([0-9]{1,2})[/-]([0-9]{1,2})/);
    if (ymd) {
      var m = ymd[2].length < 2 ? '0' + ymd[2] : ymd[2];
      var d = ymd[3].length < 2 ? '0' + ymd[3] : ymd[3];
      return ymd[1] + '-' + m + '-' + d;
    }
    var dmy = str.match(/^([0-9]{1,2})[/-]([0-9]{1,2})[/-]([0-9]{4})/);
    if (dmy) {
      var dm = dmy[2].length < 2 ? '0' + dmy[2] : dmy[2];
      var dd = dmy[1].length < 2 ? '0' + dmy[1] : dmy[1];
      return dmy[3] + '-' + dm + '-' + dd;
    }
    var parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      var pyr = parsed.getFullYear();
      var pmo = String(parsed.getMonth() + 1);
      if (pmo.length < 2) pmo = '0' + pmo;
      var pda = String(parsed.getDate());
      if (pda.length < 2) pda = '0' + pda;
      return pyr + '-' + pmo + '-' + pda;
    }
    return str.slice(0, 10);
  }

  function parseTimeValue(rawTime) {
    if (!rawTime && rawTime !== 0) return '';
    if ((rawTime instanceof Date) || (rawTime && typeof rawTime.getTime === 'function')) {
      var hrs = String(rawTime.getHours());
      var mins = String(rawTime.getMinutes());
      if (hrs.length < 2) hrs = '0' + hrs;
      if (mins.length < 2) mins = '0' + mins;
      return hrs + ':' + mins;
    }
    var str = String(rawTime).trim();
    var match = str.match(/([0-9]{1,2}):([0-9]{2})/);
    if (match) {
      var h = match[1].length < 2 ? '0' + match[1] : match[1];
      return h + ':' + match[2];
    }
    return str;
  }

  function parseNumValue(val, fallback) {
    if (typeof val === 'number') return isNaN(val) ? (fallback || 0) : val;
    if (!val && val !== 0) return fallback || 0;
    var clean = String(val).replace(/[^0-9.-]/g, '');
    var n = parseFloat(clean);
    return isNaN(n) ? (fallback || 0) : n;
  }

  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var name = sheet.getName().trim();

    // Skip internal metadata and non-session tabs (Users, Bills, Invoices, Notifications, Challan)
    var lowerName = name.toLowerCase();
    if (lowerName === 'users' || lowerName === 'bills' || lowerName === 'invoices' || lowerName === 'notifications' || lowerName === 'challan' || lowerName === 'challans') continue;

    // If targetMonth is provided and this is a month tab for a different month, skip
    var isMonthPattern = /^[0-9]{4}-[0-9]{1,2}$/.test(name);
    if (targetMonth && isMonthPattern && name !== targetMonth) continue;

    var values = sheet.getDataRange().getValues();
    if (!values || values.length <= 1) continue;

    // Detect column indexes dynamically from the header row
    var headers = values[0].map(function(h) {
      return String(h || '').trim().toLowerCase();
    });

    function findCol(keywords, fallback) {
      for (var i = 0; i < headers.length; i++) {
        for (var k = 0; k < keywords.length; k++) {
          if (headers[i].indexOf(keywords[k]) !== -1) return i;
        }
      }
      return fallback;
    }

    // Determine column indices
    var dateCol = findCol(['date'], -1);
    var idCol = findCol(['session id', 'entry id'], -1);
    if (idCol === -1 && headers[0] === 'id') idCol = 0;

    // If no date header, deduce from position
    if (dateCol === -1) {
      dateCol = (idCol === 0) ? 1 : 0;
    }

    var startCol = findCol(['start time', 'start'], 2);
    var endCol = findCol(['end time', 'end'], 3);
    var totalMinCol = findCol(['total min', 'total minutes'], 5);
    var discMinCol = findCol(['discount in time', 'discount (min', 'discount min', 'discount'], 6);
    var effMinCol = findCol(['effective min', 'effective minutes'], 8);
    var rateCol = findCol(['rate'], 9);
    var clientCol = findCol(['client'], 10);
    var projCol = findCol(['project'], 11);
    var descCol = findCol(['description', 'desc', 'work'], 12);
    var grossCol = findCol(['gross money', 'gross'], 13);
    var discMoneyCol = findCol(['discount money', 'discount in money'], 14);
    var netCol = findCol(['net final money', 'net money', 'final money', 'net'], 15);
    var createdCol = findCol(['created at', 'created'], 16);

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var rawDate = row[dateCol];
      if (rawDate === undefined || rawDate === null || rawDate === '') continue; // Skip empty row

      var dateStr = parseDateValue(rawDate);
      if (!dateStr || dateStr.length < 8) continue;
      if (targetMonth && dateStr.indexOf(targetMonth) !== 0) continue;

      var sTime = parseTimeValue(startCol >= 0 ? row[startCol] : '');
      var eTime = parseTimeValue(endCol >= 0 ? row[endCol] : '');

      var totalMin = parseNumValue(totalMinCol >= 0 ? row[totalMinCol] : 0, 0);
      // Auto-compute total minutes from start and end time if missing
      if (totalMin <= 0 && sTime && eTime) {
        var sP = sTime.split(':');
        var eP = eTime.split(':');
        if (sP.length >= 2 && eP.length >= 2) {
          var sMins = parseInt(sP[0], 10) * 60 + parseInt(sP[1], 10);
          var eMins = parseInt(eP[0], 10) * 60 + parseInt(eP[1], 10);
          if (eMins >= sMins) totalMin = eMins - sMins;
        }
      }

      var discMin = parseNumValue(discMinCol >= 0 ? row[discMinCol] : 0, 0);
      var effMin = (effMinCol >= 0 && row[effMinCol] !== '' && row[effMinCol] !== null) ? parseNumValue(row[effMinCol], 0) : Math.max(0, totalMin - discMin);
      var rateVal = parseNumValue(rateCol >= 0 ? row[rateCol] : 0, 0);

      var gross = (grossCol >= 0 && row[grossCol] !== '' && row[grossCol] !== null) ? parseNumValue(row[grossCol], 0) : (totalMin / 60) * rateVal;
      var net = (netCol >= 0 && row[netCol] !== '' && row[netCol] !== null) ? parseNumValue(row[netCol], 0) : (effMin / 60) * rateVal;
      var discM = (discMoneyCol >= 0 && row[discMoneyCol] !== '' && row[discMoneyCol] !== null) ? parseNumValue(row[discMoneyCol], 0) : Math.max(0, gross - net);

      var entryId = (idCol >= 0 && row[idCol]) ? String(row[idCol]) : (name + '-' + r);
      var idUpper = entryId.toUpperCase();
      if (idUpper.indexOf('BILL-') === 0 || idUpper.indexOf('INV-') === 0) continue;

      entries.push({
        id: entryId,
        date: dateStr,
        startTime: sTime,
        endTime: eTime,
        totalMinutes: totalMin,
        discountMinutes: discMin,
        effectiveMinutes: effMin,
        rate: rateVal,
        client: String((clientCol >= 0 && row[clientCol]) || ''),
        project: String((projCol >= 0 && row[projCol]) || ''),
        description: String((descCol >= 0 && row[descCol]) || ''),
        moneyWithoutDiscount: Math.round(gross),
        discountMoney: Math.round(discM),
        moneyWithDiscount: Math.round(net),
        createdAt: String((createdCol >= 0 && row[createdCol]) || '')
      });
    }
  }

  // Optional date range filtering (used by Analytics timeframe queries)
  if (startDate || endDate) {
    entries = entries.filter(function(e) {
      if (startDate && e.date < startDate) return false;
      if (endDate && e.date > endDate) return false;
      return true;
    });
  }

  // Sort newest date first
  entries.sort(function(a, b) {
    if (b.date === a.date) {
      return (b.startTime || '').localeCompare(a.startTime || '');
    }
    return b.date.localeCompare(a.date);
  });

  var totalCount = entries.length;
  var slicedEntries = (limit > 0) ? entries.slice(offset, offset + limit) : entries;
  var hasMore = (limit > 0) ? (offset + slicedEntries.length < totalCount) : false;

  return {
    success: true,
    sheetName: ss.getName(),
    sheets: sheets.map(function(s) { return s.getName(); }),
    entries: slicedEntries,
    count: slicedEntries.length,
    totalCount: totalCount,
    offset: offset,
    limit: limit,
    hasMore: hasMore
  };
}

/**
 * =========================================================================
 * BILLS & INVOICE MANAGEMENT IN 'Bills' TAB
 * =========================================================================
 */

function getOrCreateBillsSheet(ss) {
  var sheet = ss.getSheetByName('Bills');
  if (!sheet) {
    sheet = ss.insertSheet('Bills');
    var headers = [
      'Bill ID',
      'Created On',
      'Selected Period',
      'Client',
      'Project',
      'Total Sessions',
      'Total Minutes',
      'Discount Minutes',
      'Effective Minutes',
      'Gross Amount (₹)',
      'Discount Money (₹)',
      'Net Amount (₹)',
      'Status',
      'Paid Amount (₹)',
      'Paid On',
      'Notes',
      'Assigned To',
      'Payment Request'
    ];
    sheet.appendRow(headers);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#0f6b61');
    headerRange.setFontColor('#ffffff');
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
    
    // Format numeric columns
    sheet.getRange('J:L').setNumberFormat('₹#,##0.00');
    sheet.getRange('N:N').setNumberFormat('₹#,##0.00');
  } else {
    // Migration: ensure columns 17 & 18 exist in pre-existing Bills sheet
    if (sheet.getLastColumn() < 17) {
      sheet.getRange(1, 17).setValue('Assigned To');
      sheet.getRange(1, 17).setBackground('#0f6b61');
      sheet.getRange(1, 17).setFontColor('#ffffff');
      sheet.getRange(1, 17).setFontWeight('bold');
    }
    if (sheet.getLastColumn() < 18) {
      sheet.getRange(1, 18).setValue('Payment Request');
      sheet.getRange(1, 18).setBackground('#0f6b61');
      sheet.getRange(1, 18).setFontColor('#ffffff');
      sheet.getRange(1, 18).setFontWeight('bold');
    }
  }
  return sheet;
}

function formatPeriodDisplayValue(val) {
  if (!val) return '';
  if (val instanceof Date) {
    var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return months[val.getMonth()] + ' ' + val.getFullYear();
  }
  var str = String(val).trim();
  if (!str) return '';
  if (str.toLowerCase() === 'all months' || str.toLowerCase() === 'all time') return 'All Months';

  var monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  var monthWordMatch = str.match(/^([a-zA-Z]+)[\s,]+([0-9]{4})$/);
  if (monthWordMatch) {
    var mWord = monthWordMatch[1].toLowerCase();
    var yrWord = parseInt(monthWordMatch[2], 10);
    for (var mi = 0; mi < monthNames.length; mi++) {
      if (monthNames[mi] === mWord || mWord.indexOf(monthNames[mi].slice(0, 3)) === 0) {
        return monthNames[mi].charAt(0).toUpperCase() + monthNames[mi].slice(1) + ' ' + yrWord;
      }
    }
  }

  var mIso = str.match(/^([0-9]{4})-([0-9]{1,2})(?:-[0-9]{1,2})?/);
  if (mIso) {
    var yr = parseInt(mIso[1], 10);
    var mo = parseInt(mIso[2], 10);
    var monthsList = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    if (mo >= 1 && mo <= 12) {
      return monthsList[mo - 1] + ' ' + yr;
    }
  }

  var dmyMatch = str.match(/^[0-9]{1,2}[/-]([0-9]{1,2})[/-]([0-9]{4})/);
  if (dmyMatch) {
    var mo2 = parseInt(dmyMatch[1], 10);
    var yr2 = parseInt(dmyMatch[2], 10);
    var months2 = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    if (mo2 >= 1 && mo2 <= 12) {
      return months2[mo2 - 1] + ' ' + yr2;
    }
  }

  var parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && (str.indexOf('GMT') !== -1 || str.indexOf('T') !== -1 || str.length > 10)) {
    var months3 = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return months3[parsed.getMonth()] + ' ' + parsed.getFullYear();
  }

  return str;
}

function handleGetBills(ss, params) {
  params = params || {};
  var limit = params.limit !== undefined && params.limit !== '' ? Number(params.limit) : 0;
  var offset = params.offset !== undefined && params.offset !== '' ? Math.max(0, Number(params.offset)) : 0;

  var sheet = getOrCreateBillsSheet(ss);
  var data = sheet.getDataRange().getValues();
  var bills = [];

  if (data.length <= 1) {
    return { success: true, bills: [], count: 0, totalCount: 0, offset: offset, limit: limit, hasMore: false };
  }

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;

    var reqData = null;
    if (row[17]) {
      try {
        reqData = typeof row[17] === 'string' ? JSON.parse(row[17]) : row[17];
      } catch (e) {}
    }

    bills.push({
      billId: String(row[0] || ''),
      createdOn: String(row[1] || ''),
      selectedPeriod: formatPeriodDisplayValue(row[2]),
      client: String(row[3] || ''),
      project: String(row[4] || ''),
      totalSessions: Number(row[5] || 0),
      totalMinutes: Number(row[6] || 0),
      discountMinutes: Number(row[7] || 0),
      effectiveMinutes: Number(row[8] || 0),
      grossAmount: Number(row[9] || 0),
      discountMoney: Number(row[10] || 0),
      netAmount: Number(row[11] || 0),
      status: String(row[12] || 'Unpaid'),
      paidAmount: row[13] !== '' && row[13] !== null ? Number(row[13]) : 0,
      paidOn: String(row[14] || ''),
      notes: String(row[15] || ''),
      assignedTo: String(row[16] || ''),
      paymentRequest: reqData
    });
  }

  // Recent first (sheet appends newest rows at bottom)
  bills.reverse();

  var totalCount = bills.length;
  var slicedBills = (limit > 0) ? bills.slice(offset, offset + limit) : bills;
  var hasMore = (limit > 0) ? (offset + slicedBills.length < totalCount) : false;

  return {
    success: true,
    bills: slicedBills,
    count: slicedBills.length,
    totalCount: totalCount,
    offset: offset,
    limit: limit,
    hasMore: hasMore
  };
}

function handleAddBill(ss, data) {
  var sheet = getOrCreateBillsSheet(ss);
  var billId = String(data.billId || ('BILL-' + new Date().getTime()));

  // Check if billId already exists
  var existing = sheet.getDataRange().getValues();
  for (var i = 1; i < existing.length; i++) {
    if (String(existing[i][0]).trim() === billId.trim()) {
      return { success: true, message: 'Bill already registered', billId: billId };
    }
  }

  var formattedPeriod = formatPeriodDisplayValue(data.selectedPeriod || '');

  var row = [
    billId,
    data.createdOn || new Date().toISOString(),
    formattedPeriod,
    data.client || '',
    data.project || '',
    Number(data.totalSessions || 0),
    Number(data.totalMinutes || 0),
    Number(data.discountMinutes || 0),
    Number(data.effectiveMinutes || 0),
    Math.round(Number(data.grossAmount || 0)),
    Math.round(Number(data.discountMoney || 0)),
    Math.round(Number(data.netAmount || 0)),
    data.status || 'Unpaid',
    data.paidAmount !== undefined && data.paidAmount !== '' ? Number(data.paidAmount) : '',
    data.paidOn || '',
    data.notes || '',
    data.assignedTo || '',
    data.paymentRequest ? (typeof data.paymentRequest === 'object' ? JSON.stringify(data.paymentRequest) : String(data.paymentRequest)) : ''
  ];

  sheet.appendRow(row);

  return {
    success: true,
    message: 'Bill successfully recorded in Bills tab',
    billId: billId
  };
}

function handleUpdateBill(ss, data) {
  var sheet = getOrCreateBillsSheet(ss);
  var targetId = String(data.billId || '').trim();
  if (!targetId) {
    return { success: false, message: 'Missing billId parameter' };
  }

  var values = sheet.getDataRange().getValues();
  var foundRow = -1;

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === targetId) {
      foundRow = i + 1; // 1-indexed sheet row
      break;
    }
  }

  if (foundRow === -1) {
    return { success: false, message: 'Bill with ID ' + targetId + ' not found in sheet' };
  }

  // Update Status (col 13 / M)
  if (data.status) {
    sheet.getRange(foundRow, 13).setValue(data.status);
  }

  // Update Paid Amount (col 14 / N)
  if (data.paidAmount !== undefined) {
    sheet.getRange(foundRow, 14).setValue(data.paidAmount === '' ? '' : Number(data.paidAmount));
  }

  // Update Paid On (col 15 / O)
  if (data.paidOn !== undefined) {
    sheet.getRange(foundRow, 15).setValue(data.paidOn);
  }

  // Update Notes (col 16 / P)
  if (data.notes !== undefined) {
    sheet.getRange(foundRow, 16).setValue(data.notes);
  }

  // Update Assigned To (col 17 / Q)
  if (data.assignedTo !== undefined) {
    sheet.getRange(foundRow, 17).setValue(data.assignedTo);
  }

  // Update Payment Request (col 18 / R)
  if (data.paymentRequest !== undefined) {
    var prVal = '';
    if (data.paymentRequest) {
      prVal = typeof data.paymentRequest === 'object' ? JSON.stringify(data.paymentRequest) : String(data.paymentRequest);
    }
    sheet.getRange(foundRow, 18).setValue(prVal);
  }

  return {
    success: true,
    message: 'Bill ' + targetId + ' updated successfully in Bills tab'
  };
}

function getOrCreateNotificationsSheet(ss) {
  var sheet = ss.getSheetByName('Notifications');
  if (!sheet) {
    sheet = ss.insertSheet('Notifications');
    var headers = [
      'Notification ID',
      'Type',
      'Recipient',
      'Bill ID',
      'Title',
      'Message',
      'Created At',
      'Status',
      'Payment Request Data',
      'State'
    ];
    sheet.appendRow(headers);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#0f6b61');
    headerRange.setFontColor('#ffffff');
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < 10) {
    sheet.getRange(1, 10).setValue('State');
    sheet.getRange(1, 10).setBackground('#0f6b61');
    sheet.getRange(1, 10).setFontColor('#ffffff');
    sheet.getRange(1, 10).setFontWeight('bold');
  }
  return sheet;
}

function handleGetNotifications(ss, paramsOrUsername) {
  var params = (paramsOrUsername && typeof paramsOrUsername === 'object') ? paramsOrUsername : { username: paramsOrUsername };
  var username = params.username || '';
  var startDate = params.startDate ? String(params.startDate).trim() : '';
  var endDate = params.endDate ? String(params.endDate).trim() : '';
  var limit = params.limit !== undefined && params.limit !== '' ? Number(params.limit) : 10;
  var offset = params.offset !== undefined && params.offset !== '' ? Math.max(0, Number(params.offset)) : 0;

  var sheet = getOrCreateNotificationsSheet(ss);
  var data = sheet.getDataRange().getValues();
  var notifs = [];
  if (data.length <= 1) {
    return { success: true, notifications: [], totalCount: 0, hasMore: false };
  }
  var u = String(username || '').trim().toLowerCase();
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;
    var recipient = String(row[2] || '').trim().toLowerCase();
    if (u && recipient && recipient !== u && recipient !== '*' && recipient !== 'all') {
      if (!(u === 'admin' && recipient === 'admin')) {
        continue;
      }
    }

    var rawCreated = row[6];
    var createdStr = '';
    var createdDay = '';
    if (rawCreated instanceof Date) {
      createdStr = rawCreated.toISOString();
      createdDay = Utilities.formatDate(rawCreated, ss.getSpreadsheetTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd');
    } else {
      createdStr = String(rawCreated || '');
      if (createdStr) {
        var parsedD = new Date(createdStr);
        if (!isNaN(parsedD.getTime())) {
          createdDay = Utilities.formatDate(parsedD, ss.getSpreadsheetTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd');
        } else {
          createdDay = createdStr.slice(0, 10);
        }
      }
    }

    if (startDate && createdDay && createdDay < startDate) continue;
    if (endDate && createdDay && createdDay > endDate) continue;

    var reqData = null;
    if (row[8]) {
      try {
        reqData = typeof row[8] === 'string' ? JSON.parse(row[8]) : row[8];
      } catch (e) {}
    }
    notifs.push({
      id: String(row[0] || ''),
      type: String(row[1] || 'bill_pending'),
      recipientUsername: String(row[2] || ''),
      billId: String(row[3] || ''),
      title: String(row[4] || ''),
      message: String(row[5] || ''),
      createdAt: createdStr,
      status: String(row[7] || 'active'),
      paymentRequest: reqData,
      state: String(row[9] || 'new').trim().toLowerCase() === 'viewed' ? 'viewed' : 'new'
    });
  }
  notifs.sort(function(a, b) {
    var tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    var tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return (isNaN(tB) ? 0 : tB) - (isNaN(tA) ? 0 : tA);
  });
  var totalCount = notifs.length;
  var sliced = (limit > 0) ? notifs.slice(offset, offset + limit) : notifs;
  var hasMore = (limit > 0) ? (offset + sliced.length < totalCount) : false;
  return { success: true, notifications: sliced, totalCount: totalCount, offset: offset, limit: limit, hasMore: hasMore };
}

function handleAddNotification(ss, data) {
  var sheet = getOrCreateNotificationsSheet(ss);

  // Enforce 500-row rolling limit in 'Notifications' tab: delete oldest row(s) first
  var MAX_NOTIF_ROWS = 500;
  var removedIds = [];
  while (sheet.getLastRow() >= MAX_NOTIF_ROWS && sheet.getLastRow() > 1) {
    var values = sheet.getDataRange().getValues();
    if (values.length <= 1) break;
    var oldestIdx = 2; // 1-indexed sheet row
    var oldestTime = null;
    for (var i = 1; i < values.length; i++) {
      var rawC = values[i][6];
      var t = rawC instanceof Date ? rawC.getTime() : new Date(String(rawC || '')).getTime();
      if (isNaN(t)) t = 0;
      if (oldestTime === null || t < oldestTime) {
        oldestTime = t;
        oldestIdx = i + 1;
      }
    }
    var remId = values[oldestIdx - 1][0] ? String(values[oldestIdx - 1][0]) : '';
    if (remId) removedIds.push(remId);
    sheet.deleteRow(oldestIdx);
  }

  var notifId = String(data.id || ('NOTIF-' + new Date().getTime()));
  var row = [
    notifId,
    data.type || 'bill_pending',
    data.recipientUsername || 'admin',
    data.billId || '',
    data.title || '',
    data.message || '',
    data.createdAt || new Date().toISOString(),
    data.status || 'active',
    data.paymentRequest ? (typeof data.paymentRequest === 'object' ? JSON.stringify(data.paymentRequest) : String(data.paymentRequest)) : '',
    data.state || 'new'
  ];
  sheet.appendRow(row);
  return { success: true, id: notifId, removedIds: removedIds };
}

function handleUpdateNotification(ss, data) {
  var sheet = getOrCreateNotificationsSheet(ss);
  var notifId = String(data.id || '').trim();
  if (!notifId) return { success: false, message: 'Missing notification id' };
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === notifId) {
      if (data.status) sheet.getRange(i + 1, 8).setValue(data.status);
      if (data.message) sheet.getRange(i + 1, 6).setValue(data.message);
      if (data.state) sheet.getRange(i + 1, 10).setValue(data.state);
      return { success: true };
    }
  }
  return { success: false, message: 'Notification not found' };
}

function handleMarkNotificationsViewed(ss, ids) {
  var sheet = getOrCreateNotificationsSheet(ss);
  if (!ids || !ids.length) return { success: true, updated: 0 };
  var idSet = {};
  for (var k = 0; k < ids.length; k++) {
    idSet[String(ids[k]).trim()] = true;
  }
  var values = sheet.getDataRange().getValues();
  var updatedCount = 0;
  for (var i = 1; i < values.length; i++) {
    var rowId = String(values[i][0] || '').trim();
    if (rowId && idSet[rowId]) {
      sheet.getRange(i + 1, 10).setValue('viewed');
      updatedCount++;
    }
  }
  return { success: true, updated: updatedCount };
}

function handleDeleteNotification(ss, notifId) {
  var sheet = getOrCreateNotificationsSheet(ss);
  var targetId = String(notifId || '').trim();
  if (!targetId) return { success: false, message: 'Missing notification id' };
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === targetId) {
      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  return { success: true, message: 'Notification already removed' };
}
`

