<p align="center">
  <img src="public/icons/icon-128.png" width="88" height="88" alt="">
</p>

<h1 align="center">ChatGPT Enhanced</h1>

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

<p align="center">一款独立开发的 Google Chrome 扩展，帮你整理 ChatGPT 聊天、定位提问、收藏重要讨论。</p>

<p align="center">
  <strong>桌面版 Chrome 111+</strong> · 数据保存在本机 · 无需 API 密钥 · <a href="LICENSE"><code>MIT 许可证</code></a> · <a href="https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/tag/v0.4.0">v0.4.0 发布说明</a>
</p>

<p align="center">
  <a href="https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/download/v0.4.0/chatgpt-enhanced-v0.4.0.zip"><strong>下载 v0.4.0 正式版（ZIP）</strong></a> ·
  <a href="#安装">安装</a> ·
  <a href="#快速上手">快速上手</a> ·
  <a href="PRIVACY.zh-CN.md">隐私说明</a> ·
  <a href="CHANGELOG.zh-CN.md">更新日志</a> ·
  <a href="#常见问题">常见问题</a>
</p>

## 为什么使用 ChatGPT Enhanced？

把旅行相关的聊天标成蓝色，研究资料标成紫色。准备出行时，点一下蓝色就能把行程和交通攻略放在一起看。点「全部」即可恢复原来的列表顺序。

![侧边栏标色前后示例。五条聊天按主题标色后，点击蓝色只显示京都三日行程和关西铁路周游券。](docs/images/sidebar-zh-CN.png)

| 你想做什么 | 以往的做法 | 使用 ChatGPT Enhanced 后 |
| --- | --- | --- |
| 区分同名聊天 | 逐个点开确认内容 | 分别标上不同颜色，改名后颜色依然保留 |
| 找到同一主题的聊天 | 在不同主题的聊天之间来回找 | 按颜色筛选，或在「已标色条目」里结合标题、类型和颜色查找 |
| 回到长对话里的某个问题 | 向上翻过一段段回答 | 悬停预览提问，或搜索问题并点击跳转 |
| 下周再看一段有用的讨论 | 记住聊天标题和大概位置 | 给问题加星，在「问题书签库」里跨对话搜索 |
| 换一个 Chrome 个人资料 | 手动重新配置颜色 | 用本地文件迁移开关、标色和常用色，也可以选择带上问题书签 |

## 安装

[下载 chatgpt-enhanced-v0.4.0.zip](https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/download/v0.4.0/chatgpt-enhanced-v0.4.0.zip) 并解压，将 `dist/` 文件夹保存在固定位置。使用此安装包无需安装 Node.js。

<details>
<summary>如果下载的是「Source code (zip)」，点此查看源码构建步骤</summary>

解压源码或克隆仓库。准备好 Node.js 22.18+ 和 npm，在项目根目录运行以下命令生成 `dist/`。

```sh
npm ci
npm run build
```

</details>

1. 在 Chrome 地址栏打开 `chrome://extensions`，开启「开发者模式」。
2. 点击「加载未打包的扩展程序」，选择包含 `manifest.json` 的 `dist/` 文件夹。
3. 从 Chrome 工具栏的扩展菜单打开 **ChatGPT Enhanced**。四项功能初次安装时均关闭，按需打开后再访问或刷新 ChatGPT。

**更新扩展时**，在原路径重新构建或替换 `dist/`，点击扩展卡片上的「重新加载」，再刷新已经打开的 ChatGPT 标签页。

## 快速上手

扩展默认使用英文。在弹窗右上角选择「简体中文」，当前 Chrome 个人资料会记住你的选择。已打开的书签库和标色管理页需要刷新才能切换语言。点击「使用指南」可以重新展开首次使用提示。

<details>
<summary>查看中文版快速上手弹窗</summary>

![简体中文弹窗，显示四个独立的功能开关和可选的本地问题目录备份](docs/images/popup-zh-CN.png)

</details>

以下动图使用扩展的实际控件和虚构的示例对话。

### 给侧边栏上色和筛选

1. 按需开启「聊天上色」「项目上色」或「Codex 上色」。在 ChatGPT 侧边栏里直接右键点击对应条目。左键和三点菜单仍按原来的方式使用。
2. 从六种预设色中选一种，或点「自定义颜色…」取色、输入 `#3366CC` 这样的 HEX 色值。点「保存为常用色…」并命名，以后在任意上色菜单里点名称就能复用。点击「管理常用色…」可以改名或删除常用色。
3. 点击侧边栏列表上方的色点，筛选 ChatGPT 已加载的条目。想找更早标过色的聊天，可以从弹窗打开「已标色条目」。点击「管理」即可批量改色或取消标色。页面保持打开时，**←** 和 **→** 可以撤销、重做最近一次批量操作。

「恢复默认颜色」只清除当前条目的标色。关闭某项上色功能会隐藏对应的高亮，重新开启后仍会显示原来的颜色。

<details>
<summary>观看右键上色与筛选演示</summary>

![右键点击关西铁路周游券，选择蓝色，再用蓝色色点筛出两条旅行聊天。](docs/images/color-zh-CN.gif)

</details>

### 定位问题和添加书签

开启「问题导航」，打开一段已有的对话。鼠标悬停在消息左侧的刻度上可以预览提问，点击即可跳转。点击刻度栏顶部的展开按钮，可以在列表里搜索问题。

