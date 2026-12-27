# dsh-archived-session-purge 交接文档

> 面向后续接手这个插件的智能体与维护者。先读本文件，再按需看 [README](../README.md)、[DETAIL](DETAIL.md) 和 [AGENT_INSTALL](AGENT_INSTALL.md)。
>
> 当前版本：`1.1.0`  
> 适配运行版本：DSH `0.3.0-rc.4`（`engines.dsh: ^0.3.0-rc.4`）  
> 仓库：<https://github.com/MEng-DayDreamMaster/dsh-archived-session-purge>  
> 当前分支与发布：`main`，`v1.1.0`

## 1. 一页速览

- **包名 / 插件显示名**：`dsh-archived-session-purge`。8 种语言的 `locale/*.json` 中 `meta.title` 均为这个包名，这是用户明确要求，不要改回描述性标题。
- **用途**：给 DSH 的已归档会话补一个永久删除入口，清理归档、置顶、工作区归属、投影缓存和本地会话日志。
- **关键限制**：DSH 当前没有公开的“释放单个已加载 Agent”接口，所以仍在 Host 内存中的归档会话不能直接删文件。插件不绕过这个限制，而是写入持久待删除队列，在下次 Host 激活时完成。
- **Host 入口**：`index.js`，导出 `name`、`inject`、`async apply(ctx)`。
- **Client 入口**：`client.js`，通过 `window.__ModuleLoader__.load()` 注册懒加载工厂；模块 id 为 `dsh-archived-session-purge`。
- **Bundle 接入**：`cordis.patch.yml` 插入 Host 行 `id: archived-session-purge`、`name: dsh-archived-session-purge`；`package.json` 的 `dsh.client` 声明浏览器半部。
- **Host 服务依赖**：`connection`、`workspaceRegistry`、`sessionPersistence`、`storageDomain`。
- **宿主 HTTP 接口**（JSON，owner-only 精确 Fetch 通道）：
  - `POST /api/archived-session-purge/delete`，请求体 `{ "sessionId": "..." }`。
  - `GET /api/archived-session-purge/pending`。
- **持久队列**：storage domain `archived_session_purge`（version 1）的 `pending` 表。
- **没有运行时 npm 依赖、没有构建步骤**；Host 和 Client 源码直接发布。

## 2. 用户需求与已确认行为

用户最初要求：

1. 插件在“已归档会话”的菜单中提供永久删除。
2. 仍在本次 DSH 进程中加载的归档会话不能直接删除，也不应要求用户“重启后再回来删一次”。
3. 采用方案 A：确认删除后进入待删除队列，下次启动自动完成。
4. 待删除会话行必须有状态提示；用户已确认的视觉约定：
   - 淡红色行底；
   - 行尾一个小的待删除图标（纯标识，不可点击）；
   - 悬停卡多一行，中文原文为“已安排删除，重启后将永久销毁会话”；
   - 原右键“永久删除会话”项改为不可点击的“已安排删除”（A 方案）。
5. 待删除状态通过右键“取消归档”撤销；取消后重新归档不应复活旧队列（插件启用时）。
6. 所有语言的插件显示 title 改成包名 `dsh-archived-session-purge`。
7. 运行中任务仍要保护：`workspace/session-activity` 报有活动时拒绝删除/排队，而不是静默杀掉任务。
8. 搜索结果里的已归档会话不做淡红高亮（用户接受）；从搜索结果取消归档仍会撤销待删除。

### 已明确的限制

- 待删除队列不修改归档标记、工作区归属或文件；它只保存请求。真正删除前，会话仍可安全地取消归档（未开始清理的请求）。
- 删除是不可逆的，没有回收站、撤销或第二次输入名称确认。
- 附件不删除。`~/.dsh/attachments` 是内容寻址且可能跨会话共享。
- 重启 Host 前，待删除会话仍在列表中并占用磁盘；仅刷新页面、关闭再打开窗口或重启浏览器不算 Host 重启。
- 如果插件被禁用，待删除队列和取消归档监听都会暂停；禁用期间“取消归档→重新归档”再启用，旧请求可能与新归档无法区分，启动时仍会执行。README 和 DETAIL 已明确写出这个边界。
- 当前 DSH 未提供单个 Agent 的释放能力。若 DSH 未来提供官方 release/close API，可在保留待删除回退路径的前提下增加立即删除快路径；不要为此侵入私有生命周期或重载整个 Session controller。

