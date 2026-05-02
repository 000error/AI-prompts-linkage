// Popup script for AI Prompt Distributor
// 弹窗脚本：提供用户交互界面、模板管理、设置等功能
// ============================================
// 详细错误日志版本 - 便于问题定位和调试
// ============================================

// 增强版日志工具 - 带时间戳和详细上下文
const Logger = {
  _timestamp() {
    return new Date().toISOString().substr(11, 12);
  },
  
  info(category, message, ...args) {
    console.log(`[${this._timestamp()}] [INFO] [${category}] ${message}`, ...args);
  },
  
  debug(category, message, ...args) {
    console.debug(`[${this._timestamp()}] [DEBUG] [${category}] ${message}`, ...args);
  },
  
  error(category, message, ...args) {
    console.error(`[${this._timestamp()}] [ERROR] [${category}] ${message}`, ...args);
    if (chrome.runtime.lastError) {
      console.error(`[${this._timestamp()}] [ERROR] [Runtime] chrome.runtime.lastError:`, chrome.runtime.lastError);
    }
  },
  
  warn(category, message, ...args) {
    console.warn(`[${this._timestamp()}] [WARN] [${category}] ${message}`, ...args);
  },
  
  // 用于记录函数入口
  enter(category, functionName, args = null) {
    if (args) {
      this.debug(category, `→ ${functionName}() called with args:`, args);
    } else {
      this.debug(category, `→ ${functionName}() called`);
    }
  },
  
  // 用于记录函数出口
  exit(category, functionName, result = null) {
    if (result !== null) {
      this.debug(category, `← ${functionName}() returned:`, result);
    } else {
      this.debug(category, `← ${functionName}() returned`);
    }
  }
};

// 全局状态
let platforms = [];
let promptTemplates = [];
let customRules = [];
let blacklist = [];
let whitelist = [];
let shortcutSettings = {};
let currentView = 'main';

// DOM元素缓存（用于调试）
const DOM_CACHE = {
  elements: {},
  
  get(id) {
    const el = document.getElementById(id);
    this.elements[id] = el ? 'FOUND' : 'NOT_FOUND';
    return el;
  },
  
  query(selector) {
    const el = document.querySelector(selector);
    this.elements[selector] = el ? 'FOUND' : 'NOT_FOUND';
    return el;
  },
  
  queryAll(selector) {
    const els = document.querySelectorAll(selector);
    this.elements[selector + '[]'] = `FOUND ${els.length}`;
    return els;
  },
  
  report() {
    Logger.info('DOM', 'DOM Cache Report:', this.elements);
  }
};

// ============================================
// 初始化阶段
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
  Logger.enter('Init', 'DOMContentLoaded');
  
  try {
    // 1. 首先检查关键DOM元素是否存在
    Logger.info('Init', '=== 开始检查DOM元素 ===');
    checkCriticalElements();
    
    // 2. 初始化数据
    Logger.info('Init', '=== 开始初始化数据 ===');
    await initializeData();
    
    // 3. 渲染主视图
    Logger.info('Init', '=== 开始渲染主视图 ===');
    await renderMainView();
    
    // 4. 设置事件监听器
    Logger.info('Init', '=== 开始设置事件监听器 ===');
    setupEventListeners();
    
    Logger.info('Init', '✅ Popup 初始化完成！');
    DOM_CACHE.report();
    
  } catch (error) {
    Logger.error('Init', '❌ 初始化失败:', error);
    Logger.error('Init', '错误堆栈:', error.stack);
    showErrorToUser('初始化失败: ' + error.message);
  }
  
  Logger.exit('Init', 'DOMContentLoaded');
});

function checkCriticalElements() {
  Logger.enter('Init', 'checkCriticalElements');
  
  const criticalElements = [
    { id: 'mainView', name: '主视图容器' },
    { id: 'templatesView', name: '模板视图容器' },
    { id: 'settingsView', name: '设置视图容器' },
    { id: 'templatesBtn', name: '模板按钮' },
    { id: 'settingsBtn', name: '设置按钮' },
    { id: 'backBtn', name: '返回按钮' },
    { id: 'promptInput', name: '提示词输入框' },
    { id: 'distributeBtn', name: '分发按钮' },
    { id: 'selectAllBtn', name: '全选按钮' },
    { id: 'clearPromptBtn', name: '清空按钮' },
    { id: 'useTemplateBtn', name: '使用模板按钮' },
    { id: 'platformGrid', name: '平台网格' }
  ];
  
  let allFound = true;
  criticalElements.forEach(el => {
    const found = document.getElementById(el.id);
    if (found) {
      Logger.info('Init', `✅ ${el.name} (#${el.id}) 存在`);
    } else {
      Logger.error('Init', `❌ ${el.name} (#${el.id}) 不存在！`);
      allFound = false;
    }
  });
  
  // 额外检查主容器
  const mainContainer = document.querySelector('.main-container');
  if (mainContainer) {
    Logger.info('Init', '✅ .main-container 存在');
  } else {
    Logger.error('Init', '❌ .main-container 不存在！');
  }
  
  Logger.exit('Init', 'checkCriticalElements', { success: allFound });
}

