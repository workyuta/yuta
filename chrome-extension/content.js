/**
 * LINE User Read Status Extractor - Content Script
 *
 * このスクリプトはLINE Official Account Managerのページに注入され、
 * ユーザーデータの抽出を行います。
 */

(function() {
  'use strict';

  // 状態管理
  let isRunning = false;
  let settings = {
    gasUrl: '',
    batchSize: 50,
    scrollDelayMin: 1000,
    scrollDelayMax: 3000
  };

  // ===========================================
  // ユーティリティ関数
  // ===========================================

  function getRandomDelay() {
    return Math.floor(
      Math.random() * (settings.scrollDelayMax - settings.scrollDelayMin) +
      settings.scrollDelayMin
    );
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function sendMessage(type, data = {}) {
    chrome.runtime.sendMessage({ type, ...data });
  }

  function log(message) {
    console.log(`[LINE Extractor] ${message}`);
    sendMessage('log', { text: message });
  }

  function updateStatus(text, statusType = 'info') {
    sendMessage('status', { text, statusType });
  }

  function updateCounters(extracted, sent) {
    sendMessage('counters', { extracted, sent });
  }

  // ===========================================
  // DOM解析関数
  // ===========================================

  /**
   * ユーザーリストのコンテナを検出
   */
  function findUserListContainer() {
    // LINE Official Account Manager特有のセレクタ
    const selectors = [
      // チャット画面のセレクタ
      '[class*="ChatRoomList"]',
      '[class*="chat-list"]',
      '[class*="chatRoomList"]',
      // ユーザー一覧のセレクタ
      '[class*="UserList"]',
      '[class*="user-list"]',
      '[class*="follower-list"]',
      '[class*="contact-list"]',
      // 汎用セレクタ
      '[role="list"]',
      '[class*="scroll"]'
    ];

    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        // スクロール可能で、ある程度の高さがある要素を探す
        if (el.scrollHeight > el.clientHeight && el.clientHeight > 200) {
          log(`Found container: ${el.className}`);
          return el;
        }
      }
    }

    // フォールバック: メインコンテンツエリアを探す
    const mainContent = document.querySelector('main') ||
                       document.querySelector('[class*="main"]') ||
                       document.querySelector('[class*="content"]');

    if (mainContent && mainContent.scrollHeight > mainContent.clientHeight) {
      log('Using main content as container');
      return mainContent;
    }

    return null;
  }

  /**
   * ユーザー要素を取得
   */
  function findUserElements(container) {
    const selectors = [
      // LINE特有のセレクタ
      '[class*="ChatRoom__"]',
      '[class*="chatRoom"]',
      '[class*="ChatItem"]',
      '[class*="UserItem"]',
      '[class*="contact-item"]',
      // リスト項目
      '[role="listitem"]',
      '[class*="list-item"]',
      'li[class*="item"]'
    ];

    for (const selector of selectors) {
      const elements = container.querySelectorAll(selector);
      if (elements.length > 0) {
        log(`Found ${elements.length} user elements with: ${selector}`);
        return Array.from(elements);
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
      '[class*="Name"]',
      '[class*="title"]',
      '[class*="displayName"]',
      'h3', 'h4', 'h5',
      'span[class*="text"]'
    ];

    for (const selector of nameSelectors) {
      const nameEl = element.querySelector(selector);
      if (nameEl) {
        const text = nameEl.textContent.trim();
        // 日時やステータスっぽいテキストは除外
        if (text && text.length > 0 && text.length < 100 &&
            !text.match(/^\d{1,2}:\d{2}$/) &&
            !text.match(/^\d{1,2}\/\d{1,2}$/)) {
          return text;
        }
      }
    }

    return null;
  }

  /**
   * 既読ステータスを判定
   */
  function extractReadStatus(element) {
    // 要素のHTML全体を文字列として取得
    const html = element.innerHTML.toLowerCase();
    const text = element.textContent.toLowerCase();

    // 「既読」テキストの存在をチェック
    if (text.includes('既読') || html.includes('read') || html.includes('seen')) {
      return '既読';
    }

    // 既読インジケーターのクラス名をチェック
    const readIndicators = element.querySelectorAll([
      '[class*="read"]',
      '[class*="Read"]',
      '[class*="seen"]',
      '[class*="check"]',
      '[class*="Check"]'
    ].join(','));

    for (const indicator of readIndicators) {
      // 青色のチェックマーク（既読の色）
      const style = window.getComputedStyle(indicator);
      const color = style.color || style.fill;
      if (color && (color.includes('rgb(0, 136, 255)') || color.includes('#0088ff'))) {
        return '既読';
      }

      // double-checkアイコン
      if (indicator.className.includes('double') || indicator.className.includes('Double')) {
        return '既読';
      }
    }

    // 未読バッジをチェック
    const unreadBadges = element.querySelectorAll([
      '[class*="unread"]',
      '[class*="Unread"]',
      '[class*="badge"]',
      '[class*="Badge"]',
      '[class*="count"]'
    ].join(','));

    for (const badge of unreadBadges) {
      const badgeText = badge.textContent.trim();
      // 数字が含まれている場合は未読
      if (badgeText && /^\d+$/.test(badgeText) && parseInt(badgeText) > 0) {
        return '未読';
      }
      // "new"や赤いドットなど
      if (badge.className.toLowerCase().includes('new') ||
          badge.className.toLowerCase().includes('dot')) {
        return '未読';
      }
    }

    // data属性をチェック
    if (element.dataset.read === 'true' || element.dataset.seen === 'true') {
      return '既読';
    }
    if (element.dataset.unread === 'true' || element.dataset.new === 'true') {
      return '未読';
    }

    return '不明';
  }

  /**
   * タグ情報を抽出
   */
  function extractTags(element) {
    const tags = [];

    const tagSelectors = [
      '[class*="tag"]',
      '[class*="Tag"]',
      '[class*="label"]',
      '[class*="Label"]',
      '[class*="chip"]',
      '[class*="Chip"]'
    ];

    for (const selector of tagSelectors) {
      const tagElements = element.querySelectorAll(selector);
      tagElements.forEach(tagEl => {
        const text = tagEl.textContent.trim();
        // 数字のみのバッジや長すぎるテキストは除外
        if (text &&
            !/^\d+$/.test(text) &&
            text.length < 50 &&
            !text.match(/^\d{1,2}:\d{2}$/)) {
          tags.push(text);
        }
      });
    }

    return [...new Set(tags)];
  }

  /**
   * ユーザーIDを抽出
   */
  function extractUserId(element) {
    // data属性からIDを探す
    const idAttrs = ['data-user-id', 'data-id', 'data-chat-id', 'data-room-id', 'data-uid'];
    for (const attr of idAttrs) {
      const id = element.getAttribute(attr);
      if (id) return id;
    }

    // リンクからIDを抽出
    const link = element.querySelector('a[href]');
    if (link) {
      const href = link.getAttribute('href');
      const match = href.match(/\/(?:chat|user|room|contact)\/([a-zA-Z0-9_-]+)/);
      if (match) return match[1];
    }

    // data属性を探す
    for (const attr of element.attributes) {
      if (attr.name.startsWith('data-') && attr.value.length > 5 && attr.value.length < 50) {
        return attr.value;
      }
    }

    return null;
  }

  /**
   * 単一のユーザー要素からデータを抽出
   */
  function extractUserData(element) {
    const name = extractUserName(element);
    if (!name) return null;

    return {
      name: name,
      readStatus: extractReadStatus(element),
      tags: extractTags(element),
      userId: extractUserId(element) || `name_${name.replace(/\s+/g, '_')}_${Date.now()}`
    };
  }

  // ===========================================
  // GAS連携関数
  // ===========================================

  async function sendToGAS(users, batchId) {
    if (!settings.gasUrl) {
      log('GAS URL not configured');
      return { success: false, error: 'GAS URL not configured' };
    }

    try {
      const response = await fetch(settings.gasUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          users: users,
          batchId: batchId,
          timestamp: new Date().toISOString()
        })
      });

      // no-corsモードではレスポンスを読めないが成功とみなす
      return { success: true };
    } catch (error) {
      log(`Error sending to GAS: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // ===========================================
  // メイン処理
  // ===========================================

  async function startExtraction() {
    isRunning = true;
    const extractedUsers = new Map();
    let batchBuffer = [];
    let batchCount = 0;
    let sentCount = 0;
    let stallCount = 0;
    let lastUserCount = 0;
    const maxStallCount = 5;
    const scrollDistance = 500;

    // コンテナを検出
    const container = findUserListContainer();
    if (!container) {
      updateStatus('ユーザーリストが見つかりません', 'error');
      log('Error: Could not find user list container');
      sendMessage('complete', { total: 0 });
      return;
    }

    updateStatus('抽出中...', 'running');
    log(`Container found: ${container.className || 'unknown'}`);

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
      if (batchBuffer.length >= settings.batchSize) {
        batchCount++;
        updateStatus(`バッチ ${batchCount} を送信中...`, 'running');
        log(`Sending batch ${batchCount} with ${batchBuffer.length} users`);

        const result = await sendToGAS(batchBuffer, `batch-${batchCount}`);

        if (result.success) {
          sentCount += batchBuffer.length;
          updateCounters(extractedUsers.size, sentCount);
          log(`Batch ${batchCount} sent successfully`);
        } else {
          log(`Batch ${batchCount} failed: ${result.error}`);
        }

        batchBuffer = [];
        updateStatus('抽出中...', 'running');
      }

      // 停滞検出
      if (extractedUsers.size === lastUserCount) {
        stallCount++;
        if (stallCount >= maxStallCount) {
          log('No new users found. Extraction complete.');
          break;
        }
      } else {
        stallCount = 0;
        lastUserCount = extractedUsers.size;
      }

      // スクロール
      const currentScroll = container.scrollTop;
      container.scrollBy(0, scrollDistance);

      // スクロールが限界に達したかチェック
      if (container.scrollTop === currentScroll && stallCount > 0) {
        log('Reached scroll limit');
        break;
      }

      // ランダムな待機時間
      const delay = getRandomDelay();
      await sleep(delay);
    }

    // 残りのバッファを送信
    if (batchBuffer.length > 0) {
      batchCount++;
      updateStatus('最終バッチを送信中...', 'running');
      log(`Sending final batch with ${batchBuffer.length} users`);

      const result = await sendToGAS(batchBuffer, `batch-${batchCount}-final`);

      if (result.success) {
        sentCount += batchBuffer.length;
        updateCounters(extractedUsers.size, sentCount);
      }
    }

    // 完了通知
    isRunning = false;
    sendMessage('complete', { total: extractedUsers.size });
    log(`Extraction complete. Total: ${extractedUsers.size} users`);

    // コンソールにも出力
    console.log('Extracted users:', Array.from(extractedUsers.values()));
  }

  function stopExtraction() {
    isRunning = false;
    log('Extraction stopped by user');
  }

  // ===========================================
  // メッセージリスナー
  // ===========================================

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'start') {
      // 設定を更新
      settings.gasUrl = message.settings.gasUrl;
      settings.batchSize = message.settings.batchSize || 50;

      // スクロール遅延をパース
      const delayParts = (message.settings.scrollDelay || '1.0-3.0').split('-');
      settings.scrollDelayMin = parseFloat(delayParts[0]) * 1000 || 1000;
      settings.scrollDelayMax = parseFloat(delayParts[1] || delayParts[0]) * 1000 || 3000;

      log('Starting extraction with settings:');
      log(`  GAS URL: ${settings.gasUrl}`);
      log(`  Batch size: ${settings.batchSize}`);
      log(`  Scroll delay: ${settings.scrollDelayMin}-${settings.scrollDelayMax}ms`);

      startExtraction();
      sendResponse({ success: true });
    } else if (message.type === 'stop') {
      stopExtraction();
      sendResponse({ success: true });
    }
    return true;
  });

  // 初期化完了をログ
  console.log('[LINE Extractor] Content script loaded');
})();