## 3. 目录与文件职责

```text
dsh-archived-session-purge/
├─ index.js              # Host：路由、队列、取消联动、注册表/文件清理、回读核验
├─ client.js             # Client：菜单、确认框、队列镜像、行高亮、悬停文案、国际化
├─ cordis.patch.yml      # 插入 Host 行
├─ package.json          # 包名、版本、exports、files、dsh.bundle/client 声明
├─ locale/               # 8 种语言的插件管理器显示元数据（title/description/detail）
├─ docs/DETAIL.md        # 插件管理器详情页（英文）
├─ docs/HANDOFF.md       # 本文件
├─ docs/AGENT_INSTALL.md # 给协助安装/更新的 DSH 智能体
├─ README.md             # 中文用户文档、安装、一键部署提示词
├─ icon.png              # 插件图标
├─ LICENSE               # MIT
└─ .gitignore            # node_modules、*.tgz、系统文件
```

`package.json` 的 `exports` 是 `.`、`./client`、`./locale/*.json`、`./icon`；`files` 包含上述运行文件、`docs`、语言、图标、README 和 LICENSE。新增运行文件或文档时必须检查 `files` 与实际打包清单。

## 4. 入口与接口

### 4.1 Host（`index.js`）

```js
export const name = 'archived-session-purge'
export const inject = ['connection', 'workspaceRegistry', 'sessionPersistence', 'storageDomain']
export async function apply(ctx) { ... }
```

- **`apply(ctx)`**：打开待删除存储域，注册两个精确 Fetch 路由，注册 `workspace/session-unarchiving` 监听，随后异步启动 `reconcileDanglingReferences(ctx)` 和 `sweepPending(ctx, pending)`。
- **`openPendingStore(ctx)`**：调用 `ctx.storageDomain.open(PENDING_SPEC)`。失败会被记录，路由仍可工作，但待删除路径返回 `pending-unavailable`；冷会话即时删除仍可用。成功时用 `ctx.effect` 绑定 `domain.close()`。
- **`PENDING_SPEC`**：domain `archived_session_purge`、version 1、表 `pending`。记录字段：
  - `requestedAt: number`（必填，有限数字）；
  - `startedAt?: number`（可选，有限数字；清理已经开始时写入）。
  - 该插件不带 schema 依赖，所以 `valueSchema` 是一个只有 `parse(value)` 的运行时校验对象；`DomainFacility.open` 在当前 DSH 版本只调用 `.parse` 校验已有记录。**升级 DSH 时必须重新确认这一点**；如果契约变化，再考虑加 schema 依赖或适配，不要假设它仍是 Zod 实例。
- **`POST /api/archived-session-purge/delete`** 的状态语义：
  - `400 bad-json` / `bad-session-id`：请求不合法；
  - `409 session-not-archived`：未归档，同时会取消未开始的队列请求；
  - `500 activity-check-failed`：活动检查失败；
  - `409 session-active`：仍有进行中工作，返回 `activity` 数组；
  - `409 session-resident` 不再由当前版本返回；
  - `503 pending-unavailable`：会话在内存中且队列不可用；
  - `500 pending-write-failed`：队列写入失败；
  - `202 { ok: true, pending: true, sessionId }`：已排队；
  - `200`：立即删除，body 为 `retireOutcome` 的清理报告（`ok` 只有在文件、存储、归档、工作区归属都验证干净时才为 true）；
  - `500 registry-write-failed`：注册表写入失败，带回滚结果；
  - `500 purge-failed`：其他异常。
- **`GET /api/archived-session-purge/pending`**：返回 `{ ok: true, pending: [{ sessionId, requestedAt, startedAt? }] }`，只列出当前仍被归档的会话；队列不可用返回 `503`。
- **事件**：
  - 监听 `workspace/session-unarchiving`：撤销未开始的队列请求。如果 `retiring` 集合包含该 id（插件自己正在清理），或记录已有 `startedAt`，则不删除。
  - 消费 `workspace/session-activity` waterfall：判断是否允许清理或排队。
  - 发出 `api-session/removed`：让已连接 Client 去掉行。