async function initializeData() {
  Logger.enter('Init', 'initializeData');
  
  try {
    // 1. 从 background 获取平台配置
    Logger.info('Init', '尝试从 background 获取平台配置...');
    try {
      const response = await sendMessageWithTimeout({ action: 'getPlatforms' }, 5000);
      if (response && response.platforms) {
        platforms = response.platforms;
        Logger.info('Init', `✅ 从 background 加载了 ${platforms.length} 个平台`);
        Logger.debug('Init', '平台列表:', platforms.map(p => p.id).join(', '));
      } else {
        Logger.warn('Init', '⚠️ background 返回空数据，使用默认平台');
        platforms = getDefaultPlatforms();
      }
    } catch (bgError) {
      Logger.error('Init', '❌ 从 background 获取平台失败:', bgError);
      Logger.warn('Init', '使用默认平台配置');
      platforms = getDefaultPlatforms();
    }
    
    // 2. 从 storage 加载用户数据
    Logger.info('Init', '尝试从 storage 加载用户数据...');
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
      
      Logger.info('Init', '✅ 用户数据加载完成');
      Logger.debug('Init', `模板数量: ${promptTemplates.length}`);
      Logger.debug('Init', `规则数量: ${customRules.length}`);
      Logger.debug('Init', `黑名单: ${blacklist.length} 个平台`);
      Logger.debug('Init', `白名单: ${whitelist.length} 个平台`);
      
    } catch (storageError) {
      Logger.error('Init', '❌ 从 storage 加载数据失败:', storageError);
      // 继续使用空默认值
    }
    
  } catch (error) {
    Logger.error('Init', '❌ initializeData 抛出异常:', error);
    throw error;
  }
  
  Logger.exit('Init', 'initializeData', { 
    platforms: platforms.length,
    templates: promptTemplates.length 
  });
}

function getDefaultPlatforms() {
  Logger.enter('Init', 'getDefaultPlatforms');
  const defaultPlatforms = [
    { id: 'chatgpt', name: 'ChatGPT', baseUrl: 'https://chat.openai.com', color: '#10a37f', icon: '🤖' },
    { id: 'claude', name: 'Claude', baseUrl: 'https://claude.ai', color: '#d97706', icon: '🧠' },
    { id: 'kimi', name: 'Kimi', baseUrl: 'https://kimi.moonshot.cn', color: '#6e48aa', icon: '🌙' },
    { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://chat.deepseek.com', color: '#009688', icon: '🔍' },
    { id: 'tongyi', name: '通义千问', baseUrl: 'https://tongyi.aliyun.com', color: '#ff9800', icon: '🤖' },
    { id: 'chatglm', name: '智谱清言', baseUrl: 'https://chatglm.cn', color: '#1976d2', icon: '🚀' },
    { id: 'doubao', name: '豆包', baseUrl: 'https://www.doubao.com', color: '#4caf50', icon: '🎒' },
    { id: 'yuanbao', name: '元宝', baseUrl: 'https://yuanbao.tencent.com', color: '#00bcd4', icon: '💰' },
    { id: 'baidu', name: '文心一言', baseUrl: 'https://chat.baidu.com', color: '#2196f3', icon: '🎯' },
    { id: 'metaso', name: '秘塔AI', baseUrl: 'https://metaso.cn', color: '#9c27b0', icon: '🗼' },
    { id: 'bing', name: 'Bing Copilot', baseUrl: 'https://www.bing.com/chat', color: '#0078d4', icon: '🔍' },
    { id: 'bard', name: 'Gemini', baseUrl: 'https://gemini.google.com', color: '#4285f4', icon: '✨' }
  ];
  Logger.exit('Init', 'getDefaultPlatforms', { count: defaultPlatforms.length });
  return defaultPlatforms;
}

// ============================================
// 消息通信帮助函数（带超时和错误处理）
// ============================================

function sendMessageWithTimeout(message, timeout = 10000) {
  Logger.enter('Message', 'sendMessageWithTimeout', { message, timeout });
  
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      Logger.error('Message', '❌ 消息发送超时');
      reject(new Error('消息发送超时'));
    }, timeout);
    
    try {
      chrome.runtime.sendMessage(message, (response) => {
        clearTimeout(timeoutId);
        
        if (chrome.runtime.lastError) {
          Logger.error('Message', '❌ chrome.runtime.lastError:', chrome.runtime.lastError);
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        
        Logger.debug('Message', '✅ 收到响应:', response);
        resolve(response);
      });
    } catch (error) {
      clearTimeout(timeoutId);
      Logger.error('Message', '❌ sendMessage 抛出异常:', error);
      reject(error);
    }
  });
}

// ============================================
// 事件监听器设置
// ============================================

