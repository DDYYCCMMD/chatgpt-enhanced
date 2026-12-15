# 参与 ChatGPT Enhanced 开发

[English](CONTRIBUTING.md) · **简体中文** · [返回首页](README.zh-CN.md)

欢迎用中文或英文参与。补充问题复现步骤、改进翻译、修正文档，都能帮助项目。

## 报告问题或提出建议

如果怀疑存在安全漏洞，请按[安全政策](SECURITY.zh-CN.md)私下报告。请勿将漏洞细节写入公开 Issue、PR 或测试样例。

先[搜索已有 Issue](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues)。如果已有相同反馈，可以直接在原讨论中补充信息。

- [报告问题](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=bug_report.yml)时，请写明扩展版本、Chrome 版本、操作系统、相关开关、复现步骤、预期和实际结果。遇到页面问题，可在出问题的标签页打开扩展弹窗，点击「页面诊断 → 检查当前页」，只需提供相关状态或数量。
- [提出功能建议](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=feature_request.yml)时，请说明你想完成什么、卡在哪一步，以及希望看到什么结果。

**Issue 和 PR 公开可见。** 请使用虚构示例，清除截图、日志和测试样例中的姓名、聊天标题、消息正文、私人链接及标识符。请勿上传配置备份、原始页面 HTML 或登录凭据。详见[隐私说明](PRIVACY.zh-CN.md)。

## 创建开发分支

开发扩展需要 Git、Node.js 22.18 或更高版本、npm，以及桌面版 Chrome 111 或更高版本。只修改文档时，可以直接编辑 Markdown。

如果通过 Fork 参与，请先克隆自己的仓库，将其作为 `origin`。在仓库根目录执行以下命令，将原仓库添加为 `upstream`，再从最新的 `main` 创建分支。第一条命令只需执行一次。

```sh
git remote add upstream https://github.com/DDYYCCMMD/chatgpt-enhanced.git
git fetch upstream
git switch --no-track -c fix/sidebar-right-click upstream/main
```

如果 `origin` 已指向原仓库且你有推送权限，可以跳过第一条命令，将后两条命令中的 `upstream` 换成 `origin`。

一个分支聚焦一项改动。使用 `<type>/<short-description>` 格式，描述部分用小写英文和连字符，例如 `feature/bookmark-search`、`fix/sidebar-right-click`、`docs/installation-guide`。其他可用前缀包括 `hotfix/`、`refactor/`、`test/`、`perf/`、`experiment/` 和 `chore/`。`release/` 留给维护者准备正式发布。

## 在本地运行扩展

```sh
npm ci
npm run build
```

1. 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择构建生成且包含 `manifest.json` 的 `dist/` 目录。
2. 打开扩展弹窗。全新安装时四项功能默认关闭。开启待测功能，再打开或刷新 [ChatGPT](https://chatgpt.com/)。
3. 开发时运行 `npm run dev` 监听文件变化。每次等两项构建都完成后，在 Chrome 重新加载扩展，再刷新 ChatGPT 标签页。正式构建前请停止监听。

## 找到要改的模块

| 范围 | 从哪里入手 | 注意事项 |
| --- | --- | --- |
| 功能生命周期 | [内容脚本入口](src/content/index.ts)和[功能控制器](src/shared/feature.ts) | 各开关保持独立。关闭功能时清理事件监听器、观察器和注入的界面。 |
| 侧边栏和问题导航 | [功能模块](src/features/)和[共用上色控件](src/shared/sidebar-colors/) | 优先使用稳定标识符。无法可靠识别条目时保留原生交互。避免依赖未公开的接口。 |
| 界面和翻译 | [扩展弹窗](src/popup/)和[语言工具](src/shared/language.ts) | 同步更新中英文文案及无障碍标签。界面默认英文，调用 `t(chinese, english)` 时中文参数在前。 |
| 本地数据 | [存储模块](src/storage/)和[扩展清单](public/manifest.json) | 校验已保存的数据，保留已有偏好，尽量减少权限。禁止传输对话内容。 |

沿用项目现有的 TypeScript 和 CSS 写法。模块分工见[架构说明](docs/architecture.md)。修改已有双语文档时，请同步更新两个版本。

## 验证改动

修复 Bug 时，请补充能复现问题的回归测试。DOM 样例放在 [tests/fixtures](tests/fixtures/)，仅保留必要的结构并做好脱敏。开发过程中可以单独运行一个测试文件。

```sh
node --experimental-strip-types --test tests/sidebar-colors.test.ts
```

提交代码前运行完整检查。构建命令已包含 TypeScript 类型检查。

```sh
npm test
npm run build
git diff --check
```

涉及界面交互时，请按 [Chrome 手动验收清单](docs/verification.md)核对相关场景。例如修复侧边栏菜单后，分别测试条目本身、三点按钮和无关链接，再关闭功能，确认原生行为恢复。请分开记录自动化测试与浏览器实测结果，注明浏览器版本、操作系统和实际表现。文档改动请检查两种语言的链接、命令和渲染效果。

## 提交 Pull Request

请确认你有权按本项目的 [MIT 许可证](LICENSE)提交原创贡献。引入第三方代码或素材时，请在 PR 中注明来源和许可证，保留必要声明。若这些内容随扩展一起分发，请同步更新[第三方许可声明](THIRD_PARTY_NOTICES.md)。

1. 用 `git status` 核对改动，只暂存本次要提交的文件，再运行 `git diff --cached` 和 `git diff --cached --check`。请勿提交 `dist/` 和 `artifacts/`。
2. 提交信息遵循 Conventional Commits，用一句话说明改动，例如 `fix: preserve the sidebar actions menu`。使用 `git push -u origin HEAD` 推送当前分支。
3. 向 `DDYYCCMMD/chatgpt-enhanced` 的 `main` 分支提交草稿 PR。按 [PR 模板](.github/pull_request_template.md)说明改动、关联 Issue、检查结果和未验证场景。涉及权限变更或数据迁移时请明确说明。
4. 查看 CI 结果，将后续修改推送到同一分支。准备就绪后请求审查。

版本号、标签和发布说明由维护者按[发布流程](docs/releasing.md)统一处理。普通 PR 会触发检查，不会发布新版本。