- **服务访问**：
  - `ctx.workspaceRegistry`：归档集合、置顶集合、工作区实体。
  - `ctx.sessionPersistence`：`stat` / `list` 定位会话产物。
  - `ctx.get('agents')` / `ctx.get('sessions')`：判断内存中是否仍驻留。
  - `ctx.get('storageDomain')`：投影缓存清理。
- **诊断**：所有失败通过 `warn(ctx, ...)` 写入 Host 日志，返回结构化 JSON 错误；路由不会因异常断开连接。

### 4.2 Client（`client.js`）

`window.__ModuleLoader__.load({ id: 'dsh-archived-session-purge', factory(require) { ... } })`；只从浏览器模块表 `require('react')`，不导入任何 DSH Client 包。

- 返回 `{ inject: ['contextMenus', 'slots', 'locale', 'workspaces', 'sessions'], apply }`。
- **国际化命名空间**：`archivedPurge`；`DICTS` 支持 `zh`、`en`、`ja`、`es`、`fr`、`de`、`ru`、`pt`。所有语言 key 必须保持一致（新增文案同步 8 份）。
- **槽位注册**：
  - `contextMenu.icon`，key `archivedSessionPurge.trash`：回收站图标。
  - `sidebar.session.row.hover`，id `archivedSessionPurge.pendingHover`，order 100：悬停卡待删除说明。
  - `sidebar.session.row.trailing`，id `archivedSessionPurge.pendingMark`，order 100：行尾非交互标识。
  - `shell.overlay`，id `archivedSessionPurge.confirm`：确认对话框。
  - `shell.overlay`，id `archivedSessionPurge.pendingStyles`：常驻的全局样式标签（React 渲染 `<style>`，卸载时随插件移除）。
- **右键菜单**：`ctx.contextMenus.register({ id: 'archivedSessionPurge.delete', target: 'session', order: 700 })`。观察 `workspaces.list`、`locale` 和模块内 `pendingSource`：
  - 未归档：返回 `[]`；
  - 已归档且待删除：返回 `id: 'pending'`、`disabled: true`、非 danger 的不可点击项；
  - 已归档未待删除：返回 `id: 'delete'`、danger 项；点击打开 `ConfirmDialog`。
- **待删除镜像**：模块级 `pendingSnapshot = { ids: [] }`、`pendingSet`、`pendingListeners`；`pendingSource` 满足 `{ getSnapshot, subscribe }`，供菜单观察和组件订阅复用。`refreshPending()` 向 GET 状态路由拉取；插件激活、窗口 focus、document 变为可见时刷新；`ctx.workspaces.list` 快照变化时 `prunePending` 去掉不再归档的 id。`markPending` / `clearPending` 用于本地即时更新。
- **确认流程**：`requestDelete` 打开对话框；`confirmDelete` 调 `postPurge`。`result.pending === true` 时标记本地待删除、toast、关闭；否则清理本地 pending 并刷新列表。部分文件残留时 `postPurge` 抛错，对话框保留并展示残留路径。
- **样式**：
  - `PENDING_CSS` 定义悬停说明和行尾标识；
  - `pendingRowRule(sessionId)` 为每个待删除 id 生成 `[data-row-key="session:<id>"]{ background-image: linear-gradient(...) }`；
  - 用 `background-image` 而不是 `background-color`，让宿主自己的 hover/selected/menuOpen 背景色仍保留；
  - 颜色只用主题变量 `--dsw-alias-state-error-primary` 与 `color-mix`，不写死颜色。
- **行尾标识/悬停说明**：两者都通过 `usePendingState()` 订阅同一镜像。图标带 `role="img"`、`aria-label`、`title`；悬停卡文案来自 `hover.pending`。宿主在 hover、键盘聚焦或菜单打开时隐藏行尾槽位，菜单项与淡红底仍保留状态提示。

### 4.3 包级接入

