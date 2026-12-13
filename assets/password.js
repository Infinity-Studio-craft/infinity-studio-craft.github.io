// 密码策略：长度、字符类别，以及不能包含的日期、时间、姓名与国家信息。
// 浏览器（注册表单）与服务端（静态后端 / Node 后端）共用这一份规则。

const PINYIN = {
  赵: 'zhao', 钱: 'qian', 孙: 'sun', 李: 'li', 周: 'zhou', 吴: 'wu', 郑: 'zheng', 王: 'wang',
  冯: 'feng', 陈: 'chen', 褚: 'chu', 卫: 'wei', 蒋: 'jiang', 沈: 'shen', 韩: 'han', 杨: 'yang',
  朱: 'zhu', 秦: 'qin', 尤: 'you', 许: 'xu', 何: 'he', 吕: 'lv', 施: 'shi', 张: 'zhang',
  孔: 'kong', 曹: 'cao', 严: 'yan', 华: 'hua', 金: 'jin', 魏: 'wei', 陶: 'tao', 姜: 'jiang',
  戚: 'qi', 谢: 'xie', 邹: 'zou', 喻: 'yu', 柏: 'bai', 水: 'shui', 窦: 'dou', 章: 'zhang',
  云: 'yun', 苏: 'su', 潘: 'pan', 葛: 'ge', 奚: 'xi', 范: 'fan', 彭: 'peng', 郎: 'lang',
  鲁: 'lu', 韦: 'wei', 昌: 'chang', 马: 'ma', 苗: 'miao', 凤: 'feng', 花: 'hua', 方: 'fang',
  俞: 'yu', 任: 'ren', 袁: 'yuan', 柳: 'liu', 唐: 'tang', 罗: 'luo', 薛: 'xue', 雷: 'lei',
  贺: 'he', 倪: 'ni', 汤: 'tang', 滕: 'teng', 殷: 'yin', 毕: 'bi', 郝: 'hao', 邬: 'wu',
  安: 'an', 常: 'chang', 乐: 'le', 于: 'yu', 时: 'shi', 傅: 'fu', 皮: 'pi', 卞: 'bian',
  齐: 'qi', 康: 'kang', 伍: 'wu', 余: 'yu', 元: 'yuan', 卜: 'bu', 顾: 'gu', 孟: 'meng',
  平: 'ping', 黄: 'huang', 和: 'he', 穆: 'mu', 萧: 'xiao', 尹: 'yin', 姚: 'yao', 邵: 'shao',
  汪: 'wang', 祁: 'qi', 毛: 'mao', 禹: 'yu', 狄: 'di', 米: 'mi', 贝: 'bei', 明: 'ming',
  计: 'ji', 伏: 'fu', 成: 'cheng', 戴: 'dai', 谈: 'tan', 宋: 'song', 茅: 'mao', 庞: 'pang',
  熊: 'xiong', 纪: 'ji', 舒: 'shu', 屈: 'qu', 项: 'xiang', 祝: 'zhu', 董: 'dong', 梁: 'liang',
  杜: 'du', 阮: 'ruan', 蓝: 'lan', 闵: 'min', 席: 'xi', 季: 'ji', 麻: 'ma', 强: 'qiang',
  贾: 'jia', 路: 'lu', 娄: 'lou', 危: 'wei', 江: 'jiang', 童: 'tong', 颜: 'yan', 郭: 'guo',
  梅: 'mei', 盛: 'sheng', 林: 'lin', 刁: 'diao', 钟: 'zhong', 徐: 'xu', 邱: 'qiu', 骆: 'luo',
  高: 'gao', 夏: 'xia', 蔡: 'cai', 田: 'tian', 樊: 'fan', 胡: 'hu', 凌: 'ling', 霍: 'huo',
  虞: 'yu', 万: 'wan', 支: 'zhi', 柯: 'ke', 管: 'guan', 卢: 'lu', 莫: 'mo', 房: 'fang',
  裘: 'qiu', 缪: 'miao', 解: 'xie', 应: 'ying', 宗: 'zong', 丁: 'ding', 宣: 'xuan', 邓: 'deng',
  郁: 'yu', 单: 'shan', 杭: 'hang', 洪: 'hong', 包: 'bao', 诸: 'zhu', 左: 'zuo', 石: 'shi',
  崔: 'cui', 吉: 'ji', 钮: 'niu', 龚: 'gong', 程: 'cheng', 邢: 'xing', 裴: 'pei', 陆: 'lu',
  荣: 'rong', 翁: 'weng', 荀: 'xun', 羊: 'yang', 惠: 'hui', 甄: 'zhen', 曲: 'qu', 家: 'jia',
  封: 'feng', 芮: 'rui', 储: 'chu', 靳: 'jin', 段: 'duan', 富: 'fu', 巫: 'wu', 乌: 'wu',
  焦: 'jiao', 巴: 'ba', 牧: 'mu', 山: 'shan', 谷: 'gu', 车: 'che', 侯: 'hou', 全: 'quan',
  班: 'ban', 秋: 'qiu', 仲: 'zhong', 伊: 'yi', 宫: 'gong', 宁: 'ning', 仇: 'qiu', 甘: 'gan',
  厉: 'li', 祖: 'zu', 武: 'wu', 符: 'fu', 刘: 'liu', 景: 'jing', 詹: 'zhan', 龙: 'long',
  叶: 'ye', 司: 'si', 黎: 'li', 薄: 'bo', 印: 'yin', 宿: 'su', 白: 'bai', 怀: 'huai',
  蒲: 'pu', 从: 'cong', 索: 'suo', 赖: 'lai', 卓: 'zhuo', 屠: 'tu', 蒙: 'meng', 池: 'chi',
  乔: 'qiao', 阴: 'yin', 胥: 'xu', 苍: 'cang', 闻: 'wen', 党: 'dang', 翟: 'zhai', 谭: 'tan',
  劳: 'lao', 姬: 'ji', 申: 'shen', 扶: 'fu', 冉: 'ran', 桑: 'sang', 桂: 'gui', 牛: 'niu',
  边: 'bian', 燕: 'yan', 浦: 'pu', 尚: 'shang', 农: 'nong', 温: 'wen', 庄: 'zhuang', 晏: 'yan',
  柴: 'chai', 瞿: 'qu', 阎: 'yan', 慕: 'mu', 连: 'lian', 茹: 'ru', 习: 'xi', 艾: 'ai',
  鱼: 'yu', 容: 'rong', 向: 'xiang', 古: 'gu', 易: 'yi', 戈: 'ge', 廖: 'liao', 居: 'ju',
  衡: 'heng', 步: 'bu', 都: 'du', 耿: 'geng', 满: 'man', 匡: 'kuang', 国: 'guo', 文: 'wen',
  寇: 'kou', 广: 'guang', 东: 'dong', 欧: 'ou', 沃: 'wo', 利: 'li', 越: 'yue', 师: 'shi',
  巩: 'gong', 聂: 'nie', 冷: 'leng', 辛: 'xin', 简: 'jian', 饶: 'rao', 曾: 'zeng', 沙: 'sha',
  鞠: 'ju', 丰: 'feng', 关: 'guan', 查: 'zha', 荆: 'jing', 红: 'hong', 游: 'you', 权: 'quan',
  伟: 'wei', 芳: 'fang', 娜: 'na', 秀: 'xiu', 英: 'ying', 敏: 'min', 静: 'jing', 丽: 'li',
  磊: 'lei', 洋: 'yang', 艳: 'yan', 勇: 'yong', 军: 'jun', 杰: 'jie', 娟: 'juan', 涛: 'tao',
  超: 'chao', 霞: 'xia', 刚: 'gang', 玉: 'yu', 兰: 'lan', 建: 'jian', 志: 'zhi', 海: 'hai',
  小: 'xiao', 晓: 'xiao', 春: 'chun', 德: 'de', 振: 'zhen', 宇: 'yu', 浩: 'hao', 欣: 'xin',
  雨: 'yu', 梦: 'meng', 思: 'si', 佳: 'jia', 一: 'yi', 二: 'er', 三: 'san', 四: 'si',
  五: 'wu', 六: 'liu', 七: 'qi', 八: 'ba', 九: 'jiu', 十: 'shi', 子: 'zi', 涵: 'han',
  轩: 'xuan', 怡: 'yi', 然: 'ran', 诗: 'shi', 语: 'yu', 辰: 'chen', 阳: 'yang', 天: 'tian',
  佑: 'you', 嘉: 'jia', 俊: 'jun', 豪: 'hao', 博: 'bo', 斌: 'bin', 彬: 'bin', 鹏: 'peng',
  飞: 'fei', 虎: 'hu', 豹: 'bao', 鑫: 'xin', 淼: 'miao', 焱: 'yan', 垚: 'yao', 晶: 'jing',
  莹: 'ying', 颖: 'ying', 慧: 'hui', 巧: 'qiao', 美: 'mei', 玲: 'ling', 琳: 'lin', 璐: 'lu',
  瑶: 'yao', 琪: 'qi', 萱: 'xuan', 蕾: 'lei', 薇: 'wei', 萍: 'ping', 菊: 'ju', 竹: 'zhu',
  松: 'song', 枫: 'feng', 桐: 'tong', 楠: 'nan', 榕: 'rong', 森: 'sen', 河: 'he', 湖: 'hu',
  波: 'bo', 浪: 'lang', 泉: 'quan', 溪: 'xi', 清: 'qing', 源: 'yuan', 泽: 'ze', 润: 'run',
  冰: 'bing', 雪: 'xue', 霜: 'shuang', 露: 'lu', 电: 'dian', 风: 'feng', 光: 'guang', 辉: 'hui',
  耀: 'yao', 灿: 'can', 烂: 'lan', 星: 'xing', 月: 'yue', 日: 'ri', 亮: 'liang', 晨: 'chen',
  曦: 'xi', 旭: 'xu', 晴: 'qing', 暖: 'nuan', 乐: 'le', 悦: 'yue', 欢: 'huan', 喜: 'xi',
  福: 'fu', 寿: 'shou', 健: 'jian', 壮: 'zhuang', 威: 'wei', 毅: 'yi', 坚: 'jian', 诚: 'cheng',
  信: 'xin', 义: 'yi', 礼: 'li', 智: 'zhi', 仁: 'ren', 善: 'shan', 良: 'liang', 柔: 'rou',
  雅: 'ya', 恬: 'tian', 心: 'xin', 灵: 'ling', 娇: 'jiao', 婷: 'ting', 婉: 'wan', 娴: 'xian',
  淑: 'shu', 捷: 'jie', 聪: 'cong', 睿: 'rui', 哲: 'zhe', 学: 'xue', 问: 'wen', 知: 'zhi',
  识: 'shi', 才: 'cai', 艺: 'yi', 术: 'shu', 词: 'ci', 歌: 'ge', 舞: 'wu', 画: 'hua',
  琴: 'qin', 棋: 'qi', 书: 'shu', 墨: 'mo', 笔: 'bi', 砚: 'yan', 纸: 'zhi', 明: 'ming',
};

