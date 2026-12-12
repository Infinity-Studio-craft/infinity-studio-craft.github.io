// 页面版本：默认最新，选择结果保存在 localStorage。

export const PAGE_VERSION = '1.2.21';

export const PAGE_VERSIONS = [
  ['1.0.0', '2026-08-03', '首个公开版本：首页、Infinity Mail、Studio、InfinityOS 与账号登录注册。'],
  ['1.0.1', '2026-08-09', '登录令牌超时跳转与注册密码校验。'],
  ['1.0.2', '2026-08-16', '订阅页与支付流程。'],
  ['1.0.3', '2026-08-24', '邮件列表、阅读与附件下载。'],
  ['1.0.4', '2026-09-02', '账户主页、个人信息编辑与个人空间。'],
  ['1.0.5', '2026-09-10', '关闭账户流程与两步验证。'],
  ['1.1.0', '2026-09-18', 'InfinityAI 对话与模型目录。'],
  ['1.1.1', '2026-09-25', '对话历史与思考过程展示。'],
  ['1.1.2', '2026-10-02', 'AI 平台控制台：密钥、用量与批量。'],
  ['1.1.3', '2026-10-09', '/v1 与 /anthropic 兼容接口。'],
  ['1.1.4', '2026-10-16', '页面设置：主题、壁纸与材质。'],
  ['1.1.5', '2026-10-22', '字号、UI 大小与对比度。'],
  ['1.2.0', '2026-10-28', '26 套主题与订阅额度展示。'],
  ['1.2.1', '2026-11-01', '额度执行与超额结算。'],
  ['1.2.2', '2026-11-03', '开发者账号额度调整。'],
  ['1.2.3', '2026-11-05', '邮件安全链接与翻译额度。'],
  ['1.2.4', '2026-11-07', '全局消息中心。'],
  ['1.2.5', '2026-11-09', '项目问题报告与反馈。'],
  ['1.2.6', '2026-11-11', '下载页与感谢页直链。'],
  ['1.2.7', '2026-11-13', 'Studio 工作台路由与样式。'],
  ['1.2.8', '2026-11-15', '邮件星标、草稿与永久删除。'],
  ['1.2.9', '2026-11-17', '发信通道与附件类型。'],
  ['1.2.10', '2026-11-19', '分块加载与骨架屏。'],
  ['1.2.11', '2026-11-21', '移除 Server 产品与接口。'],
  ['1.2.12', '2026-11-23', '全站 Fluent 2 视觉与过渡动效。'],
  ['1.2.13', '2026-11-25', '圆角、动效、光照与水面/烟雾材质。'],
  ['1.2.14', '2026-11-27', '浅色主题文字可读性。'],
  ['1.2.15', '2026-11-29', 'UI 大小贴边与视口卡屏。'],
  ['1.2.16', '2026-12-01', '严格限额与绑卡支付。'],
  ['1.2.17', '2026-12-03', '个人空间项目卡片与头像链接。'],
  ['1.2.18', '2026-12-05', '项目仓库：代码页与 GitHub Releases。'],
  ['1.2.19', '2026-12-07', 'Arc Cloud 服务、文档与控制台。'],
  ['1.2.20', '2026-12-09', '页面设置保存、应用与取消。'],
  ['1.2.21', '2026-12-12', '当前版本：水波收敛、设置草稿与页面版本切换。'],
].map(([id, date, note]) => ({ id, date, note }));

export const VERSION_FEATURES = {
  messages: '1.2.4',
  issues: '1.2.5',
  repoCode: '1.2.18',
  arc: '1.2.19',
  themesFull: '1.2.0',
  materialsAdvanced: '1.2.13',
  pageSettings: '1.1.4',
  fluent2: '1.2.12',
};

function parts(version) {
  return String(version || '0.0.0').split('.').map((value) => Number(value) || 0);
}

export function compareVersion(a, b) {
  const left = parts(a);
  const right = parts(b);
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

export function atLeast(version, target) {
  return compareVersion(version, target) >= 0;
}

export function supports(feature, version) {
  const since = VERSION_FEATURES[feature];
  return since ? atLeast(version, since) : true;
}

export function versionInfo(id) {
  return PAGE_VERSIONS.find((item) => item.id === id) || PAGE_VERSIONS[PAGE_VERSIONS.length - 1];
}
