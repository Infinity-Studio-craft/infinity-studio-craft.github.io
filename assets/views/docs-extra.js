// 每章补足正文：把「怎么用、为什么这样、出错时怎么办」写清楚，保证单章可独立阅读。

export const DOC_EXTRA = {
  '这份文档讲什么': `
    <p class="docs-text">接口文档最容易犯的错是只给字段表：读者照抄一次请求，跑通了，然后在第二个请求上撞墙——不知道流式怎么拼、不知道 429 要不要重试、不知道思考内容和正文是分开的。这份文档刻意避开那种写法，每一章都同时回答三件事：这个能力是什么、调用它的最短路径是什么、失败时先看哪里。</p>
    <p class="docs-text">章节之间用「一次只显示一章」的方式呈现，左侧是目录，右侧是正文。你可以按键盘左右方向键翻章，也可以点侧栏；地址栏会跟着变成当前章的锚点，把链接发给别人，对方打开就直接落在这一章。侧栏顶部的搜索框只在章节标题和正文里找词，命中为零时会明确告诉你没有匹配，而不是留下一个空白列表让你猜。</p>
    <p class="docs-text">如果你只打算读一章，建议读「五分钟跑通」和「错误码与排查顺序」。前者让你拿到第一次真实返回，后者在你把域名写错、把密钥贴错、把模型名记错时告诉你该看哪里。其余章节按需查阅即可，不需要从头读到尾。</p>`,
  '两个入口与域名': `
    <p class="docs-text">把「网站」和「接口」分成两个域名不是洁癖，是托管方式的硬约束。GitHub Pages 只会把请求路径映射到磁盘上的文件；<span class="mono">/v1/models</span> 这种路径既没有对应文件，也没有运行时去处理它，于是 Pages 会退回 404 页或首页 HTML。你看到的 <span class="mono"><html lang="zh-CN"></span> 不是接口返回了错误，而是它根本没有接口这个概念。</p>
    <p class="docs-text">Cloudflare Pages Functions 则允许在同一个项目里写 <span class="mono">_worker.js</span>，任何路径都能进到 JavaScript 运行时，因此可以在那里实现鉴权、模型映射、SSE 转发、错误码归一。接口域名 <span class="mono">infinity-relay.pages.dev</span> 就是这个运行时；它能读取密钥、能出网调用上游、能流式地把字节推回客户端。</p>
    <p class="docs-text">两条入口共用同一套限流与计费逻辑，区别只是响应形状。选 OpenAI 形状就用 <span class="mono">/v1</span>，选 Anthropic 形状就用 <span class="mono">/anthropic</span>；两者不要混着拼 —— 例如把 Anthropic 的 <span class="mono">max_tokens</span> 发给 <span class="mono">/v1</span> 会被当作未知字段忽略，表面能跑通，实际输出长度由服务端默认值决定，排查起来很费时间。</p>`,
  '鉴权与密钥': `
    <p class="docs-text">密钥是一次性展示的。创建成功后页面会显示完整值一次，关掉面板就只剩前后几位。这不是故作神秘：浏览器本地存储会被同步、会被导出、会被截图，完整值长期停在界面上等于把它交给所有能碰到这台机器的人。真需要再次查看时，正确做法是轮换一把新的，然后把旧的那把删掉。</p>
    <p class="docs-text">每把密钥可以带两个额外约束：额度（credits）与有效期（天）。额度留空表示不设上限，有效期留空表示长期有效。额度用完时请求会拿到 429，而不是静默降级；有效期到了同样直接拒绝。这样你可以给临时脚本发一把三天有效、额度很小的密钥，跑完就删，不必担心忘记。</p>
    <p class="docs-text">浏览器里的产品页不需要你手动粘贴密钥。它使用的是登录会话：页面只把请求发给同源或中转，令牌留在服务端参与转发。也就是说，你在这台机器上登录一次，对话页、控制台、试运行都能直接用；而在别人的机器上打开同样的页面，看不到你的密钥，也调不动你的额度。</p>
    <p class="docs-text">如果密钥已经泄漏：先在控制台轮换，让旧值立刻失效，再去看用量记录里有没有异常时间的请求。不要先删账号——删账号会让你失去查账能力，而轮换已经能立刻止血。</p>`,
  '五分钟跑通': `
    <p class="docs-text">第一次调用只做两件事：确认域名通、确认密钥对。先拉模型清单，这一步不需要鉴权，返回一个 JSON 数组就说明网络与域名没问题；如果这一步拿回的是 HTML，说明你打到了 github.io，回到上一章换域名。</p>
    <p class="docs-text">第二步发一条最短的对话。请求体只需要 <span class="mono">model</span> 和 <span class="mono">messages</span> 两个字段，<span class="mono">stream</span> 不写默认非流式。返回里重点看三处：<span class="mono">choices[0].message.content</span> 是正文，<span class="mono">choices[0].message.reasoning_content</span> 是思考（Think 系列才有），<span class="mono">usage</span> 是这次消耗的 token。三个都在，说明整条链路从鉴权到上游都通了。</p>
    <p class="docs-text">Windows CMD 的续行符是 <span class="mono">^</span>，且 JSON 里的双引号要写成 <span class="mono">\\"</span>；PowerShell 会把 <span class="mono">^</span> 当转义、把 <span class="mono">{}</span> 当脚本块，所以文档里给的命令是 CMD 与 bash 两种写法，别混用。如果复制粘贴后报 <span class="mono">Unexpected token</span>，多半是引号在终端里被吃掉了，改成把 JSON 存成文件再用 <span class="mono">--data @body.json</span> 发送最稳。</p>
    <p class="docs-text">跑通之后立刻做一件事：把这条命令存成脚本并加上重试。第一次成功不代表第二次不会被限流，而带重试的最小脚本能省掉后面大量「为什么刚才还行现在不行」的排查。</p>`,
  '模型清单': `
    <p class="docs-text">清单里的价格单位是「每百万 token 的 credits」，分输入价与输出价；缓存读、缓存写、缓存存储是三档缓存费用，批量价是走批量通道时的折扣价。同一个模型在不同档位下的差距可能达到十倍，所以选型时不要只看输入价——长输出场景下输出价才是主成本。</p>
    <p class="docs-text">上下文列写的是上限，<span class="mono">524K</span> 约等于 52 万 token。它决定你一次能塞多少历史；超出上限不会报错，而是被上游截断，表现为模型「忘了」早期内容。需要长记忆时优先把稳定材料放前面、把变化的部分放后面，这样既能吃到缓存，也不容易在截断时丢掉关键约束。</p>
    <p class="docs-text">思考档位列决定这个模型能不能只出正文。写着 <span class="mono">off · low · high · max</span> 的模型可以完全关掉思考，写着 <span class="mono">off · low · high · max · full</span> 的则多一档最长的推理。档位越高端到首字节的时间越长，交互式聊天建议用默认档，离线批处理再上最高档。</p>
    <p class="docs-text">权重列区分开源与闭源，只影响你对模型行为的可预期程度，不影响计费。模型名区分大小写，<span class="mono">Arc-1.5 Max</span> 中间的空格不能省；写错名字不会报错，会回落到同规格最接近的模型，响应里的 <span class="mono">model</span> 字段告诉你实际用了哪个，排查时先看这个字段。</p>`,
  '请求字段逐个说清': `
    <p class="docs-text"><span class="mono">messages</span> 是唯一必须自己维护的东西。服务端不替你保存上下文：每次请求都要把完整历史带上，包括之前的 user 与 assistant 消息。这样做的好处是你能控制发给模型的确切内容，坏处是长对话的请求体会越来越大，需要自己裁剪。</p>
    <p class="docs-text"><span class="mono">system</span> 消息放在最前面，用来固定人设、输出格式与语言要求。它对缓存最友好——只要前缀不变，后续请求就有机会命中缓存读价。反过来，把每次都会变化的内容（时间戳、随机 id）塞进 system，会让缓存几乎永远不命中，等于按全价付费。</p>
    <p class="docs-text"><span class="mono">max_tokens</span> 限制的是输出长度，不包含思考。把 <span class="mono">thinking</span> 设成 <span class="mono">max</span> 却只给 64 个输出 token，常见结果是思考把预算吃光、正文为空——这不是模型坏了，是预算不够。要短回答就降思考档位，要长思考就抬 <span class="mono">max_tokens</span>。</p>
    <p class="docs-text"><span class="mono">temperature</span> 控制采样随机性，越低越稳定。做结构化抽取、代码生成时调低；做头脑风暴、文案变体时调高。它不会改变事实正确率，只会改变同样输入下输出的分布范围，所以出现胡编时该改提示词，而不是反复调温度。</p>`,
  '单条请求的完整响应': `
    <p class="docs-text">响应里的 <span class="mono">model</span> 是你请求时写的名字，不是上游真实模型标识——服务端会把上游身份替换掉，避免把内部实现暴露给调用方。判断「有没有按我想要的能力跑」看 <span class="mono">infinity.downgraded</span>：为 true 表示你的规格不足以使用该模型，服务端降到了同规格可用的一档。</p>
    <p class="docs-text"><span class="mono">usage</span> 给的是实际计费口径的 token 数，<span class="mono">prompt_tokens</span> 包含 system 与历史，<span class="mono">completion_tokens</span> 包含正文与思考。对账时用这个字段，而不是自己按字数估算——中文与代码的 token 密度差别很大，估出来的数字往往差三成以上。</p>
    <p class="docs-text"><span class="mono">finish_reason</span> 说明结束原因：<span class="mono">stop</span> 是自然结束，<span class="mono">length</span> 是被 <span class="mono">max_tokens</span> 截断。看到 <span class="mono">length</span> 就该考虑提高上限或缩短要求，而不是重试同一个请求——重试只会得到同样长度的截断。</p>
    <p class="docs-text"><span class="mono">choices[0].message.reasoning_content</span> 可能为空字符串，这在没开思考或选择了不支持思考的模型时是正常现象。判断模型是否支持思考，看清单里的思考档位列，而不是猜响应里有没有这个字段。</p>`,
  '流式响应逐块解析': `
    <p class="docs-text">流式的价值不只是「看起来更快」，而是你能在第一个字节到达时就开始渲染。这也意味着你必须处理半包：一次 <span class="mono">read()</span> 可能拿到半个 JSON，所以务必先累加到缓冲区，再按空行切分事件，最后才解析——直接在 chunk 上 <span class="mono">JSON.parse</span> 是最常见的崩法。</p>
    <p class="docs-text">正文与思考在流里是两个不同的字段，可能交替到达。正确做法是分别累加到两个变量里，界面上一路渲染；错误做法是把两者拼进同一个字符串，那样思考会被混进最终答案，用户会看到「先想一遍再把结论再说一遍」的怪文本。</p>
    <p class="docs-text">连接中断时不要拼两次结果。保留已经渲染的内容，记录中断位置，重发一次完整请求；如果第二次成功，直接用第二次的输出覆盖，而不是把两段接起来。拼接会让内容重复、让思考量翻倍，事后极难清理。</p>
    <p class="docs-text"><span class="mono">[DONE]</span> 之后不要继续解析。有些客户端会在收到 <span class="mono">[DONE]</span> 后还读到几个空行，继续解析会因为空字符串报错；把 <span class="mono">[DONE]</span> 当作终止信号、立刻跳出循环是最稳的写法。</p>`,
  '思考过程怎么拿': `
    <p class="docs-text">思考内容不是「额外的调试信息」，而是模型推理过程的原文。它跟正文分开返回的好处是你可以决定怎么展示：折叠起来给进阶用户看、完全隐藏给只关心结论的用户、或者只在前端日志里留存。分开返回也意味着正文里不会混入「让我想想」这类过渡句。</p>
    <p class="docs-text">展示思考时有两点值得注意。第一，思考可能比正文长数倍，界面上必须先折叠，否则用户会被大段推理淹没；第二，思考里可能包含模型对自身身份的表述，如果你在做品牌化包装，应该把思考默认收起，只展示「已思考（用时 N 秒）」这样的摘要。</p>
    <p class="docs-text">对成本敏感的场景，把思考档位设成 <span class="mono">off</span> 通常能省掉三到五成的输出 token，代价是复杂推导的正确率下降。判断标准很简单：如果任务答案可以一眼验证（翻译、改写、格式转换），关掉思考；如果答案需要多步计算或权衡（数学、架构设计、复杂 debug），把档位调高。</p>
    <p class="docs-text">思考的语言跟随输入语言。要强制中文思考，就在 system 里写「用中文思考并回答」；只写「用中文回答」通常只影响正文，思考仍是英文，这样在按思考内容做日志分析时会不方便。</p>`,
  'Anthropic 入口的字段映射': `
    <p class="docs-text">Anthropic 形状与 OpenAI 形状最大的差别在响应结构：前者把思考与正文放在 <span class="mono">content</span> 数组的两个块里，后者放在同一个 message 的两个字段里。迁移时最容易漏的是这一处——按旧代码读 <span class="mono">content[0].text</span>，在思考块存在时会拿到空字符串。</p>
    <p class="docs-text"><span class="mono">system</span> 字段在这条入口上是独立参数，不是 messages 里的一条。服务端会把它插到最前面，所以你不需要自己拼 role。若同时传了 system 消息和 system 字段，两者都会保留，顺序是字段在前、消息在后。</p>
    <p class="docs-text"><span class="mono">max_tokens</span> 在这条入口上是必填语义（虽然服务端给了默认值）。Anthropic 客户端普遍会显式传，建议保留这个习惯：不同版本的 SDK 对缺省值的处理不一致，显式传能避免「本地跑得好、线上被截断」的差异。</p>
    <p class="docs-text">流式在这条入口上返回的是事件流而不是 <span class="mono">data:</span> 行，字段名是 <span class="mono">message_start</span>、<span class="mono">content_block_delta</span>、<span class="mono">message_stop</span>。如果你的客户端是按 OpenAI 的 <span class="mono">data:</span> 解析的，请改用 <span class="mono">/v1</span>，不要在这条入口上硬套。</p>`,
  'curl 示例合集': `
    <p class="docs-text">这四条命令覆盖了绝大多数排查场景。第一条不需要鉴权，用来确认域名与网络；第二条确认密钥与模型；第三条确认流式；第四条确认 Anthropic 形状。按顺序跑，出错的位置就能定位到具体环节，而不是笼统地「接口不通」。</p>
    <p class="docs-text">流式那条加了 <span class="mono">-N</span>，作用是关闭 curl 的输出缓冲。不加的话你会看到命令卡住十几秒然后一次性吐出全部内容，误以为是服务端不流式——其实只是终端在攒缓冲。Windows CMD 下 <span class="mono">-N</span> 同样有效。</p>
    <p class="docs-text">请求体里带中文时，CMD 的默认代码页可能导致乱码，模型会收到问号串并据此回答「看不懂」。两个办法：把 JSON 写成 UTF-8 文件用 <span class="mono">--data @body.json</span> 发送，或者先用英文跑通再换中文。乱码问题看起来像模型故障，实际是终端编码问题。</p>
    <p class="docs-text">调试时建议加 <span class="mono">-i</span> 看响应头，能直接看到状态码与 <span class="mono">content-type</span>。<span class="mono">text/event-stream</span> 说明走的是流式，<span class="mono">application/json</span> 说明是非流式——这一条信息经常能立刻解释「为什么我拿不到逐字输出」。</p>`,
  'JavaScript 客户端（浏览器 / Node）': `
    <p class="docs-text">浏览器调用要注意两件事：CORS 与密钥。中转对所有来源开放了跨域头，所以 <span class="mono">fetch</span> 能直接拿到响应；但密钥绝不能写在前端代码里——打包产物是公开的，任何人打开开发者工具都能看到。生产环境请把请求放到自己的服务端，前端只调自己的接口。</p>
    <p class="docs-text">Node 环境没有 <span class="mono">window</span>，但 <span class="mono">fetch</span>、<span class="mono">TextDecoder</span>、<span class="mono">ReadableStream</span> 都是内置的，上面的客户端代码可以原样运行。唯一要注意的是错误处理：网络层失败会抛异常，HTTP 层失败不会抛——必须自己检查 <span class="mono">response.ok</span>，否则 401 会被当成成功解析，最后在 <span class="mono">data.choices</span> 处崩掉。</p>
    <p class="docs-text">给用户界面做流式渲染时，别在每个 delta 上重排整棵 DOM。常见的做法是先往字符串里累加，再用 <span class="mono">requestAnimationFrame</span> 节流刷新；或者用 <span class="mono">textContent +=</span> 直接追加文本节点。整树重排在长回答时会明显掉帧，用户会以为页面卡死。</p>
    <p class="docs-text">超时也要自己管。<span class="mono">fetch</span> 默认没有超时，上游卡住时请求会一直挂着；用 <span class="mono">AbortController</span> 设一个 60 秒上限，超时就取消并提示重试。这个细节决定了「异常时页面是给出提示还是永久转圈」。</p>`,
  'Python 客户端（只用标准库）': `
    <p class="docs-text">用标准库的好处是没有依赖地狱：不需要 <span class="mono">pip install</span>，不会因为 openai 包版本变化而改代码。代价是要自己处理编码与超时——<span class="mono">urllib.request</span> 不会替你把 <span class="mono">dict</span> 转成 JSON，也不会自动设置 <span class="mono">Content-Type</span>，这两步都要手写。</p>
    <p class="docs-text"><span class="mono">timeout</span> 参数一定要传。不传的话，上游卡住时脚本会无限等待，在批处理里表现为「跑了一晚上没动静」。给 60 秒是个合理起点：正常请求通常在几秒内返回，超过 60 秒基本可以判定为链路异常。</p>
    <p class="docs-text">异常处理要区分 HTTP 错误与网络错误。<span class="mono">urllib.error.HTTPError</span> 带着状态码与响应体，可以读出 <span class="mono">error.message</span> 做针对性重试；<span class="mono">URLError</span> 是连接层失败，通常重试即可解决。把两者混在一起捕获，会让你永远不知道自己在重试什么。</p>
    <p class="docs-text">批量跑的时候不要串行等。用 <span class="mono">concurrent.futures.ThreadPoolExecutor</span> 起 4 到 8 个线程，每个线程发一条请求，失败项收集起来单独重试。线程数别开太大，上游对突发流量敏感，429 会让整体耗时反而变长。</p>`,
  '用 OpenAI 官方 SDK 接入': `
    <p class="docs-text">官方 SDK 只认 base_url，所以接入的核心就是把 <span class="mono">base_url</span> 指到 <span class="mono">https://infinity-relay.pages.dev/v1</span>，<span class="mono">api_key</span> 用控制台签发的密钥。注意结尾的 <span class="mono">/v1</span> 不能省——SDK 会在其后拼 <span class="mono">/chat/completions</span>，少了这一段就会打到根路径。</p>
    <p class="docs-text">思考字段不在 OpenAI 的标准 schema 里，SDK 会把它放进 <span class="mono">delta</span> 对象的额外属性。取的时候用 <span class="mono">getattr(delta, "reasoning_content", None)</span> 而不是直接点访问，否则在没有思考的模型上会抛 <span class="mono">AttributeError</span>。</p>
    <p class="docs-text">流式响应里的 <span class="mono">chunk.choices</span> 偶尔为空数组（比如最后一个 usage 块），直接取 <span class="mono">[0]</span> 会 IndexError。稳妥写法是先判断 <span class="mono">if not chunk.choices: continue</span>，再取 delta。这个细节在不同 SDK 版本上的表现不一致，加上判断能省掉一类偶发崩溃。</p>
    <p class="docs-text">如果你同时要兼容官方 OpenAI 与其他兼容服务，把 base_url 与密钥做成配置项，不要硬编码在代码里。切换服务商时只改配置，不改业务逻辑，这是最省事的长期做法。</p>`,
  '上下文与长会话': `
    <p class="docs-text">上下文上限是硬边界，超了就是截断。截断通常发生在最前面——也就是 system 与最早的几轮对话最先被丢弃。如果你的应用依赖 system 里的约束（输出格式、身份设定），长对话里最先失效的往往就是这些约束，表现出来是「聊久了模型开始不守规矩」。</p>
    <p class="docs-text">裁剪策略有三档：滑动窗口只保留最近 N 轮，实现简单但会丢早期关键信息；摘要压缩把旧对话总结成一段再拼回去，能保住要点但增加一次模型调用；检索式只把相关片段塞进上下文，最省 token 但需要额外的检索层。多数产品用第二种就够了。</p>
    <p class="docs-text">把稳定材料前置还有一个隐性收益：缓存命中。system、工具说明、长文档放在最前面且保持字节级一致，后续请求就有机会命中缓存读价；反过来，如果每次都在 system 里插时间戳，缓存永远不命中，成本会直接翻几倍。</p>
    <p class="docs-text">长会话里也容易踩到「重复指令」的坑：用户反复强调同一件事，模型反而开始忽略。正确做法是把关键约束收拢到 system 的一次性说明里，而不是在每个 user 消息里重复，后者会稀释指令权重。</p>`,
  '缓存怎么省钱': `
    <p class="docs-text">缓存按前缀匹配，所以它的收益完全取决于你的提示词结构。把不变的部分（system、工具定义、长文档）放最前，把变化的部分（用户输入、时间、随机 id）放最后，命中率最高。反过来，任何在开头插入的变化都会让整段前缀失效。</p>
    <p class="docs-text">缓存不是免费的：写入有缓存写价，闲着有缓存存储价（按小时），命中才享受缓存读价。对一次性任务，缓存反而增加成本；对同一份长文档反复提问的场景，缓存能把输入成本压到原来的十分之一左右。</p>
    <p class="docs-text">判断要不要用缓存，看两个数字：前缀长度与复用次数。前缀越长、复用越频繁，收益越大；前缀短且只问一次，直接关掉更划算。长会话结束时清理缓存也能省掉存储费。</p>
    <p class="docs-text">缓存命中与否在响应里能看到（命中部分按缓存读价计费）。对账时如果发现输入成本远高于预估，先查是不是每次请求都改动了前缀——这是最常见的原因，比模型涨价常见得多。</p>`,
  '批量请求与并发': `
    <p class="docs-text">批量的本质是把互不依赖的请求排成队列顺序执行，结果是并排对照，适合跑评测、批量改写、批量分类。它不追求低延迟，追求的是「一次配置、跑完看结果」，所以界面上会按顺序推进并在失败项上标红。</p>
    <p class="docs-text">并发要自己限。上游对突发流量敏感，瞬间几十个请求会换来一片 429，整体耗时反而比串行更长。经验值是从 4 开始，观察成功率与延迟，稳定后每次加 2，出现 429 就退回上一档。</p>
    <p class="docs-text">失败项单独记录、单独重试。把整批重跑一遍既浪费额度也会让成功项产生重复副作用；正确做法是记下失败的下标与原因，只重发这几条，重试次数上限设 3，仍失败就标为待人工处理。</p>
    <p class="docs-text">长批次放后台跑。浏览器标签页被切到后台时定时器会被节流，请求节奏会失真；用脚本或服务端任务跑更稳，跑完再把结果写回。这也是为什么控制台的批量页会显示进度而不是让你盯着等。</p>`,
  '用量与计费口径': `
    <p class="docs-text">计费只认成功返回的请求。失败、超时、流式中断都不计入——这条规则对调用方有利，但也意味着你不能靠「多发几次碰运气」来省钱，因为成功的那些照样计费。</p>
    <p class="docs-text">输入与输出分开计价，是因为两者的成本结构不同：输入可以缓存、可以批量，输出只能逐 token 生成。长输出场景（写代码、写长文）里输出价往往占总成本的七成以上，优化时优先压缩输出而不是压缩输入。</p>
    <p class="docs-text">缓存命中部分按缓存读价结算，这是账单里最容易被忽略的一项。如果你发现某天费用突然下降，多半是那天缓存命中率高；突然上升则通常是改了前缀导致缓存全失效。</p>
    <p class="docs-text">控制台的用量页给出逐条记录：时间、模型、来源、token、credits、状态码。对账时按时间倒序看异常时间段的记录，比看汇总数字有效得多——汇总只告诉你花了多少，记录才告诉你花在哪。</p>`,
  '服务状态与自建监控': `
    <p class="docs-text"><span class="mono">/health</span> 只回一个极小的 JSON，不做任何上游调用，适合高频探测；<span class="mono">/api/ai/status</span> 会去问上游，返回健康度与延迟，适合低频巡检。两者分开是为了让监控能区分「中转活着」和「上游活着」——这两个故障的处理方式完全不同。</p>
    <p class="docs-text">探测频率建议 60 秒一次，连续三次失败再告警。单次失败在公网环境里太常见，直接告警会造成大量误报，运维很快就会对告警脱敏，真正出事时反而没人看。</p>
    <p class="docs-text">延迟要按分位数看，不要只看平均值。平均值被大量快请求拉低，掩盖了尾部的慢请求；用 p50 与 p95 对比，能看出是整体变慢还是少数请求卡住。</p>
    <p class="docs-text">把探测结果写进你自己的日志，而不是只看当前状态。事后复盘时，「什么时候开始变慢、持续了多久」比「现在是否正常」有价值得多。</p>`,
  '错误码与排查顺序': `
    <p class="docs-text">排查顺序比错误码本身更重要。先确认域名（拿到 HTML 就是打错了地址），再确认鉴权（401 就是密钥问题），再看请求体（422 是字段缺失或为空），最后才怀疑上游（503 与 429 是服务端与限流）。按这个顺序走，绝大多数问题在三步内定位。</p>
    <p class="docs-text">429 与 503 的处理方式不同。429 是「你太快了」，退避后重试有效；503 是「上游暂时不可用」，同样退避重试，但如果连续三次都失败，就该考虑切换模型或稍后再试，而不是无限重试。</p>
    <p class="docs-text">513 是账号数据校验失败，通常是本地存储被改坏或跨版本迁移异常。处理方式不是重试，而是重新登录刷新本地状态；如果仍然失败，清掉本地缓存再登一次。</p>
    <p class="docs-text">错误响应里的 <span class="mono">message</span> 是给人看的，可以直接展示给终端用户；<span class="mono">code</span> 是给程序判断的，不要拿 message 做字符串匹配来决定重试逻辑——文案会改，code 不会。</p>`,
  '速率限制与退避策略': `
    <p class="docs-text">退避的核心是「越失败等越久」。固定间隔重试在限流场景下几乎必然失败，因为上游的窗口还没恢复；指数退避（1、2、4、8 秒）能让请求落在下一个窗口里，成功率明显更高。</p>
    <p class="docs-text">加一点随机抖动可以避免「惊群」：多个客户端同时被限流、同时按同样的节奏重试，会在同一时刻再次撞上窗口。把等待时间乘以 0.5 到 1.0 的随机系数，能把这些请求打散。</p>
    <p class="docs-text">重试次数要有上限，并且要区分错误类型。429 与 503 值得重试；401、422 重试一万次也不会成功，只会浪费额度与日志空间。判断依据是状态码，不是错误文案。</p>
    <p class="docs-text">重试要幂等。同一个请求重发两次，如果业务侧会产生两条记录，就需要在业务层去重（比如带一个请求 id）。纯问答场景天然幂等，可以放心重试。</p>`,
  '安全与数据边界': `
    <p class="docs-text">密钥只在服务端环境变量里，前端产物中不出现任何密钥常量。这条规则不是形式主义：静态站点的所有 JS 都会被下载，任何写进去的字符串都等于公开发布。一旦发现前端有密钥，正确做法是立刻轮换，而不是删掉那段代码。</p>
    <p class="docs-text">对话内容存在你自己的浏览器本地库，并按需同步到账号的云端快照。同步走服务端，浏览器不接触令牌；这也意味着换一台机器登录后能看到之前的内容，前提是那次同步成功过。</p>
    <p class="docs-text">密码只存 salt 与 hash，不存明文；登录失败不会提示「账号是否存在」，避免被用来枚举账号。这些是基础要求，但不写进文档就容易被后续改动无意破坏。</p>
    <p class="docs-text">分享链接把对话编码在 URL 自身里，不经过服务器存档。好处是分享不依赖存储、不会因为服务端清理而失效；代价是谁拿到链接谁能看，撤回的方式就是让那条链接作废（内容仍在对方手里，所以分享前确认内容可以公开）。</p>`,
  '控制台各页做什么': `
    <p class="docs-text">控制台按「看、配、试」三类组织：概览与用量是看，密钥与 OAuth 应用是配，试运行与批量是试。这个划分让你在排查时知道该去哪一页——比如怀疑额度，就去用量；怀疑密钥，就去密钥页看是否已被删除。</p>
    <p class="docs-text">「模型与定价」是独立一页，因为它的信息密度远超其他页面：15 个模型 × 12 列，需要横向滚动、排序、筛选才能读。把它塞进概览会造成列挤压与重叠，之前就踩过这个坑，所以现在固定成独立页面。</p>
    <p class="docs-text">试运行页的价值是「看原始返回」。业务代码里往往只取 content，看不到 usage 与 reasoning_content；试运行直接把完整 JSON 摊开，排查「是不是模型没返回思考」时最有效。</p>
    <p class="docs-text">兑换码页用于发放额度，生成数量不设上限。列表里能看到每个码的产品、规格、使用状态与创建时间，停用与删除都是即时生效——停用后旧码立刻无法兑换，但已兑换的额度不受影响。</p>`,
  '从别的服务迁过来': `
    <p class="docs-text">迁移的难点不在字段，而在「行为差异」。字段可以照着映射表改，行为差异需要实测：比如某些服务的流式会先发一个空 delta，某些不会；某些服务在超长输入时直接报错，这里是截断。这些差异只有跑过才知道。</p>
    <p class="docs-text">建议的迁移顺序是：先用最小请求跑通鉴权与域名，再接上流式（这一步最容易出问题），然后接上错误处理，最后跑一轮长文本与多轮对话验证上下文。每一步都用真实返回核对，而不是看日志里「没有报错」。</p>
    <p class="docs-text">如果原服务有 <span class="mono">reasoning</span> 字段，我们的对应字段是 <span class="mono">reasoning_content</span>；如果原服务把思考混在正文里，迁移后你会发现正文变短了——那是正常的，思考被分到另一个字段，界面需要相应调整展示。</p>
    <p class="docs-text">迁移完成后保留一段双跑期：同一批输入同时发给新旧两个服务，对比输出长度、思考长度与错误率。差异在可接受范围内再切流量，比一次性切换稳妥得多。</p>`,
  '常见问题': `
    <p class="docs-text">「返回 HTML」是最高频的问题，原因永远是地址写错：接口在中转域名，不在站点域名。把 curl 的 URL 从 github.io 换成 pages.dev 就好，不需要改任何参数。</p>
    <p class="docs-text">「正文为空、只有思考」是第二高频，原因是输出预算被思考吃光。把 <span class="mono">max_tokens</span> 提高，或把 <span class="mono">thinking</span> 降一档，两种都能解决；两者的区别是前者更贵、后者更省，按场景选。</p>
    <p class="docs-text">「同一句话两次回答不同」不是故障。模型默认带采样，需要稳定输出就降低 temperature，或把格式要求写进 system。要求越具体，波动越小。</p>
    <p class="docs-text">「流式看不到逐字输出」多半是客户端缓冲：终端要 <span class="mono">-N</span>，浏览器端不要在循环里等 <span class="mono">response.text()</span>，要读 <span class="mono">response.body</span>。还有一种是服务端确实非流式——检查请求里有没有真的带上 <span class="mono">"stream": true</span>。</p>`,
  '版本与变更记录': `
    <p class="docs-text">接口形状遵循向后兼容：新增字段不会破坏旧客户端，删除或重命名字段会先在文档里标注废弃、过一个版本再真正移除。这样你可以放心升级而不必每次重读文档。</p>
    <p class="docs-text">行为变更（比如默认模型、默认最大输出、限流阈值）也会记录在这里。它们不改 schema，但会影响结果，属于「代码不用改、但需要知道」的变更，最容易在升级后造成困惑。</p>
    <p class="docs-text">版本号与站点一致，可以在页面的版本记录里核对当前部署的是哪一版。排查线上问题时，先确认版本号，再去对照这里的变更记录，能省掉很多「是不是刚改过」的猜测。</p>
    <p class="docs-text">如果你依赖某个具体行为，建议在集成里写上你验证过的版本号；升级后先跑一次回归，再切生产。这比等到用户报错再回滚便宜得多。</p>`,
};
