/**
 * LINE Official Account Manager - User Read Status Extractor
 * ブックマークレット版
 *
 * 使用方法:
 * 1. GAS_ENDPOINT_URLを実際のGASウェブアプリURLに置き換える
 * 2. このコードを圧縮してブックマークレットとして登録
 * 3. LINE Official Account Managerのチャット画面で実行
 */

(function () {
  'use strict';

  // ===========================================
  // 設定
  // ===========================================
  const CONFIG = {
    // GASウェブアプリのURL（デプロイ後に設定）
    GAS_ENDPOINT_URL: 'YOUR_GAS_WEBAPP_URL_HERE',

    // バッチサイズ（何人ごとにGASへ送信するか）
    BATCH_SIZE: 50,

    // スクロール間隔の最小・最大値（ミリ秒）
    SCROLL_DELAY_MIN: 1000,
    SCROLL_DELAY_MAX: 3000,

    // スクロール距離（ピクセル）
    SCROLL_DISTANCE: 500,

    // 最大試行回数（同じ位置で変化がない場合の終了判定）
    MAX_STALL_COUNT: 5,

    // デバッグモード
    DEBUG: true
  };

  // ===========================================
  // ユーティリティ関数
  // ===========================================

  /**
   * ランダムな待機時間を取得
   */
  function getRandomDelay() {
    return Math.floor(
      Math.random() * (CONFIG.SCROLL_DELAY_MAX - CONFIG.SCROLL_DELAY_MIN) +
        CONFIG.SCROLL_DELAY_MIN
    );
  }

  /**
   * 指定ミリ秒待機
   */
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * デバッグログ出力
   */
  function log(message, data = null) {
    if (CONFIG.DEBUG) {
      const timestamp = new Date().toLocaleTimeString();
      console.log(`[LINE Extractor ${timestamp}] ${message}`);
      if (data) {
        console.log(data);
      }
    }
  }

  /**
   * UIにステータスを表示
   */
  function updateStatus(message, type = 'info') {
    const statusEl = document.getElementById('line-extractor-status');
    if (statusEl) {
      const colors = {
        info: '#2196F3',
        success: '#4CAF50',
        warning: '#FF9800',
        error: '#f44336'
      };
      statusEl.style.backgroundColor = colors[type] || colors.info;
      statusEl.textContent = message;
    }
    log(message);
  }

  // ===========================================
  // DOM解析関数
  // ===========================================

  /**
   * ユーザーリストのコンテナを検出
   * LINE Official Account Managerの構造に合わせて調整が必要
   */
  function findUserListContainer() {
    // 可能性のあるセレクタをいくつか試す
    const selectors = [
      '[class*="chat-list"]',
      '[class*="user-list"]',
      '[class*="contact-list"]',
      '[class*="member-list"]',
      '[role="list"]',
      '.chat-room-list',
      '[data-testid="chat-list"]'
    ];

    for (const selector of selectors) {
      const container = document.querySelector(selector);
      if (container) {
        log(`Found container with selector: ${selector}`);
        return container;
      }
    }

    // フォールバック: スクロール可能な要素を探す
    const scrollables = document.querySelectorAll('[style*="overflow"]');
    for (const el of scrollables) {
      if (el.scrollHeight > el.clientHeight) {
        log('Found scrollable container as fallback');
        return el;
      }
    }

    return null;
  }

  /**
   * ユーザー要素を取得
   */
  function findUserElements(container) {
    const selectors = [
      '[class*="chat-item"]',
      '[class*="user-item"]',
      '[class*="contact-item"]',
      '[class*="list-item"]',
      '[role="listitem"]',
      'li[class*="chat"]',
      '[data-testid*="chat-item"]'
    ];

    for (const selector of selectors) {
      const elements = container.querySelectorAll(selector);
      if (elements.length > 0) {
        log(`Found ${elements.length} user elements with selector: ${selector}`);
        return elements;
      }
    }

    return [];
  }

  /**
   * ユーザー名を抽出
   */
  function extractUserName(element) {
    const nameSelectors = [
      '[class*="name"]',
      '[class*="title"]',
      '[class*="display-name"]',
      'h3',
      'h4',
      '[data-testid*="name"]'
    ];

    for (const selector of nameSelectors) {
      const nameEl = element.querySelector(selector);
      if (nameEl && nameEl.textContent.trim()) {
        return nameEl.textContent.trim();
      }
    }

    // フォールバック: 最初のテキストノードを使用
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null, false);

    let node;
    while ((node = walker.nextNode())) {
      const text = node.textContent.trim();
      if (text.length > 0 && text.length < 100) {
        return text;
      }
    }

    return null;
  }

  /**
   * 既読ステータスを判定
   */
  function extractReadStatus(element) {
    // 既読を示す可能性のある要素を探す

    // 1. 「既読」テキストを含む要素
    const readTextSelectors = [
      '[class*="read"]',
      '[class*="seen"]',
      '[class*="status"]',
      '[class*="check"]',
      '[data-testid*="read"]'
    ];

    for (const selector of readTextSelectors) {
      const el = element.querySelector(selector);
      if (el) {
        const text = el.textContent.toLowerCase();
        if (text.includes('既読') || text.includes('read') || text.includes('seen')) {
          return '既読';
        }
      }
    }

    // 2. チェックマークアイコン（既読インジケーター）を探す
    const checkIcons = element.querySelectorAll(
      'svg[class*="check"], [class*="double-check"], [class*="read-icon"]'
    );
    if (checkIcons.length > 0) {
      return '既読';
    }

    // 3. 青いチェックマーク（既読の色）を探す
    const blueChecks = element.querySelectorAll('[style*="color: rgb(0, 136, 255)"]');
    if (blueChecks.length > 0) {
      return '既読';
    }

    // 4. data属性をチェック
    if (
      element.dataset.read === 'true' ||
      element.dataset.seen === 'true' ||
      element.classList.contains('read') ||
      element.classList.contains('seen')
    ) {
      return '既読';
    }

    // 5. 未読バッジを探す（未読の場合）
    const unreadBadges = element.querySelectorAll(
      '[class*="unread"], [class*="badge"], [class*="count"]'
    );
    for (const badge of unreadBadges) {
      const text = badge.textContent.trim();
      if (text && /^\d+$/.test(text) && parseInt(text) > 0) {
        return '未読';
      }
    }

    return '不明';
  }

  /**
   * タグ情報を抽出
   */
  function extractTags(element) {
    const tags = [];

    const tagSelectors = ['[class*="tag"]', '[class*="label"]', '[class*="badge"]'];

    for (const selector of tagSelectors) {
      const tagElements = element.querySelectorAll(selector);
      tagElements.forEach((tagEl) => {
        const text = tagEl.textContent.trim();
        // 数字のみのバッジは除外（未読カウントの可能性）
        if (text && !/^\d+$/.test(text) && text.length < 50) {
          tags.push(text);
        }
      });
    }

    return [...new Set(tags)]; // 重複を除去
  }

  /**
   * ユーザーIDを抽出
   */
  function extractUserId(element) {
    // data属性からIDを探す
    const idAttributes = ['data-user-id', 'data-id', 'data-chat-id', 'data-contact-id'];

    for (const attr of idAttributes) {
      const id = element.getAttribute(attr);
      if (id) {
        return id;
      }
    }

    // href属性からIDを抽出
    const link = element.querySelector('a[href]');
    if (link) {
      const href = link.getAttribute('href');
      const match = href.match(/\/(?:chat|user|contact)\/([a-zA-Z0-9_-]+)/);
      if (match) {
        return match[1];
      }
    }

    // フォールバック: 要素のインデックスを使用
    return null;
  }

  /**
   * 単一のユーザー要素からデータを抽出
   */
  function extractUserData(element) {
    const name = extractUserName(element);
    if (!name) {
      return null;
    }

    return {
      name: name,
      readStatus: extractReadStatus(element),
      tags: extractTags(element),
      userId: extractUserId(element) || `name_${name.replace(/\s+/g, '_')}`
    };
  }

  // ===========================================
  // GAS連携関数
  // ===========================================

  /**
   * データをGASに送信
   */
  async function sendToGAS(users, batchId) {
    if (CONFIG.GAS_ENDPOINT_URL === 'YOUR_GAS_WEBAPP_URL_HERE') {
      log('GAS endpoint not configured. Data would be sent:', users);
      return { success: true, message: 'Dry run (GAS not configured)' };
    }

    try {
      const response = await fetch(CONFIG.GAS_ENDPOINT_URL, {
        method: 'POST',
        mode: 'no-cors', // CORSを回避
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          users: users,
          batchId: batchId,
          timestamp: new Date().toISOString()
        })
      });

      // no-corsモードではレスポンスを読めないため、成功とみなす
      return { success: true };
    } catch (error) {
      log(`Error sending to GAS: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // ===========================================
  // メイン処理
  // ===========================================

  /**
   * UI要素を作成
   */
  function createUI() {
    // 既存のUIがあれば削除
    const existingUI = document.getElementById('line-extractor-ui');
    if (existingUI) {
      existingUI.remove();
    }

    const ui = document.createElement('div');
    ui.id = 'line-extractor-ui';
    ui.innerHTML = `
      <div style="
        position: fixed;
        top: 20px;
        right: 20px;
        background: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        padding: 16px;
        z-index: 999999;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        min-width: 300px;
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
          <h3 style="margin: 0; font-size: 16px; color: #333;">LINE User Extractor</h3>
          <button id="line-extractor-close" style="
            background: none;
            border: none;
            font-size: 20px;
            cursor: pointer;
            color: #666;
          ">&times;</button>
        </div>

        <div id="line-extractor-status" style="
          padding: 8px 12px;
          border-radius: 4px;
          background: #2196F3;
          color: white;
          font-size: 14px;
          margin-bottom: 12px;
        ">準備完了</div>

        <div style="margin-bottom: 12px;">
          <div style="display: flex; justify-content: space-between; font-size: 14px; color: #666;">
            <span>抽出済み: <strong id="line-extractor-count">0</strong></span>
            <span>送信済み: <strong id="line-extractor-sent">0</strong></span>
          </div>
        </div>

        <div style="display: flex; gap: 8px;">
          <button id="line-extractor-start" style="
            flex: 1;
            padding: 10px 16px;
            background: #00B900;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
            font-weight: bold;
          ">抽出開始</button>
          <button id="line-extractor-stop" style="
            flex: 1;
            padding: 10px 16px;
            background: #f44336;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
            font-weight: bold;
            display: none;
          ">停止</button>
        </div>

        <div style="margin-top: 12px; font-size: 12px; color: #999;">
          <details>
            <summary style="cursor: pointer;">詳細ログ</summary>
            <div id="line-extractor-log" style="
              max-height: 150px;
              overflow-y: auto;
              background: #f5f5f5;
              padding: 8px;
              border-radius: 4px;
              margin-top: 8px;
              font-family: monospace;
              font-size: 11px;
            "></div>
          </details>
        </div>
      </div>
    `;

    document.body.appendChild(ui);

    return ui;
  }

  /**
   * ログをUIに追加
   */
  function addLogEntry(message) {
    const logEl = document.getElementById('line-extractor-log');
    if (logEl) {
      const entry = document.createElement('div');
      entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
      logEl.appendChild(entry);
      logEl.scrollTop = logEl.scrollHeight;
    }
  }

  /**
   * カウンターを更新
   */
  function updateCounters(extracted, sent) {
    const countEl = document.getElementById('line-extractor-count');
    const sentEl = document.getElementById('line-extractor-sent');

    if (countEl) countEl.textContent = extracted;
    if (sentEl) sentEl.textContent = sent;
  }

  /**
   * メインの抽出処理
   */
  async function startExtraction() {
    let isRunning = true;
    const extractedUsers = new Map(); // 重複防止用
    let batchBuffer = [];
    let batchCount = 0;
    let sentCount = 0;
    let stallCount = 0;
    let lastUserCount = 0;

    // 停止ボタンのハンドラ
    const stopBtn = document.getElementById('line-extractor-stop');
    const startBtn = document.getElementById('line-extractor-start');

    stopBtn.style.display = 'block';
    startBtn.style.display = 'none';

    stopBtn.onclick = () => {
      isRunning = false;
      updateStatus('停止中...', 'warning');
    };

    // コンテナを検出
    const container = findUserListContainer();
    if (!container) {
      updateStatus('ユーザーリストが見つかりません', 'error');
      addLogEntry('Error: Could not find user list container');
      return;
    }

    updateStatus('抽出中...', 'info');
    addLogEntry(`Container found: ${container.className || 'unknown'}`);

    // スクロールとデータ抽出のループ
    while (isRunning) {
      // 現在表示されているユーザーを取得
      const userElements = findUserElements(container);
      let newUsersFound = 0;

      for (const element of userElements) {
        const userData = extractUserData(element);
        if (userData && !extractedUsers.has(userData.userId)) {
          extractedUsers.set(userData.userId, userData);
          batchBuffer.push(userData);
          newUsersFound++;
        }
      }

      updateCounters(extractedUsers.size, sentCount);

      // バッチサイズに達したら送信
      if (batchBuffer.length >= CONFIG.BATCH_SIZE) {
        batchCount++;
        updateStatus(`バッチ ${batchCount} を送信中...`, 'info');
        addLogEntry(`Sending batch ${batchCount} with ${batchBuffer.length} users`);

        const result = await sendToGAS(batchBuffer, `batch-${batchCount}`);

        if (result.success) {
          sentCount += batchBuffer.length;
          updateCounters(extractedUsers.size, sentCount);
          addLogEntry(`Batch ${batchCount} sent successfully`);
        } else {
          addLogEntry(`Batch ${batchCount} failed: ${result.error}`);
        }

        batchBuffer = [];
        updateStatus('抽出中...', 'info');
      }

      // 停滞検出
      if (extractedUsers.size === lastUserCount) {
        stallCount++;
        if (stallCount >= CONFIG.MAX_STALL_COUNT) {
          addLogEntry('No new users found. Extraction complete.');
          break;
        }
      } else {
        stallCount = 0;
        lastUserCount = extractedUsers.size;
      }

      // スクロール
      const currentScroll = container.scrollTop;
      container.scrollBy(0, CONFIG.SCROLL_DISTANCE);

      // スクロールが限界に達したかチェック
      if (container.scrollTop === currentScroll) {
        addLogEntry('Reached scroll limit');
        break;
      }

      // ランダムな待機時間
      const delay = getRandomDelay();
      addLogEntry(`Waiting ${delay}ms before next scroll...`);
      await sleep(delay);
    }

    // 残りのバッファを送信
    if (batchBuffer.length > 0) {
      batchCount++;
      updateStatus(`最終バッチを送信中...`, 'info');
      addLogEntry(`Sending final batch with ${batchBuffer.length} users`);

      const result = await sendToGAS(batchBuffer, `batch-${batchCount}-final`);

      if (result.success) {
        sentCount += batchBuffer.length;
        updateCounters(extractedUsers.size, sentCount);
      }
    }

    // 完了
    stopBtn.style.display = 'none';
    startBtn.style.display = 'block';

    updateStatus(`完了: ${extractedUsers.size}件抽出`, 'success');
    addLogEntry(`Extraction complete. Total: ${extractedUsers.size} users, ${batchCount} batches`);

    // 結果をコンソールにも出力
    console.log('Extracted users:', Array.from(extractedUsers.values()));

    return Array.from(extractedUsers.values());
  }

  // ===========================================
  // 初期化
  // ===========================================

  function init() {
    log('Initializing LINE User Extractor...');

    const ui = createUI();

    // イベントリスナーを設定
    document.getElementById('line-extractor-close').onclick = () => {
      ui.remove();
    };

    document.getElementById('line-extractor-start').onclick = () => {
      startExtraction();
    };

    updateStatus('準備完了 - 「抽出開始」をクリック', 'info');
    addLogEntry('Tool initialized successfully');
  }

  // 実行
  init();
})();