function setupEventListeners() {
  Logger.enter('Events', 'setupEventListeners');
  
  try {
    // 使用事件委托 - 绑定到 document，这样即使 DOM 重新渲染也能工作
    Logger.info('Events', '设置全局点击事件委托...');
    
    document.addEventListener('click', async (e) => {
      Logger.debug('Events', `点击事件 - target:`, e.target);
      Logger.debug('Events', `点击事件 - target.id:`, e.target.id);
      Logger.debug('Events', `点击事件 - target.classList:`, e.target.className);
      
      // 向上遍历查找有 ID 的元素（处理内部元素点击）
      let targetEl = e.target;
      let clickedId = null;
      let clickedClass = null;
      
      // 最多向上遍历5层
      for (let i = 0; i < 5 && targetEl; i++) {
        if (targetEl.id) {
          clickedId = targetEl.id;
          break;
        }
        // 检查是否有特定的类
        if (targetEl.classList && targetEl.classList.contains('platform-card')) {
          clickedClass = 'platform-card';
          break;
        }
        if (targetEl.classList && targetEl.classList.contains('delete-template-btn')) {
          clickedClass = 'delete-template-btn';
          clickedId = targetEl.dataset.id;
          break;
        }
        if (targetEl.classList && targetEl.classList.contains('use-template-btn')) {
          clickedClass = 'use-template-btn';
          clickedId = targetEl.dataset.id;
          break;
        }
        targetEl = targetEl.parentElement;
      }
      
      Logger.debug('Events', `解析后 - clickedId: ${clickedId}, clickedClass: ${clickedClass}`);
      
      try {
        // 主视图按钮
        if (clickedId === 'distributeBtn') {
          Logger.info('Events', '🎯 点击了分发按钮');
          await handleDistribute();
        } 
        else if (clickedId === 'selectAllBtn') {
          Logger.info('Events', '🎯 点击了全选按钮');
          handleSelectAll();
        } 
        else if (clickedId === 'deselectAllBtn') {
          Logger.info('Events', '🎯 点击了取消全选按钮');
          handleDeselectAll();
        }
        else if (clickedId === 'clearPromptBtn') {
          Logger.info('Events', '🎯 点击了清空按钮');
          handleClearPrompt();
        } 
        else if (clickedId === 'useTemplateBtn') {
          Logger.info('Events', '🎯 点击了使用模板按钮');
          renderTemplatesView();
        }
        
        // 导航按钮
        else if (clickedId === 'templatesBtn') {
          Logger.info('Events', '🎯 点击了模板导航按钮');
          renderTemplatesView();
        } 
        else if (clickedId === 'settingsBtn') {
          Logger.info('Events', '🎯 点击了设置导航按钮');
          renderSettingsView();
        } 
        else if (clickedId === 'backBtn') {
          Logger.info('Events', '🎯 点击了返回按钮');
          renderMainView();
        }
        
        // 模板视图按钮
        else if (clickedId === 'saveTemplateBtn') {
          Logger.info('Events', '🎯 点击了保存模板按钮');
          await handleSaveTemplate();
        }
        else if (clickedClass === 'use-template-btn') {
          Logger.info('Events', `🎯 点击了使用模板: ${clickedId}`);
          handleUseTemplate(clickedId);
        }
        else if (clickedClass === 'delete-template-btn') {
          Logger.info('Events', `🎯 点击了删除模板: ${clickedId}`);
          await handleDeleteTemplate(clickedId);
        }
        
        // 设置视图按钮
        else if (clickedId === 'addRuleBtn') {
          Logger.info('Events', '🎯 点击了添加规则按钮');
          handleAddRule();
        }
        else if (clickedId === 'whitelistToggleAll') {
          Logger.info('Events', '🎯 点击了白名单全选');
          handleToggleAllWhitelist();
        }
        else if (clickedId === 'blacklistToggleAll') {
          Logger.info('Events', '🎯 点击了黑名单全选');
          handleToggleAllBlacklist();
        }
        
        // 平台卡片点击
        else if (clickedClass === 'platform-card' || e.target.closest('.platform-card')) {
          const card = e.target.closest('.platform-card');
          if (card) {
            const platformId = card.dataset.id;
            const checkbox = card.querySelector('input[type="checkbox"]');
            Logger.info('Events', `🎯 点击了平台卡片: ${platformId}`);
            if (checkbox && !checkbox.disabled) {
              checkbox.checked = !checkbox.checked;
              // 触发样式更新
              if (checkbox.checked) {
                card.classList.add('selected');
              } else {
                card.classList.remove('selected');
              }
              Logger.debug('Events', `平台 ${platformId} 选中状态: ${checkbox.checked}`);
            }
          }
        }
        
        // 过滤器按钮
        else if (e.target.classList && e.target.classList.contains('filter-btn')) {
          const category = e.target.dataset.category;
          Logger.info('Events', `🎯 点击了过滤器: ${category}`);
          handleFilterTemplates(category);
        }
        
      } catch (handlerError) {
        Logger.error('Events', '❌ 事件处理器出错:', handlerError);
        Logger.error('Events', '错误堆栈:', handlerError.stack);
        showErrorToUser('操作失败: ' + handlerError.message);
      }
    });
    
    // 设置输入框事件
    setupInputEventListeners();
    
    // 设置开关事件
    setupSwitchEventListeners();
    
    Logger.info('Events', '✅ 事件监听器设置完成');
    
  } catch (error) {
    Logger.error('Events', '❌ 设置事件监听器失败:', error);
    throw error;
  }
  
  Logger.exit('Events', 'setupEventListeners');
}

function setupInputEventListeners() {
  Logger.enter('Events', 'setupInputEventListeners');
  
  // 提示词输入框字符计数
  const promptInput = document.getElementById('promptInput');
  if (promptInput) {
    promptInput.addEventListener('input', (e) => {
      const charCount = document.getElementById('charCount');
      if (charCount) {
        charCount.textContent = `${e.target.value.length} 字符`;
      }
    });
    Logger.info('Events', '✅ promptInput 输入事件已绑定');
  } else {
    Logger.warn('Events', '⚠️ promptInput 不存在，跳过输入事件绑定');
  }
  
  Logger.exit('Events', 'setupInputEventListeners');
}

function setupSwitchEventListeners() {
  Logger.enter('Events', 'setupSwitchEventListeners');
  
  // 自动显示UI开关
  const autoShowUI = document.getElementById('autoShowUI');
  if (autoShowUI) {
    // 加载初始状态
    chrome.storage.sync.get({ autoShowUI: true }, (data) => {
      autoShowUI.checked = data.autoShowUI;
      Logger.debug('Events', `autoShowUI 初始状态: ${data.autoShowUI}`);
    });
    
    autoShowUI.addEventListener('change', async (e) => {
      Logger.info('Events', `autoShowUI 开关改变: ${e.target.checked}`);
      try {
        await chrome.storage.sync.set({ autoShowUI: e.target.checked });
        
        // 通知所有标签页刷新
        const tabs = await chrome.tabs.query({});
        Logger.debug('Events', `通知 ${tabs.length} 个标签页刷新 UI 设置`);
        
        tabs.forEach(tab => {
          chrome.tabs.sendMessage(tab.id, { action: 'refreshAutoShowUI' }).catch(() => {
            // 忽略不支持的标签页
          });
        });
        
      } catch (error) {
        Logger.error('Events', '保存 autoShowUI 设置失败:', error);
      }
    });
    
    Logger.info('Events', '✅ autoShowUI 开关事件已绑定');
  } else {
    Logger.warn('Events', '⚠️ autoShowUI 不存在，跳过开关事件绑定');
  }
  
  Logger.exit('Events', 'setupSwitchEventListeners');
}

