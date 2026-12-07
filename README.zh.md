# dsh-session-archive-delete

**在 DeepSeek Harness 里删除归档会话——用与 DSH 原生弹窗同规格的确认框，确认后永久删除。**

[![ci](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml/badge.svg)](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md)

一个 DeepSeek Harness（DSH）插件包：在会话的「…」菜单里增加一个 **删除会话** 操作。
该操作 **只对已归档的会话** 出现；确认之后，会话的日志与所有引用会被永久删除，
侧边栏里的行立即消失。

插件是本地 bundle：包含 Host 端（`host.js`）、浏览器端（`client.js`）和把它们挂载起来的
bundle patch。

## 行为

- **两端都只认已归档。** 浏览器先检查归档集合再渲染菜单项，Host 端也会拒绝未归档会话；
  未归档会话根本没有删除入口。
- **先弹窗确认，再永久删除。** 点选菜单项会打开一个居中确认弹窗，尺寸、内边距、圆角、阴影
  与 DSH 自己的 Modal 同规格：标题写明后果，正文补充「什么不会被删」，破坏性操作是弹窗里那个
  实心主按钮（同插件管理器的卸载确认）。删除进行中以外的任何时候，取消、Esc、右上角关闭、
  点遮罩都能退出。删除完成后日志目录被直接移除，不留任何可恢复副本——想留着就归档，
  归档才是可逆的那一步。
- **不留悬空引用。** 删除会同时从工作区移除该会话、清除归档标记，并发布
  `api-session/removed`，当前页面据此移除该行。日志早已不存在的「幽灵」归档记录也会被同样清掉。
- **无需重启。** 日志被另一个句柄占用也不阻止删除：DSH 打开日志时允许删除共享，
  递归删除会在打开的文件句柄下直接解链。只有仍在运行工作的会话会被拒绝，并提示稍后重试。
- **它自己在 1.x 回收站里的副本一并清掉。** 如果 1.x 曾把这个会话的目录挪进
  `<DSH_HOME>/_trash/archive-session-delete-*`，那份副本会随删除一起消失；**其他会话的副本
  保持原位**——确认框只授权了这一个会话。清空的批次（以及清空的 `_trash`）会被顺手删掉。
- **只删除该会话自己的日志。** 子代理日志保留；派生缓存不再被读取，会话存储里的其他内容不动。

## 环境要求

- 带 Web UI 的 DeepSeek Harness（依赖 workspace 与 context-menu 插件）——按 0.2.2-rc.5 开发。
- Node.js ≥ 20.11 只用于跑测试；插件本身运行在 DSH 自带运行时里。

## 安装

**在应用里（推荐）**

1. clone 本仓库：
   `git clone git@github.com:sorbte/dsh-session-archive-delete.git`
   （或 `https://github.com/sorbte/dsh-session-archive-delete.git`）。
2. 打开 **设置 → 插件 → 添加插件**，选择该目录。
3. 如未启用，启用 `dsh-session-archive-delete`。
4. 如果菜单项没出现，刷新一次页面。

**脚本 / 自动化**

带 `plugin_manager` 工具的 agent 会话可用 `install_bundle` 安装同一目录。
Profile 会记录指向本目录的链接，之后修改源码会在下一次重载时生效。

## 使用

1. 在会话列表打开 **视图选项**，选择 **全部对话（显示已归档）** 或 **仅显示已归档**。
   归档行默认隐藏，所以这一步是必需的。
2. 打开已归档会话的「…」菜单，选择 **删除会话**。
3. 在弹窗里确认。日志被删除，出现成功提示，该行消失；被拒绝的情况（仍在运行、日志读不到、
   已取消归档）会显示在弹窗里，弹窗不关闭。

想保留可恢复的余地就归档而不删除：已归档会话的日志会一直留着，随时可从归档筛选里恢复。

## 实现说明

浏览器端为 `session` 目标注册了一个 `contextMenus` 贡献项；只有当
`ctx.workspaces.list` 快照的 `archivedSessionIds` 包含被点击的会话时，才会解析出这一个操作。

操作先弹出确认弹窗；点弹窗上的破坏性按钮才把 `{ sessionId }` 以 POST 发到 Host 的
`api/dsh-session-archive-delete/delete`（文档相对地址，带前缀部署的 GUI 也能正确解析）。
这是共享 `/api` 通道上的 **精确 fetch 路由**，走正常的浏览器 Cookie 鉴权，
且只有 owner peer 可达；其他 principal 在进入处理逻辑前就被拒绝。Host 端随后重新校验
归档与驻留状态，确认解析出的目录正是该会话自己的目录，再删除它。

`api-session/removed` 正是 Session 控制器在销毁会话时发布的事件，因此页面走的是既有路径，
而不是私有通道。

## 开发

```sh
npm test        # Node 内置测试运行器；无需安装依赖
npm run check   # 检查两端的语法
```

目录结构：

| 路径 | 用途 |
|---|---|
| `host.js` | Host 入口：路由注册与删除核心 |
| `client.js` | 浏览器端：菜单项、确认弹窗、图标、文案 |
| `cordis.patch.yml` | 插入 `dsh-session-archive-delete` 行的 Loader patch |
| `locale/{en,zh}.json` | 插件管理器的标题与描述 |
| `test/host.test.mjs` | 针对临时 DSH 主目录的 Host 测试 |
| `test/client.test.mjs` | 浏览器端测试：菜单门槛、槽位注册、确认前不发请求 |
| `docs/dialog/` | 确认弹窗的规格稿：浅色 / 深色 HTML，含 `pending` 态 |
| `icon.svg` | 插件管理器图标 |

测试不会碰真实会话存储：每个用例都会创建临时 `$DSH_HOME`，用假上下文跑删除核心，
结束后删除目录。

## 限制

- 只在 Web UI 中提供，没有给 agent 用的删除工具。
- **删除是终局的。** 除了事先归档，没有撤销手段，也没有回收站可找。
- **1.x 回收站里其他会话的副本不会被动。** 删除只会清掉被删会话自己的那份；
  不再需要时请手动清空：`rm -rf ~/.dsh/_trash`（Windows：
  `Remove-Item -Recurse -Force $env:USERPROFILE\.dsh\_trash`）。
- **不会删除派生的子代理日志。** 父会话删除后，这些日志会成为不可达的孤儿；
  需要空间时请从会话存储中手动清理。
- **不会回收附件。** 附件存放在跨会话共享的内容寻址存储中，删除单个会话无法移除
  其他会话仍可能引用的对象。
- 被删除会话的投影缓存行可能保留到被覆盖为止；它只是只读派生数据，不会让会话复活。
- 删除子代理会话时，父会话目录里的行会保留到页面刷新。

## 许可证

[MIT](LICENSE)

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
