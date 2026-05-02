// 统一平台配置文件
// 所有AI平台的配置信息集中管理

const PLATFORMS = {
  chatgpt: {
    id: 'chatgpt',
    name: 'ChatGPT',
    urls: ['chat.openai.com', 'chatgpt.com'],
    baseUrl: 'https://chat.openai.com',
    color: '#10a37f',
    icon: '<path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/>',
    selectors: {
      input: 'textarea[data-id="root"], textarea.ChatPrompt_textarea__K8YXz, #prompt-textarea, textarea[placeholder*="Send a message"], textarea[placeholder*="发送消息"], form textarea, div[role="textbox"], div[contenteditable="true"]',
      submit: 'button[data-testid="send-button"], button[aria-label="Send message"], button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 30,
    waitTimeout: 1000,
    enabled: true
  },

  claude: {
    id: 'claude',
    name: 'Claude',
    urls: ['claude.ai'],
    baseUrl: 'https://claude.ai',
    color: '#d97706',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: '.claude-textarea, textarea[placeholder*="Message Claude"], textarea[placeholder*="发送消息"], textarea[placeholder*="Send a message"], div[contenteditable="true"], div[role="textbox"], .ProseMirror, #prompt-textarea, textarea.Message_textarea__Pzef0, textarea.message-input',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 30,
    waitTimeout: 1000,
    enabled: true
  },

  kimi: {
    id: 'kimi',
    name: 'Kimi',
    urls: ['www.kimi.com', 'kimi.moonshot.cn'],
    baseUrl: 'https://www.kimi.com',
    color: '#6e48aa',
    icon: '<circle cx="12" cy="12" r="10"/>',
    selectors: {
      input: 'div.chat-input-editor[contenteditable="true"], textarea[placeholder*="输入"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'contenteditable',
    maxAttempts: 30,
    waitTimeout: 1000,
    enabled: true
  },

  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    urls: ['chat.deepseek.com'],
    baseUrl: 'https://chat.deepseek.com',
    color: '#009688',
    icon: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
    selectors: {
      input: 'textarea[data-id="chat-input"], textarea[placeholder], textarea, div[contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 30,
    waitTimeout: 1000,
    enabled: true
  },

  tongyi: {
    id: 'tongyi',
    name: '通义千问',
    urls: ['www.tongyi.com', 'tongyi.aliyun.com'],
    baseUrl: 'https://www.tongyi.com',
    color: '#ff9800',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  },

  chatglm: {
    id: 'chatglm',
    name: '智谱清言',
    urls: ['chatglm.cn'],
    baseUrl: 'https://chatglm.cn',
    color: '#1976d2',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  },

  doubao: {
    id: 'doubao',
    name: '豆包',
    urls: ['www.doubao.com', 'doubao.com'],
    baseUrl: 'https://www.doubao.com',
    color: '#4caf50',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea[data-testid="chat_input_input"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'textarea',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  },

  yuanbao: {
    id: 'yuanbao',
    name: '元宝',
    urls: ['yuanbao.tencent.com'],
    baseUrl: 'https://yuanbao.tencent.com',
    color: '#00bcd4',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  },

  baidu: {
    id: 'baidu',
    name: '文心一言',
    urls: ['chat.baidu.com', 'yiyan.baidu.com'],
    baseUrl: 'https://yiyan.baidu.com',
    color: '#2196f3',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  },

  metaso: {
    id: 'metaso',
    name: '秘塔AI',
    urls: ['metaso.cn'],
    baseUrl: 'https://metaso.cn',
    color: '#9c27b0',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  },

  bing: {
    id: 'bing',
    name: 'Bing Copilot',
    urls: ['www.bing.com/chat', 'copilot.microsoft.com'],
    baseUrl: 'https://www.bing.com/chat',
    color: '#0078d4',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  },

  bard: {
    id: 'bard',
    name: 'Gemini',
    urls: ['bard.google.com', 'gemini.google.com'],
    baseUrl: 'https://gemini.google.com',
    color: '#4285f4',
    icon: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    selectors: {
      input: 'textarea, input, [contenteditable="true"]',
      submit: 'button[type="submit"]'
    },
    fillStrategy: 'mixed',
    maxAttempts: 15,
    waitTimeout: 1000,
    enabled: true
  }
};

function getAllPlatforms() {
  return Object.values(PLATFORMS);
}

function getEnabledPlatforms() {
  return Object.values(PLATFORMS).filter(p => p.enabled !== false);
}

function getPlatformById(id) {
  return PLATFORMS[id] || null;
}

function detectPlatformByUrl(url) {
  for (const platform of Object.values(PLATFORMS)) {
    for (const platformUrl of platform.urls) {
      if (url.includes(platformUrl)) {
        return platform;
      }
    }
  }
  return null;
}

function generateManifestMatches() {
  const matches = new Set();
  
  Object.values(PLATFORMS).forEach(platform => {
    platform.urls.forEach(url => {
      matches.add(`https://${url}/*`);
    });
  });
  
  return Array.from(matches);
}

function generateHostPermissions() {
  return generateManifestMatches();
}

function getPlatformUrl(platformId) {
  const platform = PLATFORMS[platformId];
  return platform ? platform.baseUrl : '';
}