// ============================================
// 视图渲染
// ============================================

async function renderMainView() {
  Logger.enter('View', 'renderMainView');
  
  try {
    currentView = 'main';
    
    // 切换视图显示
    const mainView = document.getElementById('mainView');
    const templatesView = document.getElementById('templatesView');
    const settingsView = document.getElementById('settingsView');
    
    if (mainView) mainView.style.display = 'block';
    if (templatesView) templatesView.style.display = 'none';
    if (settingsView) settingsView.style.display = 'none';
    
    // 更新头部按钮显示
    const templatesBtn = document.getElementById('templatesBtn');
    const settingsBtn = document.getElementById('settingsBtn');
    const backBtn = document.getElementById('backBtn');
    
    if (templatesBtn) templatesBtn.style.display = 'inline-flex';
    if (settingsBtn) settingsBtn.style.display = 'inline-flex';
    if (backBtn) backBtn.style.display = 'none';
    
    // 渲染平台列表
    await renderPlatformGrid();
    
    // 加载上次选择
    await loadSavedSelection();
    
    Logger.info('View', '✅ 主视图渲染完成');
    
  } catch (error) {
    Logger.error('View', '❌ 渲染主视图失败:', error);
    throw error;
  }
  
  Logger.exit('View', 'renderMainView');
}

async function renderPlatformGrid() {
  Logger.enter('View', 'renderPlatformGrid');
  
  const platformGrid = document.getElementById('platformGrid');
  if (!platformGrid) {
    Logger.error('View', '❌ platformGrid 元素不存在！');
    return;
  }
  
  try {
    Logger.debug('View', `渲染 ${platforms.length} 个平台`);
    
    let html = '';
    platforms.forEach(platform => {
      const isBlacklisted = blacklist.includes(platform.id);
      const isWhitelisted = whitelist.length > 0 ? whitelist.includes(platform.id) : true;
      const isDisabled = isBlacklisted || !isWhitelisted;
      
      Logger.debug('View', `平台 ${platform.id}: blacklisted=${isBlacklisted}, whitelisted=${isWhitelisted}, disabled=${isDisabled}`);
      
      html += `
        <div class="platform-card ${isDisabled ? 'disabled' : ''}" data-id="${platform.id}">
          <input type="checkbox" id="chk-${platform.id}" value="${platform.id}" 
                 ${isDisabled ? 'disabled' : ''}>
          <label for="chk-${platform.id}" class="platform-label">
            <span class="platform-icon" style="background-color: ${platform.color || '#6e48aa'}">
              ${platform.icon || '🤖'}
            </span>
            <span class="platform-name">${platform.name}</span>
          </label>
          ${isBlacklisted ? '<span class="disabled-badge">已屏蔽</span>' : ''}
        </div>
      `;
    });
    
    platformGrid.innerHTML = html;
    Logger.info('View', `✅ 平台网格渲染完成，共 ${platforms.length} 个平台`);
    
  } catch (error) {
    Logger.error('View', '❌ 渲染平台网格失败:', error);
    throw error;
  }
  
  Logger.exit('View', 'renderPlatformGrid');
}

function renderTemplatesView() {
  Logger.enter('View', 'renderTemplatesView');
  
  try {
    currentView = 'templates';
    
    // 切换视图显示
    const mainView = document.getElementById('mainView');
    const templatesView = document.getElementById('templatesView');
    const settingsView = document.getElementById('settingsView');
    
    if (mainView) mainView.style.display = 'none';
    if (templatesView) templatesView.style.display = 'block';
    if (settingsView) settingsView.style.display = 'none';
    
    // 更新头部按钮显示
    const templatesBtn = document.getElementById('templatesBtn');
    const settingsBtn = document.getElementById('settingsBtn');
    const backBtn = document.getElementById('backBtn');
    
    if (templatesBtn) templatesBtn.style.display = 'none';
    if (settingsBtn) settingsBtn.style.display = 'none';
    if (backBtn) backBtn.style.display = 'inline-flex';
    
    // 渲染模板列表
    renderTemplatesList();
    
    Logger.info('View', '✅ 模板视图渲染完成');
    
  } catch (error) {
    Logger.error('View', '❌ 渲染模板视图失败:', error);
    throw error;
  }
  
  Logger.exit('View', 'renderTemplatesView');
}

