// Popup script for AI Prompt Distributor
// 弹窗脚本：提供用户交互界面、模板管理、设置等功能

const Logger = {
  info: (category, message, ...args) => console.log(`[${category}] ${message}`, ...args),
  debug: (category, message, ...args) => console.debug(`[${category}] ${message}`, ...args),
  error: (category, message, ...args) => console.error(`[${category}] ${message}`, ...args),
  warn: (category, message, ...args) => console.warn(`[${category}] ${message}`, ...args)
};

let platforms = [];
let promptTemplates = [];
let customRules = [];
let blacklist = [];
let whitelist = [];
let shortcutSettings = {};
let currentView = 'main';

document.addEventListener('DOMContentLoaded', async () => {
  Logger.info('Popup', 'Initializing popup');
  
  await initializeData();
  renderMainView();
  
  setupEventListeners();
});

async function initializeData() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'getPlatforms' });
    if (response && response.platforms) {
      platforms = response.platforms;
      Logger.info('Popup', `Loaded ${platforms.length} platforms`);
    }
  } catch (error) {
    Logger.warn('Popup', 'Failed to get platforms from background, using defaults');
    platforms = getDefaultPlatforms();
  }
  
  try {
    const storageData = await chrome.storage.local.get([
      'promptTemplates', 'customRules', 'blacklist', 'whitelist', 'shortcutSettings'
    ]);
    
    promptTemplates = storageData.promptTemplates || [];
    customRules = storageData.customRules || [];
    blacklist = storageData.blacklist || [];
    whitelist = storageData.whitelist || [];
    shortcutSettings = storageData.shortcutSettings || {
      quickFill: 'Alt+Q',
      distribute: 'Alt+Shift+Q',
      showPanel: 'Alt+W'
    };
    
    Logger.info('Popup', 'Loaded storage data');
  } catch (error) {
    Logger.error('Popup', 'Failed to load storage data:', error);
  }
}

function getDefaultPlatforms() {
  return [
    { id: 'chatgpt', name: 'ChatGPT', color: '#10a37f', icon: '🤖' },
    { id: 'claude', name: 'Claude', color: '#d97706', icon: '🧠' },
    { id: 'kimi', name: 'Kimi', color: '#6e48aa', icon: '🌙' },
    { id: 'deepseek', name: 'DeepSeek', color: '#009688', icon: '🔍' },
    { id: 'tongyi', name: '通义千问', color: '#ff9800', icon: '🤖' },
    { id: 'chatglm', name: '智谱清言', color: '#1976d2', icon: '🚀' },
    { id: 'doubao', name: '豆包', color: '#4caf50', icon: '🎒' },
    { id: 'yuanbao', name: '元宝', color: '#00bcd4', icon: '💰' },
    { id: 'baidu', name: '文心一言', color: '#2196f3', icon: '🎯' },
    { id: 'metaso', name: '秘塔AI', color: '#9c27b0', icon: '🗼' },
    { id: 'bing', name: 'Bing Copilot', color: '#0078d4', icon: '🔍' },
    { id: 'bard', name: 'Gemini', color: '#4285f4', icon: '✨' }
  ];
}