- `cordis.patch.yml`：

```yaml
- insert:
    - id: archived-session-purge
      name: dsh-archived-session-purge
```

- `package.json` 关键字段：
  - `name: dsh-archived-session-purge`
  - `version: 1.1.0`
  - `engines.dsh: ^0.3.0-rc.4`
  - `dsh.bundle.patch: ./cordis.patch.yml`
  - `dsh.client: { platform: web, immediately: true, inject: [] }`

## 5. 数据模型与状态机

### 5.1 待删除记录

存储位置：domain `archived_session_purge`，表 `pending`，key 为 Session id，value 为 `{ requestedAt, startedAt? }`。

| 状态 | 存储 | 含义 |
|---|---|---|
| 无记录 | 无 | 正常会话 |
| 已排队 | `{ requestedAt }` | 用户确认删除，但尚未开始清理；取消归档可删除记录 |
| 已开始 | `{ requestedAt, startedAt }` | 清理已准备/开始触及引用；即使归档标记变化也必须完成清理，不能取消 |
| 完成 | 记录删除 | 所有引用、文件、缓存和回读验证成功 |

### 5.2 流程

**冷会话立即删除**

`purge` → 校验 id/归档/活动 → 不在内存 → `retireOutcome(ctx, id)` → 成功后 `forgetPending` → 返回清理报告。

**驻留会话排队**

`purge` → 校验 id/归档/活动 → `isResident` 为真 → `pending.put(id, { requestedAt })` → 再检查归档仍为真 → 返回 `202 { pending: true }`。期间不改任何注册表、文件或投影缓存。

**启动清理**

`apply` 激活后启动 `sweepPending(ctx, pending)`。对每条记录：

1. 读取记录；不安全 id 删除；无 `startedAt` 且已不再归档的请求视为取消。
2. 仍在内存（`agents` 或 `sessions` 有该 id）或 `workspace/session-activity` 有活动：保留记录，下次再试。
3. 无 `startedAt` 的记录：再次确认归档，然后先写 `startedAt`，再调用 `retireOutcome`。
4. 成功（`body.ok === true`）删除记录；失败则记录警告。
   - 如果错误是 `registry-write-failed` 且归档标记已成功回滚，则把记录重置为只有 `requestedAt`，允许后续取消归档撤销。
   - 如果文件残留等失败，记录保留 `startedAt`，下次 `sweepPending` 即使发现归档已移除，也继续完成文件清理（防止把半清理状态误当成取消）。

**取消归档**

`workspace/session-unarchiving` 在归档标记改变前发出。监听器调用 `cancelQueuedPending`：仅当记录没有 `startedAt` 时删除；`retiring` 集合用于排掉“插件自己的 `retireSession` 正在 unarchive”造成的误删。插件在清理开始前写 `startedAt`，所以清理一旦开始，取消归档无法安全中止。

**浏览器镜像**

Host 是队列权威。Client 启动/聚焦/可见性变化时 GET `/pending`；本地菜单点击后立即更新镜像；工作区归档列表移除 id 时也移除镜像。聚焦/可见性刷新负责让其他窗口的取消结果收敛（不是实时跨窗口推送）。

### 5.3 清理顺序和不变量

`retireSession` 的顺序：

1. 从注册表读归档/置顶/工作区归属和会话产物位置；
2. 取消归档（如需要）、取消置顶（如需要）、从所有工作区 detach；
3. 注册表步骤失败：尝试恢复归档标记，文件不动，返回 `registry-write-failed`；
4. 发 `api-session/removed`；
5. 清 `session_projcache`（派生数据；失败只记警告，不阻断删除）；
6. 删除会话自己的目录/日志文件；
7. 回读持久化状态、归档集合、工作区归属和目录是否存在，计算 `ok`。

核心不变量：

- 文件不可逆删除之前，先移除可被列表看到的引用；绝不留下“看得见但打不开”的会话行。
- 文件定位只来自 `sessionPersistence.stat/list`，不从 id 猜路径。
- 只有目录名能证明属于该会话时才递归删除目录；其他布局只删会话的单个日志文件。
- 队列记录删除只发生在完整清理验证成功之后（以及未开始的取消路径）。
- `startedAt` 记录不可取消；启动清理必须优先完成它。
- 附件不删除。

