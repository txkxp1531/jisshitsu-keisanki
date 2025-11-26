/**
 * メール解析関数
 * 楽天市場・ヤフーショッピングのメールから情報を抽出
 */

/**
 * 楽天市場のメールを解析
 */
function parseRakutenEmail(email) {
  // 完全なメール内容を取得（省略なし）
  let body = email.getPlainBody();
  const rawContent = email.getRawContent();

  // rawContentから完全なテキストを抽出
  if (rawContent) {
    // Content-Type: text/plain のセクションを探す
    const plainTextMatch = rawContent.match(/Content-Type: text\/plain[\s\S]*?\n\n([\s\S]*?)(?=\r?\n--)/);
    if (plainTextMatch && plainTextMatch[1]) {
      const extractedBody = plainTextMatch[1]
        .replace(/=\r?\n/g, '')  // quoted-printableの改行を削除
        .replace(/=([0-9A-F]{2})/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)));  // quoted-printableデコード

      // 抽出したbodyの方が長ければそちらを使用
      if (extractedBody.length > body.length) {
        body = extractedBody;
        Logger.log('rawContentから完全なテキストを抽出しました');
      }
    }
  }

  const subject = email.getSubject();

  try {
    // 注文番号で分割を試みる（形式: 123456-20251024-0123456789）
    const orderNumberPattern = /(\d{6}-\d{8}-\d{10})/g;
    const orderNumbers = body.match(orderNumberPattern) || [];

    Logger.log(`検出された注文番号: ${orderNumbers.length}個`);

    const orders = [];

    if (orderNumbers.length > 1) {
      // 複数の注文番号がある場合、各セクションに分割
      const sections = body.split(orderNumberPattern);

      for (let i = 1; i < sections.length; i += 2) {
        const orderNumber = sections[i];
        const content = sections[i + 1] || '';

        // このセクションの前の商品情報も含める
        const prevContent = i > 0 ? sections[i - 1] : '';
        const fullSection = prevContent.substring(Math.max(0, prevContent.lastIndexOf('[商品]'))) + orderNumber + content;

        const orderData = parseSingleRakutenOrder(fullSection);
        if (orderData && orderData.price > 0) {
          orderData.orderNumber = orderNumber;
          orders.push(orderData);
          Logger.log(`注文${orders.length}: ${orderData.productName} - ¥${orderData.price}`);
        }
      }
    }

    // 複数注文が見つかった場合は配列を返す
    if (orders.length > 1) {
      return orders;
    } else if (orders.length === 1) {
      return orders[0];
    }

    // 従来の方法で解析（フォールバック）
    return parseSingleRakutenOrder(body);

  } catch (error) {
    Logger.log('楽天メール解析エラー: ' + error.toString());
    return null;
  }
}

/**
 * 単一の楽天注文を解析
 */
