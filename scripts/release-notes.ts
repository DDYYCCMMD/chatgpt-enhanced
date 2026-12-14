export const repository = 'https://github.com/DDYYCCMMD/chatgpt-enhanced';

const categories = {
  feat: ['Added', '新增'],
  fix: ['Fixed', '修复'],
  perf: ['Performance', '性能优化'],
  docs: ['Documentation', '文档'],
  other: ['Changed', '调整'],
} as const;

const topics: [RegExp, string, string][] = [
  [/bookmark|书签/i, 'question bookmarks', '问题书签'],
  [/navigat|history|jump|导航|历史|跳转/i, 'question navigation', '问题导航'],
  [/colou?r|palette|颜色|上色|标色/i, 'sidebar colors', '侧边栏上色'],
  [/backup|import|export|备份|导入|导出/i, 'local backups', '本地备份'],
  [/popup|弹窗/i, 'the extension popup', '扩展弹窗'],
  [/release|packag|发布|打包/i, 'release packaging', '版本发布与打包'],
  [/sidebar|侧边栏/i, 'the sidebar', '侧边栏'],
];

type Category = keyof typeof categories;

function summary(kind: Category, subject: string, body: string) {
  const topic = topics.find(([pattern]) => pattern.test(subject));
  const en = topic?.[1] ?? 'the extension';
  const zh = topic?.[2] ?? '扩展';
  const fallback = {
    feat: [`Added functionality to ${en}`, `为${zh}增加了新功能`],
    fix: [`Fixed an issue with ${en}`, `修复了${zh}相关问题`],
    perf: [`Improved performance of ${en}`, `优化了${zh}的性能`],
    docs: ['Updated the documentation', '更新了使用文档'],
    other: [`Updated ${en}`, `调整了${zh}相关功能`],
  } as const;
  const chinese = /\p{Script=Han}/u.test(subject);
  return [
    body.match(/^Release-en:[ \t]*(.+)$/im)?.[1] ?? (chinese ? fallback[kind][0] : subject),
    body.match(/^Release-zh:[ \t]*(.+)$/im)?.[1] ?? (chinese ? subject : fallback[kind][1]),
  ];
}

// Treat Git text as plain text. Only generate links to this repository.
function plain(text: string) {
  return text.trim().replace(/[&<>]/g, char => `&#${char.charCodeAt(0)};`)
    .replace(/([\\`*_[\]~|])/g, '\\$1').replaceAll('@', '&#64;');
}

// One first-parent entry per merged PR, squash or direct commit.
export function changes(log: string) {
  const groups = new Map<Category, string[][]>();
  const fields = log.split('\0');
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const sha = fields[i]!;
    const title = fields[i + 1]!;
    const body = fields[i + 2]!;
    const merge = title.match(/^Merge pull request #(\d+) /);
    const line = (merge ? body.split('\n')[0] || title : title).trim();
    const pr = merge?.[1] ?? line.match(/\(#(\d+)\)$/)?.[1];
    const prefix = line.match(/^(\w+)(?:\([^)]+\))?!?:\s+/);
    const type = prefix?.[1];
    const kind = type === 'feat' || type === 'fix' || type === 'perf' || type === 'docs' ? type : 'other';
    const subject = line.slice(prefix?.[0].length ?? 0).replace(/\s*\(#\d+\)$/, '');
    const href = pr ? `[#${pr}](${repository}/pull/${pr})` : `[${sha.slice(0, 7)}](${repository}/commit/${sha})`;
    const entries = groups.get(kind) ?? [];
    entries.push(summary(kind, subject, body).map(value => `- ${plain(value)} (${href})`));
    groups.set(kind, entries);
  }
  if (!groups.size) throw new Error('No changes since the last release');
  function render(language: 0 | 1) {
    return (Object.keys(categories) as Category[]).flatMap(kind => {
      const entries = groups.get(kind);
      return entries ? [`### ${categories[kind][language]}\n\n${entries.map(e => e[language]).join('\n')}`] : [];
    }).join('\n\n');
  }
  return { en: render(0), zh: render(1) };
}

export function releaseNotes(tag: string, entries: ReturnType<typeof changes>) {
  const base = `${repository}/blob/${tag}`;
  const zip = `chatgpt-enhanced-${tag}.zip`;
  return `## What's new

${entries.en}

### Install or update

Download **\`${zip}\`** under **Assets**. Extract it, enable **Developer mode** at \`chrome://extensions\` and choose **Load unpacked** → \`dist/\`. To update, replace the files at the same path, reload the extension and refresh ChatGPT.

[English guide](${base}/README.md) · [Privacy](${base}/PRIVACY.md)

## 本次更新

${entries.zh}

### 安装与更新

在 **Assets** 中下载 **\`${zip}\`** 并解压。在 \`chrome://extensions\` 开启「开发者模式」，点击「加载已解压的扩展程序」并选择 \`dist/\`。更新时在原路径替换文件，重新加载扩展，再刷新 ChatGPT。

[中文指南](${base}/README.zh-CN.md) · [隐私说明](${base}/PRIVACY.zh-CN.md)
`;
}
