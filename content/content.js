// Content Script for AI Prompt Distributor
// 内容脚本：在AI平台页面运行，负责填充输入框和UI交互

let currentPlatform = null;
let platformAdapter = null;
let isInitialized = false;
let uiManager = null;
let promptTemplates = [];
let shortcutSettings = {};
let customRules = [];
let autoShowUI = true;

// ============================================
// 尽早设置消息监听器 - 确保 background 能 ping 通
// 这是修复 "Receiving end does not exist" 错误的关键
// ============================================
(function setupEarlyMessageListeners() {
  console.log('[AI-Prompt-Distributor][EARLY] Setting up message listeners...');
  
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    try {
      console.log('[AI-Prompt-Distributor][EARLY] Received message action:', message.action);
      
      switch (message.action) {
        case 'ping':
          console.log('[AI-Prompt-Distributor][EARLY] Responding to ping');
          sendResponse({ 
            status: 'alive', 
            message: 'Content script is running',
            isInitialized: isInitialized,
            hasPlatformAdapter: !!platformAdapter,
            hasUIManager: !!uiManager
          });
          return false;
          
        case 'fillQuestion':
          console.log('[AI-Prompt-Distributor][EARLY] fillQuestion request');
          if (platformAdapter) {
            console.log('[AI-Prompt-Distributor][EARLY] platformAdapter exists, calling fillQuestion...');
            platformAdapter.fillQuestion(message.question)
              .then(result => {
                console.log('[AI-Prompt-Distributor][EARLY] fillQuestion result:', result);
                try {
                  sendResponse(result);
                } catch (e) {
                  console.error('[AI-Prompt-Distributor][EARLY] Error sending response:', e);
                }
              })
              .catch(error => {
                console.error('[AI-Prompt-Distributor][EARLY] fillQuestion failed:', error);
                try {
                  sendResponse({ success: false, error: error.message || 'Unknown error' });
                } catch (e) {}
              });
            return true; // 保持消息通道开放
          } else {
            console.warn('[AI-Prompt-Distributor][EARLY] platformAdapter not ready yet');
            try {
              sendResponse({ 
                success: false, 
                error: 'Content script initializing, please try again in a moment' 
              });
            } catch (e) {}
            return false;
          }
          
        case 'refreshAutoShowUI':
          console.log('[AI-Prompt-Distributor][EARLY] refreshAutoShowUI request');
          if (typeof handleRefreshAutoShowUI === 'function') {
            handleRefreshAutoShowUI();
          }
          try {
            sendResponse({ status: 'UI refreshed' });
          } catch (e) {}
          return false;
          
        default:
          console.log('[AI-Prompt-Distributor][EARLY] Unknown message action:', message.action);
          try {
            sendResponse({ status: 'unknown action' });
          } catch (e) {}
          return false;
      }
    } catch (error) {
      console.error('[AI-Prompt-Distributor][EARLY] Error in message handler:', error);
      try {
        sendResponse({ success: false, error: error.message || 'Message handler error' });
      } catch (e) {}
      return false;
    }
  });
  
  console.log('[AI-Prompt-Distributor][EARLY] Message listeners set up successfully');
})();