function setupEventListeners() {
  document.addEventListener('click', async (e) => {
    if (e.target.id === 'distributeBtn') {
      await handleDistribute();
    } else if (e.target.id === 'selectAllBtn') {
      handleSelectAll();
    } else if (e.target.id === 'clearBtn') {
      handleClear();
    } else if (e.target.id === 'saveTemplateBtn') {
      await handleSaveTemplate();
    } else if (e.target.id === 'backToMainBtn') {
      renderMainView();
    } else if (e.target.id === 'templatesBtn') {
      renderTemplatesView();
    } else if (e.target.id === 'settingsBtn') {
      renderSettingsView();
    } else if (e.target.id === 'donateBtn') {
      openLocalImage('images/donate.png');
    } else if (e.target.id === 'contactBtn') {
      openLocalImage('images/contact.png');
    } else if (e.target.classList.contains('template-item')) {
      const templateId = e.target.dataset.id;
      handleUseTemplate(templateId);
    } else if (e.target.classList.contains('delete-template-btn')) {
      const templateId = e.target.dataset.id;
      await handleDeleteTemplate(templateId);
    } else if (e.target.classList.contains('add-rule-btn')) {
      handleAddRule();
    } else if (e.target.classList.contains('delete-rule-btn')) {
      const ruleIndex = parseInt(e.target.dataset.index);
      await handleDeleteRule(ruleIndex);
    } else if (e.target.classList.contains('save-shortcuts-btn')) {
      await handleSaveShortcuts();
    }
  });
  
  const autoShowSwitch = document.getElementById('auto-show-ui-switch-popup');
  if (autoShowSwitch) {
    chrome.storage.sync.get({ autoShowUI: true }, (data) => {
      autoShowSwitch.checked = data.autoShowUI;
    });

    autoShowSwitch.addEventListener('change', (e) => {
      chrome.storage.sync.set({ autoShowUI: e.target.checked }, () => {
        chrome.tabs.query({}, function(tabs) {
          tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, { action: 'refreshAutoShowUI' }).catch(() => {});
          });
        });
      });
    });
  }
}

function renderMainView() {
  currentView = 'main';
  const container = document.querySelector('.container');
  if (!container) return;
  
  container.innerHTML = `
    <div class="header">
      <h1>AI Prompts Linkage</h1>
      <p class="subtitle">智能提示词分发工具</p>
    </div>
    
    <div class="content">
      <div class="input-section">
        <div class="input-header">
          <label for="promptInput">输入提示词</label>
          <div class="input-actions">
            <button id="templatesBtn" class="icon-btn" title="模板">📋</button>
            <button id="settingsBtn" class="icon-btn" title="设置">⚙️</button>
          </div>
        </div>
        <textarea id="promptInput" placeholder="请输入您的提示词内容..."></textarea>
      </div>
      
      <div class="platform-section">
        <label>选择目标平台 (共 ${platforms.length} 个)</label>
        <div id="platformList" class="platform-list">
          ${renderPlatformItems()}
        </div>
      </div>
      
      <div class="action-section">
        <button id="distributeBtn" class="btn btn-primary">分发到选中平台</button>
        <button id="selectAllBtn" class="btn btn-secondary">全选</button>
        <button id="clearBtn" class="btn btn-secondary">清空</button>
      </div>
      
      <div class="status-section">
        <div id="statusMessage" class="status-message"></div>
      </div>
    </div>
    
    <div class="footer">
      <div class="footer-buttons">
        <button id="donateBtn" class="footer-btn">💖 赞助</button>
        <button id="contactBtn" class="footer-btn">📧 联系</button>
      </div>
      <p class="version">v2.0</p>
    </div>
  `;
  
  loadSavedSelection();
}

function renderPlatformItems() {
  return platforms.map(platform => {
    const isBlacklisted = blacklist.includes(platform.id);
    const isWhitelisted = whitelist.length > 0 ? whitelist.includes(platform.id) : true;
    const isDisabled = isBlacklisted || !isWhitelisted;
    
    return `
      <div class="platform-item ${isDisabled ? 'disabled' : ''}">
        <input type="checkbox" id="platform-${platform.id}" name="platform" value="${platform.id}" 
               ${isDisabled ? 'disabled' : ''}>
        <label for="platform-${platform.id}" class="platform-label" style="border-color: ${platform.color}">
          <span class="platform-icon" style="background-color: ${platform.color || '#6e48aa'}">${platform.icon || '🤖'}</span>
          <span class="platform-name">${platform.name}</span>
          ${isBlacklisted ? '<span class="disabled-badge">已屏蔽</span>' : ''}
        </label>
      </div>
    `;
  }).join('');
}