function parseSingleRakutenOrder(body) {
  try {
    // 商品名を抽出
    let productName = '商品名不明';
    const productNameMatch = body.match(/\[商品\][\r\n]+(.+?)[\r\n]/);
    if (productNameMatch) {
      productName = productNameMatch[1].trim();
      // 長すぎる場合は最初の50文字まで
      if (productName.length > 50) {
        productName = productName.substring(0, 50) + '...';
      }
    }

    // 価格を抽出（複数のパターンに対応）
    let price = 0;
    const pricePatterns = [
      /支払い金額\s+([0-9,]+)\s*\(円\)/,
      /支払い金額\s+([0-9,]+)\s*円/,
      /合計金額[：:]\s*([0-9,]+)\s*円/,
      /商品合計[：:]\s*([0-9,]+)\s*円/,
      /お支払い金額[：:]\s*([0-9,]+)\s*円/,
      /ご請求金額[：:]\s*([0-9,]+)\s*円/
    ];

    for (const pattern of pricePatterns) {
      const match = body.match(pattern);
      if (match) {
        price = parseInt(match[1].replace(/,/g, ''));
        break;
      }
    }

    // 獲得ポイントを抽出
    let points = 0;
    const pointsPatterns = [
      /獲得予定ポイント[：:]\s*([0-9,]+)\s*ポイント/,
      /今回獲得ポイント[：:]\s*([0-9,]+)\s*ポイント/,
      /ポイント[：:]\s*([0-9,]+)\s*pt/,
      /([0-9,]+)\s*ポイント獲得/
    ];

    for (const pattern of pointsPatterns) {
      const match = body.match(pattern);
      if (match) {
        points = parseInt(match[1].replace(/,/g, ''));
        break;
      }
    }

    // 利用ポイントを抽出
    let pointsUsed = 0;
    const pointsUsedPatterns = [
      /ポイント利用\s+-?([0-9,]+)\s*[（(]円[）)]/,  // -4,980（円）形式
      /ポイント利用\s+-?([0-9,]+)\s*\(?(ポイント|pt)\)?/,
      /楽天ポイント利用\s+-?([0-9,]+)/,
      /利用ポイント[：:]\s*-?([0-9,]+)/,
      /ポイント\s+利用\s+-?([0-9,]+)/
    ];

    for (const pattern of pointsUsedPatterns) {
      const match = body.match(pattern);
      if (match) {
        pointsUsed = parseInt(match[1].replace(/,/g, ''));
        break;
      }
    }

    // 注文番号を抽出
    const orderNumberMatch = body.match(/注文番号[：:]\s*([0-9\-]+)/);
    const orderNumber = orderNumberMatch ? orderNumberMatch[1].trim() : '';

    return {
      productName: productName,
      price: price,
      points: points,
      pointsUsed: pointsUsed,
      orderNumber: orderNumber
    };

  } catch (error) {
    Logger.log('楽天メール解析エラー: ' + error.toString());
    return null;
  }
}

/**
 * ヤフーショッピングのメールを解析
 */
function parseYahooEmail(email) {
  const body = email.getPlainBody();
  const subject = email.getSubject();

  try {
    // 商品名を抽出
    const productNameMatch = body.match(/商品名[：:]\s*(.+?)[\r\n]/);
    const productName = productNameMatch ? productNameMatch[1].trim() : '商品名不明';

    // 価格を抽出
    let price = 0;
    const pricePatterns = [
      /合計金額[：:]\s*([0-9,]+)\s*円/,
      /商品代金合計[：:]\s*([0-9,]+)\s*円/,
      /お支払い金額[：:]\s*([0-9,]+)\s*円/,
      /ご請求金額[：:]\s*([0-9,]+)\s*円/
    ];

    for (const pattern of pricePatterns) {
      const match = body.match(pattern);
      if (match) {
        price = parseInt(match[1].replace(/,/g, ''));
        break;
      }
    }

    // 獲得ポイントを抽出
    let points = 0;
    const pointsPatterns = [
      /獲得予定ポイント[：:]\s*([0-9,]+)\s*ポイント/,
      /PayPayポイント[：:]\s*([0-9,]+)\s*ポイント相当/,
      /([0-9,]+)\s*ポイント獲得予定/,
      /ポイント[：:]\s*([0-9,]+)\s*pt/
    ];

    for (const pattern of pointsPatterns) {
      const match = body.match(pattern);
      if (match) {
        points = parseInt(match[1].replace(/,/g, ''));
        break;
      }
    }

    // 利用ポイントを抽出
    let pointsUsed = 0;
    const pointsUsedPatterns = [
      /ポイント利用\s+-?([0-9,]+)\s*[（(]円[）)]/,  // -4,980（円）形式
      /ポイント利用\s+-?([0-9,]+)\s*\(?(ポイント|pt)\)?/,
      /PayPayポイント利用\s+-?([0-9,]+)/,
      /利用ポイント[：:]\s*-?([0-9,]+)/,
      /ポイント\s+利用\s+-?([0-9,]+)/
    ];

    for (const pattern of pointsUsedPatterns) {
      const match = body.match(pattern);
      if (match) {
        pointsUsed = parseInt(match[1].replace(/,/g, ''));
        break;
      }
    }

    // 注文番号を抽出
    const orderNumberMatch = body.match(/注文番号[：:]\s*([a-zA-Z0-9\-]+)/);
    const orderNumber = orderNumberMatch ? orderNumberMatch[1].trim() : '';

    return {
      productName: productName,
      price: price,
      points: points,
      pointsUsed: pointsUsed,
      orderNumber: orderNumber
    };

  } catch (error) {
    Logger.log('ヤフーメール解析エラー: ' + error.toString());
    return null;
  }
}

