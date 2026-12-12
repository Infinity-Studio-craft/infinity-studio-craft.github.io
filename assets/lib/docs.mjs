// 站内资料索引：产品能力、接口约定与限制。资料查阅功能直接检索这份语料。

export const DOCS = [
  {
    id: 'studio-editor',
    product: 'studio',
    title: '编辑器与代码补全',
    href: '/studio/app/code',
    tags: ['studio', '补全', '编辑器', '快捷键'],
    body: '编辑器按文件保存，Ctrl+S 保存当前文件，Ctrl+Space 打开补全。补全只使用当前文件里的标识符、语言关键字与片段模板，不联网。补全候选按出现频率排序，Enter 或 Tab 插入，Esc 关闭。',
  },
  {
    id: 'studio-review',
    product: 'studio',
    title: '代码审查规则',
    href: '/studio/app/code',
    tags: ['studio', '审查', '建议', 'lint'],
    body: '审查在本地按规则扫描：残留的 TODO/FIXME、console.log、非严格相等、var 声明、超长行、空 catch、混用制表符与空格、疑似硬编码密钥、文件末尾缺少换行。结果给出行号与级别，不调用模型。',
  },
  {
    id: 'studio-media',
    product: 'studio',
    title: '视频粗剪与图片粗修',
    href: '/studio/app/video',
    tags: ['studio', '视频', '粗剪', '图片', '导出'],
    body: '视频粗剪在浏览器内解码，设置入点与出点后按原分辨率逐帧绘制到画布并用 MediaRecorder 导出 WebM，导出只包含选中区间。图片粗修提供亮度、对比度、饱和度、灰度、旋转与翻转，导出 PNG 或 JPEG，处理全部在画布完成。',
  },
  {
    id: 'studio-chat',
    product: 'studio',
    title: '工作台里的对话',
    href: '/studio/app/chat',
    tags: ['studio', '对话', '模型'],
    body: 'Studio 对话与 InfinityAI 共用模型目录，额度按 Studio 规格计算。对话可以引用当前文件内容，引用时整段代码会作为上下文发送。',
  },
  {
    id: 'server-gateway',
    product: 'server',
    title: 'Server 网关与节点',
    href: '/server/console/nodes',
    tags: ['server', '节点', '网关', '接入'],
    body: '节点指向一台兼容 OpenAI 格式的推理服务，填写地址与令牌后可以测试连通性，测试会请求 /v1/models 并记录延迟。节点只保存在当前账号的数据里，不会上传。',
  },
  {
    id: 'server-keys',
    product: 'server',
    title: 'Server 接入密钥',
    href: '/server/console/keys',
    tags: ['server', '密钥', '配额'],
    body: '接入密钥形如 isv_ 开头，用于替代登录态调用网关。密钥只显示一次完整值，列表里只保留前后缀。吊销后立即失效。',
  },
  {
    id: 'server-quota',
    product: 'server',
    title: 'Server 配额',
    href: '/server/console/quota',
    tags: ['server', '配额', '限制'],
    body: '配额按规格限制节点数、每日请求数与每日 token。请求与 token 由控制台的测试请求与节点检测累计，超出后网关返回 429。',
  },
  {
    id: 'ai-models',
    product: 'ai',
    title: '模型目录',
    href: '/ai/models',
    tags: ['ai', '模型', '上下文', '思考'],
    body: '模型分成 Genius1、Genius1.2、Arc 与 Think 四条线。上下文从 256K 到 1M，思考档位 off/low/high/xhigh/max/full 依次增加推理预算。规格决定能用到哪一档。',
  },
  {
    id: 'ai-v1',
    product: 'ai',
    title: 'OpenAI 兼容接口',
    href: '/ai/v1',
    tags: ['ai', 'api', 'v1', 'chat.completions'],
    body: 'GET /v1/models 返回可用模型，POST /v1/chat/completions 接受 model、messages、stream、thinking。响应里的 reasoning_content 是思考过程，infinity 字段说明规格、是否降档与 credits。',
  },
  {
    id: 'ai-anthropic',
    product: 'ai',
    title: 'Anthropic 兼容接口',
    href: '/ai/anthropic',
    tags: ['ai', 'api', 'anthropic', 'messages'],
    body: 'POST /anthropic/v1/messages 接受 model、messages、max_tokens、stream。响应 content 里 thinking 块与 text 块分开返回，usage 使用 input_tokens 与 output_tokens。',
  },
  {
    id: 'ai-batch',
    product: 'ai',
    title: '批量请求',
    href: '/ai/platform/console/batch',
    tags: ['ai', '批量', 'batch', '导出'],
    body: '批量页一次最多 20 条提示，按顺序调用 /v1/chat/completions，结果可以导出为 JSONL。每条记录带模型、内容与 token 用量。',
  },
  {
    id: 'ai-keys',
    product: 'ai',
    title: 'API 密钥',
    href: '/ai/platform/console/keys',
    tags: ['ai', '密钥', 'bearer'],
    body: '控制台创建的密钥以 inf-sk- 开头，放在 Authorization: Bearer 里调用 /v1 与 /anthropic。完整密钥只在创建时显示一次，可以随时吊销。',
  },
  {
    id: 'mail-send',
    product: 'mail',
    title: '发信通道',
    href: '/mail/settings',
    tags: ['mail', 'smtp', '发信', '配置'],
    body: 'Infinity Mail 通过 SMTP 发信。在设置里填写服务器地址、端口、账号与授权码后可测试连接；测试只做登录与退出，不发送邮件。发信时凭据只随请求转发给发信服务，不写入邮箱数据。',
  },
  {
    id: 'mail-quota',
    product: 'mail',
    title: '邮箱配额',
    href: '/mail/subscribe',
    tags: ['mail', '容量', '附件', '翻译'],
    body: '邮箱容量、附件大小与数量、翻译与建议次数都由规格决定。附件在发送前按总量校验，超出时返回明确错误，不会静默丢弃。',
  },
  {
    id: 'account-plan',
    product: 'infinity',
    title: '账号与规格',
    href: '/account',
    tags: ['账号', '规格', '订阅', '开发者'],
    body: '四个产品各自独立登录、独立规格。开发者账号可以自调规格与不限量开关，调整后立即作用于对应产品。',
  },
];

export function searchDocs(query) {
  const text = String(query || '').trim().toLowerCase();
  if (!text) return [];
  const words = text.split(/\s+/).filter(Boolean);
  return DOCS.map((entry) => {
    const haystack = `${entry.title} ${entry.tags.join(' ')} ${entry.body}`.toLowerCase();
    let score = 0;
    for (const word of words) {
      if (!haystack.includes(word)) continue;
      score += 1;
      if (entry.title.toLowerCase().includes(word)) score += 3;
      if (entry.tags.some((tag) => tag.toLowerCase().includes(word))) score += 2;
    }
    return { entry, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ entry, score }) => {
      const index = entry.body.toLowerCase().indexOf(words[0]);
      const start = Math.max(0, index - 24);
      return {
        id: entry.id,
        title: entry.title,
        product: entry.product,
        href: entry.href,
        source: '资料',
        score,
        snippet: entry.body.slice(start, start + 96),
      };
    });
}