function renderTemplatesView() {
  currentView = 'templates';
  const container = document.querySelector('.container');
  if (!container) return;
  
  container.innerHTML = `
    <div class="header">
      <button id="backToMainBtn" class="back-btn">← 返回</button>
      <h2>提示词模板</h2>
    </div>
    
    <div class="content">
      <div class="template-section">
        <div class="template-form">
          <input type="text" id="templateName" placeholder="模板名称" class="template-input">
          <textarea id="templateContent" placeholder="模板内容" class="template-textarea"></textarea>
          <div class="template-categories">
            <label>分类:</label>
            <select id="templateCategory">
              <option value="general">通用</option>
              <option value="coding">编程</option>
              <option value="writing">写作</option>
              <option value="translation">翻译</option>
              <option value="analysis">分析</option>
            </select>
          </div>
          <button id="saveTemplateBtn" class="btn btn-primary">保存模板</button>
        </div>
        
        <div class="template-list-section">
          <h3>已保存模板 (${promptTemplates.length})</h3>
          <div id="templateList" class="template-list">
            ${renderTemplateList()}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderTemplateList() {
  if (promptTemplates.length === 0) {
    return '<p class="empty-message">暂无保存的模板，输入内容后点击"保存模板"添加</p>';
  }
  
  const categories = {};
  promptTemplates.forEach(template => {
    const cat = template.category || 'general';
    if (!categories[cat]) categories[cat] = [];
    categories[cat].push(template);
  });
  
  const categoryNames = {
    general: '通用',
    coding: '编程',
    writing: '写作',
    translation: '翻译',
    analysis: '分析'
  };
  
  let html = '';
  for (const [category, templates] of Object.entries(categories)) {
    html += `
      <div class="template-category">
        <h4>${categoryNames[category] || category}</h4>
        ${templates.map(template => `
          <div class="template-item" data-id="${template.id}">
            <div class="template-info">
              <span class="template-name">${template.name}</span>
              <span class="template-preview">${escapeHtml(template.content.substring(0, 50))}${template.content.length > 50 ? '...' : ''}</span>
            </div>
            <div class="template-actions">
              <button class="icon-btn use-template-btn" data-id="${template.id}" title="使用模板">📝</button>
              <button class="icon-btn delete-template-btn" data-id="${template.id}" title="删除模板">🗑️</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }
  
  return html;
}

function renderSettingsView() {
  currentView = 'settings';
  const container = document.querySelector('.container');
  if (!container) return;
  
  container.innerHTML = `
    <div class="header">
      <button id="backToMainBtn" class="back-btn">← 返回</button>
      <h2>设置</h2>
    </div>
    
    <div class="content">
      <div class="settings-section">
        <h3>自动显示设置</h3>
        <div class="setting-item">
          <label class="switch-label">
            <input type="checkbox" id="auto-show-ui-switch-popup" class="switch-input" ${getAutoShowSetting() ? 'checked' : ''}>
            <span class="switch-slider"></span>
            <span class="switch-text">检测到目标网页时自动弹出插件</span>
          </label>
        </div>
      </div>
      
      <div class="settings-section">
        <h3>平台黑白名单</h3>
        <div class="setting-item">
          <label>黑名单（不会在列表中显示）:</label>
          <div class="list-container">
            ${renderListSelector('blacklist', blacklist)}
          </div>
        </div>
        <div class="setting-item">
          <label>白名单（仅显示白名单中的平台，留空则显示全部）:</label>
          <div class="list-container">
            ${renderListSelector('whitelist', whitelist)}
          </div>
        </div>
      </div>
      
      <div class="settings-section">
        <h3>自定义规则</h3>
        <div class="rules-container">
          ${renderRulesList()}
          <button class="btn btn-secondary add-rule-btn">+ 添加规则</button>
        </div>
      </div>
      
      <div class="settings-section">
        <h3>快捷键设置</h3>
        <div class="shortcuts-container">
          <div class="shortcut-item">
            <label>快速填充:</label>
            <input type="text" id="shortcut-quickFill" value="${shortcutSettings.quickFill || 'Alt+Q'}" class="shortcut-input">
          </div>
          <div class="shortcut-item">
            <label>快速分发:</label>
            <input type="text" id="shortcut-distribute" value="${shortcutSettings.distribute || 'Alt+Shift+Q'}" class="shortcut-input">
          </div>
          <div class="shortcut-item">
            <label>显示面板:</label>
            <input type="text" id="shortcut-showPanel" value="${shortcutSettings.showPanel || 'Alt+W'}" class="shortcut-input">
          </div>
          <button class="btn btn-primary save-shortcuts-btn">保存快捷键</button>
        </div>
      </div>
    </div>
  `;
}

function renderListSelector(listType, selectedIds) {
  return `
    <div class="multi-select">
      ${platforms.map(platform => {
        const isSelected = selectedIds.includes(platform.id);
        return `
          <label class="checkbox-label ${isSelected ? 'selected' : ''}">
            <input type="checkbox" class="${listType}-checkbox" value="${platform.id}" ${isSelected ? 'checked' : ''}>
            <span>${platform.name}</span>
          </label>
        `;
      }).join('')}
    </div>
  `;
}

function renderRulesList() {
  if (customRules.length === 0) {
    return '<p class="empty-message">暂无自定义规则</p>';
  }
  
  return customRules.map((rule, index) => `
    <div class="rule-item">
      <div class="rule-header">
        <span class="rule-name">${rule.name || '未命名规则'}</span>
        <button class="icon-btn delete-rule-btn" data-index="${index}">🗑️</button>
      </div>
      <div class="rule-content">
        <p><strong>类型:</strong> ${rule.type === 'replace' ? '文本替换' : '条件触发'}</p>
        <p><strong>内容:</strong> ${escapeHtml(rule.pattern || '')}</p>
      </div>
    </div>
  `).join('');
}

async function handleDistribute() {
  const promptText = document.getElementById('promptInput')?.value.trim() || '';
  const selectedCheckboxes = document.querySelectorAll('input[name="platform"]:checked:not(:disabled)');
  const statusMessage = document.getElementById('statusMessage');
  const distributeBtn = document.getElementById('distributeBtn');

  if (!promptText) {
    showStatus('请输入要分发的问题！', true);
    return;
  }

  if (selectedCheckboxes.length === 0) {
    showStatus('请至少选择一个目标平台！', true);
    return;
  }

  const selectedPlatforms = [];
  selectedCheckboxes.forEach(checkbox => {
    const platformId = checkbox.value;
    const platform = platforms.find(p => p.id === platformId);
    if (platform) {
      selectedPlatforms.push({
        id: platform.id,
        url: platform.baseUrl
      });
    }
  });

  Logger.info('Popup', `Starting distribution to ${selectedPlatforms.length} platforms`);

  showStatus('正在分发...', false);
  if (distributeBtn) distributeBtn.disabled = true;

  try {
    const response = await chrome.runtime.sendMessage({
      action: 'distributeQuestion',
      question: promptText,
      platforms: selectedPlatforms
    });

    if (response.error) {
      throw new Error(response.error);
    }

    Logger.info('Popup', 'Distribution response:', response);
    
    const results = response.results || [];
    const successes = results.filter(r => r.success).length;
    const failures = results.length - successes;
    
    Logger.info('Popup', `Distribution completed: ${successes}/${selectedPlatforms.length} successful`);
    
    if (failures === 0) {
      showStatus(`✅ 成功分发到 ${successes} 个平台`, false);
    } else if (successes > 0) {
      showStatus(`⚠️ 部分成功：${successes}/${selectedPlatforms.length} 个平台`, true);
    } else {
      showStatus('❌ 分发失败', true);
    }
    
    await saveSelection(selectedPlatforms.map(p => p.id));
    
  } catch (error) {
    Logger.error('Popup', 'Distribution error:', error);
    if (chrome.runtime.lastError) {
      showStatus(`❌ 分发失败: ${chrome.runtime.lastError.message}`, true);
    } else {
      showStatus(`❌ 分发失败: ${error.message}`, true);
    }
  } finally {
    if (distributeBtn) distributeBtn.disabled = false;
  }
}

function handleSelectAll() {
  const checkboxes = document.querySelectorAll('input[name="platform"]:not(:disabled)');
  checkboxes.forEach(checkbox => {
    checkbox.checked = true;
  });
}

function handleClear() {
  const checkboxes = document.querySelectorAll('input[name="platform"]');
  checkboxes.forEach(checkbox => {
    checkbox.checked = false;
  });
  
  const promptInput = document.getElementById('promptInput');
  if (promptInput) {
    promptInput.value = '';
  }
}

async function handleSaveTemplate() {
  const nameInput = document.getElementById('templateName');
  const contentInput = document.getElementById('templateContent');
  const categorySelect = document.getElementById('templateCategory');
  
  const name = nameInput?.value.trim();
  const content = contentInput?.value.trim();
  const category = categorySelect?.value || 'general';
  
  if (!name || !content) {
    showStatus('请输入模板名称和内容！', true);
    return;
  }
  
  const template = {
    id: Date.now().toString(),
    name,
    content,
    category,
    createdAt: new Date().toISOString()
  };
  
  promptTemplates.push(template);
  
  await chrome.storage.local.set({ promptTemplates });
  
  showStatus('✅ 模板保存成功！', false);
  
  if (nameInput) nameInput.value = '';
  if (contentInput) contentInput.value = '';
  
  setTimeout(() => {
    renderTemplatesView();
  }, 1000);
}

function handleUseTemplate(templateId) {
  const template = promptTemplates.find(t => t.id === templateId);
  if (!template) return;
  
  renderMainView();
  
  setTimeout(() => {
    const promptInput = document.getElementById('promptInput');
    if (promptInput) {
      promptInput.value = template.content;
      showStatus(`已加载模板: ${template.name}`, false);
    }
  }, 100);
}

async function handleDeleteTemplate(templateId) {
  promptTemplates = promptTemplates.filter(t => t.id !== templateId);
  await chrome.storage.local.set({ promptTemplates });
  showStatus('✅ 模板已删除', false);
  renderTemplatesView();
}

function handleAddRule() {
  const ruleName = prompt('请输入规则名称:');
  if (!ruleName) return;
  
  const ruleType = confirm('是否为文本替换规则？\n确定 = 文本替换\n取消 = 条件触发');
  
  const rulePattern = prompt('请输入规则内容:');
  if (!rulePattern) return;
  
  const rule = {
    id: Date.now().toString(),
    name: ruleName,
    type: ruleType ? 'replace' : 'condition',
    pattern: rulePattern,
    createdAt: new Date().toISOString()
  };
  
  customRules.push(rule);
  chrome.storage.local.set({ customRules });
  
  renderSettingsView();
}

async function handleDeleteRule(index) {
  customRules.splice(index, 1);
  await chrome.storage.local.set({ customRules });
  renderSettingsView();
}

async function handleSaveShortcuts() {
  const quickFill = document.getElementById('shortcut-quickFill')?.value || 'Alt+Q';
  const distribute = document.getElementById('shortcut-distribute')?.value || 'Alt+Shift+Q';
  const showPanel = document.getElementById('shortcut-showPanel')?.value || 'Alt+W';
  
  shortcutSettings = { quickFill, distribute, showPanel };
  await chrome.storage.local.set({ shortcutSettings });
  
  showStatus('✅ 快捷键已保存', false);
}

function showStatus(message, isError = false) {
  const statusElement = document.getElementById('statusMessage');
  if (statusElement) {
    statusElement.textContent = message;
    statusElement.className = 'status-message';
    if (isError) {
      statusElement.classList.add('error');
    } else {
      statusElement.classList.add('success');
    }
    
    setTimeout(() => {
      if (statusElement.textContent === message) {
        statusElement.textContent = '';
        statusElement.className = 'status-message';
      }
    }, 5000);
  }
}

function openLocalImage(imagePath) {
  const imageUrl = chrome.runtime.getURL(imagePath);
  chrome.tabs.create({ url: imageUrl });
}

function getAutoShowSetting() {
  return true;
}

async function saveSelection(selectedPlatformIds) {
  try {
    await chrome.storage.local.set({ lastSelectedPlatforms: selectedPlatformIds });
  } catch (error) {
    Logger.warn('Popup', 'Failed to save selection:', error);
  }
}

async function loadSavedSelection() {
  try {
    const result = await chrome.storage.local.get('lastSelectedPlatforms');
    const savedIds = result.lastSelectedPlatforms || [];
    
    savedIds.forEach(id => {
      const checkbox = document.getElementById(`platform-${id}`);
      if (checkbox && !checkbox.disabled) {
        checkbox.checked = true;
      }
    });
  } catch (error) {
    Logger.warn('Popup', 'Failed to load selection:', error);
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
