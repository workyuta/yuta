/**
 * LINE Official Account Manager - User Read Status Tool
 * Google Apps Script Backend
 *
 * このスクリプトはLINE公式アカウントマネージャーから抽出した
 * ユーザーデータを受け取り、スプレッドシートに保存します。
 */

// 設定
const CONFIG = {
  // スプレッドシートID（デプロイ後に設定）
  SPREADSHEET_ID: '',
  // シート名
  SHEET_NAME: 'ユーザーデータ',
  // ヘッダー行
  HEADERS: ['名前', '既読ステータス', '取得日時', 'タグ', 'ユーザーID']
};

/**
 * スプレッドシートを初期化（ヘッダー行を追加）
 */
function initializeSheet() {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  }

  // ヘッダーを設定
  const headerRange = sheet.getRange(1, 1, 1, CONFIG.HEADERS.length);
  headerRange.setValues([CONFIG.HEADERS]);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#4285f4');
  headerRange.setFontColor('#ffffff');

  // 列幅を自動調整
  for (let i = 1; i <= CONFIG.HEADERS.length; i++) {
    sheet.autoResizeColumn(i);
  }

  Logger.log('シートを初期化しました: ' + CONFIG.SHEET_NAME);
  return sheet;
}

/**
 * スプレッドシートを取得
 */
function getSpreadsheet() {
  if (CONFIG.SPREADSHEET_ID) {
    return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * シートを取得（存在しない場合は作成）
 */
function getOrCreateSheet() {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);

  if (!sheet) {
    sheet = initializeSheet();
  }

  return sheet;
}

/**
 * POSTリクエストを処理
 * @param {Object} e - リクエストオブジェクト
 * @returns {TextOutput} JSON形式のレスポンス
 */
function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const result = processUserData(data);

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    Logger.log('Error in doPost: ' + error.message);
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        error: error.message
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * GETリクエストを処理（ヘルスチェック用）
 * @param {Object} e - リクエストオブジェクト
 * @returns {TextOutput} JSON形式のレスポンス
 */
function doGet(e) {
  const action = e.parameter.action;

  if (action === 'status') {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: true,
        message: 'LINE User Read Status Tool is running',
        timestamp: new Date().toISOString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'clear') {
    const result = clearSheet();
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'stats') {
    const result = getStats();
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  }

  return ContentService
    .createTextOutput(JSON.stringify({
      success: true,
      message: 'Available actions: status, clear, stats'
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * ユーザーデータを処理してスプレッドシートに書き込み
 * @param {Object} data - ユーザーデータ
 * @returns {Object} 処理結果
 */
function processUserData(data) {
  const sheet = getOrCreateSheet();
  const users = data.users || [];
  const batchId = data.batchId || 'unknown';
  const timestamp = data.timestamp || new Date().toISOString();

  if (users.length === 0) {
    return {
      success: true,
      message: 'No users to process',
      batchId: batchId,
      processed: 0
    };
  }

  // 既存のユーザーIDを取得（重複チェック用）
  const existingIds = getExistingUserIds(sheet);

  // 新規ユーザーのみをフィルタリング
  const newUsers = users.filter(user => !existingIds.has(user.userId || user.name));

  if (newUsers.length === 0) {
    return {
      success: true,
      message: 'All users already exist',
      batchId: batchId,
      processed: 0,
      duplicates: users.length
    };
  }

  // データを整形
  const rows = newUsers.map(user => [
    user.name || '',
    user.readStatus || '不明',
    timestamp,
    Array.isArray(user.tags) ? user.tags.join(', ') : (user.tags || ''),
    user.userId || ''
  ]);

  // 最終行の次に追加
  const lastRow = sheet.getLastRow();
  const startRow = lastRow + 1;

  // バッチで書き込み（パフォーマンス最適化）
  sheet.getRange(startRow, 1, rows.length, CONFIG.HEADERS.length).setValues(rows);

  Logger.log(`Batch ${batchId}: ${newUsers.length} users added, ${users.length - newUsers.length} duplicates skipped`);

  return {
    success: true,
    batchId: batchId,
    processed: newUsers.length,
    duplicates: users.length - newUsers.length,
    totalRows: lastRow + newUsers.length
  };
}

/**
 * 既存のユーザーIDセットを取得
 * @param {Sheet} sheet - シートオブジェクト
 * @returns {Set} ユーザーIDのセット
 */
function getExistingUserIds(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return new Set();
  }

  // ユーザーID列（E列）を取得
  const userIdColumn = 5;
  const nameColumn = 1;

  const userIds = sheet.getRange(2, userIdColumn, lastRow - 1, 1).getValues();
  const names = sheet.getRange(2, nameColumn, lastRow - 1, 1).getValues();

  const idSet = new Set();

  for (let i = 0; i < userIds.length; i++) {
    const userId = userIds[i][0];
    const name = names[i][0];

    if (userId) {
      idSet.add(userId);
    }
    if (name) {
      idSet.add(name);
    }
  }

  return idSet;
}

/**
 * シートをクリア（ヘッダーは残す）
 * @returns {Object} 処理結果
 */
function clearSheet() {
  try {
    const sheet = getOrCreateSheet();
    const lastRow = sheet.getLastRow();

    if (lastRow > 1) {
      sheet.deleteRows(2, lastRow - 1);
    }

    return {
      success: true,
      message: 'Sheet cleared successfully',
      deletedRows: lastRow - 1
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * 統計情報を取得
 * @returns {Object} 統計情報
 */
function getStats() {
  try {
    const sheet = getOrCreateSheet();
    const lastRow = sheet.getLastRow();
    const totalUsers = lastRow > 1 ? lastRow - 1 : 0;

    let readCount = 0;
    let unreadCount = 0;

    if (totalUsers > 0) {
      const statusColumn = sheet.getRange(2, 2, totalUsers, 1).getValues();

      statusColumn.forEach(row => {
        const status = row[0];
        if (status === '既読') {
          readCount++;
        } else if (status === '未読') {
          unreadCount++;
        }
      });
    }

    return {
      success: true,
      stats: {
        totalUsers: totalUsers,
        readCount: readCount,
        unreadCount: unreadCount,
        unknownCount: totalUsers - readCount - unreadCount,
        readRate: totalUsers > 0 ? ((readCount / totalUsers) * 100).toFixed(2) + '%' : '0%'
      }
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * テスト用関数
 */
function testPost() {
  const testData = {
    postData: {
      contents: JSON.stringify({
        users: [
          { name: 'テストユーザー1', readStatus: '既読', tags: ['タグA', 'タグB'], userId: 'test001' },
          { name: 'テストユーザー2', readStatus: '未読', tags: ['タグC'], userId: 'test002' }
        ],
        batchId: 'test-batch-001',
        timestamp: new Date().toISOString()
      })
    }
  };

  const result = doPost(testData);
  Logger.log(result.getContent());
}