/**
 * デバッグ用：メールの内容を確認
 */
function debugEmailContent() {
  // 楽天のメールを1件取得してログ出力
  const rakutenThreads = GmailApp.search(CONFIG.SEARCH_QUERIES.RAKUTEN, 0, 1);
  if (rakutenThreads.length > 0) {
    const message = rakutenThreads[0].getMessages()[0];
    Logger.log('=== 楽天メール内容 ===');
    Logger.log(message.getPlainBody());
  }

  // ヤフーのメールを1件取得してログ出力
  const yahooThreads = GmailApp.search(CONFIG.SEARCH_QUERIES.YAHOO, 0, 1);
  if (yahooThreads.length > 0) {
    const message = yahooThreads[0].getMessages()[0];
    Logger.log('=== ヤフーメール内容 ===');
    Logger.log(message.getPlainBody());
  }
}

/**
 * デバッグ用：特定日付のメール内容を表示
 */
function debugEmailByDate() {
  Logger.log('=== 10/24のメール検索 ===');

  // より広範囲に検索（楽天関連全般）
  const queries = [
    'from:rakuten.co.jp after:2025/10/23 before:2025/10/25',
    '楽天市場 注文 after:2025/10/23 before:2025/10/25'
  ];

  const allThreads = [];
  const seenIds = new Set();

  queries.forEach(query => {
    const threads = GmailApp.search(query);
    threads.forEach(thread => {
      const id = thread.getId();
      if (!seenIds.has(id)) {
        seenIds.add(id);
        allThreads.push(thread);
      }
    });
  });

  Logger.log(`見つかったメール: ${allThreads.length}通\n`);

  allThreads.forEach((thread, index) => {
    const message = thread.getMessages()[0];
    Logger.log(`\n${'='.repeat(80)}`);
    Logger.log(`メール ${index + 1}`);
    Logger.log(`${'='.repeat(80)}`);
    Logger.log(`件名: ${message.getSubject()}`);
    Logger.log(`送信者: ${message.getFrom()}`);
    Logger.log(`日付: ${message.getDate()}`);

    // 注文番号を探す
    const body = message.getPlainBody();
    const orderNumbers = body.match(/\d{6}-\d{8}-\d{10}/g);
    if (orderNumbers) {
      Logger.log(`注文番号: ${orderNumbers.join(', ')}`);
    }

    Logger.log(`\n--- メール本文（最初の2000文字） ---\n`);
    Logger.log(body.substring(0, 2000));
    Logger.log(`\n${'='.repeat(80)}\n`);
  });
}

/**
 * デバッグ用：10/24のメール詳細解析
 */
