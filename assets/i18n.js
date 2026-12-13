// 界面语言：中文（默认）与英文。按可见文本整句替换，未收录的文本保持原文。

const DICT = {
  账户主页: 'Account',
  个人信息: 'Profile',
  设置: 'Settings',
  页面: 'Page',
  个人空间: 'Workspace',
  项目: 'Projects',
  空间设置: 'Workspace settings',
  订阅: 'Plans',
  退出登录: 'Sign out',
  登录: 'Sign in',
  注册: 'Sign up',
  登录页: 'Sign in',
  '创建账号': 'Create account',
  完成: 'Done',
  继续: 'Continue',
  返回: 'Back',
  保存: 'Save',
  保存新密码: 'Save password',
  取消: 'Cancel',
  应用: 'Apply',
  关闭: 'Close',
  删除: 'Delete',
  归档: 'Archive',
  发送: 'Send',
  写邮件: 'Compose',
  收件箱: 'Inbox',
  已发送: 'Sent',
  草稿箱: 'Drafts',
  垃圾箱: 'Trash',
  搜索: 'Search',
  产品: 'Products',
  最新发布: 'Latest release',
  版本: 'Version',
  时间: 'When',
  发布记录: 'Release notes',
  文档: 'Docs',
  下载: 'Download',
  所有版本: 'All versions',
  归档版本: 'Archive',
  进入: 'Open',
  了解更多: 'Learn more',
  账号: 'Account',
  账号与安全: 'Account & security',
  验证邮箱: 'Verified email',
  登录方式: 'Sign-in methods',
  两步验证: 'Two-factor authentication',
  修改密码: 'Change password',
  当前密码: 'Current password',
  新密码: 'New password',
  确认新密码: 'Confirm new password',
  密码: 'Password',
  邮箱: 'Email',
  用户名: 'Username',
  显示名称: 'Display name',
  出生日期: 'Date of birth',
  外观: 'Appearance',
  语言: 'Language',
  主题: 'Theme',
  界面动效: 'Interface motion',
  对话: 'Chat',
  思考档位: 'Thinking level',
  展示思考过程: 'Show reasoning',
  更新与安全提醒: 'Update and security alerts',
  页面设置: 'Page settings',
  回到顶部: 'Back to top',
  站点: 'Site',
  资源: 'Resources',
  支持: 'Support',
  消息: 'Messages',
  通知: 'Notifications',
  全部: 'All',
  未读: 'Unread',
  选择一封邮件: 'Select a message',
  没有邮件: 'No messages',
  没有草稿: 'No drafts',
  发送中: 'Sending',
  已发送成功: 'Sent',
  额度: 'Quota',
  用量: 'Usage',
  规格: 'Plan',
};

const REVERSE = Object.fromEntries(Object.entries(DICT).map(([zh, en]) => [en, zh]));
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);

function walk(node, map) {
  if (node.nodeType === 3) {
    const raw = node.nodeValue;
    const key = raw.trim();
    if (!key || key.length > 24) return;
    const hit = map[key];
    if (!hit) return;
    const before = raw.slice(0, raw.indexOf(key));
    const after = raw.slice(raw.indexOf(key) + key.length);
    node.nodeValue = `${before}${hit}${after}`;
    return;
  }
  if (node.nodeType !== 1) return;
  if (SKIP.has(node.tagName)) return;
  if (node.hasAttribute && node.hasAttribute('data-i18n-skip')) return;
  for (const child of [...node.childNodes]) walk(child, map);
}

export function currentLanguage() {
  return document.documentElement.dataset.language === 'en' ? 'en' : 'zh';
}

export function applyLanguage(language) {
  const target = language === 'en' ? 'en' : 'zh';
  const previous = document.documentElement.dataset.language || 'zh';
  if (previous === target && document.documentElement.dataset.i18nApplied === target) {
    return target;
  }
  if (previous === 'en') document.documentElement.dataset.language = 'zh';
  if (previous === 'en') walk(document.body, REVERSE);
  document.documentElement.dataset.language = target;
  document.documentElement.lang = target === 'en' ? 'en' : 'zh-CN';
  if (target === 'en') walk(document.body, DICT);
  document.documentElement.dataset.i18nApplied = target;
  return target;
}

export function label(zh, en) {
  return currentLanguage() === 'en' ? en : zh;
}
