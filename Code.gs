/**
 * メインスクリプト
 * 楽天市場・ヤフーショッピングの購入メールから実質価格を計算
 */

/**
 * メイン処理関数
 * この関数をトリガーで定期実行するか、手動実行してください
 */
function processShoppingEmails() {
  try {
    Logger.log('処理を開始します...');

    // スプレッドシートを取得
    const spreadsheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    const sheet = getOrCreateSheet(spreadsheet, CONFIG.SHEET_NAME);

    // 処理済みラベルを取得または作成
    const processedLabel = getOrCreateLabel(CONFIG.PROCESSED_LABEL);

    // 楽天市場のメールを処理
    Logger.log('楽天市場のメールを処理中...');
    const rakutenEmails = searchEmails(CONFIG.SEARCH_QUERIES.RAKUTEN, CONFIG.DAYS_TO_PROCESS);
    processEmails(rakutenEmails, 'rakuten', sheet, processedLabel);

    // ヤフーショッピングのメールを処理
    Logger.log('ヤフーショッピングのメールを処理中...');
    const yahooEmails = searchEmails(CONFIG.SEARCH_QUERIES.YAHOO, CONFIG.DAYS_TO_PROCESS);
    processEmails(yahooEmails, 'yahoo', sheet, processedLabel);

    Logger.log('処理が完了しました');

  } catch (error) {
    Logger.log('エラーが発生しました: ' + error.toString());
    throw error;
  }
}

/**
 * メール検索
 */
function searchEmails(query, daysToProcess) {
  const now = new Date();
  const pastDate = new Date(now.getTime() - (daysToProcess * 24 * 60 * 60 * 1000));
  const dateQuery = Utilities.formatDate(pastDate, 'Asia/Tokyo', 'yyyy/MM/dd');

  const fullQuery = `${query} after:${dateQuery}`;
  const threads = GmailApp.search(fullQuery);

  const emails = [];
  threads.forEach(thread => {
    const messages = thread.getMessages();
    messages.forEach(message => {
      emails.push(message);
    });
  });

  return emails;
}

/**
 * メール処理
 */
function processEmails(emails, platform, sheet, processedLabel) {
  emails.forEach(email => {
    try {
      // 既に処理済みかチェック
      const thread = email.getThread();
      const labels = thread.getLabels();
      const isProcessed = labels.some(label => label.getName() === CONFIG.PROCESSED_LABEL);

      if (isProcessed) {
        Logger.log('既に処理済み: ' + email.getSubject());
        return;
      }

      // メールからデータを抽出
      let orderData;
      if (platform === 'rakuten') {
        orderData = parseRakutenEmail(email);
      } else if (platform === 'yahoo') {
        orderData = parseYahooEmail(email);
      }

      if (orderData) {
        // 配列かどうかチェック（複数注文の場合）
        const orders = Array.isArray(orderData) ? orderData : [orderData];

        // 各注文を処理
        orders.forEach(order => {
          // 実質価格を計算
          const effectivePrice = calculateEffectivePrice(order);

          // スプレッドシートに書き込み
          writeToSheet(sheet, {
            date: email.getDate(),
            platform: platform === 'rakuten' ? '楽天市場' : 'ヤフーショッピング',
            ...order,
            effectivePrice: effectivePrice
          });

          Logger.log(`処理完了: ${order.productName} - 実質価格: ¥${effectivePrice}`);
        });

        // 処理済みラベルを付与
        thread.addLabel(processedLabel);
      }

    } catch (error) {
      Logger.log('メール処理エラー: ' + error.toString());
    }
  });
}

/**
 * 実質価格計算
 * 実質価格 = 支払額 + 利用ポイント - 獲得ポイント
 */
function calculateEffectivePrice(orderData) {
  const price = orderData.price || 0;           // 支払額（現金）
  const pointsEarned = orderData.points || 0;    // 獲得ポイント
  const pointsUsed = orderData.pointsUsed || 0;  // 利用ポイント

  return Math.max(0, price + pointsUsed - pointsEarned);
}

/**
 * ラベル取得または作成
 */
function getOrCreateLabel(labelName) {
  let label = GmailApp.getUserLabelByName(labelName);
  if (!label) {
    label = GmailApp.createLabel(labelName);
  }
  return label;
}

/**
 * テスト関数（手動実行用）
 */
function testScript() {
  Logger.log('=== テスト実行 ===');
  processShoppingEmails();
}