function debug1024Email() {
  Logger.log('=== 10/24のメール詳細解析 ===');

  const query = 'from:order@rakuten.co.jp after:2025/10/23 before:2025/10/25';
  const threads = GmailApp.search(query);

  if (threads.length === 0) {
    Logger.log('メールが見つかりません');
    return;
  }

  const message = threads[0].getMessages()[0];
  Logger.log('件名: ' + message.getSubject());
  Logger.log('日付: ' + message.getDate());

  // getPlainBody()の内容
  const plainBody = message.getPlainBody();
  Logger.log('\n--- getPlainBody()の長さ: ' + plainBody.length + '文字 ---');

  // getRawContent()の内容
  const rawContent = message.getRawContent();
  Logger.log('getRawContent()の長さ: ' + rawContent.length + '文字');

  // rawContentの構造を確認
  Logger.log('\n--- rawContentの構造確認 ---');
  const contentTypeMatch = rawContent.match(/Content-Type: text\/plain[^\n]*/);
  if (contentTypeMatch) {
    Logger.log('Content-Type行: ' + contentTypeMatch[0]);
  } else {
    Logger.log('Content-Type: text/plain が見つかりません');
  }

  // 様々な方法でテキストを抽出してみる
  Logger.log('\n--- 抽出テスト ---');

  // 方法1: 現在の方法
  const method1Match = rawContent.match(/Content-Type: text\/plain[\s\S]*?\n\n([\s\S]*?)(?=\r?\n--)/);
  Logger.log('方法1の結果: ' + (method1Match ? method1Match[1].length + '文字' : 'マッチなし'));

  // 方法2: より緩い条件
  const method2Match = rawContent.match(/Content-Type: text\/plain[\s\S]*?\n\n([\s\S]+)/);
  Logger.log('方法2の結果: ' + (method2Match ? method2Match[1].substring(0, 100) + '...' : 'マッチなし'));

  // 方法3: text/plainの後の最初の大きなブロック
  const parts = rawContent.split('Content-Type: text/plain');
  if (parts.length > 1) {
    const afterTextPlain = parts[1];
    const afterHeaders = afterTextPlain.split('\n\n')[1] || '';
    Logger.log('方法3の結果: ' + afterHeaders.length + '文字（最初の100文字: ' + afterHeaders.substring(0, 100) + '）');

    // この方法で抽出したテキストの注文番号を確認
    const orderNumbers = afterHeaders.match(/\d{6}-\d{8}-\d{10}/g) || [];
    Logger.log('方法3で見つかった注文番号: ' + orderNumbers.length + '個');
    if (orderNumbers.length > 0 && orderNumbers.length <= 10) {
      Logger.log('注文番号リスト:');
      orderNumbers.forEach((num, i) => {
        Logger.log(`  ${i+1}. ${num}`);
      });
    }
  }

  // 注文番号を検索
  const orderNumbersPlain = plainBody.match(/\d{6}-\d{8}-\d{10}/g) || [];
  Logger.log('\ngetPlainBody()で見つかった注文番号: ' + orderNumbersPlain.length + '個');

  // 実際に解析を実行
  Logger.log('\n--- parseRakutenEmailの結果 ---');
  const result = parseRakutenEmail(message);

  if (Array.isArray(result)) {
    Logger.log('検出された注文: ' + result.length + '件');
    result.forEach((order, i) => {
      Logger.log(`\n注文 ${i+1}:`);
      Logger.log(`  商品名: ${order.productName}`);
      Logger.log(`  価格: ¥${order.price}`);
      Logger.log(`  注文番号: ${order.orderNumber}`);
    });
  } else if (result) {
    Logger.log('検出された注文: 1件のみ');
    Logger.log(`  商品名: ${result.productName}`);
    Logger.log(`  価格: ¥${result.price}`);
    Logger.log(`  注文番号: ${result.orderNumber}`);
  } else {
    Logger.log('注文データなし');
  }
}

/**
 * デバッグ用：複数注文メールの解析テスト
 */