// 平台配置
const PLATFORM_CONFIGS = {
  chatgpt: {
    id: 'chatgpt',
    name: 'ChatGPT',
    selectors: {
      input: 'textarea[data-id="root"], textarea.ChatPrompt_textarea__K8YXz, #prompt-textarea, textarea[placeholder*="Send a message"], textarea[placeholder*="发送消息"], form textarea, div[role="textbox"], div[contenteditable="true"]',
      submit: 'button[data-testid="send-button"], button[aria-label="Send message"], button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: true
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    selectors: {
      input: '.claude-textarea, textarea[placeholder*="Message Claude"], textarea[placeholder*="发送消息"], textarea[placeholder*="Send a message"], div[contenteditable="true"], div[role="textbox"], .ProseMirror, #prompt-textarea, textarea.Message_textarea__Pzef0, textarea.message-input',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  },
  kimi: {
    id: 'kimi',
    name: 'Kimi',
    selectors: {
      input: 'div.chat-input-editor[contenteditable="true"], textarea[placeholder*="输入"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'contenteditable',
    specialHandling: true
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    selectors: {
      input: 'textarea[data-id="chat-input"], textarea[placeholder], textarea, div[contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: true
  },
  tongyi: {
    id: 'tongyi',
    name: '通义千问',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  },
  chatglm: {
    id: 'chatglm',
    name: '智谱清言',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  },
  doubao: {
    id: 'doubao',
    name: '豆包',
    selectors: {
      input: 'textarea[data-testid="chat_input_input"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'textarea',
    specialHandling: false
  },
  yuanbao: {
    id: 'yuanbao',
    name: '元宝',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  },
  baidu: {
    id: 'baidu',
    name: '文心一言',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  },
  metaso: {
    id: 'metaso',
    name: '秘塔AI',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  },
  bing: {
    id: 'bing',
    name: 'Bing Copilot',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  },
  bard: {
    id: 'bard',
    name: 'Gemini',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    specialHandling: false
  }
};

// URL到平台ID的映射
const URL_PLATFORM_MAP = {
  'chat.openai.com': 'chatgpt',
  'chatgpt.com': 'chatgpt',
  'claude.ai': 'claude',
  'www.kimi.com': 'kimi',
  'kimi.moonshot.cn': 'kimi',
  'chat.deepseek.com': 'deepseek',
  'www.tongyi.com': 'tongyi',
  'tongyi.aliyun.com': 'tongyi',
  'chatglm.cn': 'chatglm',
  'www.doubao.com': 'doubao',
  'doubao.com': 'doubao',
  'yuanbao.tencent.com': 'yuanbao',
  'chat.baidu.com': 'baidu',
  'yiyan.baidu.com': 'baidu',
  'metaso.cn': 'metaso',
  'www.bing.com': 'bing',
  'copilot.microsoft.com': 'bing',
  'bard.google.com': 'bard',
  'gemini.google.com': 'bard'
};

// 检测当前平台
function detectCurrentPlatform() {
  const currentUrl = window.location.href;
  
  for (const [domain, platformId] of Object.entries(URL_PLATFORM_MAP)) {
    if (currentUrl.includes(domain)) {
      return PLATFORM_CONFIGS[platformId] || null;
    }
  }
  
  return null;
}

// DOM工具类
const DOMUtils = {
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  async waitForElement(selector, timeout = 15000, parent = document) {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      
      const checkElement = () => {
        const element = parent.querySelector(selector);
        if (element) {
          resolve(element);
          return;
        }
        
        if (Date.now() - startTime > timeout) {
          reject(new Error(`Element not found: ${selector}`));
          return;
        }
        
        setTimeout(checkElement, 100);
      };
      
      checkElement();
    });
  },

  async waitForAnyElement(selectors, timeout = 15000) {
    const selectorArray = typeof selectors === 'string' ? selectors.split(',').map(s => s.trim()) : selectors;
    
    for (const selector of selectorArray) {
      try {
        const element = await this.waitForElement(selector, timeout / selectorArray.length);
        if (element) return element;
      } catch (e) {
        continue;
      }
    }
    
    throw new Error('No elements found from selectors');
  },

  getElementText(element) {
    if (!element) return '';
    if (element.tagName.toLowerCase() === 'input' || element.tagName.toLowerCase() === 'textarea') {
      return element.value || '';
    }
    return element.innerText || element.textContent || '';
  },

  triggerInputEvents(element) {
    const events = ['input', 'change', 'keyup', 'blur'];
    events.forEach(eventType => {
      element.dispatchEvent(new Event(eventType, { bubbles: true }));
    });
  },

  simulateKeyPress(element, key) {
    const eventOptions = {
      bubbles: true,
      cancelable: true,
      key: key,
      code: key === 'Enter' ? 'Enter' : key
    };
    
    element.dispatchEvent(new KeyboardEvent('keydown', eventOptions));
    element.dispatchEvent(new KeyboardEvent('keypress', eventOptions));
    element.dispatchEvent(new KeyboardEvent('keyup', eventOptions));
  },

  async retryWithDelay(fn, maxAttempts = 3, delay = 1000) {
    let lastError;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        Logger.warn('DOM', `Attempt ${attempt}/${maxAttempts} failed:`, error.message);
        
        if (attempt < maxAttempts) {
          await this.delay(delay * attempt);
        }
      }
    }
    
    throw lastError;
  },

  fillInput(element, text, strategy = 'auto') {
    if (!element || !text) return false;
    
    element.focus();
    
    if (strategy === 'auto') {
      if (element.tagName.toLowerCase() === 'textarea' || element.tagName.toLowerCase() === 'input') {
        strategy = 'value';
      } else if (element.contentEditable === 'true') {
        strategy = 'contenteditable';
      } else {
        strategy = 'innerText';
      }
    }
    
    try {
      switch (strategy) {
        case 'value':
          element.value = text;
          this.triggerInputEvents(element);
          break;
          
        case 'innerText':
          element.innerText = text;
          this.triggerInputEvents(element);
          break;
          
        case 'contenteditable':
          element.innerHTML = '<p><br></p>';
          
          const selection = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(element);
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
          
          document.execCommand('insertText', false, text);
          this.triggerInputEvents(element);
          break;
          
        default:
          element.value = text;
          this.triggerInputEvents(element);
      }
      
      return true;
    } catch (error) {
      Logger.error('DOM', 'Fill input failed:', error);
      return false;
    }
  }
};

// 日志工具 - 修复版本：避免 this 绑定问题和参数处理
const Logger = (function() {
  const LEVELS = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };
  let currentLevel = 1;
  const PREFIX = '[AI-Prompt-Distributor]';

  function formatMessage(level, context, message) {
    try {
      const timestamp = new Date().toISOString().substr(11, 12);
      const safeMessage = message !== undefined ? String(message) : '(undefined message)';
      return `${PREFIX}[${timestamp}][${level}][${context}] ${safeMessage}`;
    } catch (e) {
      return `${PREFIX}[FORMAT_ERROR] level=${level} context=${context}`;
    }
  }

  function safeArgs(args) {
    try {
      if (!args || args.length === 0) return [];
      return args.map(arg => {
        if (arg === undefined) return '(undefined)';
        if (arg === null) return '(null)';
        try {
          if (arg instanceof Error) {
          }
          return arg;
        } catch (e) {
          return '(unserializable object)';
        }
      });
    } catch (e) {
      return ['(args processing error)'];
    }
  }

  return {
    debug: function(context, message, ...args) {
      if (currentLevel <= LEVELS.DEBUG) {
        try {
          const formatted = formatMessage('DEBUG', context, message);
          const safe = safeArgs(args);
          if (safe.length > 0) {
            console.debug(formatted, ...safe);
          } else {
            console.debug(formatted);
          }
        } catch (e) {
          console.debug(`${PREFIX}[LOG_ERROR] Debug logging failed:`, e);
        }
      }
    },

    info: function(context, message, ...args) {
      if (currentLevel <= LEVELS.INFO) {
        try {
          const formatted = formatMessage('INFO', context, message);
          const safe = safeArgs(args);
          if (safe.length > 0) {
            console.info(formatted, ...safe);
          } else {
            console.info(formatted);
          }
        } catch (e) {
          console.info(`${PREFIX}[LOG_ERROR] Info logging failed:`, e);
        }
      }
    },

    warn: function(context, message, ...args) {
      if (currentLevel <= LEVELS.WARN) {
        try {
          const formatted = formatMessage('WARN', context, message);
          const safe = safeArgs(args);
          if (safe.length > 0) {
            console.warn(formatted, ...safe);
          } else {
            console.warn(formatted);
          }
        } catch (e) {
          console.warn(`${PREFIX}[LOG_ERROR] Warn logging failed:`, e);
        }
      }
    },

    error: function(context, message, ...args) {
      if (currentLevel <= LEVELS.ERROR) {
        try {
          const formatted = formatMessage('ERROR', context, message);
          const safe = safeArgs(args);
          if (safe.length > 0) {
            console.error(formatted, ...safe);
          } else {
            console.error(formatted);
          }
        } catch (e) {
          console.error(`${PREFIX}[LOG_ERROR] Error logging failed:`, e);
        }
      }
    }
  };
})();

