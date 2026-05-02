// Background script for AI Prompt Distributor
// 后台脚本：负责标签页管理、并行分发和消息路由

// 错误类型定义
const ErrorTypes = {
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',
  TAB_NOT_FOUND: 'TAB_NOT_FOUND',
  CONTENT_SCRIPT_ERROR: 'CONTENT_SCRIPT_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR'
};

// 统一错误处理类
class ErrorHandler {
  static classifyError(error) {
    const message = error.message || '';
    
    if (message.includes('network') || message.includes('Network') || 
        message.includes('connection') || message.includes('fetch')) {
      return ErrorTypes.NETWORK_ERROR;
    }
    if (message.includes('timeout') || message.includes('Timeout')) {
      return ErrorTypes.TIMEOUT_ERROR;
    }
    if (message.includes('tab') || message.includes('Tab')) {
      return ErrorTypes.TAB_NOT_FOUND;
    }
    if (message.includes('content script') || message.includes('Cannot access')) {
      return ErrorTypes.CONTENT_SCRIPT_ERROR;
    }
    
    return ErrorTypes.UNKNOWN_ERROR;
  }

  static getUserFriendlyMessage(error, platformId) {
    const errorType = this.classifyError(error);
    const platformName = getPlatformById(platformId)?.name || platformId;
    
    switch (errorType) {
      case ErrorTypes.NETWORK_ERROR:
        return `${platformName}: 网络连接失败，请检查网络后重试`;
      case ErrorTypes.TIMEOUT_ERROR:
        return `${platformName}: 操作超时，页面可能加载较慢，请稍后重试`;
      case ErrorTypes.TAB_NOT_FOUND:
        return `${platformName}: 标签页不存在或已关闭`;
      case ErrorTypes.CONTENT_SCRIPT_ERROR:
        return `${platformName}: 页面脚本注入失败，请刷新页面后重试`;
      default:
        return `${platformName}: ${error.message || '未知错误'}`;
    }
  }

  static shouldRetry(error) {
    const errorType = this.classifyError(error);
    return [
      ErrorTypes.NETWORK_ERROR,
      ErrorTypes.TIMEOUT_ERROR,
      ErrorTypes.CONTENT_SCRIPT_ERROR
    ].includes(errorType);
  }
}

// 分布式调度器
class DistributionScheduler {
  constructor() {
    this.maxConcurrent = 5; // 最大并发数
    this.runningTasks = 0;
    this.taskQueue = [];
    this.results = new Map();
  }

  async execute(tasks, onProgress) {
    return new Promise((resolve) => {
      const totalTasks = tasks.length;
      let completedTasks = 0;

      const runNext = () => {
        while (this.runningTasks < this.maxConcurrent && this.taskQueue.length > 0) {
          const task = this.taskQueue.shift();
          this.runningTasks++;
          
          this.executeTask(task).then((result) => {
            this.results.set(task.platformId, result);
            completedTasks++;
            this.runningTasks--;
            
            if (onProgress) {
              onProgress({
                completed: completedTasks,
                total: totalTasks,
                platform: task.platformId,
                result
              });
            }
            
            runNext();
          });
        }

        if (completedTasks >= totalTasks && this.runningTasks === 0) {
          resolve(Array.from(this.results.values()));
        }
      };

      this.taskQueue = [...tasks];
      runNext();
    });
  }