## 6. 代码大纲

### Host `index.js`

| 位置/函数 | 作用 |
|---|---|
| 常量区 | 两条路由、待删除 domain、spec、`retiring` 集合 |
| `isSafeSessionId` | 不依赖 id 形态的单段路径安全校验 |
| `apply` | 打开队列、注册路由和取消监听、启动善后清理 |
| `openPendingStore` | 打开并拥有 domain 生命周期；失败降级 |
| `isResident` | 查询 `agents`/`sessions` 是否仍持有会话 |
| `archivedIds` | 当前归档集合快照 |
| `forgetPending` / `cancelQueuedPending` | 强制清记录 / 仅取消未开始记录 |
| `listPending` | GET 路由的已归档待删除快照 |
| `sweepPending` | 激活时完成/推进队列 |
| `reconcileDanglingReferences` | 基线清理：悬空归档/置顶引用、孤儿投影缓存 |
| `sweepProjectionCache` | 清理无会话且未加载的缓存行 |
| `purge` | POST 路由的校验、排队、即时删除分派 |
| `retireOutcome` / `retireSession` | 注册表→事件→缓存→文件→回读；`retiring` 保护 |
| `locate` | 通过 persistence stat/list 定位日志 |
| `dropProjectionCache` | 通过 storage domain 删除投影缓存 |
| `encodeSegment` | JSONL 后端 id 到目录名的镜像校验 |
| `removeArtifact` | 只删除已证明归属的会话目录或单文件 |
| `storedState` / `absent` | 删除后的回读验证 |
| `json` / `messageOf` / `warn` | 响应和诊断辅助 |

### Client `client.js`

| 位置/函数 | 作用 |
|---|---|
| `DICTS` | 8 语言字典；显示名来自 `locale/*.json`，UI 文案在此 |
| `pendingSnapshot`/`pendingSet`/`pendingListeners` | 队列镜像与订阅 |
| `publishPending`/`touchPending`/`refreshPending` | 发布/语言变化重绘/Host 刷新 |
| `markPending`/`clearPending`/`prunePending` | 本地增量更新 |
| `pendingSource`/`usePendingState` | 给菜单观察和 React 组件用的 observable |
| `requestDelete`/`cancelDelete`/`confirmDelete` | 确认框状态机 |
| `failureText`/`postPurge` | 错误码到本地化文案、POST 请求 |
| `refreshSessionList`/`presentInList` | 删除成功后刷新/验证列表 |
| `notifyOutcome`/`notifyScheduled` | 成功/已安排 toast |
| `TrashGlyph` | 菜单与行尾复用图标 |
| `PENDING_CSS`/`pendingRowRule`/`PendingStyles` | 待删除行底和基础样式 |
| `PendingHoverLine`/`PendingTrailingIcon` | hover 卡说明和行尾标识 |
| `CSS`/`ConfirmDialog` | 确认框及焦点/键盘处理 |
| `apply` | 注册字典、locale 订阅、镜像刷新、槽位和菜单 |

## 7. 实现过程与关键决策记录

1. **基线 v1.0.0**：只能在归档行菜单发起删除；对仍在内存中的归档会话返回 `409 session-resident`，提示用户重启后再删。
2. **原因确认**：DSH `api-session-controller` 创建普通 Agent 后持有其生命周期，插件只能通过 `ctx.agents.get(id)` 拿到裸 Agent，拿不到 `AgentHandle.dispose()`；`ctx.sessions` 的引用也不持有 Host Agent disposal。`workspace/session-stop` 只停工作，不卸载空闲 Agent。因此插件内无法安全地立即删除驻留会话。
3. **方案讨论**：比较了插件内待删除队列（A）和 DSH 核心增加 release/close API（B）。用户选择 A，并补充了淡红/行尾标识、hover 文案、禁用菜单项和取消归档撤销。
4. **实现**：Host 新增持久 domain、GET 状态路由、`startedAt` 阶段、取消监听、启动 sweep；Client 新增镜像、槽位、CSS 和菜单状态。
5. **实现中修复的边界**：
   - 插件自身的 `retireSession` 调用 `unarchiveSession` 会触发 `workspace/session-unarchiving`，最初会误删队列记录；加入 `retiring` 和“只有未开始记录可取消”的规则解决。
   - 文件删除部分失败时，归档引用可能已经移除；盲目在下次启动按“未归档”丢弃记录会留下孤儿文件。加入 `startedAt` 并在后续 sweep 继续清理。
   - 禁用插件后取消归档再重新归档的窄边界无法靠现有 DSH 数据区分；文档明确披露并建议保持插件启用时撤销。