// 平台适配器基类
class PlatformAdapter {
  constructor(config) {
    this.config = config;
    this.logger = Logger;
  }

  async fillQuestion(question) {
    try {
      const inputElement = await this.findInputElement();
      
      if (!inputElement) {
        throw new Error('Input element not found');
      }
      
      const currentText = DOMUtils.getElementText(inputElement).trim();
      if (currentText === question.trim()) {
        this.logger.info('Adapter', 'Question already filled, skipping');
        return { success: true };
      }
      
      // 应用自定义规则
      const processedQuestion = this.applyCustomRules(question);
      
      const success = await this.fillInputElement(inputElement, processedQuestion);
      
      if (!success) {
        throw new Error('Failed to fill input element');
      }
      
      this.logger.info('Adapter', `Question filled successfully for ${this.config.name}`);
      return { success: true };
      
    } catch (error) {
      this.logger.error('Adapter', `Failed to fill question for ${this.config.name}:`, error);
      return { success: false, error: error.message };
    }
  }

  async findInputElement() {
    const selectors = this.config.selectors.input.split(',').map(s => s.trim());
    
    try {
      return await DOMUtils.waitForAnyElement(selectors, 15000);
    } catch (error) {
      // 尝试通用选择器
      const fallbackSelectors = [
        'textarea',
        'input[type="text"]',
        'div[contenteditable="true"]',
        '[role="textbox"]'
      ];
      
      try {
        return await DOMUtils.waitForAnyElement(fallbackSelectors, 5000);
      } catch (e) {
        return null;
      }
    }
  }

  async fillInputElement(element, text) {
    const strategy = this.config.fillStrategy;
    
    // 清空内容
    element.focus();
    
    if (element.tagName.toLowerCase() === 'textarea' || element.tagName.toLowerCase() === 'input') {
      element.value = '';
    } else if (element.contentEditable === 'true') {
      element.innerHTML = '<p><br></p>';
    } else {
      element.innerText = '';
    }
    
    DOMUtils.triggerInputEvents(element);
    await DOMUtils.delay(100);
    
    // Kimi特殊处理
    if (this.config.specialHandling && this.config.id === 'kimi') {
      return this.fillKimi(element, text);
    }
    
    // DeepSeek特殊处理
    if (this.config.specialHandling && this.config.id === 'deepseek') {
      return this.fillDeepSeek(element, text);
    }
    
    // ChatGPT特殊处理
    if (this.config.specialHandling && this.config.id === 'chatgpt') {
      return this.fillChatGPT(element, text);
    }
    
    // 通用填充
    const success = DOMUtils.fillInput(element, text, strategy);
    
    if (success) {
      await DOMUtils.delay(200);
    }
    
    return success;
  }

