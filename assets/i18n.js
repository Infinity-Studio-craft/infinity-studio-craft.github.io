// 界面语言：中文（默认）与英文。整句优先命中 translate.js 的词条表，未收录的短语按词根翻译。

import { PHRASES } from './translate.js';

const LINES = {
  '账户主页': 'Account',
  '个人信息': 'Profile',
  '设置': 'Settings',
  '页面': 'Page',
  '个人空间': 'Workspace',
  '项目': 'Projects',
  '空间设置': 'Workspace settings',
  '订阅': 'Plans',
  '退出登录': 'Sign out',
  'Mail 规格': 'Mail plans',
  'Studio 规格': 'Studio plans',
  'AI 规格': 'AI plans',
  '其他': 'Other',
  '登录': 'Sign in',
  '注册': 'Sign up',
  '登录页': 'Sign in',
  '创建账号': 'Create account',
  '完成': 'Done',
  '继续': 'Continue',
  '返回': 'Back',
  '保存': 'Save',
  '保存新密码': 'Save password',
  '应用': 'Apply',
  '取消': 'Cancel',
  '关闭': 'Close',
  '删除': 'Delete',
  '归档': 'Archive',
  '发送': 'Send',
  '写邮件': 'Compose',
  '收件箱': 'Inbox',
  '已发送': 'Sent',
  '草稿箱': 'Drafts',
  '垃圾箱': 'Trash',
  '搜索': 'Search',
  '搜索邮件': 'Search mail',
  '产品': 'Products',
  '最新发布': 'Latest release',
  '版本': 'Version',
  '时间': 'When',
  '发布记录': 'Release notes',
  '文档': 'Docs',
  '下载': 'Download',
  '所有版本': 'All versions',
  '归档版本': 'Archive',
  '进入': 'Open',
  '了解更多': 'Learn more',
  '账号': 'Account',
  '账号与安全': 'Account & security',
  '验证邮箱': 'Verified email',
  '登录方式': 'Sign-in methods',
  '两步验证': 'Two-factor authentication',
  '修改密码': 'Change password',
  '当前密码': 'Current password',
  '新密码': 'New password',
  '确认新密码': 'Confirm new password',
  '密码': 'Password',
  '邮箱': 'Email',
  '用户名': 'Username',
  '显示名称': 'Display name',
  '出生日期': 'Date of birth',
  '简介': 'Bio',
  '主题': 'Theme',
  '界面动效': 'Interface motion',
  '对话': 'Chat',
  '思考档位': 'Thinking level',
  '展示思考过程': 'Show reasoning',
  '更新与安全提醒': 'Update and security alerts',
  '页面设置': 'Page settings',
  '消息': 'Messages',
  '通知': 'Notifications',
  '全部': 'All',
  '未读': 'Unread',
  '选择一封邮件': 'Select a message',
  '没有邮件': 'No messages',
  '没有草稿': 'No drafts',
  '额度': 'Quota',
  '用量': 'Usage',
  '规格': 'Plan',
  '关闭账户': 'Close account',

  '页面版本': 'Page version',
  '页面同步': 'Page sync',
  '显示': 'Display',
  '字号': 'Font size',
  'UI大小': 'UI size',
  'UI 大小': 'UI size',
  '对比度': 'Contrast',
  '主题配色': 'Color theme',
  '主题色调': 'Accent color',
  '壁纸': 'Wallpaper',
  '无': 'None',
  '极光': 'Aurora',
  '日落': 'Sunset',
  '海洋': 'Ocean',
  '网格': 'Grid',
  '添加照片': 'Add photo',
  '清除': 'Clear',
  '页面材质': 'Page material',
  '默认': 'Default',
  '玻璃磨砂': 'Frosted',
  '亚克力': 'Acrylic',
  '薄雾': 'Thin',
  '云母': 'Mica',
  '交互设置': 'Interaction',
  '鼠标': 'Mouse',
  '点击水波效果': 'Click ripple',
  '鼠标滑动水波': 'Pointer ripple trail',
  '波纹强度': 'Ripple strength',
  '波纹速度': 'Ripple speed',
  '波纹深度': 'Ripple depth',
  '按钮浮动效果': 'Button lift',
  '深度突出鼠标': 'Pointer depth highlight',
  '深度': 'Depth',
  '沉浸式页面': 'Immersive page',
  '3D界面UI': '3D interface',
  '悬浮的UI': 'Floating UI',
  '高度': 'Height',
  '圆角': 'Rounded corners',
  '大小': 'Size',
  '动效': 'Motion',
  '光照高亮': 'Lighting highlight',
  '性能': 'Performance',
  'GPU 硬件加速': 'GPU acceleration',
  'WebGL 2 着色器渲染（真实 GPU 绘图）': 'WebGL 2 shader rendering (real GPU drawing)',
  '等待页面完全渲染后再进行加载': 'Wait for full render before loading',
  '异步渲染': 'Async rendering',
  'GPU 不可用': 'GPU unavailable',
  'GPU 已启用': 'GPU enabled',
  '未知图形设备': 'Unknown graphics device',
  '有未保存的改动。': 'Unsaved changes.',
  '改动先留在这里，保存或应用后才生效。': 'Changes stay here until you save or apply.',
  '页面设置已保存': 'Page settings saved',
  '页面设置已应用': 'Page settings applied',
  '壁纸已更新': 'Wallpaper updated',
  '无法读取这张图片': 'Cannot read this image',
  '语言': 'Language',
  '切换后导航、设置与按钮等界面文字立即改写，产品文案保持原文。': 'Navigation, settings and buttons switch immediately; product copy stays as written.',
  'GPU 波纹会相互干涉、逐渐消散，并带动 UI 与文字浮动；性能开销极大。': 'GPU ripples interfere and fade out; expensive to run.',

  '发送验证码': 'Send code',
  '确认验证': 'Verify',
  '换一个邮箱': 'Use another email',
  '6 位验证码': '6-digit code',
  '邮箱验证码': 'Email code',
  '重置密码': 'Reset password',
  '忘记当前密码，用邮箱验证码重置': 'Forgot current password? Reset by email code',
  '添加密码': 'Add password',
  '绑定 GitHub': 'Link GitHub',
  '绑定 Discord': 'Link Discord',
  '绑定 Microsoft': 'Link Microsoft',
  '绑定 Infinity': 'Link Infinity',
  '解绑': 'Unlink',
  '已验证': 'Verified',
  '未验证': 'Unverified',
  '主身份': 'Primary',
  '开启': 'Enable',
  '确认开启': 'Confirm',
  '关闭两步验证': 'Disable 2FA',
  '重新生成恢复码': 'Regenerate recovery codes',
  '下载恢复码': 'Download recovery codes',
  '恢复码剩余': 'Recovery codes left',
  '已开启': 'Enabled',
  '未开启': 'Disabled',

  '收件人': 'Recipient',
  '正文': 'Body',
  '附件': 'Attachments',
  '草稿': 'Draft',
  '保存草稿': 'Save draft',
  '回复': 'Reply',
  '转发': 'Forward',
  '翻译': 'Translate',
  '建议回复': 'Suggested replies',
  '发信设置': 'Sending settings',
  'SMTP 服务器': 'SMTP server',
  '端口': 'Port',
  '发件地址': 'From address',
  '签名': 'Signature',
  '邮件存储': 'Mail storage',
  '邮件翻译': 'Mail translation',
  '最大附件大小': 'Max attachment size',
  '安全访问邮件内链接': 'Safe link opening',

  '两步验证码或恢复码': '2FA code or recovery code',
  '邮箱验证': 'Email verification',
  '验证码': 'Verification code',
  '或': 'or',
  '免费': 'Free',
  '支付': 'Pay',
  '卡号': 'Card number',
  '有效期': 'Expiry',
  '安全码': 'CVC',
  '已有账号': 'Already have an account',
  '当前计划': 'Current plan',
  '升级': 'Upgrade',
  '降级': 'Downgrade',
};

