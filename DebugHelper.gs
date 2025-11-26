/**
 * デバッグ用ヘルパー関数
 */

/**
 * 設定とメール検索をテスト
 */
function debugConfiguration() {
  Logger.log('=== 設定確認 ===');
  Logger.log('スプレッドシートID: ' + CONFIG.SPREADSHEET_ID);
  Logger.log('シート名: ' + CONFIG.SHEET_NAME);
  Logger.log('楽天検索クエリ: ' + CONFIG.SEARCH_QUERIES.RAKUTEN);
  Logger.log('ヤフー検索クエリ: ' + CONFIG.SEARCH_QUERIES.YAHOO);

  Logger.log('\n=== メール検索テスト ===');

  // 楽天のメールを検索
  Logger.log('楽天市場のメールを検索中...');
  const rakutenThreads = GmailApp.search(CONFIG.SEARCH_QUERIES.RAKUTEN);
  Logger.log('楽天メール件数: ' + rakutenThreads.length + '件');

  if (rakutenThreads.length > 0) {
    const firstMessage = rakutenThreads[0].getMessages()[0];
    Logger.log('最初のメール件名: ' + firstMessage.getSubject());
    Logger.log('最初のメール日付: ' + firstMessage.getDate());
  }

  // ヤフーのメールを検索
  Logger.log('\nヤフーショッピングのメールを検索中...');
  const yahooThreads = GmailApp.search(CONFIG.SEARCH_QUERIES.YAHOO);
  Logger.log('ヤフーメール件数: ' + yahooThreads.length + '件');

  if (yahooThreads.length > 0) {
    const firstMessage = yahooThreads[0].getMessages()[0];
    Logger.log('最初のメール件名: ' + firstMessage.getSubject());
    Logger.log('最初のメール日付: ' + firstMessage.getDate());
  }

  // スプレッドシートの接続確認
  Logger.log('\n=== スプレッドシート接続確認 ===');
  try {
    const spreadsheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    Logger.log('スプレッドシート名: ' + spreadsheet.getName());
    Logger.log('接続成功！');
  } catch (error) {
    Logger.log('エラー: スプレッドシートに接続できません');
    Logger.log('エラー詳細: ' + error.toString());
  }
}

/**
 * 1件のメールを詳しく解析してテスト
 */
function debugSingleEmail() {
  Logger.log('=== 1件のメール解析テスト ===');

  // 楽天のメールを1件取得
  const rakutenThreads = GmailApp.search(CONFIG.SEARCH_QUERIES.RAKUTEN, 0, 1);

  if (rakutenThreads.length === 0) {
    Logger.log('楽天のメールが見つかりません');
    Logger.log('検索クエリ: ' + CONFIG.SEARCH_QUERIES.RAKUTEN);
    return;
  }

  const message = rakutenThreads[0].getMessages()[0];
  Logger.log('件名: ' + message.getSubject());
  Logger.log('日付: ' + message.getDate());
  Logger.log('送信者: ' + message.getFrom());

  Logger.log('\n--- メール本文（最初の1000文字） ---');
  const body = message.getPlainBody();
  Logger.log(body.substring(0, 1000));

  Logger.log('\n--- 解析結果 ---');
  const orderData = parseRakutenEmail(message);

  if (orderData) {
    Logger.log('商品名: ' + orderData.productName);
    Logger.log('価格: ¥' + orderData.price);
    Logger.log('ポイント: ' + orderData.points + 'pt');
    Logger.log('注文番号: ' + orderData.orderNumber);
    Logger.log('実質価格: ¥' + (orderData.price - orderData.points));
  } else {
    Logger.log('メールの解析に失敗しました');
  }
}

/**
 * 処理済みラベルをチェック
 */