const REGIONS = {
  CN: { en: 'china', zh: '中国', py: 'zhongguo' },
  HK: { en: 'hong kong', zh: '香港', py: 'xianggang' },
  MO: { en: 'macao', zh: '澳门', py: 'aomen' },
  TW: { en: 'taiwan', zh: '台湾', py: 'taiwan' },
  SG: { en: 'singapore', zh: '新加坡', py: 'xinjiapo' },
  US: { en: 'united states', zh: '美国', py: 'meiguo', alias: ['usa', 'america'] },
  GB: { en: 'united kingdom', zh: '英国', py: 'yingguo', alias: ['uk', 'england'] },
  JP: { en: 'japan', zh: '日本', py: 'riben' },
  KR: { en: 'korea', zh: '韩国', py: 'hanguo' },
  DE: { en: 'germany', zh: '德国', py: 'deguo' },
  FR: { en: 'france', zh: '法国', py: 'faguo' },
  RU: { en: 'russia', zh: '俄罗斯', py: 'eluosi' },
  IN: { en: 'india', zh: '印度', py: 'yindu' },
  BR: { en: 'brazil', zh: '巴西', py: 'baxi' },
  CA: { en: 'canada', zh: '加拿大', py: 'jianada' },
  AU: { en: 'australia', zh: '澳大利亚', py: 'aodaliya' },
  MY: { en: 'malaysia', zh: '马来西亚', py: 'malaixiya' },
  TH: { en: 'thailand', zh: '泰国', py: 'taiguo' },
  VN: { en: 'vietnam', zh: '越南', py: 'yuenan' },
  ID: { en: 'indonesia', zh: '印度尼西亚', py: 'yindunixiya' },
  PH: { en: 'philippines', zh: '菲律宾', py: 'feilvbin' },
  NZ: { en: 'new zealand', zh: '新西兰', py: 'xinxilan' },
  IT: { en: 'italy', zh: '意大利', py: 'yidali' },
  ES: { en: 'spain', zh: '西班牙', py: 'xibanya' },
  NL: { en: 'netherlands', zh: '荷兰', py: 'helan' },
  SE: { en: 'sweden', zh: '瑞典', py: 'ruidian' },
  CH: { en: 'switzerland', zh: '瑞士', py: 'ruishi' },
  PL: { en: 'poland', zh: '波兰', py: 'bolan' },
  TR: { en: 'turkey', zh: '土耳其', py: 'tuerqi' },
  AE: { en: 'united arab emirates', zh: '阿联酋', py: 'alianqiu' },
  SA: { en: 'saudi arabia', zh: '沙特阿拉伯', py: 'shatealabo' },
  IL: { en: 'israel', zh: '以色列', py: 'yiselie' },
  EG: { en: 'egypt', zh: '埃及', py: 'aiji' },
  ZA: { en: 'south africa', zh: '南非', py: 'nanfei' },
  MX: { en: 'mexico', zh: '墨西哥', py: 'moxige' },
  AR: { en: 'argentina', zh: '阿根廷', py: 'agenting' },
};