  async fillKimi(element, text) {
    element.focus();
    
    element.innerHTML = '<p><br></p>';
    await DOMUtils.delay(100);
    
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    
    document.execCommand('insertText', false, text);
    
    DOMUtils.triggerInputEvents(element);
    
    await DOMUtils.delay(200);
    
    return true;
  }

  async fillDeepSeek(element, text) {
    element.focus();
    
    if (element.tagName.toLowerCase() === 'textarea') {
      element.value = text;
    } else {
      element.innerText = text;
    }
    
    DOMUtils.triggerInputEvents(element);
    
    await DOMUtils.delay(200);
    
    return true;
  }

  async fillChatGPT(element, text) {
    const success = DOMUtils.fillInput(element, text, 'auto');
    
    if (success) {
      await DOMUtils.delay(500);
      
      // 尝试点击发送按钮
      const sendButton = document.querySelector('button[data-testid="send-button"], button[aria-label="Send message"], button[type="submit"]');
      if (sendButton && !sendButton.disabled) {
        try {
          sendButton.click();
          this.logger.info('Adapter', 'Clicked send button for ChatGPT');
        } catch (e) {
          DOMUtils.simulateKeyPress(element, 'Enter');
        }
      }
    }
    
    return success;
  }

  applyCustomRules(text) {
    if (!customRules || customRules.length === 0) {
      return text;
    }
    
    let processedText = text;
    
    for (const rule of customRules) {
      if (rule.type === 'replace' && rule.pattern) {
        try {
          // 简单文本替换
          const pattern = rule.pattern.split('|||')[0];
          const replacement = rule.pattern.split('|||')[1] || '';
          
          if (pattern && replacement) {
            processedText = processedText.replace(new RegExp(pattern, 'g'), replacement);
          }
        } catch (e) {
          this.logger.warn('Adapter', 'Failed to apply custom rule:', e);
        }
      }
    }
    
    return processedText;
  }
}

// UI管理器 - 浮动面板
class UIManager {
  constructor() {
    this.uiContainer = null;
    this.isVisible = false;
    this.position = { x: 20, y: 20 };
    this.isDragging = false;
    this.dragOffset = { x: 0, y: 0 };
  }

  async init() {
    try {
      const shouldShow = await this.shouldShowUI();
      
      if (!shouldShow) {
        this.logger.debug('UI', 'UI display disabled');
        return false;
      }
      
      setTimeout(() => {
        this.injectUI();
      }, 1500);
      
      return true;
    } catch (error) {
      this.logger.error('UI', 'Failed to initialize UI manager:', error);
      return false;
    }
  }

  async shouldShowUI() {
    try {
      const result = await chrome.storage.sync.get({ autoShowUI: true });
      autoShowUI = result.autoShowUI;
      return autoShowUI;
    } catch (error) {
      return true;
    }
  }

  async loadSettings() {
    try {
      const result = await chrome.storage.local.get([
        'promptTemplates', 'shortcutSettings', 'customRules'
      ]);
      
      promptTemplates = result.promptTemplates || [];
      shortcutSettings = result.shortcutSettings || {
        quickFill: 'Alt+Q',
        distribute: 'Alt+Shift+Q',
        showPanel: 'Alt+W'
      };
      customRules = result.customRules || [];
      
      this.logger.info('UI', 'Settings loaded');
    } catch (error) {
      this.logger.error('UI', 'Failed to load settings:', error);
    }
  }

  injectUI() {
    if (this.uiContainer) return;
    
    try {
      this.uiContainer = document.createElement('div');
      this.uiContainer.className = 'ai-prompt-distributor-ui';
      this.uiContainer.innerHTML = this.createUIHTML();
      
      document.body.appendChild(this.uiContainer);
      this.injectStyles();
      this.bindEvents();
      
      setTimeout(() => {
        this.showUI();
      }, 300);
      
      this.logger.info('UI', 'Floating UI injected successfully');
    } catch (error) {
      this.logger.error('UI', 'Failed to inject UI:', error);
    }
  }

  createUIHTML() {
    const platformName = currentPlatform?.name || 'AI平台';
    const platformColor = currentPlatform?.id === 'kimi' ? '#6e48aa' : 
                         currentPlatform?.id === 'deepseek' ? '#009688' :
                         currentPlatform?.id === 'chatgpt' ? '#10a37f' :
                         currentPlatform?.id === 'claude' ? '#d97706' : '#6e48aa';
    
    return `
      <div class="apd-floating-panel" style="right: ${this.position.x}px; top: ${this.position.y}px;">
        <div class="apd-header" style="background: linear-gradient(135deg, ${platformColor}, ${platformColor}dd);">
          <div class="apd-header-content">
            <span class="apd-platform-indicator"></span>
            <span class="apd-title">AI提示词分发器</span>
            <span class="apd-platform-name">${platformName}</span>
          </div>
          <div class="apd-header-actions">
            <button class="apd-btn apd-btn-minimize" title="最小化">−</button>
            <button class="apd-btn apd-btn-close" title="关闭">×</button>
          </div>
        </div>
        
        <div class="apd-content">
          <div class="apd-input-section">
            <textarea class="apd-textarea" placeholder="输入提示词，按Enter发送，Shift+Enter换行..."></textarea>
            <div class="apd-input-footer">
              <div class="apd-char-count">0 字符</div>
              <div class="apd-input-hint">提示: 可以使用快捷键 ${shortcutSettings.quickFill || 'Alt+Q'} 快速填充</div>
            </div>
          </div>
          
          <div class="apd-action-section">
            <button class="apd-btn apd-btn-primary apd-btn-fill">填充</button>
            <button class="apd-btn apd-btn-secondary apd-btn-templates">📋 模板</button>
          </div>
          
          <div class="apd-status-bar">
            <span class="apd-status-text"></span>
          </div>
          
          <div class="apd-templates-panel" style="display: none;">
            <div class="apd-templates-header">
              <span class="apd-templates-title">选择模板</span>
              <button class="apd-btn apd-btn-close-templates">×</button>
            </div>
            <div class="apd-templates-list">
              ${this.renderTemplatesList()}
            </div>
          </div>
        </div>
        
        <div class="apd-minimized" style="display: none;">
          <button class="apd-btn apd-btn-expand" title="展开面板">
            <span class="apd-expand-icon">🚀</span>
          </button>
        </div>
      </div>
    `;
  }