- **更早的问题没显示？** 点击「扫描历史问题」。扩展会滚动页面，等待更多问题加载。扫描结束或点击「停止并返回原位置」后，会尽量回到原来的阅读位置。手动滚动可以随时接管页面。
- **想下次接着看？** 点击预览卡片或列表里的星标，再从弹窗打开「问题书签库」搜索。点击结果会在新标签页打开对应聊天。保持「问题导航」开启，才能继续定位到原问题。

ChatGPT 可能只加载长对话的一部分，扫描也可能漏掉早期问题。跳转到较早的消息有时需要几秒钟。如果原消息已编辑、删除或无法核实，跳转可能失败。

<details>
<summary>观看问题搜索、跳转与收藏演示</summary>

![搜索列车，点击结果回到关于京都列车的问题，再点击星标收藏。](docs/images/navigation-zh-CN.gif)

</details>

## 隐私与本地数据

扩展没有后台服务或遥测。打开书签、扫描历史时，ChatGPT 网页可能会加载更多消息。详见[隐私说明及数据删除方法](PRIVACY.zh-CN.md)。「问题导航」只读取页面已经显示的用户提问，不读取助手回答。问题目录默认只保留在页面内存里。

- **Chrome 个人资料** — 设置、标色、可获取的已标色条目标题和路径、收藏的问题预览都存放在 `chrome.storage.local`。在同一份 Chrome 个人资料中切换 ChatGPT 账号，仍可能看到之前保存的标题和书签。需要隔离时，请使用不同的 Chrome 个人资料。
- **本地备份问题目录** — 开启后保存问题预览、标识和位置提示，最多保存 8 个会话，每个会话 300 条。超过上限时，优先保留最早和最近的各 150 条。关闭开关会保留已有记录。点击「关闭并清除所有目录备份」可删除这些记录，单独收藏的书签不受影响。

### 迁移设置

打开弹窗中的「配置备份与迁移」。

1. 点击「导出配置」，将功能开关、标色和常用色保存为 JSON 文件。需要书签时，先勾选「包含问题书签」。文件含条目标识，也可能含问题文字，请妥善保管。
2. 在目标个人资料中点击「选择配置文件」。预览冲突，勾选要覆盖的本机值，未勾选的保留原值。需要补充缺少的书签时，单独勾选「恢复问题书签」，再点击「确认导入」。

界面语言、侧边栏标题与路径、问题目录备份均不随文件迁移。

## 常见问题

| 现象 | 可以怎么做 |
| --- | --- |
| 消息左边没有刻度 | 打开已有提问的聊天。将窗口加宽到至少 960 个 CSS 像素，并收起侧边栏给刻度留出空间。 |
| 右键仍弹出 Chrome 菜单 | 检查对应开关，直接右键点击条目本身。无法识别的条目和行内操作按钮会保留原有行为。 |
| 已标色条目显示「待同步标题」 | 开启对应上色功能，在 ChatGPT 侧边栏展开相关项目或历史列表。条目显示后，扩展会尝试补齐标题。 |

如果怀疑存在漏洞或数据泄露，请先按[安全政策](SECURITY.zh-CN.md)私下报告。

仍有问题时，停留在出问题的标签页，打开扩展弹窗，点击「页面诊断 → 检查当前页」。[报告问题](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=bug_report.yml)时，请写明复现步骤，可附上相关诊断状态。反馈公开可见，请遮盖聊天标题、标识符和消息内容，不要附上备份文件。

[提出功能建议](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=feature_request.yml) · [查看已有问题](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues)

## 开发与测试

如何创建分支、在本地测试和提交 PR，请查看[贡献指南](CONTRIBUTING.zh-CN.md)。

扩展使用 Manifest V3、TypeScript、CSS 和 Vite。内容脚本只在 [chatgpt.com](https://chatgpt.com/) 运行，清单仅申请 `storage` 权限。

`npm run dev` 会监听两项 Vite 构建并写入 `dist/`。等两项构建都完成后，重新加载扩展并刷新 ChatGPT。正式构建前先停止监听。

```sh
npm run typecheck
npm test
npm run build
git diff --check
```

在 macOS 或 Linux 上安装好 `zip` 后，运行 `npm run package` 会在 `artifacts/release/` 生成包含 `dist/` 的安装包和 SHA-256 校验文件。查看[构建与发布流程](docs/releasing.md)。

自动化测试使用本地样例。真实网站上的侧边栏和问题导航还需按[手动验收清单](docs/verification.md)单独验证。

[项目架构](docs/architecture.md) · [排查流程](docs/debugging-workflow.md) · [导航验收](docs/navigation-acceptance.md) · [测试版验收记录](docs/beta-verification.zh-CN.md) · [安装与反馈模板](docs/beta-testing.zh-CN.md)

## 许可与品牌

本项目采用 [MIT 许可证](LICENSE)，允许使用、修改和分发，也可用于商业用途。复制软件的全部或实质性部分时，须保留版权声明和许可声明。随扩展分发的第三方代码详见[第三方许可声明](THIRD_PARTY_NOTICES.md)。

本项目独立开发，与 Google 和 OpenAI 无隶属关系。许可证不授予任何第三方商标权。发布衍生版本时，建议使用独立的名称和图标，方便用户辨认发布者。
