/**
 * LINE User Read Status Extractor - Popup Script
 */

document.addEventListener('DOMContentLoaded', async () => {
  // 要素の取得
  const gasUrlInput = document.getElementById('gasUrl');
  const batchSizeInput = document.getElementById('batchSize');
  const scrollDelayInput = document.getElementById('scrollDelay');
  const saveSettingsBtn = document.getElementById('saveSettings');
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const statusBar = document.getElementById('statusBar');
  const extractedCount = document.getElementById('extractedCount');
  const sentCount = document.getElementById('sentCount');
  const logContainer = document.getElementById('logContainer');
  const warningMessage = document.getElementById('warningMessage');

  // 現在のタブを確認
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isValidPage = tab.url && (
    tab.url.includes('chat.line.biz') ||
    tab.url.includes('manager.line.biz')
  );

  if (!isValidPage) {
    warningMessage.style.display = 'block';
    startBtn.disabled = true;
  }

  // 保存された設定を読み込み
  chrome.storage.sync.get(['gasUrl', 'batchSize', 'scrollDelay'], (result) => {
    if (result.gasUrl) gasUrlInput.value = result.gasUrl;
    if (result.batchSize) batchSizeInput.value = result.batchSize;
    if (result.scrollDelay) scrollDelayInput.value = result.scrollDelay;
  });

  // 設定を保存
  saveSettingsBtn.addEventListener('click', () => {
    const settings = {
      gasUrl: gasUrlInput.value,
      batchSize: parseInt(batchSizeInput.value),
      scrollDelay: scrollDelayInput.value
    };

    chrome.storage.sync.set(settings, () => {
      addLog('設定を保存しました');
      updateStatus('設定を保存しました', 'success');
      setTimeout(() => updateStatus('準備完了', 'info'), 2000);
    });
  });

  // ログを追加
  function addLog(message) {
    const time = new Date().toLocaleTimeString();
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    entry.innerHTML = `
      <span class="log-time">[${time}]</span>
      <span class="log-message">${message}</span>
    `;
    logContainer.appendChild(entry);
    logContainer.scrollTop = logContainer.scrollHeight;
  }

  // ステータスを更新
  function updateStatus(message, type = 'info') {
    statusBar.textContent = message;
    statusBar.className = 'status-bar';
    if (type === 'running') statusBar.classList.add('running');
    if (type === 'success') statusBar.classList.add('success');
    if (type === 'error') statusBar.classList.add('error');
  }

  // カウンターを更新
  function updateCounters(extracted, sent) {
    extractedCount.textContent = extracted;
    sentCount.textContent = sent;
  }

  // Content Scriptからのメッセージを受信
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'status') {
      updateStatus(message.text, message.statusType);
    } else if (message.type === 'log') {
      addLog(message.text);
    } else if (message.type === 'counters') {
      updateCounters(message.extracted, message.sent);
    } else if (message.type === 'complete') {
      startBtn.style.display = 'block';
      stopBtn.style.display = 'none';
      updateStatus(`完了: ${message.total}件抽出`, 'success');
      addLog(`抽出完了: ${message.total}件`);
    }
  });

  // 抽出開始
  startBtn.addEventListener('click', async () => {
    const settings = {
      gasUrl: gasUrlInput.value,
      batchSize: parseInt(batchSizeInput.value) || 50,
      scrollDelay: scrollDelayInput.value || '1.0-3.0'
    };

    if (!settings.gasUrl) {
      updateStatus('GAS URLを設定してください', 'error');
      addLog('エラー: GAS URLが未設定');
      return;
    }

    startBtn.style.display = 'none';
    stopBtn.style.display = 'block';
    updateStatus('抽出中...', 'running');
    updateCounters(0, 0);
    addLog('抽出を開始しました');

    // Content Scriptに開始を通知
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'start',
        settings: settings
      });
    } catch (error) {
      addLog(`エラー: ${error.message}`);
      updateStatus('エラーが発生しました', 'error');
      startBtn.style.display = 'block';
      stopBtn.style.display = 'none';
    }
  });

  // 停止
  stopBtn.addEventListener('click', async () => {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'stop' });
      startBtn.style.display = 'block';
      stopBtn.style.display = 'none';
      updateStatus('停止しました', 'warning');
      addLog('抽出を停止しました');
    } catch (error) {
      addLog(`エラー: ${error.message}`);
    }
  });
});