  renderTemplatesList() {
    if (!promptTemplates || promptTemplates.length === 0) {
      return '<div class="apd-empty-templates">暂无保存的模板<br><span style="font-size: 11px; color: #999;">在插件弹窗中添加模板</span></div>';
    }
    
    return promptTemplates.map(template => `
      <div class="apd-template-item" data-id="${template.id}" data-content="${this.escapeHtml(template.content)}">
        <div class="apd-template-name">${this.escapeHtml(template.name)}</div>
        <div class="apd-template-preview">${this.escapeHtml(template.content.substring(0, 40))}${template.content.length > 40 ? '...' : ''}</div>
      </div>
    `).join('');
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  injectStyles() {
    if (document.getElementById('ai-prompt-distributor-styles-content')) return;
    
    const styleElement = document.createElement('style');
    styleElement.id = 'ai-prompt-distributor-styles-content';
    styleElement.textContent = `
      .ai-prompt-distributor-ui {
        position: fixed;
        z-index: 999999;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        font-size: 13px;
        color: #333;
        pointer-events: none;
      }
      
      .apd-floating-panel {
        position: fixed;
        width: 320px;
        background: white;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.15);
        border: 1px solid rgba(0, 0, 0, 0.1);
        overflow: hidden;
        pointer-events: auto;
        animation: apdSlideIn 0.3s ease;
      }
      
      @keyframes apdSlideIn {
        from {
          opacity: 0;
          transform: translateY(-10px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      
      .apd-header {
        padding: 10px 12px;
        color: white;
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: grab;
        user-select: none;
      }
      
      .apd-header:active {
        cursor: grabbing;
      }
      
      .apd-header-content {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .apd-platform-indicator {
        width: 8px;
        height: 8px;
        background: rgba(255, 255, 255, 0.9);
        border-radius: 50%;
        animation: apdPulse 2s ease-in-out infinite;
      }
      
      @keyframes apdPulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
      }
      
      .apd-title {
        font-weight: 600;
        font-size: 13px;
      }
      
      .apd-platform-name {
        font-size: 11px;
        opacity: 0.8;
        background: rgba(255, 255, 255, 0.2);
        padding: 2px 8px;
        border-radius: 10px;
      }
      
      .apd-header-actions {
        display: flex;
        gap: 4px;
      }
      
      .apd-btn {
        background: none;
        border: none;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 4px;
        font-size: 14px;
        color: rgba(255, 255, 255, 0.9);
        transition: background 0.2s;
        line-height: 1;
      }
      
      .apd-btn:hover {
        background: rgba(255, 255, 255, 0.2);
      }
      
      .apd-content {
        padding: 12px;
      }
      
      .apd-input-section {
        margin-bottom: 12px;
      }
      
      .apd-textarea {
        width: 100%;
        min-height: 80px;
        max-height: 150px;
        padding: 10px;
        border: 1px solid #e0e0e0;
        border-radius: 8px;
        resize: vertical;
        font-family: inherit;
        font-size: 13px;
        line-height: 1.5;
        transition: border-color 0.2s, box-shadow 0.2s;
        box-sizing: border-box;
      }
      
      .apd-textarea:focus {
        outline: none;
        border-color: #6e48aa;
        box-shadow: 0 0 0 3px rgba(110, 72, 170, 0.1);
      }
      
      .apd-input-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 6px;
        font-size: 11px;
        color: #999;
      }
      
      .apd-action-section {
        display: flex;
        gap: 8px;
        margin-bottom: 8px;
      }
      
      .apd-btn-primary {
        flex: 1;
        background: linear-gradient(135deg, #6e48aa, #9d50bb);
        color: white;
        padding: 10px 16px;
        border-radius: 8px;
        font-weight: 500;
        transition: transform 0.2s, box-shadow 0.2s;
      }
      
      .apd-btn-primary:hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(110, 72, 170, 0.3);
        background: linear-gradient(135deg, #6e48aa, #9d50bb);
      }
      
      .apd-btn-secondary {
        padding: 10px 12px;
        border: 1px solid #e0e0e0;
        border-radius: 8px;
        color: #333;
        transition: border-color 0.2s;
      }
      
      .apd-btn-secondary:hover {
        border-color: #6e48aa;
        background: rgba(110, 72, 170, 0.05);
      }
      
      .apd-status-bar {
        min-height: 20px;
        padding: 4px 0;
      }
      
      .apd-status-text {
        font-size: 11px;
        color: #666;
      }
      
      .apd-status-text.success {
        color: #2ecc71;
      }
      
      .apd-status-text.error {
        color: #e74c3c;
      }
      
      .apd-templates-panel {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: white;
        border-radius: 12px;
        z-index: 10;
        padding: 12px;
      }
      
      .apd-templates-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 12px;
        padding-bottom: 8px;
        border-bottom: 1px solid #f0f0f0;
      }
      
      .apd-templates-title {
        font-weight: 600;
        font-size: 13px;
        color: #333;
      }
      
      .apd-btn-close-templates {
        color: #999;
        padding: 0;
        font-size: 16px;
      }
      
      .apd-templates-list {
        max-height: 200px;
        overflow-y: auto;
      }
      
      .apd-template-item {
        padding: 10px;
        border: 1px solid #f0f0f0;
        border-radius: 8px;
        margin-bottom: 8px;
        cursor: pointer;
        transition: all 0.2s;
      }
      
      .apd-template-item:hover {
        border-color: #6e48aa;
        background: rgba(110, 72, 170, 0.05);
      }
      
      .apd-template-name {
        font-weight: 500;
        font-size: 12px;
        color: #333;
        margin-bottom: 4px;
      }
      
      .apd-template-preview {
        font-size: 11px;
        color: #999;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      
      .apd-empty-templates {
        text-align: center;
        padding: 30px;
        color: #999;
        font-size: 12px;
      }
      
      .apd-minimized {
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 1000000;
      }
      
      .apd-btn-expand {
        width: 50px;
        height: 50px;
        border-radius: 50%;
        background: linear-gradient(135deg, #6e48aa, #9d50bb);
        color: white;
        font-size: 20px;
        box-shadow: 0 4px 16px rgba(110, 72, 170, 0.4);
        transition: transform 0.2s;
      }
      
      .apd-btn-expand:hover {
        transform: scale(1.1);
      }
      
      .apd-expand-icon {
        display: flex;
        align-items: center;
        justify-content: center;
      }
    `;
    
    document.head.appendChild(styleElement);
  }

  bindEvents() {
    if (!this.uiContainer) return;
    
    const minimizeBtn = this.uiContainer.querySelector('.apd-btn-minimize');
    const closeBtn = this.uiContainer.querySelector('.apd-btn-close');
    const fillBtn = this.uiContainer.querySelector('.apd-btn-fill');
    const templatesBtn = this.uiContainer.querySelector('.apd-btn-templates');
    const textarea = this.uiContainer.querySelector('.apd-textarea');
    const header = this.uiContainer.querySelector('.apd-header');
    const panel = this.uiContainer.querySelector('.apd-floating-panel');
    const closeTemplatesBtn = this.uiContainer.querySelector('.apd-btn-close-templates');
    const templatesPanel = this.uiContainer.querySelector('.apd-templates-panel');
    const expandBtn = this.uiContainer.querySelector('.apd-btn-expand');
    
    if (minimizeBtn) {
      minimizeBtn.addEventListener('click', () => this.minimizeUI());
    }
    
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.hideUI());
    }
    