6. **验证**：临时的 Host/Client 行为脚本与真实 `DomainFacility` 的持久化测试均通过；插件管理器重新组合后 Host 行 active，Client 槽位 active。真实待删除行的视觉未在真实会话上演练（避免破坏用户数据）；UI/UX 只读审查没有阻塞问题，其建议的 toast 撤销提示和文档修正已采纳。
7. **用户文档 / 发布**：新增本交接文档、`docs/AGENT_INSTALL.md`、README 一键部署提示词；版本升到 1.1.0 并生成 release tarball。

## 8. 验证记录与缺口

已执行：

- `node --check index.js`、`node --check client.js` 通过；
- 临时 Host 行为测试：冷会话立即删除、驻留会话 202 排队且不改引用/文件、活动检查拒绝、取消归档、启动冷清理、未归档拒绝、`startedAt` 中断恢复、已开始记录不可取消；
- 临时 Client 行为测试：8 语言 key 一致性、待删除时菜单禁用项、槽位注册、hover/图标/样式字符串、focus 刷新收敛；
- 真实 `@deepseek-ai/dsh-storage-domain` 的 `DomainFacility` 测试：通过我们自定义的 `parse` schema 打开队列，写入后关闭域再以冷会话重启，成功读取并清理；
- 当前 DSH `0.3.0-rc.4` 中重新组合插件：`list_plugins` 行 `active`；Client `sidebar.session.row.hover`、`sidebar.session.row.trailing`、`shell.overlay` 的新增 occupant active；`list_bundles` 显示版本 1.1.0、已安装、enabled；
- `pnpm pack` 清单包含全部运行文件、8 个 locale、docs、icon、README、LICENSE；
- UI/UX 只读审查：无阻塞；已应用其 toast 撤销提示、禁用插件边界、DETAIL 陈旧说明修正。

未完成 / 后续必须补的验证：

- **没有在真实待删除状态下的截图验收**。需要在一个隔离 profile 或经用户同意的一次性测试会话上检查：淡红底、选中/hover/菜单打开时的叠加、行尾图标、hover 文案、菜单禁用项、取消归档撤销、重启 sweep。
- 键盘聚焦/无悬停设备的显示限制是已知妥协：宿主会隐藏行尾槽位，hover 卡不因键盘打开；依靠淡红底和菜单禁用项。
- 多窗口待删除状态不是实时推送：依赖 focus/visibility 刷新；归档列表变化会本地 prune。若有强实时需求，需要设计 Host-to-Client 事件流。
- 没有纳入仓库的自动化测试；上述验证使用临时脚本，交付前已清理。接手后如果改动范围扩大，建议把 Host/Client 测试正式化。

建议的手工验收矩阵：

| 场景 | 期望 |
|---|---|
| 冷归档会话删除 | 立即消失，文件/缓存/引用清理，报告 `ok` |
| 驻留归档会话删除 | 202，队列写入，行底淡红、图标、hover 文案、禁用菜单 |
| 重建页面/刷新 | 待删除状态从 Host GET 恢复 |
| 右键取消归档 | 队列删除，行恢复普通归档/非归档行为 |
| 搜索结果取消归档 | 同样撤销待删除（但搜索结果行无高亮） |
| 有进行中工作 | 409，保留现有队列/文件不变 |
| 重启 Host | 冷待删除会话被清理；仍驻留/活动时保留 |
| 部分清理失败后重启 | 继续清理，不丢 `startedAt` 记录 |

