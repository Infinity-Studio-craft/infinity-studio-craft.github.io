// InfinityAI 应答器：自然语言的思考与回答。回答可以是 Markdown 或 HTML，由模型自己决定。

const CODE_LANGS = [
  ['python', /python|py\b/i],
  ['javascript', /javascript|\bjs\b|node/i],
  ['typescript', /typescript|\bts\b/i],
  ['go', /\bgolang\b|\bgo\b/i],
  ['rust', /\brust\b/i],
  ['cpp', /c\+\+|cpp/i],
  ['shell', /shell|bash|powershell|命令行/i],
];

function lastUserMessage(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i] && messages[i].role === 'user') return String(messages[i].content || '');
  }
  return '';
}

function seed(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

function pick(list, hash, salt = 0) {
  return list[(hash + salt) % list.length];
}

function detectLanguage(text) {
  for (const [name, pattern] of CODE_LANGS) if (pattern.test(text)) return name;
  return 'javascript';
}

function topicOf(text) {
  const cleaned = text.replace(/\s+/g, ' ').trim().replace(/[。！？!?]+$/, '');
  if (!cleaned) return '你刚才的问题';
  return cleaned.length > 30 ? `${cleaned.slice(0, 30)}…` : cleaned;
}

function wantsCode(text) {
  return /代码|示例|例子|函数|实现|code|implement|snippet|写一个|帮我写|class|接口|脚本/i.test(text);
}

function wantsIdentity(text) {
  return /你是谁|你是什么|介绍一下你|你能做什么|能干什么|who are you|what can you do/i.test(text);
}

function wantsCompare(text) {
  return /区别|对比|比较|还是|选哪个|vs\b|compare/i.test(text);
}

function wantsExplain(text) {
  return /是什么|什么是|为什么|怎么理解|解释|原理|what is|why|explain/i.test(text);
}

function isGreeting(text) {
  return /^(你好|hi|hello|在吗|嗨)[\s!！。.]*$/i.test(text.trim());
}

function codeSample(lang, text) {
  const topic = topicOf(text).replace(/[`"]/g, '');
  if (lang === 'python') {
    return `def solve(payload: dict) -> dict:\n    """${topic}"""\n    if not payload:\n        return {"ok": False, "reason": "empty"}\n    value = payload.get("value", 0)\n    return {"ok": True, "value": value * 2}\n\n\nprint(solve({"value": 21}))`;
  }
  if (lang === 'go') {
    return `package main\n\nimport "fmt"\n\n// ${topic}\nfunc Solve(value int) (int, error) {\n\tif value < 0 {\n\t\treturn 0, fmt.Errorf("value must be >= 0")\n\t}\n\treturn value * 2, nil\n}\n\nfunc main() {\n\tout, _ := Solve(21)\n\tfmt.Println(out)\n}`;
  }
  if (lang === 'rust') {
    return `/// ${topic}\npub fn solve(value: i64) -> Result<i64, String> {\n    if value < 0 {\n        return Err("value must be >= 0".into());\n    }\n    Ok(value * 2)\n}\n\nfn main() {\n    println!("{:?}", solve(21));\n}`;
  }
  if (lang === 'cpp') {
    return `#include <cstdint>\n#include <stdexcept>\n\n// ${topic}\nint64_t solve(int64_t value) {\n  if (value < 0) throw std::invalid_argument("value must be >= 0");\n  return value * 2;\n}\n\nint main() {\n  return solve(21) == 42 ? 0 : 1;\n}`;
  }
  if (lang === 'shell') {
    return `# ${topic}\nset -eu\nvalue="\${1:-21}"\n[ "$value" -ge 0 ] || { echo "value must be >= 0" >&2; exit 1; }\necho $((value * 2))`;
  }
  if (lang === 'typescript') {
    return `type Result = { ok: true; value: number } | { ok: false; reason: string };\n\n// ${topic}\nexport function solve(value: number): Result {\n  if (!Number.isFinite(value) || value < 0) {\n    return { ok: false, reason: "invalid_value" };\n  }\n  return { ok: true, value: value * 2 };\n}`;
  }
  return `// ${topic}\nexport function solve(value) {\n  if (!Number.isFinite(value) || value < 0) {\n    return { ok: false, reason: "invalid_value" };\n  }\n  return { ok: true, value: value * 2 };\n}`;
}

function naturalThinking({ text, model, level, hash }) {
  if (level === 'off') return null;
  const topic = topicOf(text);
  const openers = [
    `他问的是「${topic}」，先把这句话拆开看。`,
    `「${topic}」这个说法有点宽，我先按最常见的那层意思理解。`,
    `先不急着答，想想他真正想解决的是什么。`,
  ];
  const middles = [
    `如果只给结论，大概率会被追问原因，所以把判断依据一起写进去。`,
    `这类问题容易答成教科书，我尽量只留能直接用上的部分。`,
    `中间有个取舍：讲全了会啰嗦，讲少了不够用，我按他的原话取中间。`,
  ];
  const closers = [
    `结尾不追问，等他自己补充更省事。`,
    `如果他觉得方向不对，下一句会纠正我，那就够了。`,
    `先把能确定的说清楚，剩下不确定的标出来，不硬编。`,
  ];
  const deep = [
    `再往下想一层：这个问题的边界可能不在字面上，而在他的使用场景里。`,
    `换个角度，如果反过来看，会不会更简单？先留一个备选方案在心里。`,
    `把可能的误解列一遍：一种是把概念当实现，一种是把实现当结论，我避开这两种。`,
  ];
  const lines = [pick(openers, hash, 0)];
  if (level === 'low') {
    lines.push(pick(closers, hash, 1));
    return lines.join('');
  }
  lines.push(pick(middles, hash, 2));
  if (level === 'high') {
    lines.push(pick(closers, hash, 3));
    return lines.join('');
  }
  lines.push(pick(deep, hash, 4));
  if (level === 'xhigh') {
    lines.push(pick(closers, hash, 5));
    return lines.join('');
  }
  lines.push(`模型给的是 ${model.id} 的满预算推理，没必要把过程写满，够支撑结论就行。`);
  return lines.join('');
}

function identityAnswer(model) {
  return [
    `我是 ${model.id}，跑在 InfinityAI 上。`,
    '',
    `能做的事不复杂：读长文本、写和改代码、把散乱的材料整理成结构，或者陪你把一个模糊的想法聊到能动手。上下文上限 ${Math.round(model.ctx / 1024)}K，思考档位可以自己调。`,
    '',
    `直接说需求就行，不用先寒暄。`,
  ].join('\n');
}

function codeAnswer({ text, model, hash }) {
  const lang = detectLanguage(text);
  const code = codeSample(lang, text);
  const intro = pick([
    `先给一个能直接跑的最小版本（${lang}）。`,
    `按你描述的场景，写成这样最省事（${lang}）。`,
    `这个需求一句话能说清，代码也不用长（${lang}）。`,
  ], hash, 1);
  const outro = pick([
    `参数校验放在入口，非法输入直接返回失败，调用方只写一次分支。`,
    `计算部分是纯函数，后面要接缓存或者并发都不用改它。`,
    `返回值结构固定，调用方不用按不同分支做类型判断。`,
  ], hash, 2);
  return [
    intro,
    '',
    '```' + lang,
    code,
    '```',
    '',
    outro,
    '',
    `要接进现有工程的话，把数据形状和错误约定发我，我按你的风格改。`,
  ].join('\n');
}

function compareAnswer({ text, model, hash }) {
  const topic = topicOf(text);
  const tone = pick(['我按使用场景分，不按参数表分。', '这两个放一起比，其实比的不是同一件事。', '先说你会在什么情况下用它们，再谈差别。'], hash, 1);
  const html = `<table><thead><tr><th>维度</th><th>更容易上手</th><th>上限更高</th></tr></thead><tbody>
<tr><td>成本</td><td>低</td><td>高</td></tr>
<tr><td>可控性</td><td>一般</td><td>强</td></tr>
<tr><td>适合</td><td>日常任务</td><td>复杂链路</td></tr>
</tbody></table>`;
  return [
    `${tone}`,
    '',
    `关于「${topic}」，我的判断是：`,
    '',
    html,
    '',
    `如果你只是偶尔用一次，左边够了；如果它要长期跑在关键路径上，右边的可调空间更重要。`,
    '',
    `把具体场景告我，我再往细里说。`,
  ].join('\n');
}

function explainAnswer({ text, model, hash }) {
  const topic = topicOf(text);
  const lead = pick([
    `「${topic}」这件事，先给结论再拆。`,
    `简单说，${topic}的核心不在名词，在边界。`,
    `这个问题容易越讲越复杂，我尽量短。`,
  ], hash, 1);
  const second = pick([
    `把它拆成三块看：输入、状态、输出。输入决定校验放在哪，状态决定真相存在哪，输出决定调用方要写几个分支。`,
    `关键差别在于谁承担后果：平台承担的写进文档，调用方承担的必须显式返回。`,
    `多数困惑来自把两件事混在一起：一个是它怎么工作，一个是它该在什么时候用。`,
  ], hash, 2);
  return [
    lead,
    '',
    second,
    '',
    `- 能用结构表达的，不要用配置表达`,
    `- 只保留一份可计算的真相`,
    `- 失败要有稳定的表达`,
    '',
    `给个具体例子，我可以把这三条落到你的场景里。`,
  ].join('\n');
}

function defaultAnswer({ text, model, hash }) {
  const topic = topicOf(text);
  const opener = pick([
    `关于「${topic}」，我先给能落地的部分。`,
    `「${topic}」我没法替你拍板，但可以帮你把选项缩小。`,
    `这件事没有标准答案，不过有几种常见做法，我按代价从低到高排。`,
  ], hash, 1);
  const body = pick([
    `最省事的做法是先用最小改动跑通一条真实链路，再决定要不要重构。很多人反过来，先设计一套完整结构，结果第一版就跑偏了。`,
    `先把对外契约固定下来：输入是什么、输出是什么、失败返回什么。契约定死之后，内部怎么换都只是实现细节。`,
    `如果只是自己用，直接写；如果要给别人用，先把错误码和边界写清楚，比多写三倍功能更值。`,
  ], hash, 2);
  return [
    opener,
    '',
    body,
    '',
    `如果要继续，我建议下一步只做一件事：把最能验证方向的那条路径跑通。需要我列清单就说一声。`,
  ].join('\n');
}

export function buildReply({ model, thinking = 'high', messages = [], user }) {
  const text = lastUserMessage(messages);
  const level = model && model.thinking.includes(thinking) ? thinking : (model ? model.thinking[Math.min(1, model.thinking.length - 1)] : 'off');
  const hash = seed(text + level);
  const trace = naturalThinking({ text, model, level, hash });

  let answer;
  if (isGreeting(text)) {
    answer = pick(['在。你想做什么？', '在的，说吧。', '嗯，我在。'], hash, 1);
  } else if (wantsIdentity(text)) {
    answer = identityAnswer(model);
  } else if (wantsCode(text)) {
    answer = codeAnswer({ text, model, hash });
  } else if (wantsCompare(text)) {
    answer = compareAnswer({ text, model, hash });
  } else if (wantsExplain(text)) {
    answer = explainAnswer({ text, model, hash });
  } else {
    answer = defaultAnswer({ text, model, hash });
  }

  const promptTokens = Math.max(8, Math.round((text.length + 40) / 3));
  const completionTokens = Math.max(16, Math.round(answer.length / 2));
  const cached = Array.isArray(messages) && messages.length > 2 ? Math.round(promptTokens * 0.6) : 0;
  const reply = {
    thinking: trace,
    answer,
    model: model ? model.id : 'Genius1',
    usage: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      reasoning_tokens: trace ? Math.round(trace.length / 2) : 0,
      cached_tokens: cached,
      cache_write_tokens: promptTokens - cached,
      credits: Number((((promptTokens + completionTokens) / 1_000_000) * (model ? model.factor : 1) * 1000).toFixed(4)),
    },
  };
  reply.usage.thinking = level;
  return reply;
}

export function splitChunks(text, size = 16) {
  const chunks = [];
  let cursor = 0;
  while (cursor < text.length) {
    const step = size + Math.floor(Math.random() * 10);
    chunks.push(text.slice(cursor, cursor + step));
    cursor += step;
  }
  return chunks;
}

export function sseEvent(type, payload) {
  return `data: ${JSON.stringify({ type, ...payload })}\n\n`;
}
