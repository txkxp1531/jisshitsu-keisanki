/**
 * スプレッドシート管理関数
 */

/**
 * シートを取得または作成
 */
function getOrCreateSheet(spreadsheet, sheetName) {
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    // シートが存在しない場合は新規作成
    sheet = spreadsheet.insertSheet(sheetName);

    // ヘッダー行を設定
    const headers = [
      '購入日時',
      'プラットフォーム',
      '商品名',
      '価格',
      '獲得ポイント',
      '利用ポイント',
      '実質価格',
      '注文番号'
    ];

    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);

    // ヘッダー行のスタイル設定
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#4285f4');
    headerRange.setFontColor('#ffffff');
    headerRange.setFontWeight('bold');
    headerRange.setHorizontalAlignment('center');

    // 列幅を自動調整
    sheet.autoResizeColumns(1, headers.length);

    // 固定行を設定
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * スプレッドシートにデータを書き込み
 */
function writeToSheet(sheet, data) {
  try {
    // 既に同じ注文番号が存在するかチェック
    if (data.orderNumber && isDuplicateOrder(sheet, data.orderNumber)) {
      Logger.log('既に登録済みの注文: ' + data.orderNumber);
      return;
    }

    // 新しい行を追加
    const lastRow = sheet.getLastRow();
    const newRow = lastRow + 1;

    // データを整形
    const rowData = [
      Utilities.formatDate(data.date, 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss'),
      data.platform,
      data.productName,
      data.price,
      data.points,
      data.pointsUsed || 0,
      data.effectivePrice,
      data.orderNumber
    ];

    // データを書き込み
    sheet.getRange(newRow, 1, 1, rowData.length).setValues([rowData]);

    // 数値列のフォーマット設定（価格、ポイント、実質価格）
    sheet.getRange(newRow, 4).setNumberFormat('#,##0');  // 価格
    sheet.getRange(newRow, 5).setNumberFormat('#,##0');  // 獲得ポイント
    sheet.getRange(newRow, 6).setNumberFormat('#,##0');  // 利用ポイント
    sheet.getRange(newRow, 7).setNumberFormat('#,##0');  // 実質価格

    // 実質価格のセルに背景色を設定（視認性向上）
    const effectivePriceCell = sheet.getRange(newRow, 7);
    effectivePriceCell.setBackground('#e8f5e9');  // 薄緑色

    Logger.log('スプレッドシートに書き込み完了: ' + data.productName);

  } catch (error) {
    Logger.log('スプレッドシート書き込みエラー: ' + error.toString());
    throw error;
  }
}

/**
 * 重複チェック（注文番号で判定）
 */
function isDuplicateOrder(sheet, orderNumber) {
  if (!orderNumber) {
    return false;
  }

  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return false;  // ヘッダーのみの場合
  }

  // 注文番号列（H列 = 8列目）のデータを取得
  const orderNumberColumn = sheet.getRange(2, 8, lastRow - 1, 1).getValues();

  // 既存の注文番号と照合
  for (let i = 0; i < orderNumberColumn.length; i++) {
    if (orderNumberColumn[i][0] === orderNumber) {
      return true;
    }
  }

  return false;
}

/**
 * 統計情報を取得
 */
function getStatistics(sheet) {
  const lastRow = sheet.getLastRow();

  if (lastRow <= 1) {
    return {
      totalOrders: 0,
      totalSpent: 0,
      totalPoints: 0,
      totalEffective: 0,
      averageDiscount: 0
    };
  }

  const dataRange = sheet.getRange(2, 4, lastRow - 1, 3);  // 価格、ポイント、実質価格
  const values = dataRange.getValues();

  let totalSpent = 0;
  let totalPoints = 0;
  let totalEffective = 0;

  values.forEach(row => {
    totalSpent += row[0] || 0;
    totalPoints += row[1] || 0;
    totalEffective += row[2] || 0;
  });

  const averageDiscount = totalSpent > 0 ? ((totalPoints / totalSpent) * 100).toFixed(2) : 0;

  return {
    totalOrders: lastRow - 1,
    totalSpent: totalSpent,
    totalPoints: totalPoints,
    totalEffective: totalEffective,
    averageDiscount: averageDiscount
  };
}

/**
 * 統計情報をログ出力
 */
function logStatistics() {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName(CONFIG.SHEET_NAME);

  if (!sheet) {
    Logger.log('シートが見つかりません');
    return;
  }

  const stats = getStatistics(sheet);

  Logger.log('=== 統計情報 ===');
  Logger.log('総注文数: ' + stats.totalOrders + '件');
  Logger.log('総支払額: ¥' + stats.totalSpent.toLocaleString());
  Logger.log('総獲得ポイント: ' + stats.totalPoints.toLocaleString() + 'pt');
  Logger.log('総実質価格: ¥' + stats.totalEffective.toLocaleString());
  Logger.log('平均還元率: ' + stats.averageDiscount + '%');
}