    if (fillBtn) {
      fillBtn.addEventListener('click', () => this.handleFill());
    }
    
    if (templatesBtn) {
      templatesBtn.addEventListener('click', () => {
        if (templatesPanel) {
          templatesPanel.style.display = templatesPanel.style.display === 'none' ? 'block' : 'none';
        }
      });
    }
    
    if (closeTemplatesBtn) {
      closeTemplatesBtn.addEventListener('click', () => {
        if (templatesPanel) {
          templatesPanel.style.display = 'none';
        }
      });
    }
    
    if (textarea) {
      textarea.addEventListener('input', (e) => {
        const charCount = this.uiContainer.querySelector('.apd-char-count');
        if (charCount) {
          charCount.textContent = `${e.target.value.length} 字符`;
        }
      });
      
      textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.handleFill();
        }
      });
    }
    
    // 拖拽功能
    if (header && panel) {
      header.addEventListener('mousedown', (e) => {
        if (e.target.closest('.apd-header-actions')) return;
        
        this.isDragging = true;
        const rect = panel.getBoundingClientRect();
        this.dragOffset = {
          x: e.clientX - rect.right,
          y: e.clientY - rect.top
        };
        
        panel.style.transition = 'none';
      });
      
      document.addEventListener('mousemove', (e) => {
        if (!this.isDragging) return;
        
        const newX = window.innerWidth - e.clientX + this.dragOffset.x;
        const newY = e.clientY - this.dragOffset.y;
        
        this.position.x = Math.max(10, Math.min(window.innerWidth - 330, newX));
        this.position.y = Math.max(10, Math.min(window.innerHeight - 200, newY));
        
        panel.style.right = this.position.x + 'px';
        panel.style.top = this.position.y + 'px';
      });
      
      document.addEventListener('mouseup', () => {
        if (this.isDragging) {
          this.isDragging = false;
          const panel = this.uiContainer?.querySelector('.apd-floating-panel');
          if (panel) {
            panel.style.transition = '';
          }
        }
      });
    }
    
    // 模板点击
    const templateItems = this.uiContainer.querySelectorAll('.apd-template-item');
    templateItems.forEach(item => {
      item.addEventListener('click', () => {
        const content = item.dataset.content;
        if (content && textarea) {
          textarea.value = content;
          textarea.dispatchEvent(new Event('input'));
          
          if (templatesPanel) {
            templatesPanel.style.display = 'none';
          }
          
          this.showStatus('已加载模板', 'success');
        }
      });
    });
    
    if (expandBtn) {
      expandBtn.addEventListener('click', () => this.expandUI());
    }
  }

  async handleFill() {
    const textarea = this.uiContainer?.querySelector('.apd-textarea');
    const fillBtn = this.uiContainer?.querySelector('.apd-btn-fill');
    
    if (!textarea || !platformAdapter) return;
    
    const text = textarea.value.trim();
    
    if (!text) {
      this.showStatus('请输入提示词内容', 'error');
      return;
    }
    
    if (fillBtn) fillBtn.disabled = true;
    this.showStatus('正在填充...', 'info');
    
    try {
      const result = await platformAdapter.fillQuestion(text);
      
      if (result.success) {
        this.showStatus('✅ 填充成功', 'success');
        this.logger.info('UI', `Question filled to ${currentPlatform?.name}`);
      } else {
        this.showStatus('❌ 填充失败: ' + (result.error || '未知错误'), 'error');
      }
    } catch (error) {
      this.showStatus('❌ 填充失败: ' + error.message, 'error');
      this.logger.error('UI', 'Fill failed:', error);
    } finally {
      if (fillBtn) fillBtn.disabled = false;
    }
  }

  showStatus(message, type = 'info') {
    const statusText = this.uiContainer?.querySelector('.apd-status-text');
    if (!statusText) return;
    
    statusText.textContent = message;
    statusText.className = 'apd-status-text';
    
    if (type === 'success') {
      statusText.classList.add('success');
    } else if (type === 'error') {
      statusText.classList.add('error');
    }
    
    setTimeout(() => {
      if (statusText.textContent === message) {
        statusText.textContent = '';
        statusText.className = 'apd-status-text';
      }
    }, 3000);
  }

  showUI() {
    const panel = this.uiContainer?.querySelector('.apd-floating-panel');
    const minimized = this.uiContainer?.querySelector('.apd-minimized');
    
    if (panel) {
      panel.style.display = 'block';
    }
    if (minimized) {
      minimized.style.display = 'none';
    }
    
    this.isVisible = true;
  }

  hideUI() {
    const panel = this.uiContainer?.querySelector('.apd-floating-panel');
    const minimized = this.uiContainer?.querySelector('.apd-minimized');
    
    if (panel) {
      panel.style.display = 'none';
    }
    if (minimized) {
      minimized.style.display = 'none';
    }
    
    this.isVisible = false;
  }

  minimizeUI() {
    const panel = this.uiContainer?.querySelector('.apd-floating-panel');
    const minimized = this.uiContainer?.querySelector('.apd-minimized');
    
    if (panel) {
      panel.style.display = 'none';
    }
    if (minimized) {
      minimized.style.display = 'block';
    }
  }

  expandUI() {
    this.showUI();
  }

  toggleUI() {
    if (this.isVisible) {
      this.hideUI();
    } else {
      this.showUI();
    }
  }

  destroy() {
    if (this.uiContainer) {
      this.uiContainer.remove();
      this.uiContainer = null;
    }
    this.logger.info('UI', 'UI Manager destroyed');
  }
}

