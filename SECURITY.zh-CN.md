# 安全政策

[English](SECURITY.md) · **简体中文** · [隐私说明](PRIVACY.zh-CN.md)

## 私下报告漏洞

如果怀疑扩展泄露了私人数据、处理备份时存在安全风险，或安装包遭到篡改，**请勿在公开 Issue 或 PR 中披露细节**。

1. 登录 GitHub，打开仓库的 [Security → Advisories](https://github.com/DDYYCCMMD/chatgpt-enhanced/security/advisories)。
2. 如果页面提供 **Report a vulnerability** 按钮，点击后用中文或英文私下提交报告。
3. 如果看不到按钮，请在[公开 Issue](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new) 中只写「请开启私密漏洞报告，或提供私密的安全联系方式」。等维护者提供私密渠道后再发送细节。

## 报告内容

- 扩展版本或提交号、安装来源、Chrome 版本和操作系统。
- 受影响的功能、相关开关、使用虚构数据的复现步骤、预期行为和实际影响。
- 如果怀疑发布包有问题，请提供发布页链接、ZIP 文件名和 SHA-256 校验值。

即使私下报告，也请勿附上真实对话、标题、标识符、导出的备份、原始页面 HTML、Cookie 或登录凭据。仅使用自己控制的测试数据。公开细节前，请与维护者协调披露时间。

## 支持的版本

安全修复以[最新正式版](https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/latest)为主，不保证为旧版单独提供补丁。也欢迎报告 `main` 分支中尚未发布的安全问题。

不涉及安全风险的普通故障请使用[问题反馈表单](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=bug_report.yml)。