function renderTemplatesList(filterCategory = '全部') {
  Logger.enter('View', 'renderTemplatesList', { filterCategory });
  
  const templatesList = document.getElementById('templatesList');
  if (!templatesList) {
    Logger.error('View', '❌ templatesList 元素不存在！');
    return;
  }
  
  try {
    if (promptTemplates.length === 0) {
      templatesList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📝</div>
          <p>暂无保存的模板</p>
          <p class="empty-hint">在上方表单中添加您的第一个模板</p>
        </div>
      `;
      Logger.info('View', '✅ 模板列表渲染完成（空）');
      return;
    }
    
    // 过滤模板
    let filteredTemplates = promptTemplates;
    if (filterCategory !== '全部') {
      filteredTemplates = promptTemplates.filter(t => t.category === filterCategory);
    }
    
    Logger.debug('View', `显示 ${filteredTemplates.length}/${promptTemplates.length} 个模板`);
    
    let html = '';
    filteredTemplates.forEach(template => {
      html += `
        <div class="template-card" data-id="${template.id}">
          <div class="template-header">
            <span class="template-category-tag">${template.category || '通用'}</span>
            <div class="template-actions">
              <button class="icon-btn use-template-btn" data-id="${template.id}" title="使用模板">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </button>
              <button class="icon-btn delete-template-btn" data-id="${template.id}" title="删除模板">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            </div>
          </div>
          <div class="template-name">${escapeHtml(template.name)}</div>
          <div class="template-preview">${escapeHtml(template.content.substring(0, 100))}${template.content.length > 100 ? '...' : ''}</div>
        </div>
      `;
    });
    
    templatesList.innerHTML = html;
    Logger.info('View', `✅ 模板列表渲染完成，共 ${filteredTemplates.length} 个模板`);
    
  } catch (error) {
    Logger.error('View', '❌ 渲染模板列表失败:', error);
    throw error;
  }
  
  Logger.exit('View', 'renderTemplatesList');
}

function renderSettingsView() {
  Logger.enter('View', 'renderSettingsView');
  
  try {
    currentView = 'settings';
    
    // 切换视图显示
    const mainView = document.getElementById('mainView');
    const templatesView = document.getElementById('templatesView');
    const settingsView = document.getElementById('settingsView');
    
    if (mainView) mainView.style.display = 'none';
    if (templatesView) templatesView.style.display = 'none';
    if (settingsView) settingsView.style.display = 'block';
    
    // 更新头部按钮显示
    const templatesBtn = document.getElementById('templatesBtn');
    const settingsBtn = document.getElementById('settingsBtn');
    const backBtn = document.getElementById('backBtn');
    
    if (templatesBtn) templatesBtn.style.display = 'none';
    if (settingsBtn) settingsBtn.style.display = 'none';
    if (backBtn) backBtn.style.display = 'inline-flex';
    
    // 渲染黑白名单选择器
    renderListSelectors();
    
    // 渲染规则列表
    renderRulesList();
    
    Logger.info('View', '✅ 设置视图渲染完成');
    
  } catch (error) {
    Logger.error('View', '❌ 渲染设置视图失败:', error);
    throw error;
  }
  
  Logger.exit('View', 'renderSettingsView');
}

function renderListSelectors() {
  Logger.enter('View', 'renderListSelectors');
  
  const whitelistSelect = document.getElementById('whitelistSelect');
  const blacklistSelect = document.getElementById('blacklistSelect');
  
  try {
    // 渲染白名单
    if (whitelistSelect) {
      let html = '';
      platforms.forEach(platform => {
        const isSelected = whitelist.includes(platform.id);
        html += `
          <label class="list-option ${isSelected ? 'selected' : ''}">
            <input type="checkbox" class="whitelist-checkbox" value="${platform.id}" 
                   ${isSelected ? 'checked' : ''}>
            <span>${platform.icon || '🤖'} ${platform.name}</span>
          </label>
        `;
      });
      whitelistSelect.innerHTML = html;
      
      // 绑定事件
      whitelistSelect.querySelectorAll('input').forEach(checkbox => {
        checkbox.addEventListener('change', async (e) => {
          const platformId = e.target.value;
          if (e.target.checked) {
            if (!whitelist.includes(platformId)) whitelist.push(platformId);
          } else {
            whitelist = whitelist.filter(id => id !== platformId);
          }
          await chrome.storage.local.set({ whitelist });
          Logger.debug('View', `白名单更新: ${whitelist.join(', ')}`);
        });
      });
    }
    
    // 渲染黑名单
    if (blacklistSelect) {
      let html = '';
      platforms.forEach(platform => {
        const isSelected = blacklist.includes(platform.id);
        html += `
          <label class="list-option ${isSelected ? 'selected' : ''}">
            <input type="checkbox" class="blacklist-checkbox" value="${platform.id}" 
                   ${isSelected ? 'checked' : ''}>
            <span>${platform.icon || '🤖'} ${platform.name}</span>
          </label>
        `;
      });
      blacklistSelect.innerHTML = html;
      
      // 绑定事件
      blacklistSelect.querySelectorAll('input').forEach(checkbox => {
        checkbox.addEventListener('change', async (e) => {
          const platformId = e.target.value;
          if (e.target.checked) {
            if (!blacklist.includes(platformId)) blacklist.push(platformId);
          } else {
            blacklist = blacklist.filter(id => id !== platformId);
          }
          await chrome.storage.local.set({ blacklist });
          Logger.debug('View', `黑名单更新: ${blacklist.join(', ')}`);
        });
      });
    }
    
    Logger.info('View', '✅ 黑白名单选择器渲染完成');
    
  } catch (error) {
    Logger.error('View', '❌ 渲染黑白名单选择器失败:', error);
    throw error;
  }
  
  Logger.exit('View', 'renderListSelectors');
}

function renderRulesList() {
  Logger.enter('View', 'renderRulesList');
  
  const rulesList = document.getElementById('rulesList');
  if (!rulesList) {
    Logger.warn('View', '⚠️ rulesList 元素不存在');
    return;
  }
  
  try {
    if (customRules.length === 0) {
      rulesList.innerHTML = `
        <div class="empty-state small">
          <p>暂无自定义规则</p>
        </div>
      `;
      return;
    }
    
    let html = '';
    customRules.forEach((rule, index) => {
      const typeLabels = {
        replace: '文本替换',
        prefix: '添加前缀',
        suffix: '添加后缀'
      };
      
      html += `
        <div class="rule-item">
          <div class="rule-info">
            <span class="rule-type">${typeLabels[rule.type] || rule.type}</span>
            <span class="rule-name">${escapeHtml(rule.name || '未命名规则')}</span>
          </div>
          <div class="rule-details">
            <span class="rule-pattern">${escapeHtml(rule.pattern || '')}</span>
            ${rule.replacement ? `<span class="rule-arrow">→</span><span class="rule-replacement">${escapeHtml(rule.replacement)}</span>` : ''}
          </div>
          <button class="icon-btn delete-rule-btn" data-index="${index}" title="删除规则">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      `;
    });
    
    rulesList.innerHTML = html;
    
    // 绑定删除按钮事件
    rulesList.querySelectorAll('.delete-rule-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const index = parseInt(btn.dataset.index);
        Logger.info('View', `删除规则 ${index}`);
        customRules.splice(index, 1);
        await chrome.storage.local.set({ customRules });
        renderRulesList();
      });
    });
    
    Logger.info('View', `✅ 规则列表渲染完成，共 ${customRules.length} 个规则`);
    
  } catch (error) {
    Logger.error('View', '❌ 渲染规则列表失败:', error);
  }
  
  Logger.exit('View', 'renderRulesList');
}

// ============================================
// 事件处理器
// ============================================

async function handleDistribute() {
  Logger.enter('Action', 'handleDistribute');
  
  try {
    // 1. 获取输入
    const promptInput = document.getElementById('promptInput');
    const promptText = promptInput?.value.trim() || '';
    
    Logger.debug('Action', `提示词内容长度: ${promptText.length}`);
    
    if (!promptText) {
      showStatus('请输入要分发的提示词！', true);
      Logger.warn('Action', '提示词为空，取消分发');
      return;
    }
    
    // 2. 获取选中的平台
    const selectedCheckboxes = document.querySelectorAll('#platformGrid input[type="checkbox"]:checked:not(:disabled)');
    Logger.debug('Action', `选中的平台数量: ${selectedCheckboxes.length}`);
    
    if (selectedCheckboxes.length === 0) {
      showStatus('请至少选择一个目标平台！', true);
      Logger.warn('Action', '未选择平台，取消分发');
      return;
    }
    
    // 3. 构建平台列表
    const selectedPlatforms = [];
    selectedCheckboxes.forEach(checkbox => {
      const platformId = checkbox.value;
      const platform = platforms.find(p => p.id === platformId);
      if (platform) {
        selectedPlatforms.push({
          id: platform.id,
          name: platform.name,
          url: platform.baseUrl
        });
      }
    });
    
    Logger.info('Action', `准备分发到 ${selectedPlatforms.length} 个平台: ${selectedPlatforms.map(p => p.id).join(', ')}`);
    
    // 4. 更新UI状态
    showStatus('正在分发...', false);
    const distributeBtn = document.getElementById('distributeBtn');
    if (distributeBtn) {
      distributeBtn.disabled = true;
      distributeBtn.innerHTML = '<span class="btn-icon">⏳</span><span class="btn-text">分发中...</span>';
    }
    
    // 5. 发送消息给 background
    Logger.info('Action', '发送分发请求到 background...');
    
    try {
      const response = await sendMessageWithTimeout({
        action: 'distributeQuestion',
        question: promptText,
        platforms: selectedPlatforms
      }, 60000); // 60秒超时
      
      Logger.debug('Action', '收到 background 响应:', response);
      
      if (response.error) {
        throw new Error(response.error);
      }
      
      const results = response.results || [];
      const successes = results.filter(r => r.success).length;
      const failures = results.length - successes;
      
      Logger.info('Action', `分发结果: ${successes}/${selectedPlatforms.length} 成功`);
      
      // 显示结果
      if (failures === 0) {
        showStatus(`✅ 成功分发到 ${successes} 个平台`, false);
      } else if (successes > 0) {
        showStatus(`⚠️ 部分成功：${successes}/${selectedPlatforms.length} 个平台`, true);
      } else {
        showStatus('❌ 分发失败', true);
      }
      
      // 保存选择
      await saveSelection(selectedPlatforms.map(p => p.id));
      
    } catch (sendError) {
      Logger.error('Action', '分发请求失败:', sendError);
      
      if (chrome.runtime.lastError) {
        showStatus(`❌ 分发失败: ${chrome.runtime.lastError.message}`, true);
      } else {
        showStatus(`❌ 分发失败: ${sendError.message}`, true);
      }
    } finally {
      // 恢复按钮状态
      if (distributeBtn) {
        distributeBtn.disabled = false;
        distributeBtn.innerHTML = '<span class="btn-icon">🚀</span><span class="btn-text">分发到选中平台</span>';
      }
    }
    
  } catch (error) {
    Logger.error('Action', '❌ handleDistribute 抛出异常:', error);
    showStatus('❌ 分发失败: ' + error.message, true);
  }
  
  Logger.exit('Action', 'handleDistribute');
}

function handleSelectAll() {
  Logger.enter('Action', 'handleSelectAll');
  
  try {
    const checkboxes = document.querySelectorAll('#platformGrid input[type="checkbox"]:not(:disabled)');
    Logger.debug('Action', `找到 ${checkboxes.length} 个可用的复选框`);
    
    let count = 0;
    checkboxes.forEach(checkbox => {
      checkbox.checked = true;
      const card = checkbox.closest('.platform-card');
      if (card) card.classList.add('selected');
      count++;
    });
    
    showStatus(`已选中 ${count} 个平台`, false);
    Logger.info('Action', `✅ 全选完成，共选中 ${count} 个平台`);
    
  } catch (error) {
    Logger.error('Action', '❌ 全选失败:', error);
    showStatus('全选失败: ' + error.message, true);
  }
  
  Logger.exit('Action', 'handleSelectAll');
}

function handleDeselectAll() {
  Logger.enter('Action', 'handleDeselectAll');
  
  try {
    const checkboxes = document.querySelectorAll('#platformGrid input[type="checkbox"]');
    Logger.debug('Action', `找到 ${checkboxes.length} 个复选框`);
    
    checkboxes.forEach(checkbox => {
      checkbox.checked = false;
      const card = checkbox.closest('.platform-card');
      if (card) card.classList.remove('selected');
    });
    
    showStatus('已取消所有选择', false);
    Logger.info('Action', '✅ 取消全选完成');
    
  } catch (error) {
    Logger.error('Action', '❌ 取消全选失败:', error);
  }
  
  Logger.exit('Action', 'handleDeselectAll');
}

function handleClearPrompt() {
  Logger.enter('Action', 'handleClearPrompt');
  
  try {
    // 清空输入框
    const promptInput = document.getElementById('promptInput');
    if (promptInput) {
      promptInput.value = '';
      // 触发输入事件更新字符计数
      promptInput.dispatchEvent(new Event('input'));
    }
    
    // 取消所有平台选择
    const checkboxes = document.querySelectorAll('#platformGrid input[type="checkbox"]');
    checkboxes.forEach(checkbox => {
      checkbox.checked = false;
      const card = checkbox.closest('.platform-card');
      if (card) card.classList.remove('selected');
    });
    
    showStatus('已清空输入和选择', false);
    Logger.info('Action', '✅ 清空完成');
    
  } catch (error) {
    Logger.error('Action', '❌ 清空失败:', error);
  }
  
  Logger.exit('Action', 'handleClearPrompt');
}

function handleFilterTemplates(category) {
  Logger.enter('Action', 'handleFilterTemplates', { category });
  
  try {
    // 更新按钮样式
    const filterBtns = document.querySelectorAll('.filter-btn');
    filterBtns.forEach(btn => {
      if (btn.dataset.category === category) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
    
    // 重新渲染列表
    renderTemplatesList(category);
    
  } catch (error) {
    Logger.error('Action', '❌ 过滤模板失败:', error);
  }
  
  Logger.exit('Action', 'handleFilterTemplates');
}

async function handleSaveTemplate() {
  Logger.enter('Action', 'handleSaveTemplate');
  
  try {
    const nameInput = document.getElementById('templateName');
    const contentInput = document.getElementById('templateContent');
    const categorySelect = document.getElementById('templateCategory');
    
    const name = nameInput?.value.trim();
    const content = contentInput?.value.trim();
    const category = categorySelect?.value || '通用';
    
    Logger.debug('Action', `模板名称: ${name}, 分类: ${category}, 内容长度: ${content?.length || 0}`);
    
    if (!name || !content) {
      showStatus('请输入模板名称和内容！', true);
      Logger.warn('Action', '模板名称或内容为空');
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
    Logger.info('Action', `✅ 模板保存成功: ${name}`);
    
    // 清空输入
    if (nameInput) nameInput.value = '';
    if (contentInput) contentInput.value = '';
    
    // 重新渲染列表
    renderTemplatesList();
    
  } catch (error) {
    Logger.error('Action', '❌ 保存模板失败:', error);
    showStatus('保存模板失败: ' + error.message, true);
  }
  
  Logger.exit('Action', 'handleSaveTemplate');
}

function handleUseTemplate(templateId) {
  Logger.enter('Action', 'handleUseTemplate', { templateId });
  
  try {
    const template = promptTemplates.find(t => t.id === templateId);
    if (!template) {
      Logger.error('Action', `模板 ${templateId} 不存在`);
      showStatus('模板不存在', true);
      return;
    }
    
    Logger.debug('Action', `找到模板: ${template.name}`);
    
    // 切换回主视图
    renderMainView();
    
    // 填充输入框
    setTimeout(() => {
      const promptInput = document.getElementById('promptInput');
      if (promptInput) {
        promptInput.value = template.content;
        // 触发输入事件更新字符计数
        promptInput.dispatchEvent(new Event('input'));
        showStatus(`已加载模板: ${template.name}`, false);
        Logger.info('Action', `✅ 已加载模板: ${template.name}`);
      }
    }, 100);
    
  } catch (error) {
    Logger.error('Action', '❌ 使用模板失败:', error);
    showStatus('使用模板失败: ' + error.message, true);
  }
  
  Logger.exit('Action', 'handleUseTemplate');
}

async function handleDeleteTemplate(templateId) {
  Logger.enter('Action', 'handleDeleteTemplate', { templateId });
  
  try {
    const template = promptTemplates.find(t => t.id === templateId);
    if (!confirm(`确定要删除模板 "${template?.name || templateId}" 吗？`)) {
      Logger.info('Action', '用户取消删除');
      return;
    }
    
    promptTemplates = promptTemplates.filter(t => t.id !== templateId);
    await chrome.storage.local.set({ promptTemplates });
    
    showStatus('✅ 模板已删除', false);
    Logger.info('Action', `✅ 模板已删除: ${templateId}`);
    
    // 重新渲染列表
    renderTemplatesList();
    
  } catch (error) {
    Logger.error('Action', '❌ 删除模板失败:', error);
    showStatus('删除模板失败: ' + error.message, true);
  }
  
  Logger.exit('Action', 'handleDeleteTemplate');
}

function handleAddRule() {
  Logger.enter('Action', 'handleAddRule');
  
  try {
    const ruleType = document.getElementById('ruleType')?.value || 'replace';
    const rulePattern = document.getElementById('rulePattern')?.value.trim();
    const ruleReplacement = document.getElementById('ruleReplacement')?.value.trim() || '';
    
    Logger.debug('Action', `规则类型: ${ruleType}, 模式: ${rulePattern}, 替换: ${ruleReplacement}`);
    
    if (!rulePattern) {
      showStatus('请输入规则内容！', true);
      Logger.warn('Action', '规则内容为空');
      return;
    }
    
    // 生成规则名称
    let ruleName = '';
    switch (ruleType) {
      case 'replace':
        ruleName = `替换: ${rulePattern.substring(0, 20)}`;
        break;
      case 'prefix':
        ruleName = `前缀: ${rulePattern.substring(0, 20)}`;
        break;
      case 'suffix':
        ruleName = `后缀: ${rulePattern.substring(0, 20)}`;
        break;
    }
    
    const rule = {
      id: Date.now().toString(),
      name: ruleName,
      type: ruleType,
      pattern: rulePattern,
      replacement: ruleReplacement,
      createdAt: new Date().toISOString()
    };
    
    customRules.push(rule);
    chrome.storage.local.set({ customRules });
    
    showStatus('✅ 规则已添加', false);
    Logger.info('Action', `✅ 规则已添加: ${ruleName}`);
    
    // 清空输入
    const patternInput = document.getElementById('rulePattern');
    const replacementInput = document.getElementById('ruleReplacement');
    if (patternInput) patternInput.value = '';
    if (replacementInput) replacementInput.value = '';
    
    // 重新渲染列表
    renderRulesList();
    
  } catch (error) {
    Logger.error('Action', '❌ 添加规则失败:', error);
    showStatus('添加规则失败: ' + error.message, true);
  }
  
  Logger.exit('Action', 'handleAddRule');
}

// ============================================
// 辅助函数
// ============================================

function showStatus(message, isError = false) {
  Logger.enter('UI', 'showStatus', { message, isError });
  
  try {
    const statusText = document.getElementById('statusText');
    const statusStats = document.getElementById('statusStats');
    const statusProgress = document.getElementById('statusProgress');
    
    if (statusText) {
      statusText.textContent = message;
      statusText.className = 'status-text';
      if (isError) {
        statusText.classList.add('error');
      } else {
        statusText.classList.add('success');
      }
    }
    
    // 5秒后清除状态
    setTimeout(() => {
      if (statusText && statusText.textContent === message) {
        statusText.textContent = '就绪';
        statusText.className = 'status-text';
      }
    }, 5000);
    
  } catch (error) {
    Logger.error('UI', 'showStatus 出错:', error);
  }
  
  Logger.exit('UI', 'showStatus');
}

function showErrorToUser(message) {
  Logger.enter('UI', 'showErrorToUser', { message });
  
  // 显示在状态区域
  showStatus('❌ ' + message, true);
  
  // 也可以添加一个临时的错误提示框
  const errorDiv = document.createElement('div');
  errorDiv.style.cssText = `
    position: fixed;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    background: #e74c3c;
    color: white;
    padding: 10px 20px;
    border-radius: 6px;
    font-size: 12px;
    z-index: 99999;
    box-shadow: 0 4px 12px rgba(231, 76, 60, 0.4);
    max-width: 90%;
    text-align: center;
  `;
  errorDiv.textContent = message;
  document.body.appendChild(errorDiv);
  
  setTimeout(() => {
    if (errorDiv.parentNode) {
      errorDiv.remove();
    }
  }, 5000);
  
  Logger.exit('UI', 'showErrorToUser');
}

async function saveSelection(selectedPlatformIds) {
  Logger.enter('Storage', 'saveSelection', { selectedPlatformIds });
  
  try {
    await chrome.storage.local.set({ lastSelectedPlatforms: selectedPlatformIds });
    Logger.debug('Storage', `已保存选择: ${selectedPlatformIds.join(', ')}`);
  } catch (error) {
    Logger.warn('Storage', '保存选择失败:', error);
  }
  
  Logger.exit('Storage', 'saveSelection');
}

async function loadSavedSelection() {
  Logger.enter('Storage', 'loadSavedSelection');
  
  try {
    const result = await chrome.storage.local.get('lastSelectedPlatforms');
    const savedIds = result.lastSelectedPlatforms || [];
    
    Logger.debug('Storage', `加载到保存的选择: ${savedIds.join(', ')}`);
    
    let count = 0;
    savedIds.forEach(id => {
      const checkbox = document.getElementById(`chk-${id}`);
      if (checkbox && !checkbox.disabled) {
        checkbox.checked = true;
        const card = checkbox.closest('.platform-card');
        if (card) card.classList.add('selected');
        count++;
      }
    });
    
    Logger.info('Storage', `✅ 已恢复 ${count} 个平台的选择`);
    
  } catch (error) {
    Logger.warn('Storage', '加载选择失败:', error);
  }
  
  Logger.exit('Storage', 'loadSavedSelection');
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// 全局错误捕获
window.onerror = function(message, source, lineno, colno, error) {
  Logger.error('Global', `未捕获的错误: ${message}`, {
    source,
    lineno,
    colno,
    error: error?.stack
  });
  return false;
};

window.addEventListener('unhandledrejection', function(event) {
  Logger.error('Global', '未处理的 Promise 拒绝:', event.reason);
});

Logger.info('Global', '✅ popup.js 加载完成，等待 DOMContentLoaded');
