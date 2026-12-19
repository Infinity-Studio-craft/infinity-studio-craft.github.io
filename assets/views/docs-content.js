// InfinityAI 接口文档正文。全部内容对应已实现的端点与行为，示例可直接复制执行。

import { MODELS } from '../catalog-data.js';
import { DOC_EXTRA } from './docs-extra.js';
import { DOC_EXTRA_2 } from './docs-extra2.js';
import { DOC_EXTRA_3 } from './docs-extra3.js';
import { DOC_EXTRA_4 } from './docs-extra4.js';
import { DOC_EXTRA_5 } from './docs-extra5.js';

const modelRows = () => MODELS.map((model) => `<tr>
  <td class="mono">${model.id}</td>
  <td class="num">${model.input}</td>
  <td class="num">${model.output}</td>
  <td class="num">${model.cacheRead}</td>
  <td class="num">${model.cacheStore}</td>
  <td class="num">${model.context}</td>
  <td>${Array.isArray(model.thinking) ? model.thinking.join(' · ') : '—'}</td>
  <td>${model.open ? '开源' : '闭源'}</td>
</tr>`).join('');

export const AI_DOC_SECTIONS = [
  {
    title: '这份文档讲什么',
    html: `<p class="docs-text">InfinityAI 对外提供两条调用路径：OpenAI 兼容的 <span class="mono">/v1</span> 与 Anthropic 兼容的 <span class="mono">/anthropic</span>。两条路径背后是同一套账号、同一份模型清单与同一套计费口径，区别只在请求与响应的字段形状。</p>
      <p class="docs-text">文档按「先跑通一条请求」的顺序组织：先给你能直接粘贴执行的 curl，再解释每个字段，最后说明错误、配额、缓存、批量与思考档位的细节。任何一节都可以单独分享，地址栏里的锚点就是分享链接。</p>
      <table><thead><tr><th>你想做的事</th><th>跳到</th></tr></thead><tbody>
        <tr><td>五分钟内跑通第一次请求</td><td><a href="#6-五分钟跑通">五分钟跑通</a></td></tr>
        <tr><td>查模型名与上下文长度</td><td><a href="#5-模型清单">模型清单</a></td></tr>
        <tr><td>接流式输出</td><td><a href="#9-流式响应逐块解析">流式响应</a></td></tr>
        <tr><td>把思考过程显示出来</td><td><a href="#10-思考过程怎么拿">思考过程</a></td></tr>
        <tr><td>对账、看花了多少</td><td><a href="#17-用量与计费口径">用量与计费</a></td></tr>
        <tr><td>排查 401 / 429 / 503</td><td><a href="#20-错误码与排查顺序">错误码</a></td></tr>
      </tbody></table>`,
  },
  {
    title: '两个入口与域名',
    html: `<p class="docs-text">接口跑在 Cloudflare Pages Functions 上，域名 <span class="mono">https://infinity-relay.pages.dev</span>。网站本身是 <span class="mono">https://infinity-studio-craft.github.io</span>，它只提供界面，不提供接口 —— 这是静态托管的物理限制，不是权限问题。所以把请求发到 github.io 只会拿回一页 HTML，务必用中转域名。</p>
      <table><thead><tr><th>入口</th><th>方法</th><th>用途</th></tr></thead><tbody>
        <tr><td class="mono">/v1/models</td><td>GET</td><td>模型清单</td></tr>
        <tr><td class="mono">/v1/chat/completions</td><td>POST</td><td>对话补全，支持流式</td></tr>
        <tr><td class="mono">/anthropic/v1/messages</td><td>POST</td><td>Anthropic 形状的对话补全</td></tr>
        <tr><td class="mono">/api/ai/relay</td><td>POST</td><td>控制台与对话页使用的内部通道，字段更宽（可带 product、thinking）</td></tr>
        <tr><td class="mono">/api/ai/status</td><td>GET</td><td>上游健康与延迟，可用于你自己的监控</td></tr>
        <tr><td class="mono">/health</td><td>GET</td><td>最轻量的存活探测</td></tr>
      </tbody></table>`,
  },
  {
    title: '鉴权与密钥',
    html: `<p class="docs-text">请求头带 <span class="mono">Authorization: Bearer &lt;KEY&gt;</span>。密钥在控制台「密钥」页创建，创建时完整显示一次，之后列表只保留前后几位；删除即刻失效，轮换会立刻让旧值失效。</p>
      <p class="docs-text">浏览器里的对话页不需要你手动填密钥：它使用当前登录会话，令牌只在服务端参与转发，页面代码里没有任何密钥常量。写脚本、用第三方客户端时才需要 Bearer 密钥。</p>
      <pre>Authorization: Bearer inf_sk_xxxxxxxxxxxx
Content-Type: application/json</pre>
      <p class="docs-text">把密钥放进环境变量，不要写进仓库、不要写进前端代码、不要贴进 Issue。密钥一旦泄漏，先轮换再排查日志。</p>`,
  },
  {
    title: '五分钟跑通',
    html: `<p class="docs-text">先确认接口活着，再发一条最短的对话。两条命令都在 Windows CMD 与 macOS/Linux 的 shell 里可用。</p>
      <pre>curl https://infinity-relay.pages.dev/v1/models</pre>
      <pre>curl -X POST https://infinity-relay.pages.dev/v1/chat/completions ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer %INFINITY_KEY%" ^
  -d "{\\"model\\":\\"Think-1\\",\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\\"say ok\\"}]}"</pre>
      <p class="docs-text">返回里 <span class="mono">choices[0].message.content</span> 是正文，<span class="mono">choices[0].message.reasoning_content</span> 是思考（Think 系列才有）。正文用中文问就回中文，用英文问就回英文，不做语言强制。</p>`,
  },
  {
    title: '模型清单',
    html: `<p class="docs-text">下面是当前 15 个模型的定价与能力，价格单位是「每百万 token 的 credits」，与控制台「模型与定价」页同源，可导出 CSV。</p>
      <table><thead><tr><th>模型</th><th class="num">输入</th><th class="num">输出</th><th class="num">缓存读</th><th class="num">缓存存</th><th class="num">上下文</th><th>思考档位</th><th>权重</th></tr></thead>
      <tbody>${modelRows()}</tbody></table>
      <p class="docs-text">模型名区分大小写，<span class="mono">Arc-1.5 Max</span> 中间那个空格不能省。请求里写了清单外的名字不会报错，会回落到同规格最接近的模型，响应里的 <span class="mono">model</span> 字段告诉你实际用了哪个。</p>`,
  },
  {
    title: '请求字段逐个说清',
    html: `<table><thead><tr><th>字段</th><th>类型</th><th>必填</th><th>说明</th></tr></thead><tbody>
        <tr><td class="mono">model</td><td>string</td><td>是</td><td>模型名，见上一节</td></tr>
        <tr><td class="mono">messages</td><td>array</td><td>是</td><td>role 取 system / user / assistant，content 是字符串</td></tr>
        <tr><td class="mono">stream</td><td>bool</td><td>否</td><td>true 时返回 text/event-stream</td></tr>
        <tr><td class="mono">thinking</td><td>string</td><td>否</td><td>off / low / high / max，模型不支持时忽略</td></tr>
        <tr><td class="mono">max_tokens</td><td>number</td><td>否</td><td>输出上限，默认按模型规格</td></tr>
        <tr><td class="mono">temperature</td><td>number</td><td>否</td><td>透传给上游，范围以模型为准</td></tr>
      </tbody></table>
      <p class="docs-text">多轮对话就是不断往 <span class="mono">messages</span> 里追加：user 提问、assistant 回答、再 user 追问。服务端不替你保存上下文，历史由客户端自己维护 —— 这样你完全掌握发给模型的内容。</p>
      <pre>{
  "model": "Genius1.2",
  "messages": [
    { "role": "system", "content": "回答保持简短。" },
    { "role": "user", "content": "解释一下缓存命中率" },
    { "role": "assistant", "content": "缓存命中率是命中次数除以总请求次数。" },
    { "role": "user", "content": "举一个例子" }
  ],
  "thinking": "high",
  "stream": false
}</pre>`,
  },
  {
    title: '单条请求的完整响应',
    html: `<p class="docs-text">非流式响应是标准 chat.completion 结构，额外带一个 infinity 段说明计费口径。</p>
      <pre>{
  "id": "chatcmpl-mxtuo0bo",
  "object": "chat.completion",
  "created": 1797650454,
  "model": "@cf/openai/gpt-oss-120b",
  "choices": [{
    "index": 0,
    "message": {
      "role": "assistant",
      "content": "ok",
      "reasoning_content": "The user says \\"say ok\\". They want a response \\"ok\\"."
    },
    "finish_reason": "stop"
  }],
  "usage": { "prompt_tokens": 203, "completion_tokens": 48, "total_tokens": 251 },
  "infinity": { "plan": "max", "downgraded": false, "credits": 0.012 }
}</pre>
      <p class="docs-text"><span class="mono">model</span> 是后端真实模型标识，与你请求的名字可能不同；<span class="mono">downgraded</span> 为 true 表示规格不足被降级；<span class="mono">credits</span> 是这次请求的估算消耗。</p>`,
  },
  {
    title: '流式响应逐块解析',
    html: `<p class="docs-text"><span class="mono">"stream": true</span> 时返回 <span class="mono">text/event-stream</span>，每个事件以 <span class="mono">data: </span> 开头、以空行结束，最后一行是 <span class="mono">data: [DONE]</span>。</p>
      <pre>data: {"choices":[{"delta":{"content":"缓"}}]}
data: {"choices":[{"delta":{"reasoning_content":"先算命中率…"}}]}
data: {"choices":[{"delta":{"content":"存命中率是"}}]}
data: {"choices":[{"delta":{"content":"命中次数除以总请求次数。"}}]}
data: [DONE]</pre>
      <p class="docs-text">解析要点：</p>
      <ul class="docs-list">
        <li>按空行切分事件，不要按行解析 JSON。</li>
        <li>跳过 <span class="mono">[DONE]</span>，它不是 JSON。</li>
        <li><span class="mono">delta.content</span> 与 <span class="mono">delta.reasoning_content</span> 可能交替到达，分别累加。</li>
        <li>连接中断时保留已收到的内容，再重试一次完整请求；不要重发已渲染的片段。</li>
      </ul>
      <pre>const response = await fetch('https://infinity-relay.pages.dev/v1/chat/completions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
  body: JSON.stringify({ model: 'Think-1', messages, stream: true })
});
const reader = response.body.getReader();
const decoder = new TextDecoder();
let buffer = '';
for (;;) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });
  const blocks = buffer.split('\\n\\n');
  buffer = blocks.pop();
  for (const block of blocks) {
    const line = block.split('\\n').find((row) => row.startsWith('data: '));
    if (!line) continue;
    const payload = line.slice(6).trim();
    if (payload === '[DONE]') continue;
    const delta = JSON.parse(payload).choices?.[0]?.delta || {};
    if (delta.reasoning_content) renderThinking(delta.reasoning_content);
    if (delta.content) renderText(delta.content);
  }
}</pre>`,
  },
  {
    title: '思考过程怎么拿',
    html: `<p class="docs-text">支持思考档位的模型（Think 系列、部分 Arc 型号）会先产出思考、再产出正文。思考放在 <span class="mono">reasoning_content</span>，与 <span class="mono">content</span> 完全分开，不会混进正文里。</p>
      <p class="docs-text">非流式：读 <span class="mono">choices[0].message.reasoning_content</span>；流式：读每个 <span class="mono">delta.reasoning_content</span>。Anthropic 入口则是一个独立的 <span class="mono">{"type":"thinking"}</span> 块。</p>
      <p class="docs-text">界面里思考默认折叠，展开可以看到完整推理；收起后标题显示「已思考（用时 N 秒）」。如果你只想给终端用户看结论，把 thinking 设为 <span class="mono">"off"</span>，既省 token 也不展示过程。</p>
      <table><thead><tr><th>档位</th><th>行为</th></tr></thead><tbody>
        <tr><td class="mono">off</td><td>不产出思考，只有正文</td></tr>
        <tr><td class="mono">low</td><td>短思考，适合简单问答</td></tr>
        <tr><td class="mono">high</td><td>默认档，推理与速度平衡</td></tr>
        <tr><td class="mono">max</td><td>最长思考，适合推导、代码、数学</td></tr>
      </tbody></table>`,
  },
  {
    title: 'Anthropic 入口的字段映射',
    html: `<p class="docs-text">如果你已经有 Anthropic 形态的客户端，只改 base URL 与密钥即可，字段不需要重写。</p>
      <table><thead><tr><th>Anthropic</th><th>本服务</th></tr></thead><tbody>
        <tr><td class="mono">model</td><td>同名，走同一份模型清单</td></tr>
        <tr><td class="mono">messages[].content</td><td>字符串或分块数组，会拼成文本</td></tr>
        <tr><td class="mono">system</td><td>会变成一条 system 消息插到最前</td></tr>
        <tr><td class="mono">max_tokens</td><td>输出上限</td></tr>
        <tr><td class="mono">content[]</td><td>响应里拆成 thinking 与 text 两块</td></tr>
      </tbody></table>
      <pre>{
  "id": "msg_mxtuo29p",
  "type": "message",
  "role": "assistant",
  "model": "@cf/openai/gpt-oss-120b",
  "content": [
    { "type": "thinking", "thinking": "User says 'say ok'. Should reply 'ok'." },
    { "type": "text", "text": "ok" }
  ],
  "stop_reason": "end_turn",
  "usage": { "input_tokens": 209, "output_tokens": 123 }
}</pre>`,
  },
  {
    title: 'curl 示例合集',
    html: `<p class="docs-text">Windows CMD 用 <span class="mono">^</span> 续行，bash 用 <span class="mono">\\</span> 续行。</p>
      <pre>rem 1. 模型清单
curl https://infinity-relay.pages.dev/v1/models

rem 2. 非流式
curl -X POST https://infinity-relay.pages.dev/v1/chat/completions ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer %INFINITY_KEY%" ^
  -d "{\\"model\\":\\"Genius1.2\\",\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\\"你好\\"}]}"

rem 3. 流式（-N 关闭缓冲）
curl -N -X POST https://infinity-relay.pages.dev/v1/chat/completions ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer %INFINITY_KEY%" ^
  -d "{\\"model\\":\\"Think-1\\",\\"stream\\":true,\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\\"写一首短诗\\"}]}"

rem 4. Anthropic 形状
curl -X POST https://infinity-relay.pages.dev/anthropic/v1/messages ^
  -H "Content-Type: application/json" ^
  -d "{\\"model\\":\\"Think-1\\",\\"max_tokens\\":256,\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\\"总结：静态站点为什么不能直接提供 API\\"}]}"</pre>`,
  },
  {
    title: 'JavaScript 客户端（浏览器 / Node）',
    html: `<p class="docs-text">浏览器里直接调用需要注意 CORS：中转对所有来源开放，密钥不要写在前端。生产环境请把请求放到自己的服务端。</p>
      <pre>const ENDPOINT = 'https://infinity-relay.pages.dev/v1/chat/completions';

export async function ask(prompt, { model = 'Think-1', thinking = 'high' } = {}) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.INFINITY_KEY },
    body: JSON.stringify({ model, thinking, messages: [{ role: 'user', content: prompt }] })
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || 'HTTP ' + response.status);
  }
  const data = await response.json();
  return {
    text: data.choices[0].message.content,
    thinking: data.choices[0].message.reasoning_content || '',
    usage: data.usage
  };
}</pre>`,
  },
  {
    title: 'Python 客户端（只用标准库）',
    html: `<p class="docs-text">不依赖 openai 包，避免版本冲突。需要流式时把 <span class="mono">stream</span> 设 true 并按行读。</p>
      <pre>import json, os, urllib.request

def ask(prompt, model="Think-1"):
    body = json.dumps({"model": model, "messages": [{"role": "user", "content": prompt}]}).encode()
    request = urllib.request.Request(
        "https://infinity-relay.pages.dev/v1/chat/completions",
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {os.environ['INFINITY_KEY']}",
        },
    )
    payload = json.load(urllib.request.urlopen(request, timeout=60))
    message = payload["choices"][0]["message"]
    return message["content"], message.get("reasoning_content", "")

if __name__ == "__main__":
    text, thinking = ask("用一句话解释递归")
    print(thinking)
    print(text)</pre>`,
  },
  {
    title: '用 OpenAI 官方 SDK 接入',
    html: `<p class="docs-text">把 base_url 指到中转域名即可，模型名用清单里的名字。</p>
      <pre>from openai import OpenAI

client = OpenAI(base_url="https://infinity-relay.pages.dev/v1", api_key=os.environ["INFINITY_KEY"])
stream = client.chat.completions.create(
    model="Think-1",
    messages=[{"role": "user", "content": "用三句话解释缓存"}],
    stream=True,
)
for chunk in stream:
    delta = chunk.choices[0].delta
    if getattr(delta, "reasoning_content", None):
        print(delta.reasoning_content, end="", flush=True)
    if delta.content:
        print(delta.content, end="", flush=True)</pre>`,
  },
  {
    title: '上下文与长会话',
    html: `<p class="docs-text">上下文长度写在模型清单里，<span class="mono">262K</span> 表示约 26 万 token。超出上限会被上游截断，表现是模型「忘了」更早的内容而不是报错。</p>
      <ul class="docs-list">
        <li>长对话请自己裁剪：保留 system、最近若干轮，以及被反复引用的关键片段。</li>
        <li>把稳定不变的长材料放在最前面，配合缓存可以显著降本。</li>
        <li>摘要式压缩比重放全文更省：先把旧对话总结成一段，再作为 system 附加。</li>
        <li>单条消息过长时先本地截断，避免整次请求因一条消息超限失败。</li>
      </ul>`,
  },
  {
    title: '缓存怎么省钱',
    html: `<p class="docs-text">缓存分三档计费：缓存写（首次写入）、缓存读（命中，最便宜）、缓存存储（按小时计）。命中前提是前缀完全一致 —— 把 system、工具说明、长文档放在最前，把变化的部分放在最后。</p>
      <table><thead><tr><th>做法</th><th>效果</th></tr></thead><tbody>
        <tr><td>固定 system 前缀</td><td>同一会话内多次请求可命中</td></tr>
        <tr><td>把用户输入放末尾</td><td>不破坏前缀，命中率最高</td></tr>
        <tr><td>频繁改写开头</td><td>几乎不命中，等于全价</td></tr>
        <tr><td>缓存长期挂着</td><td>产生存储费用，长会话结束后可清理</td></tr>
      </tbody></table>`,
  },
  {
    title: '批量请求与并发',
    html: `<p class="docs-text">控制台「批量」页一次可以提交多条 prompt，按顺序调用同一个端点并把结果并排显示，适合跑评测或批量改写。脚本里并发时请自己限流：上游对突发请求会返回 429。</p>
      <ul class="docs-list">
        <li>并发建议从 4 起，逐步加到稳定值；出现 429 就退避。</li>
        <li>批量任务的失败项单独记录，重试只重发失败的那几条。</li>
        <li>长任务放后台跑，别把控制台请求卡在前台状态里。</li>
      </ul>`,
  },
  {
    title: '用量与计费口径',
    html: `<p class="docs-text">只有成功的请求计入用量，失败与中断不计。用量按输入、输出分别乘单价再相加，缓存命中部分按缓存读价，批量价单独一档。控制台「用量」页给出今日、7 天、30 天与逐条请求记录（时间、模型、来源、token、credits、状态码）。</p>
      <table><thead><tr><th>场景</th><th>计入方式</th></tr></thead><tbody>
        <tr><td>成功返回</td><td>按 usage 的实际 token 计</td></tr>
        <tr><td>流式中途断开</td><td>不计</td></tr>
        <tr><td>上游 429 / 503</td><td>不计</td></tr>
        <tr><td>缓存命中</td><td>命中部分按缓存读价</td></tr>
        <tr><td>批量请求</td><td>按批量档位价</td></tr>
      </tbody></table>`,
  },
  {
    title: '服务状态与自建监控',
    html: `<p class="docs-text"><span class="mono">/api/ai/status</span> 返回上游健康、延迟与可用模型数量；<span class="mono">/health</span> 只回一个极小的 JSON，适合做存活探测。两者都可被你的监控直接调用。</p>
      <pre>curl https://infinity-relay.pages.dev/health
{"ok":true,"service":"infinity-data","repo":"...","cache":true}

curl https://infinity-relay.pages.dev/api/ai/status
{"ok":true,"data":{"relay":...}}</pre>
      <p class="docs-text">建议每 60 秒探测一次，连续三次失败再告警，避免把上游抖动当故障。</p>`,
  },
  {
    title: '错误码与排查顺序',
    html: `<table><thead><tr><th>状态</th><th>代码</th><th>含义与处理</th></tr></thead><tbody>
        <tr><td class="mono">401</td><td class="mono">NOT_AUTHENTICATED</td><td>密钥缺失或失效，去控制台轮换后重试</td></tr>
        <tr><td class="mono">403</td><td class="mono">FORBIDDEN</td><td>该动作仅开发者可用</td></tr>
        <tr><td class="mono">422</td><td class="mono">EMPTY_MESSAGES</td><td>messages 为空或字段名写错</td></tr>
        <tr><td class="mono">429</td><td class="mono">QUOTA_EXCEEDED</td><td>当日额度用完或并发过高，退避后重试</td></tr>
        <tr><td class="mono">503</td><td class="mono">UPSTREAM_UNAVAILABLE</td><td>上游暂时不可用，指数退避重试 1~3 次</td></tr>
        <tr><td class="mono">513</td><td class="mono">account_data_wrong</td><td>账号数据校验失败，重新登录</td></tr>
      </tbody></table>
      <p class="docs-text">排查顺序建议：先 <span class="mono">curl /v1/models</span> 确认网络与域名 → 再看状态码 → 再看 <span class="mono">error.message</span> → 最后才怀疑模型名。绝大多数「接口不通」是把请求发到了 github.io。</p>`,
  },
  {
    title: '速率限制与退避策略',
    html: `<p class="docs-text">上游对突发流量敏感，密集请求会得到 429 或 503。推荐指数退避：第一次 1 秒，之后 2、4、8 秒，最多 3 次；仍失败就记录下来等下一轮。</p>
      <pre>async function withRetry(task, attempts = 3) {
  for (let i = 0; i < attempts; i += 1) {
    try { return await task(); }
    catch (error) {
      if (!/429|503/.test(String(error.message))) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** i));
    }
  }
  throw new Error('重试用尽');
}</pre>`,
  },
  {
    title: '安全与数据边界',
    html: `<ul class="docs-list">
        <li>令牌只存在服务端环境变量里，前端产物中没有任何密钥常量。</li>
        <li>对话内容保存在你自己的浏览器本地库，并按需同步到你账号的云端快照。</li>
        <li>密码只存 <span class="mono">{salt, hash}</span>，不存明文；登录失败不会提示「账号是否存在」。</li>
        <li>分享链接把对话编码在链接自身里，不经过服务器存档，谁拿到链接谁能看，撤回就是把链接作废。</li>
        <li>密钥泄漏时先轮换再排查，不要先删账号。</li>
      </ul>`,
  },
  {
    title: '控制台各页做什么',
    html: `<table><thead><tr><th>页面</th><th>能做的事</th></tr></thead><tbody>
        <tr><td>概览</td><td>规格、今日对话数、累计 credits、可用模型数</td></tr>
        <tr><td>密钥</td><td>创建、轮换、删除；创建时完整显示一次</td></tr>
        <tr><td>用量</td><td>今日/7 天/30 天、逐条请求记录</td></tr>
        <tr><td>模型与定价</td><td>15 个模型的完整价格，排序、筛选、导出 CSV</td></tr>
        <tr><td>批量</td><td>一次多条 prompt 顺序执行</td></tr>
        <tr><td>试运行</td><td>在浏览器里直接发一次请求并看原始返回</td></tr>
        <tr><td>OAuth 应用</td><td>注册第三方应用、查看回调与密钥</td></tr>
        <tr><td>兑换码</td><td>生成与核销，数量不设上限</td></tr>
      </tbody></table>`,
  },
  {
    title: '从别的服务迁过来',
    html: `<p class="docs-text">迁移通常是三步：换 base URL、换密钥、核对模型名。字段形状不用改 —— 我们同时提供 OpenAI 与 Anthropic 两种形状。</p>
      <ol class="docs-list">
        <li>把 <span class="mono">base_url</span> 指向 <span class="mono">https://infinity-relay.pages.dev/v1</span>。</li>
        <li>把 API key 换成控制台签发的那把。</li>
        <li>把模型名换成清单里的名字，跑一条最小请求确认。</li>
        <li>如果原来依赖 <span class="mono">reasoning</span> 字段，改成读 <span class="mono">reasoning_content</span>。</li>
        <li>如果原来依赖流式的 <span class="mono">event:</span> 行，改用 <span class="mono">data:</span> 行解析。</li>
      </ol>`,
  },
  {
    title: '常见问题',
    html: `<p class="docs-text"><strong>请求一直返回 HTML。</strong>你把请求发到了 github.io。接口在中转域名上。</p>
      <p class="docs-text"><strong>正文是空的，只有思考。</strong>思考档位太高而 max_tokens 太小，思考把预算用完了。提高 max_tokens 或把 thinking 降到 low。</p>
      <p class="docs-text"><strong>模型名写错会报错吗？</strong>不会，会回落到同规格最接近的模型，响应里的 model 字段是真实用的那个。</p>
      <p class="docs-text"><strong>流式怎么处理断线？</strong>保留已收到的内容，重发一次完整请求；不要拼接两次的结果。</p>
      <p class="docs-text"><strong>为什么同一句话两次回答不一样？</strong>模型默认带采样。需要稳定输出时降低 temperature，或把要求写进 system。</p>
      <p class="docs-text"><strong>能自定义思考语言吗？</strong>思考跟随输入语言；要强制中文就在 system 里写明「用中文思考」。</p>`,
  },
  {
    title: '版本与变更记录',
    html: `<table><thead><tr><th>版本</th><th>变更</th></tr></thead><tbody>
        <tr><td class="mono">3.5.4</td><td>/v1 与 /anthropic 改为真实 HTTP 接口，文档 Base URL 指向中转域名</td></tr>
        <tr><td class="mono">3.5.3</td><td>Infinity Cloud 备份页、Microsoft 自带 Entra 应用接入</td></tr>
        <tr><td class="mono">3.5.1</td><td>Cloudflare 服务页，含真实模型探测</td></tr>
        <tr><td class="mono">3.5.0</td><td>章节化文档、对话自包含分享、模型定价表</td></tr>
      </tbody></table>
      <p class="docs-text">接口形状向后兼容：新增字段不会破坏旧客户端，删除字段会先在一个大版本里标注废弃。</p>`,
  },
];

for (const section of AI_DOC_SECTIONS) {
  const extra = DOC_EXTRA[section.title];
  if (extra) section.html += extra;
  const extra2 = DOC_EXTRA_2[section.title];
  if (extra2) section.html += extra2;
  const extra3 = DOC_EXTRA_3[section.title];
  if (extra3) section.html += extra3;
  const extra4 = DOC_EXTRA_4[section.title];
  if (extra4) section.html += extra4;
  const extra5 = DOC_EXTRA_5[section.title];
  if (extra5) section.html += extra5;
}