function debugMultipleOrders() {
  Logger.log('=== 複数注文メール解析テスト ===');

  const rakutenThreads = GmailApp.search(CONFIG.SEARCH_QUERIES.RAKUTEN, 0, 5);

  rakutenThreads.forEach((thread, index) => {
    const message = thread.getMessages()[0];
    const body = message.getPlainBody();

    Logger.log(`\n--- メール ${index + 1} ---`);
    Logger.log('件名: ' + message.getSubject());
    Logger.log('日付: ' + message.getDate());

    // [商品]が何個あるか数える
    const productCount = (body.match(/\[商品\]/g) || []).length;
    Logger.log('[商品]の出現回数: ' + productCount + '個');

    // 注文番号が何個あるか数える
    const orderNumberCount = (body.match(/注文番号/g) || []).length;
    Logger.log('注文番号の出現回数: ' + orderNumberCount + '個');

    // ***で分割してみる
    const sections = body.split(/\*{50,}/);
    Logger.log('***で分割したセクション数: ' + sections.length + '個');

    // 実際に解析
    const orderData = parseRakutenEmail(message);
    if (Array.isArray(orderData)) {
      Logger.log('解析結果: ' + orderData.length + '件の注文を検出');
      orderData.forEach((order, i) => {
        Logger.log(`  注文${i+1}: ${order.productName} - ¥${order.price}`);
      });
    } else if (orderData) {
      Logger.log('解析結果: 1件の注文を検出');
      Logger.log(`  ${orderData.productName} - ¥${orderData.price}`);
    } else {
      Logger.log('解析結果: データなし');
    }
  });
}

/**
 * デバッグ用：RawContentの構造を詳しく調べる
 */
function inspectRawContent() {
  Logger.log('=== RawContent構造の詳細調査 ===');

  const query = 'from:order@rakuten.co.jp after:2025/10/23 before:2025/10/25';
  const threads = GmailApp.search(query);

  if (threads.length === 0) {
    Logger.log('メールが見つかりません');
    return;
  }

  const message = threads[0].getMessages()[0];
  const rawContent = message.getRawContent();

  Logger.log('件名: ' + message.getSubject());
  Logger.log('rawContentの全体長: ' + rawContent.length + '文字\n');

  // 最初の2000文字を表示
  Logger.log('--- rawContentの最初の2000文字 ---');
  Logger.log(rawContent.substring(0, 2000));
  Logger.log('--- 2000文字ここまで ---\n');

  // Content-Type を全て探す
  const contentTypeMatches = rawContent.match(/Content-Type:[^\n]*/g);
  if (contentTypeMatches) {
    Logger.log('--- 見つかったContent-Type ---');
    contentTypeMatches.forEach((ct, i) => {
      Logger.log(`${i + 1}. ${ct}`);
    });
    Logger.log('');
  }

  // text/plainがどこにあるか探す
  const textPlainIndex = rawContent.indexOf('Content-Type: text/plain');
  if (textPlainIndex !== -1) {
    Logger.log('text/plainの位置: ' + textPlainIndex);
    Logger.log('--- text/plain周辺の500文字 ---');
    Logger.log(rawContent.substring(textPlainIndex, textPlainIndex + 500));
    Logger.log('');
  } else {
    Logger.log('text/plainが見つかりません\n');
  }

  // 境界文字列を探す
  const boundaryMatch = rawContent.match(/boundary="([^"]+)"/);
  if (boundaryMatch) {
    Logger.log('境界文字列: ' + boundaryMatch[1]);

    // 境界文字列で分割
    const boundary = '--' + boundaryMatch[1];
    const parts = rawContent.split(boundary);
    Logger.log('境界で分割したパート数: ' + parts.length + '\n');

    // 各パートの最初の200文字を表示
    parts.forEach((part, i) => {
      if (i > 0 && i <= 5) { // 最初の5パートだけ
        Logger.log(`--- パート ${i} の最初の200文字 ---`);
        Logger.log(part.substring(0, 200));
        Logger.log('');
      }
    });
  }

  // base64エンコードされているかチェック
  const base64Match = rawContent.match(/Content-Transfer-Encoding: base64/i);
  if (base64Match) {
    Logger.log('Base64エンコードが使用されています');
  }

  // quoted-printableエンコードされているかチェック
  const qpMatch = rawContent.match(/Content-Transfer-Encoding: quoted-printable/i);
  if (qpMatch) {
    Logger.log('Quoted-Printableエンコードが使用されています');
  }
}
