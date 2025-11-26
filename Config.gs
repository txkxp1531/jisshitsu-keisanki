/**
 * 設定ファイル
 */

const CONFIG = {
  // スプレッドシートのID（後で設定してください）
  SPREADSHEET_ID: '1aVOqpxSMtEl_ATfoMO3R1uhDXuO4zIcaWbv65f55FSQ',

  // シート名
  SHEET_NAME: '購入履歴',

  // メール検索クエリ
  SEARCH_QUERIES: {
    RAKUTEN: 'from:order@rakuten.co.jp after:2025/01/01',
    YAHOO: 'from:shopping-master@mail.yahoo.co.jp after:2025/01/01'
  },

  // 処理する日数（過去何日分のメールを処理するか）
  // ※検索クエリで日付指定しているため、この設定は無視されます
  DAYS_TO_PROCESS: 365,

  // ラベル名（処理済みメールにつけるラベル）
  PROCESSED_LABEL: '実質価格計算済み'
};