const WORDS = {
  '翻译': 'translation',
  '建议': 'suggestions',
  '注册于': 'joined ',
  '个': '',
  '人': '',
  '项目': 'projects',
  '个人空间': 'workspace',
  '昨天': 'yesterday',
  '小时': 'hours',
  '分钟': 'minutes',
  '天前': 'days ago',
  '有效期': 'valid for',
  '链接有效期': 'link valid for',
  '演示引擎': 'demo engine',
  '今日': 'today',
  '封': 'messages',
  '秒': 's',

  '页面版本': 'page version',
  '页面同步': 'page sync',
  '页面材质': 'page material',
  '页面设置': 'page settings',
  '页面': 'page',
  '显示': 'display',
  '字号': 'font size',
  '对比度': 'contrast',
  '主题配色': 'theme',
  '主题色调': 'accent',
  '主题': 'theme',
  '壁纸': 'wallpaper',
  '材质': 'material',
  '交互': 'interaction',
  '鼠标': 'mouse',
  '点击': 'click',
  '滑动': 'trail',
  '水波': 'ripple',
  '波纹': 'ripple',
  '强度': 'strength',
  '速度': 'speed',
  '深度': 'depth',
  '按钮': 'button',
  '浮动': 'float',
  '沉浸式': 'immersive',
  '悬浮': 'floating',
  '圆角': 'corners',
  '动效': 'motion',
  '光照': 'lighting',
  '高亮': 'highlight',
  '性能': 'performance',
  '异步': 'async',
  '渲染': 'render',
  '加载': 'load',
  '保存': 'save',
  '应用': 'apply',
  '取消': 'cancel',
  '恢复码': 'recovery codes',
  '验证': 'verify',
  '验证码': 'code',
  '密码': 'password',
  '邮箱': 'email',
  '账号': 'account',
  '账户': 'account',
  '登录': 'sign in',
  '注册': 'sign up',
  '用户': 'user',
  '名称': 'name',
  '修改': 'change',
  '当前': 'current',
  '新': 'new',
  '确认': 'confirm',
  '关闭': 'close',
  '开启': 'enable',
  '发送': 'send',
  '邮件': 'mail',
  '收件箱': 'inbox',
  '草稿': 'draft',
  '删除': 'delete',
  '归档': 'archive',
  '搜索': 'search',
  '设置': 'settings',
  '项目': 'projects',
  '空间': 'workspace',
  '版本': 'version',
  '下载': 'download',
  '文档': 'docs',
  '订阅': 'plans',
  '额度': 'quota',
  '用量': 'usage',
  '规格': 'plan',
  '全部': 'all',
  '未读': 'unread',
  '大小': 'size',
  '语言': 'language',
  '即将': 'soon',
  '开始': 'start',
  '下一步': 'next',
  '退出': 'sign out',
  '返回': 'back',
  '继续': 'continue',
  '完成': 'done',
  '帮助': 'help',
  '反馈': 'feedback',
  '问题': 'issues',
  '提交': 'commit',
  '代码': 'code',
  '文件': 'files',
  '添加': 'add',
  '新建': 'new',
  '编辑': 'edit',
  '复制': 'copy',
  '分享': 'share',
  '个人信息': 'profile',
  '简介': 'bio',
  '生日': 'birthday',
  '安全': 'security',
  '设备': 'devices',
  '通知': 'notifications',
  '消息': 'messages',
  '其他': 'other',
};

