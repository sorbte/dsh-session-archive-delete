# 删除归档会话

[![ci](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml/badge.svg)](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md)

一个 DeepSeek Harness（DSH）插件包——包名 `dsh-session-archive-delete`——在会话的「…」
菜单里增加一个 **删除会话** 操作。该操作 **只对已归档的会话** 出现，删除后会移除会话的
日志与所有引用，侧边栏里的行立即消失。

插件是本地 bundle：包含 Host 端（`host.js`）、浏览器端（`client.js`）和把它们挂载起来的
bundle patch。

## 行为

- **两端都只认已归档。** 浏览器先检查归档集合再渲染菜单项，Host 端也会拒绝未归档会话；
  未归档会话根本没有删除入口。
- **单击即删，不弹确认框。** 这是有意的：入口本身已被「归档」这一显式操作把关，
  删除也可以从回收站恢复。
- **可恢复。** 会话自己的日志目录会被移动到本插件的回收站目录
  `<DSH_HOME>/_trash/archive-session-delete-<时间戳>/`（默认 `~/.dsh/...`）；
  `archive-session-delete-` 前缀是沿用早期版本的稳定磁盘标识，不会改名。
  DSH 不会管理、列出或清理这个目录；需要恢复时把目录移回原处即可，清空该目录可释放磁盘空间。
- **不留悬空引用。** 删除会同时从工作区移除该会话、清除归档标记，并发布
  `api-session/removed`，当前页面据此移除该行。日志早已不存在的「幽灵」归档记录也会被同样清掉。
- **无需重启。** 仍驻留、日志文件被占用的会话不再阻止删除：Host 会把日志文件逐个移入回收站，
  打开的文件句柄会跟随文件移动。只有仍在运行工作的会话会被拒绝，并提示稍后重试。
- **只删除该会话自己的日志。** 子代理日志保留；派生缓存不再被读取，会话目录之外的内容不会被触碰。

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
3. 出现成功提示，该行消失。

## 实现说明

浏览器端为 `session` 目标注册了一个 `contextMenus` 贡献项；只有当
`ctx.workspaces.list` 快照的 `archivedSessionIds` 包含被点击的会话时，才会解析出这一个操作。

操作把 `{ sessionId }` 以 POST 发到 Host 的
`api/dsh-session-archive-delete/delete`（文档相对地址，带前缀部署的 GUI 也能正确解析）。
这是共享 `/api` 通道上的 **精确 fetch 路由**，走正常的浏览器 Cookie 鉴权，
且只有 owner peer 可达；其他 principal 在进入处理逻辑前就被拒绝。Host 端随后重新校验
归档与驻留状态，确认解析出的目录正是该会话自己的目录，再移动到本插件的回收站目录。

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
| `client.js` | 浏览器端：菜单项、图标、文案、Toast 反馈 |
| `cordis.patch.yml` | 插入 `dsh-session-archive-delete` 行的 Loader patch |
| `locale/{en,zh}.json` | 插件管理器的标题与描述 |
| `test/host.test.mjs` | 针对临时 DSH 主目录的 Host 测试 |
| `icon.svg` | 插件管理器图标 |

测试不会碰真实会话存储：每个用例都会创建临时 `$DSH_HOME`，用假上下文跑删除核心，
结束后删除目录。

## 限制

- 只在 Web UI 中提供，没有给 agent 用的删除工具。
- 回收站目录没有 UI，恢复与清理由用户手动完成。
- **不会删除派生的子代理日志。** 父会话删除后，这些日志会成为不可达的孤儿；
  需要空间时请从会话存储中手动清理。
- **不会回收附件。** 附件存放在跨会话共享的内容寻址存储中，删除单个会话无法移除
  其他会话仍可能引用的对象。
- 被删除会话的投影缓存行可能保留到被覆盖为止；它只是只读派生数据，不会让会话复活。
- 删除子代理会话时，父会话目录里的行会保留到页面刷新。

## 许可证

[MIT](LICENSE)

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
