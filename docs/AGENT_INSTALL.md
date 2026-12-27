# 给协助安装的 DSH 智能体

这份说明面向被用户要求“安装、启用或更新 `dsh-archived-session-purge`”的智能体。用户只需复制 README 中的一键部署提示词；这里给出执行细节、验证方法和边界条件。

## 先确认环境

1. 读取运行中的 DSH 版本，确认满足 `package.json` 的 `engines.dsh`（当前为 `^0.3.0-rc.4`）。当前版本已在 DSH `0.3.0-rc.4` 的 Desktop 环境验证。
2. 确认当前会话有插件管理能力。`plugin_manager` 工具通常只在 Standard、PTC 或 Creator 等启用它的预设中可用，并且安装操作需要足够的权限或用户批准。没有该工具或权限时，不要绕过权限限制；告知用户需要在 Web 的 **Plugins** 页面操作，或提供 CLI 命令由用户执行。
3. 用 `plugin_manager` 的 `list_bundles` 查找包 `dsh-archived-session-purge`，记录当前的 `installed`、`enabled`、`version` 和 `source`。不要只看目录是否存在。

## 首次安装

### 首选：从 GitHub Release 安装

用 `plugin_manager` 的 `install_bundle` 安装下面的 release 包，并在安装时启用：

```text
https://github.com/MEng-DayDreamMaster/dsh-archived-session-purge/releases/download/v1.1.0/dsh-archived-session-purge-1.1.0.tgz
```

Release 包是 npm 打包格式，包含 `index.js`、`client.js`、`cordis.patch.yml`、语言文件、图标和文档，不需要构建步骤。插件没有运行时 npm 依赖，不会触发依赖构建脚本。

不要在 profile 目录手工编辑 `package.json` 或 `cordis.patch.yml`，也不要直接运行 `pnpm add` 冒充插件管理；使用插件管理器的安装操作，安装器负责保存依赖、选择 bundle 和重载。

### 备选：从本地目录安装

如果 release 地址不可达，或用户希望跟踪仓库 `main`：

1. 把 `https://github.com/MEng-DayDreamMaster/dsh-archived-session-purge.git` 克隆到用户工作区里的一个稳定目录。不要克隆到 DSH profile 目录内。
2. 将克隆后的绝对目录作为 `install_bundle` 的目标，并启用。
3. 也可以让用户在 DSH **Plugins** 页面选择“添加本地目录插件”，或使用与当前 CLI 版本匹配的 `dsh plugin` 命令。只有确认用户环境提供 `dsh` CLI 时才给出一条具体命令。

本地目录通过 `link:` 安装；以后更新需要拉取仓库并让插件管理器重新组合（见下文）。

## 安装后的检查

安装成功的标准不是“命令没有报错”，而是以下观察结果：

1. `list_bundles` 中 `dsh-archived-session-purge` 的 `installed` 和 `enabled` 为真，`version` 为 `1.1.0`（或用户要求的精确版本）。
2. 插件列表（`list_plugins`）中 `archived-session-purge` 行存在且 `fiberPhase` 为 `active`。
3. 管理结果中的 `application` 为 `applied`。如果结果是 `restart-required`，告诉用户需要重启 DSH 后插件才会生效；不要自行结束进程或强制重启，也不要反复安装。
4. 如果当前会话有 Client 检查能力，可以只读检查以下槽位是否由 `archivedSessionPurge` 注册且处于 active：
   - `sidebar.session.row.hover`：`archivedSessionPurge.pendingHover`
   - `sidebar.session.row.trailing`：`archivedSessionPurge.pendingMark`
   - `shell.overlay`：`archivedSessionPurge.confirm`、`archivedSessionPurge.pendingStyles`
5. 用户界面验证由用户在插件管理器或侧边栏完成：显示名应为 `dsh-archived-session-purge`，图标可见，插件启用。当前工具不返回 UI 的本地化显示标题，因此不要仅凭工具结果声称已看到标题。

## 更新已安装插件

- **本地目录安装（`link:`）**：在插件源目录执行快进拉取（例如 `git pull --ff-only`），然后用 `plugin_manager` 对 `archived-session-purge` 行执行启用操作（`enabled: true`）来触发重新组合。即使它原本已启用，重新启用也能让 HMR 读取新文件。确认版本、启用状态和 `fiberPhase`，必要时再检查 Client 槽位。
- **Release 包安装**：使用目标版本的 release 包地址再次安装。若插件管理器返回 `already-installed`，不要粗暴修改 profile；按它返回的下一步操作，必要时先移除旧 bundle 再安装目标版本。移除或替换前确认用户同意（用户要求更新时通常已授权，但要说明会短暂停用插件）。
- **重启**：只有当管理结果表明 `restart-required`、前端依赖 HMR 而当前配置不支持热重载，或用户明确要求时，才请用户重启。不要因为页面没有立刻变化就擅自重启。

## 功能验收（可选，需用户同意）

插件用于永久删除已归档会话，不能拿用户的真实会话做试验。只有用户明确要求验收时：

1. 新建一个一次性测试会话并归档，不要使用用户已有会话。
2. 冷会话的归档行应出现“永久删除会话”，确认后立即清理。
3. 仍被当前 Host 加载的归档会话确认删除后应进入待删除状态：行为淡红色底、行尾待删除图标，悬停卡显示“已安排删除，重启后将永久销毁会话”，右键菜单中的删除项变为不可点击的“已安排删除”。
4. 重启前对同一会话执行取消归档，待删除状态应消失；再次归档后不应恢复旧待删除安排（前提：插件全程保持启用）。
5. 保留待删除状态并重启 DSH，Host 应在下次激活时清理该会话并移除队列记录。

如果用户没有明确要求，只做只读检查，不要创建、归档、删除或取消归档任何真实会话。

## 常见问题

- **版本不兼容**：不要用版本豁免或修改 `engines.dsh` 绕过。确认用户 DSH 版本，告诉用户需要匹配的插件版本，或等待适配更新。
- **`pnpm` 不可用**：插件管理器可能无法执行安装。把安装器返回的诊断原样告诉用户；不要用全局 npm 安装替代，也不要手动改动 profile。
- **安装返回 `already-installed`**：说明同名 bundle 已经安装。检查实际版本和 source，决定是重新启用、更新，还是按管理器的错误提示移除后重装。
- **找不到 `plugin_manager` 工具**：改为给用户手动安装路径：DSH **Plugins** → 添加本地目录插件，或使用 CLI，然后用用户的界面确认启用状态。
- **只看到旧显示名**：显示名来自 `locale/*.json` 的 `meta.title`，当前约定 8 种语言都写包名 `dsh-archived-session-purge`。如果仍看到旧名字，优先重新组合/重载插件或重启 DSH；不要改回旧标题。
- **待删除行没有淡红色底**：先确认插件处于启用状态、Client 已重载，且该行确实处于待删除状态。淡红底依赖当前 DSH 会话行的 `data-row-key="session:<id>"` 标记；该标记变化时行底可能丢失，但图标、悬停文案、禁用菜单和取消归档逻辑不依赖它。

## 相关信息

- 用户安装入口与一键提示词：[README](../README.md)
- 交接文档与代码大纲：[HANDOFF](HANDOFF.md)
- 插件行为与限制：[DETAIL](DETAIL.md)
- 源码与 Release：<https://github.com/MEng-DayDreamMaster/dsh-archived-session-purge>