// 快捷键管理器
class ShortcutManager {
  constructor() {
    this.shortcuts = {};
    this.isListening = false;
  }

  init() {
    this.loadShortcuts();
    this.setupListener();
    this.isListening = true;
    Logger.info('Shortcuts', 'Shortcut manager initialized');
  }

  async loadShortcuts() {
    try {
      const result = await chrome.storage.local.get('shortcutSettings');
      shortcutSettings = result.shortcutSettings || {
        quickFill: 'Alt+Q',
        distribute: 'Alt+Shift+Q',
        showPanel: 'Alt+W'
      };
      
      this.shortcuts = {
        quickFill: this.parseShortcut(shortcutSettings.quickFill),
        distribute: this.parseShortcut(shortcutSettings.distribute),
        showPanel: this.parseShortcut(shortcutSettings.showPanel)
      };
      
    } catch (error) {
      Logger.error('Shortcuts', 'Failed to load shortcuts:', error);
    }
  }

  parseShortcut(shortcutString) {
    if (!shortcutString) return null;
    
    const parts = shortcutString.split('+').map(p => p.trim().toLowerCase());
    const keys = {
      ctrl: false,
      alt: false,
      shift: false,
      meta: false,
      key: null
    };
    
    parts.forEach(part => {
      switch (part) {
        case 'ctrl':
        case 'control':
          keys.ctrl = true;
          break;
        case 'alt':
          keys.alt = true;
          break;
        case 'shift':
          keys.shift = true;
          break;
        case 'meta':
        case 'cmd':
        case 'command':
          keys.meta = true;
          break;
        default:
          keys.key = part;
      }
    });
    
    return keys;
  }