function checkProcessedLabels() {
  Logger.log('=== 処理済みラベルの確認 ===');

  const rakutenThreads = GmailApp.search(CONFIG.SEARCH_QUERIES.RAKUTEN, 0, 10);
  Logger.log('チェック対象: 楽天メール ' + rakutenThreads.length + '件');

  let processedCount = 0;
  let unprocessedCount = 0;

  rakutenThreads.forEach(thread => {
    const labels = thread.getLabels();
    const isProcessed = labels.some(label => label.getName() === CONFIG.PROCESSED_LABEL);

    if (isProcessed) {
      processedCount++;
      Logger.log('処理済み: ' + thread.getFirstMessageSubject());
    } else {
      unprocessedCount++;
      Logger.log('未処理: ' + thread.getFirstMessageSubject());
    }
  });

  Logger.log('\n処理済み: ' + processedCount + '件');
  Logger.log('未処理: ' + unprocessedCount + '件');
}

/**
 * 処理済みラベルを全て削除（再処理したい場合）
 */
function removeAllProcessedLabels() {
  const result = Browser.msgBox(
    '確認',
    '全ての「実質価格計算済み」ラベルを削除しますか？\\n削除すると、メールが再処理されます。',
    Browser.Buttons.YES_NO
  );

  if (result !== 'yes') {
    Logger.log('キャンセルされました');
    return;
  }

  Logger.log('処理済みラベルを削除中...');

  const label = GmailApp.getUserLabelByName(CONFIG.PROCESSED_LABEL);
  if (!label) {
    Logger.log('ラベルが見つかりません');
    return;
  }

  const threads = label.getThreads();
  Logger.log('対象スレッド数: ' + threads.length);

  threads.forEach(thread => {
    thread.removeLabel(label);
  });

  Logger.log('完了: ' + threads.length + '件のラベルを削除しました');
}

/**
 * 楽天・ヤフーのメールを幅広く検索
 */
function findShoppingEmails() {
  Logger.log('=== 購入メールの検索 ===\n');

  // 楽天関連のメールを検索（条件を緩く）
  Logger.log('--- 楽天関連のメール ---');
  const rakutenQueries = [
    'from:rakuten.co.jp 注文',
    'from:rakuten.co.jp ご注文',
    'from:rakuten.co.jp 購入',
    '楽天市場 注文',
    '楽天市場 ご注文'
  ];

  rakutenQueries.forEach(query => {
    const threads = GmailApp.search(query + ' after:2025/01/01', 0, 3);
    if (threads.length > 0) {
      Logger.log(`\n検索クエリ: ${query}`);
      Logger.log(`見つかったメール: ${threads.length}件`);
      threads.forEach((thread, index) => {
        const message = thread.getMessages()[0];
        Logger.log(`  ${index + 1}. 送信者: ${message.getFrom()}`);
        Logger.log(`     件名: ${message.getSubject()}`);
        Logger.log(`     日付: ${message.getDate()}`);
      });
    }
  });

  // ヤフー関連のメールを検索
  Logger.log('\n--- ヤフーショッピング関連のメール ---');
  const yahooQueries = [
    'from:yahoo.co.jp ショッピング',
    'from:yahoo.co.jp 注文',
    'from:yahoo.co.jp ご注文',
    'Yahoo ショッピング 注文',
    'PayPay 注文'
  ];

  yahooQueries.forEach(query => {
    const threads = GmailApp.search(query + ' after:2025/01/01', 0, 3);
    if (threads.length > 0) {
      Logger.log(`\n検索クエリ: ${query}`);
      Logger.log(`見つかったメール: ${threads.length}件`);
      threads.forEach((thread, index) => {
        const message = thread.getMessages()[0];
        Logger.log(`  ${index + 1}. 送信者: ${message.getFrom()}`);
        Logger.log(`     件名: ${message.getSubject()}`);
        Logger.log(`     日付: ${message.getDate()}`);
      });
    }
  });

  Logger.log('\n=== 検索完了 ===');
  Logger.log('上記の結果から、実際の送信者アドレスと件名を確認してください。');
}