Object.assign(WORDS, {
  '平台': 'platform',
  '模型': 'models',
  '对话': 'chat',
  '控制台': 'console',
  '计费': 'billing',
  '密钥': 'keys',
  '补全': 'completion',
  '建议': 'suggestions',
  '视频粗剪': 'video rough cut',
  '图片粗修': 'image retouch',
  '安全链接': 'safe links',
  '按量付费': 'usage pricing',
  '服务': 'services',
  '基础': 'basic',
  '函数': 'function',
  '私有': 'private',
  '公开': 'public',
  '项目名': 'project name',
  '新建项目': 'new project',
  '模型目录': 'model catalog',
  '订阅规格': 'plans',
  '不限量': 'unlimited',
  '可用': 'available',
  '格式': 'format',
  '创建': 'create',
  '已保存': 'saved',
  '保存失败': 'save failed',
  '删除失败': 'delete failed',
  '验证码不正确': 'incorrect code',
  '载入中': 'loading',
  '加载中': 'loading',
  '请输入': 'enter',
  '选择': 'select',
  '全部': 'all',
  '已读': 'read',
  '星标': 'star',
  '价格': 'price',
  '月': 'month',
  '年': 'year',
  '天': 'day',
  '次': 'times',
  '个': 'items',
  '条': 'items',
  '剩余': 'remaining',
  '重置': 'reset',
  '导出': 'export',
  '导入': 'import',
  '链接': 'link',
  '运行': 'run',
  '终端': 'terminal',
  '输出': 'output',
  '输入': 'input',
  '上下文': 'context',
  '推理': 'reasoning',
  '图片': 'image',
  '视频': 'video',
  '音频': 'audio',
  '类型': 'type',
  '日期': 'date',
  '状态': 'status',
  '操作': 'actions',
  '详情': 'details',
  '更多': 'more',
  '打开': 'open',
  '切换': 'switch',
  '查看': 'view',
  '管理': 'manage',
  '绑定': 'link',
  '设备': 'devices',
  '步骤': 'step',
  '超时': 'timeout',
  '返回首页': 'back home',
  '确认': 'confirm',
  '成功': 'done',
  '失败': 'failed',
  '正在': 'working',
});