  setupListener() {
    document.addEventListener('keydown', (e) => {
      if (!this.isListening) return;
      
      // 忽略在输入框中的按键
      const target = e.target;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || 
          target.contentEditable === 'true') {
        // 只有当目标是我们自己的UI元素时才处理
        if (!target.closest('.ai-prompt-distributor-ui')) {
          return;
        }
      }
      
      // 检查快捷键匹配
      for (const [action, keys] of Object.entries(this.shortcuts)) {
        if (!keys) continue;
        
        const matches = 
          (keys.ctrl === e.ctrlKey) &&
          (keys.alt === e.altKey) &&
          (keys.shift === e.shiftKey) &&
          (keys.meta === e.metaKey) &&
          (keys.key === e.key.toLowerCase());
        
        if (matches) {
          e.preventDefault();
          e.stopPropagation();
          this.executeAction(action);
          break;
        }
      }
    }, true);
  }

  async executeAction(action) {
    Logger.info('Shortcuts', `Executing shortcut action: ${action}`);
    
    switch (action) {
      case 'quickFill':
        if (uiManager) {
          if (!uiManager.isVisible) {
            uiManager.showUI();
            await DOMUtils.delay(100);
          }
          const textarea = uiManager.uiContainer?.querySelector('.apd-textarea');
          if (textarea) {
            textarea.focus();
          }
        }
        break;
        
      case 'distribute':
        if (uiManager && platformAdapter) {
          await uiManager.handleFill();
        }
        break;
        
      case 'showPanel':
        if (uiManager) {
          uiManager.toggleUI();
        }
        break;
    }
  }
}

// 初始化内容脚本
async function initContentScript() {
  if (isInitialized) return;
  
  try {
    Logger.info('Content', 'Initializing content script');
    
    // 检测当前平台
    currentPlatform = detectCurrentPlatform();
    
    if (!currentPlatform) {
      Logger.debug('Content', 'No supported platform detected');
      return;
    }
    
    Logger.info('Content', `Detected platform: ${currentPlatform.name}`);
    
    // 创建平台适配器
    platformAdapter = new PlatformAdapter(currentPlatform);
    
    // 创建快捷键管理器
    const shortcutManager = new ShortcutManager();
    shortcutManager.init();
    
    // 创建UI管理器
    uiManager = new UIManager();
    await uiManager.loadSettings();
    
    const uiInitialized = await uiManager.init();
    if (uiInitialized) {
      Logger.info('Content', 'UI Manager initialized successfully');
    }
    
    // 设置消息监听器
    setupMessageListeners();
    
    isInitialized = true;
    Logger.info('Content', 'Content script initialization completed');
    
  } catch (error) {
    Logger.error('Content', 'Failed to initialize content script:', error);
  }
}

// 设置消息监听器
function setupMessageListeners() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    Logger.debug('Content', 'Received message:', message.action);
    
    switch (message.action) {
      case 'ping':
        const isReady = platformAdapter && uiManager;
        sendResponse({ status: isReady ? 'ready' : 'not_ready' });
        break;
        
      case 'refreshAutoShowUI':
        handleRefreshAutoShowUI();
        sendResponse({ status: 'UI refreshed' });
        break;
        
      case 'fillQuestion':
        if (platformAdapter) {
          platformAdapter.fillQuestion(message.question)
            .then(result => sendResponse(result))
            .catch(error => {
              Logger.error('Content', 'Failed to fill question:', error);
              sendResponse({ success: false, error: error.message });
            });
          return true;
        } else {
          sendResponse({ success: false, error: 'No platform adapter available' });
        }
        break;
        
      default:
        Logger.debug('Content', 'Unknown message action:', message.action);
    }
  });
}

// 处理自动显示UI的刷新
async function handleRefreshAutoShowUI() {
  try {
    const result = await chrome.storage.sync.get({ autoShowUI: true });
    autoShowUI = result.autoShowUI;
    
    if (uiManager) {
      if (autoShowUI && !uiManager.isVisible) {
        uiManager.showUI();
      } else if (!autoShowUI && uiManager.isVisible) {
        uiManager.hideUI();
      }
    }
  } catch (error) {
    Logger.error('Content', 'Failed to refresh UI:', error);
  }
}

// 页面加载完成后初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initContentScript);
} else {
  initContentScript();
}

// 页面卸载时清理资源
window.addEventListener('beforeunload', () => {
  if (uiManager) {
    uiManager.destroy();
  }
  Logger.info('Content', 'Content script cleaned up');
});
