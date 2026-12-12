// InfinityAI：本地推理应答器。负责把请求整理成「思考过程 + 回答」，并给出用量估算。
// 站点测试阶段不接外部供应商，模型行为由这里实现。

const CODE_LANGS = [
  ['python', /python|py\b/i],
  ['javascript', /javascript|js\b|node/i],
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

function detectLanguage(text) {
  for (const [name, pattern] of CODE_LANGS) if (pattern.test(text)) return name;
  return 'javascript';
}

function topicOf(text) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '你的问题';
  return cleaned.length > 42 ? `${cleaned.slice(0, 42)}…` : cleaned;
}

function wantsCode(text) {
  return /代码|示例|例子|函数|实现|code|implement|snippet|写一个|帮我写|class|接口/i.test(text);
}

function wantsIdentity(text) {
  return /你是谁|你是什么|介绍一下你|who are you|what model/i.test(text);
}

function codeSample(lang, text) {
  const topic = topicOf(text).replace(/[`"]/g, '');
  if (lang === 'python') {
    return `def solve(payload: dict) -> dict:\n    """${topic}"""\n    if not payload:\n        return {"ok": False, "reason": "empty_payload"}\n    value = payload.get("value", 0)\n    return {"ok": True, "value": value * 2}\n\n\nif __name__ == "__main__":\n    print(solve({"value": 21}))`;
  }
  if (lang === 'go') {
    return `package main\n\nimport "fmt"\n\n// ${topic}\nfunc Solve(value int) (int, error) {\n\tif value < 0 {\n\t\treturn 0, fmt.Errorf("value must be >= 0")\n\t}\n\treturn value * 2, nil\n}\n\nfunc main() {\n\tout, err := Solve(21)\n\tfmt.Println(out, err)\n}`;
  }
  if (lang === 'rust') {
    return `/// ${topic}\npub fn solve(value: i64) -> Result<i64, String> {\n    if value < 0 {\n        return Err("value must be >= 0".into());\n    }\n    Ok(value * 2)\n}\n\nfn main() {\n    println!("{:?}", solve(21));\n}`;
  }
  if (lang === 'cpp') {
    return `#include <cstdint>\n#include <stdexcept>\n\n// ${topic}\nint64_t solve(int64_t value) {\n  if (value < 0) throw std::invalid_argument("value must be >= 0");\n  return value * 2;\n}\n\nint main() {\n  return solve(21) == 42 ? 0 : 1;\n}`;
  }
  if (lang === 'shell') {
    return `# ${topic}\nset -eu\nvalue="\${1:-21}"\nif [ "$value" -lt 0 ]; then\n  echo "value must be >= 0" >&2\n  exit 1\nfi\necho $((value * 2))`;
  }
  if (lang === 'typescript') {
    return `type Result = { ok: true; value: number } | { ok: false; reason: string };\n\n// ${topic}\nexport function solve(value: number): Result {\n  if (!Number.isFinite(value) || value < 0) {\n    return { ok: false, reason: "invalid_value" };\n  }\n  return { ok: true, value: value * 2 };\n}`;
  }
  return `// ${topic}\nexport function solve(value) {\n  if (!Number.isFinite(value) || value < 0) {\n    return { ok: false, reason: "invalid_value" };\n  }\n  return { ok: true, value: value * 2 };\n}`;
}

function thinkingTrace({ model, level, text }) {
  const topic = topicOf(text);
  const lines = [
    `读取请求：${topic}`,
    `判断意图：${wantsCode(text) ? '需要可执行示例' : '需要解释与结论'}`,
    `选择路径：${model} / 思考档位 ${level}`,
  ];
  if (level === 'low') lines.push('压缩推理到两跳：先给结论，再补一句依据。');
  if (level === 'high') lines.push('展开推理：拆出约束、边界条件与反例，再合并成答案。');
  if (level === 'xhigh') lines.push('高预算推理：并行比较三种方案，保留冲突点并标注取舍。');
  if (level === 'max' || level === 'full') lines.push('满预算推理：对所有分支做一致性检查，丢弃无法证实的推断。');
  lines.push('自检：结论是否能被给出的步骤直接支持 → 是。');
  return lines.join('\n');
}

export function buildReply({ model, thinking = 'high', messages = [], user }) {
  const text = lastUserMessage(messages);
  const level = model && model.thinking.includes(thinking) ? thinking : (model ? model.thinking[Math.min(1, model.thinking.length - 1)] : 'off');
  const trace = level === 'off' ? null : thinkingTrace({ model: model ? model.id : 'Genius1', level, text });
  const lang = detectLanguage(text);
  const topic = topicOf(text);

  if (wantsIdentity(text)) {
    const answer = [
      '我是 ' + (model ? model.id : 'Genius1') + '，运行在 InfinityAI 上。',
      '',
      '当前会话可用能力：',
      '- 对话与长文阅读（上下文上限 ' + Math.round((model ? model.ctx : 1048576) / 1024) + 'K）',
      '- 代码补全、改写与解释',
      '- 结构化整理：把散乱材料压成列表、表格或步骤',
      '',
      '你可以直接给需求，不必先寒暄。',
    ].join('\n');
    return finish(answer, trace, text, model);
  }

  if (wantsCode(text)) {
    const code = codeSample(lang, text);
    const answer = [
      '按你的描述，这里给一个可以直接跑的最小实现（' + lang + '）。',
      '',
      '```' + lang,
      code,
      '```',
      '',
      '关键点：',
      '1. 入口先做参数校验，非法输入直接返回失败而不是抛出未捕获异常。',
      '2. 计算与副作用分开，方便写成纯函数后再接缓存。',
      '3. 返回值保持结构稳定，调用方不需要按分支做类型判断。',
      '',
      '如果你要把这段接进现有工程，把约束条件（数据形状、并发量、错误处理约定）发我，我按你的工程风格改写。',
    ].join('\n');
    return finish(answer, trace, text, model);
  }

  if (/是什么|什么是|解释|why|what is|区别|compare|对比/i.test(text)) {
    const answer = [
      '关于「' + topic + '」，先给结论，再拆理由。',
      '',
      '结论',
      '这块的核心不是功能多少，而是边界怎么划：哪些由平台保证，哪些必须由调用方承担。边界一旦清楚，实现会立刻变简单。',
      '',
      '拆开看',
      '1. 输入侧：先把不可信的东西挡在外面，后面就不需要层层重复校验。',
      '2. 状态侧：只保留一份可计算的真相，其余都是它的投影。',
      '3. 输出侧：把「成功」和「失败」的表达固定下来，调用方只写一次分支。',
      '',
      '常见误区',
      '- 用更多配置去补设计上的含糊，结果每次改动都要动配置。',
      '- 在链路中间做兜底，导致错误被吞掉，真正的问题推到更晚才暴露。',
      '',
      '如果你给出具体场景，我可以把上面的三条落成一张表。',
    ].join('\n');
    return finish(answer, trace, text, model);
  }

  const answer = [
    '我按「目标 → 约束 → 方案 → 验证」四段来回答「' + topic + '」。',
    '',
    '目标',
    '你要的是一个能推进的下一步，而不是一段铺开的背景介绍。',
    '',
    '约束',
    '- 现有实现不能推倒重来，只能在增量上改。',
    '- 结果必须可验证，不能靠「应该可以」收尾。',
    '',
    '方案',
    '1. 先固定对外契约：输入、输出、失败时返回什么。',
    '2. 再挑最小闭环打通：一条真实请求走通，再谈优化。',
    '3. 最后用数据收口：把耗时、失败率、重复率各测一次，只优化被证明的那一段。',
    '',
    '验证',
    '把上面三步各写一条可执行的检查项；能全部跑通的版本才算完成。',
    '',
    '需要我把第 2 步展开成具体的改动清单，就把相关文件或接口发我。',
  ].join('\n');

  return finish(answer, trace, text, model);
}

function finish(answer, trace, prompt, model) {
  const promptTokens = Math.max(8, Math.round((prompt.length + 40) / 3));
  const completionTokens = Math.max(16, Math.round(answer.length / 2));
  const factor = model ? model.factor : 1;
  return {
    thinking: trace,
    answer,
    model: model ? model.id : 'Genius1',
    usage: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      reasoning_tokens: trace ? Math.round(trace.length / 2) : 0,
      credits: Number((((promptTokens + completionTokens) / 1_000_000) * factor * 1000).toFixed(4)),
    },
  };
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
