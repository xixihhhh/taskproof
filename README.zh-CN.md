# TaskProof

**两个绿色成功提示，只有一个真通过。** 在本地协作台邀请一位只读成员。两个版本都显示成功，旧版却把用户存成了管理员。TaskProof 重新读出已保存的角色，指出发生错误的步骤和证据编号。

[打开中文实训台](https://xixihhhh.github.io/taskproof/zh/) · [English](README.md) · [任务规范](src/spec/task.schema.json) · [适配器示例](#接入自己的产品) · [Agent Skill](skills/taskproof/SKILL.md) · [下载 v0.3.0](https://github.com/xixihhhh/taskproof/releases/tag/v0.3.0)

**零安装互动演示卡** · [中文](https://xixihhhh.github.io/taskproof/embed.html#zh) · [English](https://xixihhhh.github.io/taskproof/embed.html#en)。卡片只演示预置场景，验证真实项目需接入[状态适配器](#接入自己的产品)。

[![点击体验支付实训。预期只扣款一次，实际账本记录两次。](docs/embed-preview.svg)](https://xixihhhh.github.io/taskproof/embed.html#zh)

## 安装与编译

> [!WARNING]
> 请勿运行裸命令 <code>npx <strong>taskproof</strong></code> 或 <code>pip install <strong>taskproof</strong></code>。npm 和 PyPI 上的同名包均属于第三方项目。

可用 `brew install xixihhhh/tap/taskproof` 安装。使用 Node.js 22.15+ 或 24 LTS 时，也可以直接安装 GitHub Release 发行包。

```sh
npm install -g https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/taskproof-0.3.0.tgz
taskproof --version
```

## 嵌入实训卡片

[打开支付实训](https://xixihhhh.github.io/taskproof/embed.html#zh)，提交订单，重投同一条 Webhook，再查看账本。两个版本都显示「已下单成功」，你要判断哪一次操作真的通过。卡片只重放已记录的证据，不连接支付渠道。

```sh
taskproof build --embed --walkthrough --out lab
```

将 `lab/embed.html` 与 `lab/embed-preview.svg` 上传到文档站。终端会打印 iframe 代码，`lab/iframe.html` 也能直接复制。打开线上卡片，展开「嵌入这个练习」即可复制当前站点的地址。README 使用可点击的静态图片。请将下例网址换成自己部署的文件地址。

```html
<iframe src="https://xixihhhh.github.io/taskproof/embed.html#zh" title="同一笔订单只扣一次款"
  width="100%" height="624" sandbox="allow-scripts" loading="lazy"
  referrerpolicy="no-referrer" style="border:0"></iframe>
```

```md
[![点击练习](embed-preview.svg)](https://xixihhhh.github.io/taskproof/embed.html#zh)
```

不指定任务时，默认的协作台卡片会附带一个故障版本，预览图展示第一轮结果。指定版本、任务文件或外部适配器时，只运行选定场景。答案随卡片分发，正式评测应使用宿主判分。请勿直接公开原始回归报告和数据。

## 用真实运行生成演练工程

在源码目录或解压后的发行包目录内执行。下面两条命令都故意演示错误版本，写入文件后返回 1。

```sh
taskproof build examples/payment-idempotency/task.yaml \
  --adapter examples/payment-idempotency/adapter.mjs \
  --release buggy-release --embed --walkthrough --out payment

taskproof build examples/rbac-tenant-isolation/task.yaml \
  --adapter examples/rbac-tenant-isolation/adapter.mjs \
  --release buggy-release --embed --walkthrough --out workspaces
```

[支付模板](examples/payment-idempotency/) 对比同一商户、同一事件重复送达时的扣款次数和金额。[租户模板](examples/rbac-tenant-isolation/) 让两个工作区使用相同记录编号，在保存和刷新后分别检查越权写入和读取。每次观察都打开独立的只读 SQLite 连接。`fixed-release` 应通过，`missing-evidence` 返回 2，`rollback` 即使恢复余额或记录也会留下违规事件。全部使用隔离的合成数据。

`--walkthrough` 可为最小回归任务生成适配 [ScreenForge 0.3+](https://github.com/xixihhhh/screenforge) 的 `solution.sforge.json`。工程按实际动作和证据编号编排，可用 `--actions path.json` 选择其他路径。发生违规时会自动拉近对应控件，字幕对比预期和实际值。`capture.masks` 在变焦前遮挡源画面，详情见[工程规范](src/spec/README.md#media-timeline)。需要自行绑定匹配的录屏，发布前应复核遮挡范围和公开文件。

源码目录安装开发依赖和 Chrome 后，可在命令前加 `TASKPROOF_BROWSER=chrome`，真实点击控件、读取页面提示并核验标记字段的遮挡范围。默认直接调用相同的 SQLite 服务，镜头使用任务中预设的位置。

[![真实 Chrome 操作演示，切换错误与修复版本、批量导入并检查四类产物](docs/assets/demo.gif)](https://xixihhhh.github.io/taskproof/zh/)

同一份 [task.yaml](examples/team-console/task.yaml) 可以用来做交互练习、Agent 评测、回归检查和使用指南。菜单邀请和 CSV 批量导入都能通过。运行中改坏管理员权限再恢复，仍会被判失败。

## 30 秒体验

打开[实训台](https://xixihhhh.github.io/taskproof/zh/)，点击「修复版本」和「批量导入」，确认导入。切换「错误版本」对照，再点「测试缺失证据」。任务选择器里的 `trim.silent` 还能实际裁剪、静音并下载 WAV。

在本机使用 Node.js 22.15 以上版本或 24 LTS。第一次下载需要网络，运行样例不需要模型或密钥。

```sh
npx -y --package https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/taskproof-0.3.0.tgz taskproof demo
```

演示检查八组预期结果，包含应当失败的样本。单独测试错误版本会退出 1 并输出具体差异。

```text
role_after_reload: expected "viewer", got "admin" (step 2, E0003)
```

## 编译示例

```sh
taskproof init
taskproof test task.yaml
taskproof build task.yaml --out lab
taskproof diff buggy-release fixed-release
taskproof explain lab/regression.json
```

| 产物 | 用法 |
|---|---|
| 互动练习 | 双击 `lab/practice.html`，无需本地服务器，任务和界面资源都在这个文件里 |
| 回归证明 | 查看 `regression.json`、`regression.junit.xml` 和 `regression.md`。每次操作后都有读取记录 |
| 中英指南 | `guide.en.md` 与 `guide.zh-CN.md` 记录标准解法。其他正确路径同样有效 |
| 演示工程 | 将 `solution.sforge.json` 导入 [ScreenForge](https://github.com/xixihhhh/screenforge)。它包含缩放位置、点击与按键计划，另需绑定匹配时间轴的 1280 × 720、30 fps 录屏 |

已有匹配录屏时可执行 `screenforge render lab/solution.sforge.json --input capture.mp4 -o solution.mp4 --res 1080p --fps 30`。

## 复测

安装后在源码目录里可直接使用仓库中的 [CSV 动作文件](examples/team-console/bulk.json)。

```sh
taskproof test examples/team-console/task.yaml --actions examples/team-console/bulk.json
taskproof test --release buggy-release --json
taskproof test --missing-evidence role_after_reload
taskproof test --actions examples/team-console/side-effect.json
taskproof build --example wave-lab --out audio
taskproof build --example preview --out audible
taskproof diff examples/wave-lab/task.yaml examples/wave-lab/preview.yaml
```

[Wave Lab](examples/wave-lab/wave.ts) 独立实现单声道 PCM 编辑。[适配器](examples/wave-lab/adapter.ts) 将一秒校准脉冲裁出中间 4000 帧，再从导出文件读取帧数、采样率和峰值。静音版 `audio/result.wav` 为 8000 Hz，时长半秒，峰值 0。保留原声版本的峰值为 12000。两项练习都支持快捷导出。

| test 和 build 退出码 | 含义 |
|---|---|
| 0 · passed | 必需证据齐全，最终条件成立，全程约束在所有观察点都成立 |
| 1 · failed | 至少一个已观察的值与规则冲突。既有违规又缺证据时，优先报告违规 |
| 2 · unverified | 观察缺失或适配器与内核判断不一致，未观察到明确违规。JUnit 将其计为错误 |
| 3 · 输入或运行错误 | 检查任务、动作文件及运行环境 |

即使判分失败，编译仍会输出所选报告。建议不同运行使用不同目录。`diff` 支持两份任务、两份回归 JSON 或内置版本名，列出变化字段、类别和建议重建的产物，不会自行重建。

## 接入自己的产品

安装CLI后，在源码目录里运行[购物车示例](examples/cart/adapter.mjs)。也可以先执行 `npm ci && npm run build`，再把下文的 `taskproof` 换成 `node dist/src/cli/index.js`。

```sh
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs --release buggy-release
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs --missing-evidence checkout
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs --release rollback --json
taskproof adapter-check examples/cart/task.yaml --adapter examples/cart/adapter.mjs --repeat 20
taskproof build examples/cart/task.yaml --adapter examples/cart/adapter.mjs --out basket
taskproof mcp examples/cart/task.yaml --adapter examples/cart/adapter.mjs
```

前四条依次得到**通过 0、失败 1、未证实 2、失败 1**。第四条最终有两件商品，结账标记也已复原。查看 `E0002` 能找到动作内发生的结账与撤销记录。

只做回归时可以把下面四行存为 `two.yaml`，搭配同一份购物车适配器运行。省略 `outputs` 时默认生成回归报告，省略 `allowedActions` 时会从参考路线提取动作名。

```yaml
goal: [{id: quantity, field: count, equals: 2}]
invariants: [{id: no_checkout, events: [checkout.started]}]
evidence: [count]
reference: [{type: add}, {type: add}]
```

适配器导出 `createAdapter({task, release, gradeEvidence})`，也可导出名为 `TaskAdapter` 的对象或类。路径相对当前工作目录，只接受本地 `.mjs` 普通文件，拒绝链接、上级目录和远程地址。只有操作者能在启动时指定模块。**请先审查代码**，子进程拥有本机权限。

| 方法 | 作用 |
|---|---|
| `reset(fixture)` | 创建隔离的测试环境并验证初态 |
| `act({type, input})` | 执行动作并等到写入回执 |
| `observe()` | 重新读取已保存的数据和本轮完整事件日志 |
| `grade(task, history)` | 直接用传入的 `gradeEvidence`，或返回与内核一致的判分和差异 |
| 可选 `beforeGrade()`、`close()` | 提交前重载或等待写入完成，结束时释放资源 |

方法可以异步执行。CLI每次调用限时15秒，清理限时30秒。SDK可通过 `loadAdapter(file, task, release)` 加载模块，交给 `Session`、`replay` 或 `compile`，最后在 `finally` 中调用 `close()`。自定义练习页需要通过SDK传入HTML渲染函数。CLI默认会在加载模块前提示。显式使用 `--embed` 或 `--walkthrough` 时会跳过外部练习页并保留可移植产物。

`adapter-check` 对五组场景分别重复回放。正常路线应通过，假装保存、提交前恢复初态、少做最后一步都应失败，去掉首个证据字段应返回未证实。只有五组结果都符合预期且重复结果一致，命令才退出0。这些对照由宿主模拟。若最后一步可省略，或有其他合法路线，可用 `runAdapterConformance` 自定义对照。

### 更多可运行的案例

- [HTTP和SQLite](examples/http-sqlite-app/) 支持直接请求或真Chrome点击。页面总是提示成功，独立只读连接查实际数量，数据库触发器留下结账后撤销的记录。
- [语音中断](examples/voice-bargein/) 对比模拟终端的播放游标、会话历史和独立订单账本。故障版重复提交再冲销，最终订单数仍为1。

### 如何判分

- `goal` 在提交时核对，普通 `invariants` 和 `evidence` 在每个观察点核对。明确知道某值不存在时可返回 null，观察不到时省略该字段。
- `events: [role.admin]` 禁止整轮中出现提权事件。在 `observe()` 的结果中返回 `observedEvents: [{seq: 1, type: 'role.admin'}, {seq: 2, type: 'role.viewer'}]`。没有事件时明确返回空数组。日志缺失、跳号、截断或改写都无法通过，已观察到的违规优先判失败。
- 在 YAML 声明指南、练习页和演示工程时需填写双语步骤和动作锚点。命令行 `--walkthrough` 也能用于最小回归任务。详见[协议说明](src/spec/README.md)和[JSON Schema](src/spec/task.schema.json)。

## GitHub Action

下面的示例假定仓库中有购物车任务和适配器。内置应用只需传 `task`。外部模块仅允许在受信推送和手动触发的作业中执行，先核对选定分支并使用无密钥的临时运行环境。

```yaml
name: Grade the cart
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  regression:
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: xixihhhh/taskproof@37cbbc9c0791df6e351a6358fa34ddac43faeb24
        id: proof
        with:
          task: examples/cart/task.yaml
          adapter: examples/cart/adapter.mjs
```

[Action](action.yml) 使用仓内预构建的CLI，可选参数 `release` 默认为 `fixed-release`。输出包括 `status`、`exit-code` 和指向本次运行目录中XML文件的 `junit`。作业摘要只展示判分、计数和脱敏JUnit，不上传附件。失败、未证实和输入错误都会阻止作业通过。详见[GitHub安全建议](https://docs.github.com/en/actions/reference/security/secure-use)。

## Agent 与可信边界

安装前可核对[发布包摘要](https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/SHA256SUMS)。在MCP客户端中选择stdio，启动命令为 `taskproof`，参数为 `["mcp"]`。[服务清单](server.json)指向手动接入说明。外部动作只接受参考路线里登记过的参数名和标量类型。五个工具分别用于读取任务、执行沙盒动作、提交判分、解释失败和比较版本。示例参数见 [Agent Skill](skills/taskproof/SKILL.md)。重新启动进程会创建新练习。

内置命令行样例每轮使用独立的内存 SQLite 数据库，浏览器使用隔离的本地存储，存储不可用时界面会说明仅使用内存。样板外发队列不会发出真实邮件。网页首次成功缓存后可离线重载，也可直接打开编译出的单文件练习。

判分范围取决于观察器能读取的状态和事件。没有记录的动作内变化仍可能被漏过。能改写宿主进程、浏览器存储或判分源码的人可以改变结果。独立考核时请让受测 Agent 只能使用五个 MCP 工具。详见[安全说明](SECURITY.md)和[贡献指南](CONTRIBUTING.md)。

[MIT 许可](LICENSE) · [讨论区](https://github.com/xixihhhh/taskproof/discussions)
