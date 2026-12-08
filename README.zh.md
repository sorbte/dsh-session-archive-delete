# dsh-session-archive-delete

[![CI](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20.11-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

永久删除 DeepSeek Harness 里**已归档**的会话：删除前先过一个与 DSH 自带对话框同规格的确认框。

- 会话行悬停时，行内操作区末尾（「取消归档」右侧）出现垃圾桶按钮；同一个操作仍留在「更多」
  （`…`）菜单和右键菜单里，键盘和触屏照样能用。
- 两个入口都只对已归档会话出现。未归档会话没有入口，Host 也会拒绝；仍有工作在运行的已归档
  会话会出现入口，但删除会被 Host 拒绝并说明原因。
- 确认后删除该会话的日志目录并清除归档标记，行从列表里消失，不用刷新页面，也不用重启 DSH。
- 删除后无法恢复，不留任何可恢复副本——想留着就先归档。
- 日志被别的句柄占着时通常也能删，因为 DSH 自带运行时打开日志时允许删除共享；运行时会锁住
  文件的情况下则拒绝删除，不会删一半。
- Host 上只有一条已鉴权的路由。无需配置、不向外发请求、不需要构建。

[English](README.md) · [完整手册（英文）](docs/DETAIL.md)

## 工作方式

```mermaid
flowchart LR
  ROW["行上的垃圾桶按钮"] --> DIALOG{"确认框"}
  MENU["… 菜单项"] --> DIALOG
  DIALOG -->|确认| ROUTE["POST api/dsh-session-archive-delete/delete"]
  ROUTE --> GATE{"已归档 · 空闲 · 目录归属"}
  GATE -->|通过| DEL["删除日志目录<br/>清除归档与工作区记录"]
  GATE -->|拒绝| NOTE["原因显示在确认框里"]
  DEL --> GONE["该行从列表消失"]
```

两个入口用的是同一个归档集合：集合里没有这个会话时，行上不会多出按钮，菜单里也不会多出这一项，
两边不会出现一个有、一个没有的情况。只有确认框会发请求——取消、Esc、右上角关闭、点遮罩都不发。

## 快速开始

```powershell
# 1. 安装到当前 DSH profile（二选一）
#    A. 侧栏「插件」页 →「添加插件」→ 粘贴本仓库 Git 地址或本地克隆的绝对路径
#    B. plugin_manager install_bundle，target 传同一个地址或路径

# 2. 让归档行显示出来
#    会话列表 → 视图选项 → 全部对话（显示已归档），或 仅显示已归档

# 3. 删除一条
#    悬停该行，点操作区末尾的垃圾桶按钮；或 `…` 菜单 → 删除会话
```

如果菜单项或行内按钮没有出现，刷新一次页面：浏览器端是随页面加载取的，插件装在页面打开之后
要等下一次加载才生效。

已经装过就别再加一次：管理器会比较 `pnpm add` 前后 profile 的依赖，重复添加一个已安装的包可能
报「无法从依赖变更中确定安装了哪一个包」。目录安装是链接方式，改源码刷新页面即可；确实要重装，
先在插件列表里移除，再加。

不需要别的配置。这个插件没有设置项、没有给 agent 的工具、也不向外发任何请求。

## 使用

1. 打开 **视图选项**，选择 **全部对话（显示已归档）** 或 **仅显示已归档**。归档行默认隐藏，
   所以这一步是必需的。
2. 悬停在已归档的行上，点操作区末尾（「取消归档」右侧）的垃圾桶按钮；或打开「…」菜单选择
   **删除会话**。
3. 在确认框里确认。日志被删除，出现成功提示，该行消失；被拒绝的情况会显示在确认框里，
   弹窗不关闭，可以直接重试。

想留可恢复的余地就归档而不删除：已归档会话的日志会一直留着，随时可以从归档筛选里恢复。

## 安全说明

- 请求打的是共享 `/api` 通道上的**精确 fetch 路由**
  （`POST /api/dsh-session-archive-delete/delete`）。除了常规的 `/api` 准入，这类路由对其他
  principal 在进入处理逻辑前就回 403——分享链接调不到；用 owner token 建立的 API 连接本身
  就是 owner peer，因此可以调用。
- 请求体只有一个 `sessionId`，先按「单个安全路径段」校验，才会走到文件系统。
- 解析出的目录必须正好是这个会话自己的目录，且里面只有一份会话日志、没有子目录；
  不满足就拒绝，而不是硬删。
- 删除前 Host 会立刻重新校验归档标记与运行状态：这期间发生的取消归档、新起的工作优先于删除。
- 只动目标会话本身。子代理日志、附件、投影缓存、其他会话在旧回收站里的副本都不碰。

## 兼容性

- 带 Web UI 的 DeepSeek Harness，按 **0.2.2-rc.5** 开发与测试。包里有 `dsh.bundle` 与
  `dsh.client`（依赖 workspace 与 context-menu 两个客户端插件）。
- Node.js ≥ 20.11 只用于跑测试；插件本身运行在 DSH 里。
- 没有运行时依赖，也没有构建步骤：两端都是纯 ES 模块。

## 目录结构

```text
dsh-session-archive-delete/
├── package.json            # dsh.bundle.patch + dsh.client
├── cordis.patch.yml        # 插入插件行
├── host.js                 # Host 端：删除路由与删除核心
├── client.js               # 浏览器端：行内按钮、菜单项、确认框、样式
├── locale/                 # en / zh 显示信息
├── icon.svg                # 应用内插件图标
├── assets/icon-180.png     # 市场卡片图标
├── docs/
│   ├── DETAIL.md           # 完整手册：门槛、路由契约、错误码、内部实现
│   └── dialog/             # 确认框规格稿：浅色 / 深色 / 待确认状态
├── test/                   # 两端的 node:test 用例
└── .github/workflows/      # CI：语法、测试、发布 tarball 内容
```

## 开发

```powershell
node --version          # >= 20.11（DSH Desktop 自带 Node 24）
npm run check           # 两端语法检查
npm test                # 30 个用例，无需安装依赖
```

测试不碰真实会话存储：Host 用例建临时 `$DSH_HOME`，用假上下文跑删除核心，结束后删除目录；
浏览器端用例用 React 替身驱动两个入口和确认框，验证「提供什么、注册了什么、确认前不发请求」。

CI 在 Linux 与 Windows 上跑 Node 20 / 22 / 24 的同一组命令，另有一个打包任务：npm tarball
少任何一个运行时文件就失败。

## 限制

- 只在 Web UI 中提供，没有给 agent 用的删除工具。
- **删除是终局的。** 除了事先归档，没有撤销手段，也没有回收站可找。
- 只删除目标会话自己的目录：里面的日志、锁文件和其他文件都随目录一起消失。派生的子代理日志
  会成为孤儿，附件存在跨会话共享的内容寻址存储里，不会被回收。
- 仍在 Host 里的会话（例如在另一个浏览器标签页里开着）可能还在往一个已被删除的文件句柄写；
  删除前请关掉它，或重启 DSH。
- 被删除会话的投影缓存行可能保留到被覆盖为止；它只是只读派生数据，不会让会话复活。
- 删除核心支持当前的扁平 JSONL 布局（`<project>/<id>/session[.vN].jsonl[.zstd]`）；
  会话目录里一旦出现子目录，会按「无法读取」拒绝，而不是删除。

门槛、路由契约、每个错误码和那几步清理都在手册里：[docs/DETAIL.md](docs/DETAIL.md)。

## 许可证

MIT — 见 [LICENSE](LICENSE)。改动记录在 [CHANGELOG.md](CHANGELOG.md)；安全问题按
[SECURITY.md](SECURITY.md) 报告；参与开发见 [CONTRIBUTING.md](CONTRIBUTING.md)。