## 9. 开发、安装与发布

### 当前开发环境（非通用事实）

- DSH `0.3.0-rc.4` Desktop；profile 为 `desktop`。
- profile 的 `package.json` 通过 `link:` 指向本地仓库目录；运行中的插件管理工具对 `include:archived-session-purge` 执行启用/重新组合即可让 Host 读取新文件，Client 通过 HMR 更新。
- 重新组合后必须检查 `fiberPhase`，不要只看命令是否返回。

### 通用开发步骤

1. 修改 `index.js` / `client.js` / locale。
2. 语法检查、locale JSON 校验、打包清单检查。
3. 用 `plugin_manager` 的 `set_plugin` 对 `include:archived-session-purge`（或当前 profile 中对应 entry id）启用一次，触发重新组合；读取返回的 `application`，必要时检查 Client 槽位。
4. 在测试会话中验收；不要用真实用户会话做删除实验。
5. 更新版本、README、DETAIL、本文件、AGENT_INSTALL 与 Release 说明。
6. 打包：`pnpm pack --pack-destination <dist-dir>` 或 `npm pack`；确认 tgz 文件清单包含 docs 和 8 个 locale。
7. 提交、打 tag、推送并在 GitHub Release 上传 tgz。

当前机器上如果 `node`/`pnpm` 不在 PATH，可使用 DSH 运行时的 Node 和 pnpm 脚本；不要为此改动 profile。

### 安装路径（给用户和智能体）

- 用户一键部署提示词在 [README](../README.md#一键部署提示词)。
- 智能体执行细节、验证和排障见 [AGENT_INSTALL](AGENT_INSTALL.md)。
- 手工路径：DSH **Plugins** → 添加本地目录插件，安装后启用；或使用版本匹配的 `dsh plugin` CLI。
- 不要手工写 profile 的 `package.json`、`cordis.patch.yml` 或 `pnpm-workspace.yaml`。

### 发布路径

仓库：<https://github.com/MEng-DayDreamMaster/dsh-archived-session-purge>；默认分支 `main`。

- `v1.0.0` 是基线 tag/release。
- `v1.1.0` 是本次待删除队列版本，release 资产为 `dsh-archived-session-purge-1.1.0.tgz`。
- 后续版本应同步更新 `package.json` 版本、README 发布包名、Release 说明和本文件的版本/发布状态。

回滚策略：

- 禁用或移除 bundle 可让 UI 入口消失，但待删除队列不会执行；重新启用会在下次激活时继续。
- 没有“删除已排队请求后再禁用”的独立 UI；插件启用时取消归档是文档化的撤销路径。
- 不要在文件删除失败后直接清空 `archived_session_purge` 记录；`startedAt` 记录对完成清理很重要。

## 10. 新接手智能体检查清单

- [ ] 读 README、本文件、DETAIL、AGENT_INSTALL。
- [ ] `git status` 是否干净；确认当前版本/tag/远程同步状态。
- [ ] 读 `index.js` 的 `apply`、`purge`、`sweepPending`、`retireSession`，理解 `startedAt`/`retiring`。
- [ ] 读 `client.js` 的镜像、菜单 resolve、槽位注册和 CSS 生成。
- [ ] 用 `cordis_inspect` 查当前 DSH 版本和实际服务/槽位契约，不凭旧记忆。
- [ ] 修改前确认是否需要提升 `engines.dsh` 或兼容新版本。
- [ ] 任何删除相关验证都使用隔离 profile 或用户明确同意的一次性会话。
- [ ] 改动后按本文件第 8 节验证矩阵和发布清单走完。
- [ ] 保留 8 语言 `meta.title = dsh-archived-session-purge` 的显示名约定，以及中文 hover 原文。

## 11. 相关链接

- 用户文档：[README](../README.md)
- 插件行为与限制：[DETAIL](DETAIL.md)
- 智能体安装指南：[AGENT_INSTALL](AGENT_INSTALL.md)
- 仓库：<https://github.com/MEng-DayDreamMaster/dsh-archived-session-purge>
- Releases：<https://github.com/MEng-DayDreamMaster/dsh-archived-session-purge/releases>