  async executeTask(task) {
    const { platformId, question, maxRetries = 3 } = task;
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        Logger.info('SCHEDULER', `Executing task for ${platformId}, attempt ${attempt}/${maxRetries}`);
        
        const result = await distributeToPlatform(platformId, question);
        
        if (result.success) {
          Logger.info('SCHEDULER', `Task succeeded for ${platformId}`);
          return {
            platform: platformId,
            success: true,
            attempt
          };
        } else {
          throw new Error(result.error || 'Task failed');
        }
      } catch (error) {
        lastError = error;
        Logger.warn('SCHEDULER', `Task failed for ${platformId}, attempt ${attempt}:`, error.message);
        
        if (attempt < maxRetries && ErrorHandler.shouldRetry(error)) {
          const delayMs = 1000 * attempt; // 渐进式延迟 - 修改变量名避免与函数名冲突
          Logger.debug('SCHEDULER', `Waiting ${delayMs}ms before retry...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
        } else {
          break;
        }
      }
    }

    const userMessage = ErrorHandler.getUserFriendlyMessage(lastError, platformId);
    Logger.error('SCHEDULER', `Task failed permanently for ${platformId}:`, userMessage);
    
    return {
      platform: platformId,
      success: false,
      error: userMessage,
      attempts: maxRetries
    };
  }
}

// 统一日志工具
const Logger = {
  LEVELS: { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 },
  currentLevel: 1,

  formatMessage(level, context, message) {
    const timestamp = new Date().toISOString().substr(11, 12);
    return `[${timestamp}][${level}][${context}] ${message}`;
  },

  debug(context, message, ...args) {
    if (this.currentLevel <= this.LEVELS.DEBUG) {
      console.debug(this.formatMessage('DEBUG', context, message), ...args);
    }
  },

  info(context, message, ...args) {
    if (this.currentLevel <= this.LEVELS.INFO) {
      console.info(this.formatMessage('INFO', context, message), ...args);
    }
  },

  warn(context, message, ...args) {
    if (this.currentLevel <= this.LEVELS.WARN) {
      console.warn(this.formatMessage('WARN', context, message), ...args);
    }
  },

  error(context, message, ...args) {
    if (this.currentLevel <= this.LEVELS.ERROR) {
      console.error(this.formatMessage('ERROR', context, message), ...args);
    }
  },

  startTimer(context, operation) {
    const startTime = Date.now();
    this.debug(context, `Starting: ${operation}`);
    
    return () => {
      const duration = Date.now() - startTime;
      this.info(context, `${operation} completed in ${duration}ms`);
      return duration;
    };
  }
};

// 平台URL映射（从统一配置获取）
function getPlatformUrl(platformId) {
  const platforms = {
    chatgpt: 'https://chat.openai.com',
    claude: 'https://claude.ai',
    kimi: 'https://www.kimi.com',
    deepseek: 'https://chat.deepseek.com',
    tongyi: 'https://www.tongyi.com',
    baidu: 'https://yiyan.baidu.com',
    bing: 'https://www.bing.com/chat',
    bard: 'https://gemini.google.com',
    chatglm: 'https://chatglm.cn',
    doubao: 'https://www.doubao.com',
    metaso: 'https://metaso.cn',
    yuanbao: 'https://yuanbao.tencent.com'
  };
  return platforms[platformId];
}

function getPlatformById(platformId) {
  const platforms = {
    chatgpt: { id: 'chatgpt', name: 'ChatGPT' },
    claude: { id: 'claude', name: 'Claude' },
    kimi: { id: 'kimi', name: 'Kimi' },
    deepseek: { id: 'deepseek', name: 'DeepSeek' },
    tongyi: { id: 'tongyi', name: '通义千问' },
    baidu: { id: 'baidu', name: '文心一言' },
    bing: { id: 'bing', name: 'Bing Copilot' },
    bard: { id: 'bard', name: 'Gemini' },
    chatglm: { id: 'chatglm', name: '智谱清言' },
    doubao: { id: 'doubao', name: '豆包' },
    metaso: { id: 'metaso', name: '秘塔AI' },
    yuanbao: { id: 'yuanbao', name: '元宝' }
  };
  return platforms[platformId];
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// 监听来自popup和content script的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  Logger.debug('Background', 'Received message:', message.action);
  
  switch (message.action) {
    case 'distributeQuestion':
      handleDistributeQuestion(message.question, message.platforms)
        .then(results => {
          Logger.info('Background', 'Distribution completed');
          sendResponse({ results });
        })
        .catch(error => {
          Logger.error('Background', 'Distribution error:', error);
          sendResponse({ error: error.message });
        });
      return true; // 保持消息通道开放
      
    case 'openTab':
      Logger.info('Background', 'Opening new tab:', message.url);
      chrome.tabs.create({ url: message.url });
      sendResponse({ success: true });
      return false;
      
    case 'getPlatforms':
      const enabledPlatforms = [
        { id: 'chatgpt', name: 'ChatGPT', color: '#10a37f', icon: '🤖', baseUrl: 'https://chat.openai.com' },
        { id: 'claude', name: 'Claude', color: '#d97706', icon: '🧠', baseUrl: 'https://claude.ai' },
        { id: 'kimi', name: 'Kimi', color: '#6e48aa', icon: '🌙', baseUrl: 'https://www.kimi.com' },
        { id: 'deepseek', name: 'DeepSeek', color: '#009688', icon: '🔍', baseUrl: 'https://chat.deepseek.com' },
        { id: 'tongyi', name: '通义千问', color: '#ff9800', icon: '🤖', baseUrl: 'https://www.tongyi.com' },
        { id: 'chatglm', name: '智谱清言', color: '#1976d2', icon: '🚀', baseUrl: 'https://chatglm.cn' },
        { id: 'doubao', name: '豆包', color: '#4caf50', icon: '🎒', baseUrl: 'https://www.doubao.com' },
        { id: 'yuanbao', name: '元宝', color: '#00bcd4', icon: '💰', baseUrl: 'https://yuanbao.tencent.com' },
        { id: 'baidu', name: '文心一言', color: '#2196f3', icon: '🎯', baseUrl: 'https://yiyan.baidu.com' },
        { id: 'metaso', name: '秘塔AI', color: '#9c27b0', icon: '🗼', baseUrl: 'https://metaso.cn' },
        { id: 'bing', name: 'Bing Copilot', color: '#0078d4', icon: '🔍', baseUrl: 'https://www.bing.com/chat' },
        { id: 'bard', name: 'Gemini', color: '#4285f4', icon: '✨', baseUrl: 'https://gemini.google.com' }
      ];
      sendResponse({ platforms: enabledPlatforms });
      return false;
      
    case 'ping':
      sendResponse({ status: 'alive' });
      return false;
      
    default:
      Logger.debug('Background', 'Unknown message action:', message.action);
  }
});

// 处理问题分发
async function handleDistributeQuestion(question, platforms) {
  const timer = Logger.startTimer('Background', `Distribution to ${platforms.length} platforms`);
  
  const scheduler = new DistributionScheduler();
  
  const tasks = platforms.map(platform => ({
    platformId: platform.id,
    question,
    maxRetries: 3
  }));
  
  const results = await scheduler.execute(tasks);
  
  Logger.logDistribution = function(question, platforms, results) {
    const summary = {
      question: question.substring(0, 100) + (question.length > 100 ? '...' : ''),
      targetPlatforms: platforms.map(p => p.id),
      totalPlatforms: platforms.length,
      successCount: results.filter(r => r.success).length,
      failureCount: results.filter(r => !r.success).length,
      results
    };
    this.info('DISTRIBUTION', 'Distribution completed', summary);
  }.bind(Logger);
  
  Logger.logDistribution(question, platforms, results);
  timer();
  
  return results;
}

// 分发到单个平台
async function distributeToPlatform(platformId, question) {
  try {
    const platformUrl = getPlatformUrl(platformId);
    const platformName = getPlatformById(platformId)?.name || platformId;
    
    Logger.info('Background', `Distributing to ${platformName}, URL: ${platformUrl}`);
    
    const existingTab = await findExistingTab(platformUrl);
    let targetTab;
    
    if (existingTab) {
      Logger.info('Background', `Found existing tab for ${platformName}: ${existingTab.url}`);
      targetTab = existingTab;
      
      try {
        await chrome.tabs.sendMessage(existingTab.id, { action: 'ping' });
        Logger.info('Background', `Content script is active in tab ${existingTab.id}`);
      } catch (error) {
        Logger.warn('Background', `Content script not active in tab ${existingTab.id}, will retry...`);
      }
    } else {
      Logger.debug('Background', `Creating new tab for ${platformName}`);
      targetTab = await chrome.tabs.create({
        url: platformUrl,
        active: false
      });
    }
    
    await waitForTabLoad(targetTab.id);
    await waitForContentScriptReady(targetTab.id, platformId);
    
    Logger.debug('Background', `Content script ready, waiting additional 1s for DOM stabilization`);
    await delay(1000);
    
    const maxRetries = 5;
    let lastError;
    
    Logger.info('Background', `Starting message sending to ${platformName} in tab ${targetTab.id}`);
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        Logger.info('Background', `Sending fillQuestion message to ${platformName}, attempt ${attempt}/${maxRetries}`);
        Logger.debug('Background', `Message content: ${question.substring(0, 50)}...`);
        
        const response = await chrome.tabs.sendMessage(targetTab.id, {
          action: 'fillQuestion',
          question: question,
          platformId: platformId
        });
        
        Logger.debug('Background', `Response from ${platformName}:`, response);
        
        if (response && response.success !== false) {
          Logger.info('Background', `Successfully distributed to ${platformName}`);
          return { success: true };
        } else {
          throw new Error(response?.error || 'Failed to fill question');
        }
      } catch (error) {
        lastError = error;
        Logger.warn('Background', `Attempt ${attempt}/${maxRetries} failed for ${platformName}:`, error.message);
        
        if (attempt < maxRetries) {
          const waitTime = 1000 * attempt;
          Logger.debug('Background', `Waiting ${waitTime}ms before retry...`);
          await delay(waitTime);
        }
      }
    }
    
    throw lastError || new Error('All retry attempts failed');
    
  } catch (error) {
    Logger.error('Background', `Error distributing to ${platformId}:`, error);
    return { success: false, error: error.message };
  }
}

// 查找现有标签页
async function findExistingTab(url) {
  try {
    const tabs = await chrome.tabs.query({});
    
    const targetDomain = new URL(url).hostname;
    Logger.info('Background', `Looking for existing tab with domain: ${targetDomain}`);
    
    for (const tab of tabs) {
      if (tab.url) {
        try {
          const tabDomain = new URL(tab.url).hostname;
          Logger.debug('Background', `Checking tab: ${tab.url} (domain: ${tabDomain})`);
          if (tabDomain === targetDomain) {
            Logger.info('Background', `Found existing tab: ${tab.url} (ID: ${tab.id})`);
            return tab;
          }
        } catch (e) {
          // 忽略无效URL
        }
      }
    }
    
    Logger.info('Background', `No existing tab found for domain: ${targetDomain}`);
    return null;
  } catch (error) {
    Logger.error('Background', 'Error finding existing tab:', error);
    return null;
  }
}

// 创建标签页并重试
async function createTabWithRetry(url, maxRetries = 5) {
  let retries = 0;
  
  while (retries < maxRetries) {
    try {
      Logger.info('Background', `Attempting to create tab: ${url}`);
      return await chrome.tabs.create({ url, active: false });
    } catch (error) {
      retries++;
      Logger.warn('Background', `Tab creation failed, retry ${retries}/${maxRetries}:`, error);
      
      if (retries >= maxRetries) {
        throw error;
      }
      
      await delay(500 * retries);
    }
  }
}

// 等待标签页加载完成
function waitForTabLoad(tabId, maxWait = 30000) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    let checkCount = 0;
    
    Logger.debug('Background', `Starting to wait for tab ${tabId} to load (max wait: ${maxWait}ms)`);
    
    function checkTab() {
      checkCount++;
      chrome.tabs.get(tabId, (tab) => {
        if (chrome.runtime.lastError) {
          Logger.error('Background', `Error getting tab ${tabId}:`, chrome.runtime.lastError.message);
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        
        const elapsed = Date.now() - startTime;
        Logger.debug('Background', `Tab ${tabId} status: ${tab.status}, elapsed: ${elapsed}ms, check: ${checkCount}`);
        
        if (tab.status === 'complete') {
          Logger.debug('Background', `Tab ${tabId} status complete, waiting additional 2s for content script`);
          setTimeout(() => {
            Logger.info('Background', `Tab ${tabId} loaded successfully after ${elapsed + 2000}ms`);
            resolve(tab);
          }, 2000);
        } else if (elapsed > maxWait) {
          Logger.error('Background', `Tab ${tabId} load timeout after ${maxWait}ms, final status: ${tab.status}`);
          reject(new Error(`Tab ${tabId} load timeout after ${maxWait}ms`));
        } else {
          setTimeout(checkTab, 500);
        }
      });
    }
    
    checkTab();
  });
}

// 等待Content Script完全准备好
function waitForContentScriptReady(tabId, platformId, maxWait = 20000) {
  return new Promise((resolve) => {
    const startTime = Date.now();
    let attemptCount = 0;
    
    async function checkContentScript() {
      attemptCount++;
      Logger.debug('Background', `Checking content script readiness for ${platformId}, attempt ${attemptCount}`);
      
      try {
        const response = await chrome.tabs.sendMessage(tabId, { action: 'ping' });
        Logger.debug('Background', `Ping response for ${platformId}:`, response);
        
        if (response && (response.status === 'ready' || response.status === 'alive')) {
          Logger.info('Background', `Content script ready for ${platformId} in tab ${tabId} after ${attemptCount} attempts`);
          resolve();
          return;
        }
      } catch (error) {
        Logger.debug('Background', `Ping failed for ${platformId}, attempt ${attemptCount}:`, error.message);
      }
      
      const elapsed = Date.now() - startTime;
      if (elapsed > maxWait) {
        Logger.warn('Background', `Content script not ready for ${platformId} after ${maxWait}ms and ${attemptCount} attempts, proceeding anyway`);
        resolve(); // 不要reject，继续尝试发送消息
      } else {
        setTimeout(checkContentScript, 1000);
      }
    }
    
    checkContentScript();
  });
}

// 插件安装时的初始化
chrome.runtime.onInstalled.addListener((details) => {
  Logger.info('Background', 'Extension installed/updated:', details.reason);
  
  chrome.storage.sync.get(['autoShowUI'], (result) => {
    if (result.autoShowUI === undefined) {
      chrome.storage.sync.set({ autoShowUI: true });
      Logger.info('Background', 'Set default autoShowUI to true');
    }
  });
  
  chrome.storage.local.get(['promptTemplates', 'customRules', 'blacklist', 'whitelist', 'shortcutSettings'], (result) => {
    const defaults = {
      promptTemplates: [],
      customRules: [],
      blacklist: [],
      whitelist: [],
      shortcutSettings: {
        quickFill: 'Alt+Q',
        distribute: 'Alt+Shift+Q',
        showPanel: 'Alt+W'
      }
    };
    
    const toSet = {};
    for (const [key, value] of Object.entries(defaults)) {
      if (result[key] === undefined) {
        toSet[key] = value;
      }
    }
    
    if (Object.keys(toSet).length > 0) {
      chrome.storage.local.set(toSet, () => {
        Logger.info('Background', 'Set default storage values:', toSet);
      });
    }
  });
});

// 标签页更新监听器
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    const supportedDomains = [
      'chat.openai.com', 'chatgpt.com', 'claude.ai',
      'www.kimi.com', 'kimi.moonshot.cn', 'chat.deepseek.com',
      'www.tongyi.com', 'tongyi.aliyun.com', 'chatglm.cn',
      'www.doubao.com', 'doubao.com', 'yuanbao.tencent.com',
      'chat.baidu.com', 'yiyan.baidu.com', 'metaso.cn',
      'www.bing.com', 'copilot.microsoft.com',
      'bard.google.com', 'gemini.google.com'
    ];
    
    try {
      const tabDomain = new URL(tab.url).hostname;
      if (supportedDomains.some(domain => tabDomain.includes(domain))) {
        Logger.debug('Background', `Detected supported platform: ${tabDomain}`);
      }
    } catch (e) {
      // 忽略无效URL
    }
  }
});

Logger.info('Background', 'Background script initialized with enhanced features');