function codePoints(text) {
  return Array.from(String(text || ''));
}

export function passwordCategories(password) {
  const text = String(password || '');
  const emoji = (text.match(/\p{Extended_Pictographic}/gu) || []).length;
  const letters = (text.match(/\p{L}/gu) || []).length;
  const digits = (text.match(/\p{Nd}/gu) || []).length;
  const symbols = (text.match(/[^\p{L}\p{N}\s\p{Extended_Pictographic}]/gu) || []).length;
  const list = [
    { key: 'letters', label: '字母', count: letters },
    { key: 'digits', label: '数字', count: digits },
    { key: 'symbols', label: '符号', count: symbols },
    { key: 'emoji', label: 'emoji', count: emoji },
  ];
  return { list, count: list.filter((item) => item.count > 0).length };
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function dateTokens(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return [];
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const tokens = [String(year), String(year).slice(-2), pad(month), pad(day), `${year}${pad(month)}${pad(day)}`, `${pad(month)}${pad(day)}`];
  if (month >= 10) tokens.push(String(month));
  if (day >= 10) tokens.push(String(day));
  return tokens;
}

function timeTokens(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return [];
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  const tokens = [hour, minute, `${hour}${minute}`, `${hour}:${minute}`];
  return tokens;
}

function parseBirthday(value) {
  const text = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : { year, month, day, date };
}

function pinyinOf(text) {
  const tokens = [];
  const chars = String(text || '').match(/[\u3400-\u9fff]/g) || [];
  for (const char of chars) {
    const pinyin = PINYIN[char];
    if (pinyin) tokens.push(pinyin);
  }
  return tokens;
}

function nameTokens(name) {
  const tokens = new Set();
  const text = String(name || '').trim();
  if (!text) return [];
  const words = text.match(/[A-Za-z]+/g) || [];
  for (const word of words) {
    if (word.length >= 2) tokens.add(word.toLowerCase());
  }
  if (words.length > 1) tokens.add(words.map((word) => word[0].toLowerCase()).join(''));
  const pinyins = pinyinOf(text);
  for (const pinyin of pinyins) tokens.add(pinyin);
  if (pinyins.length > 1) tokens.add(pinyins.map((pinyin) => pinyin[0]).join(''));
  return Array.from(tokens).filter((token) => token.length >= 2);
}

function regionOf(locale) {
  const text = String(locale || '');
  const match = /[-_]([A-Za-z]{2})\b/.exec(text);
  if (match) return match[1].toUpperCase();
  try {
    const parsed = new Intl.Locale(text.replace('_', '-'));
    return parsed.region || '';
  } catch {
    return '';
  }
}

function regionTokens(region) {
  if (!region) return { names: [], codes: [] };
  const entry = REGIONS[region];
  const names = new Set();
  const codes = new Set([region]);
  if (entry) {
    names.add(entry.en);
    names.add(entry.py);
    for (const alias of entry.alias || []) names.add(alias);
  }
  try {
    const english = new Intl.DisplayNames(['en'], { type: 'region' }).of(region);
    if (english) names.add(english.toLowerCase());
  } catch { /* 忽略 */ }
  try {
    const chinese = new Intl.DisplayNames(['zh'], { type: 'region' }).of(region);
    if (chinese) names.add(chinese);
  } catch { /* 忽略 */ }
  return {
    names: Array.from(names).filter((name) => name.length >= 3 || /[\u3400-\u9fff]/.test(name)),
    codes: Array.from(codes),
  };
}

function containsToken(password, token) {
  const text = String(password || '').toLowerCase();
  const needle = String(token || '').toLowerCase();
  if (needle.length < 2) return false;
  return text.includes(needle);
}

function containsCode(password, code) {
  if (!code || code.length !== 2) return false;
  const text = String(password || '');
  if (text.includes(code.toUpperCase())) return true;
  return new RegExp(`(^|[^A-Za-z])${code}([^A-Za-z]|$)`, 'i').test(text);
}

export function passwordCheck(password, context = {}) {
  const text = String(password || '');
  const length = codePoints(text).length;
  const categories = passwordCategories(text);
  const now = context.now instanceof Date ? context.now : new Date();
  const labels = new Set();

  const fullDate = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const dashedDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (text === fullDate || text === dashedDate) labels.add('当前日期');

  const names = [
    ...nameTokens(context.username),
    ...nameTokens(context.displayName),
  ];
  if (names.some((token) => containsToken(text, token))) labels.add('姓名首字母或拼音');

  const region = regionTokens(context.region || regionOf(context.locale));
  if (region.names.some((token) => containsToken(text, token)) || region.codes.some((code) => containsCode(text, code))) {
    labels.add('所在国家或地区名称');
  }

  const birthday = parseBirthday(context.birthday);
  if (birthday) {
    const tokens = [
      `${birthday.year}${pad(birthday.month)}${pad(birthday.day)}`,
      `${birthday.year}-${pad(birthday.month)}-${pad(birthday.day)}`,
      `${birthday.year}/${pad(birthday.month)}/${pad(birthday.day)}`,
    ];
    if (text === tokens[0] || text === tokens[1] || text === tokens[2]) labels.add('出生日期');
  }

  const issues = [];
  if (length < 8) issues.push({ code: 'length', message: '长度不能小于 8 个字符' });
  if (categories.count < 2) issues.push({ code: 'categories', message: '至少包含数字、字母、符号、emoji 中的两种' });
  if (labels.size) issues.push({ code: 'personal', message: `不能包含${Array.from(labels).join('、')}` });

  return {
    ok: issues.length === 0,
    issues,
    length,
    categories,
    personal: labels.size === 0,
  };
}

export function passwordRuleList() {
  return [
    { code: 'length', label: '至少 8 个字符' },
    { code: 'categories', label: '数字、字母、符号、emoji 中至少两种' },
    { code: 'personal', label: '不含姓名拼音、国家地区与完整出生日期' },
  ];
}