Object.assign(LINES, PHRASES);

const REVERSE_LINES = Object.fromEntries(Object.entries(LINES).map(([zh, en]) => [en, zh]));
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);
const CJK = /[\u4e00-\u9fa5]/;
const WORD_KEYS = Object.keys(WORDS).sort((a, b) => b.length - a.length);

function translateCjkRun(run) {
  let rest = run;
  let out = '';
  let guard = 0;
  while (rest && guard < 40) {
    guard += 1;
    const key = WORD_KEYS.find((item) => rest.startsWith(item));
    if (key) {
      out += WORDS[key];
      rest = rest.slice(key.length);
      continue;
    }
    out += rest[0];
    rest = rest.slice(1);
  }
  return out;
}

// 只在中文片段里替换词根；数字、拉丁字母和标点原样保留，避免把邮箱、数字拆成一格一个字符。
function translateWords(text) {
  let out = '';
  let index = 0;
  while (index < text.length) {
    if (CJK.test(text[index])) {
      let end = index;
      while (end < text.length && CJK.test(text[end])) end += 1;
      out += translateCjkRun(text.slice(index, end));
      index = end;
      continue;
    }
    let end = index;
    while (end < text.length && !CJK.test(text[end])) end += 1;
    out += text.slice(index, end);
    index = end;
  }
  return out;
}

function walk(node, map, fallback) {
  if (node.nodeType === 3) {
    const raw = node.nodeValue;
    const key = raw.trim();
    if (!key || key.length > 400) return;
    if (!CJK.test(key)) return;
    const hit = map[key] || (fallback && key.length <= 40 ? translateWords(key) : '');
    if (!hit) return;
    const before = raw.slice(0, raw.indexOf(key));
    const after = raw.slice(raw.indexOf(key) + key.length);
    node.nodeValue = `${before}${hit}${after}`;
    return;
  }
  if (node.nodeType !== 1) return;
  if (SKIP.has(node.tagName)) return;
  if (node.hasAttribute && node.hasAttribute('data-i18n-skip')) return;
  for (const child of [...node.childNodes]) walk(child, map, fallback);
}

export function currentLanguage() {
  return document.documentElement.dataset.language === 'en' ? 'en' : 'zh';
}

let observer = null;

function ensureObserver() {
  if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
  observer = new MutationObserver((records) => {
    if (currentLanguage() !== 'en') return;
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (node.nodeType === 1 || node.nodeType === 3) walk(node, LINES, true);
      });
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

export function applyLanguage(language) {
  const target = language === 'en' ? 'en' : 'zh';
  const previous = document.documentElement.dataset.language || 'zh';
  if (previous === target && document.documentElement.dataset.i18nApplied === target) return target;
  if (previous === 'en') {
    document.documentElement.dataset.language = 'zh';
    walk(document.body, REVERSE_LINES, false);
  }
  document.documentElement.dataset.language = target;
  document.documentElement.lang = target === 'en' ? 'en' : 'zh-CN';
  if (target === 'en') {
    walk(document.body, LINES, true);
    ensureObserver();
  }
  document.documentElement.dataset.i18nApplied = target;
  return target;
}

export function label(zh, en) {
  return currentLanguage() === 'en' ? en : zh;
}
