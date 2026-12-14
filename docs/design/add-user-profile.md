# 个人中心交互方案（add-user-profile）

- 状态：草案 v1.0（2026-12-12）
- 上游依据：[个人中心 PRD](../product/user-profile-prd.md)、`openspec/specs/account-session/spec.md`、`openspec/specs/frontend-shell/spec.md`
- 对应 change：`add-user-profile`（尚未创建；本文件为阶段 1 探索产物）
- 本文档只描述交互与呈现，不含 `.tsx` / `.css` 实现；颜色、圆角、间距只引用令牌名
- 后置 change：昵称头像外显、通知、私信均不在本文档范围

---

## 背景、目标与非目标

**背景**：系统能注册、登录、发帖、评论，但用户没有任何可编辑的展示身份。`GET /api/auth/me` 的 `nickname` 在契约上恒为 `null`，评论作者名由标识派生，帖子只返回 `authorId`。后续的通知与私信都要回答「是谁赞了你」，资料契约不先落地，两者都要先填占位再返工。

**目标**

- 已登录用户能查看并保存昵称、头像地址、简介、兴趣标签四项资料。
- 每个字段的校验失败都能定位到具体字段，且不回滚已输入内容。
- 加载、不可达、保存中、保存成功、会话失效五种页面级状态都有可见呈现，不留白块。

**非目标（明确不做）**

- 昵称头像在评论、帖子、账户区的外显（`expose-author-profile`）。
- 头像上传、裁剪、CDN、内容审核。
- 修改邮箱、修改密码、注销账号。
- 公开用户主页、关注/粉丝、用户搜索。
- 兴趣标签用于推荐。

---

## 0. 三处规格冲突与本方案的裁决

写方案前先解决三处冲突，否则状态与断言无法唯一确定。

| # | 冲突 | 来源 A | 来源 B | 裁决 |
| --- | --- | --- | --- | --- |
| 1 | 界面文案语言 | `vision.md` 第 31 行、三份 PRD「界面只交付英文」 | 既有全站界面为中文（「攻略」「登录」「还没有攻略」），且多份 spec 把中文文案写成断言（`homepage-top-attractions`「暂无热门景点」） | **已与用户确认：沿用中文**。`/me` 全部可见文案为中文；PRD 的英文示例保留在第 7 节「文案对照」，作为后续全站英文化 change 的输入 |
| 2 | 账户区昵称同步 | PRD 第 45 行「账户区昵称同步更新」 | `account-session` spec「显示邮箱 `@` 前的本地部分」；PRD 第 113 行把账户区改动归给 `expose-author-profile` | **本 change 不做**。`/me` 保存后只更新页内展示；账户区改昵称属 `expose-author-profile`，否则一个 change 会同时改既有 spec 断言 |
| 3 | 后端不可达时的呈现 | PRD 第 51 行「呈现可读错误态与重试入口，不白屏」 | `account-session` 的 `/assistant` 范式把 502 一律归为「跳登录页」（该 spec 第 78-81 行） | **`/me` 区分会话失效与后端故障**：401/403/423/无凭证 → 302 登录页；502/网络/超时 → 整页错误态 + 重试。`account-session` 对 `/assistant` 的既有断言不改 |

### 0.1 冲突 3 带来的实现依赖

`frontend/lib/session.ts` 的 `getCurrentUser()` 把「非 200」「网络失败」「超时」统一折叠为 `null`，无法区分「未登录」与「后端故障」。`/me` 要达到冲突 3 的裁决，需要一个能返回三种结果的读取路径（例如新增 `getProfileViewState()`，返回 `unauthorized | unavailable | ready`）。

这不是新增交互行为，而是 PRD 第 51 行可落地的必要条件。`add-user-profile` 的 delta spec 必须显式写出这三种结果的映射，并在 `tasks.md` 里单列一条。

### 0.2 对 PRD 的一处覆盖：头像不用 `next/image`

PRD `P-Q4` 写「前端用 `unoptimized`」。本方案改为**原生 `<img>`**，理由是可追溯的既有裁决：

- `frontend/components/posts/post-card.tsx` 已记录：封面来自任意用户域名，无法预知 `next/image` 的 `remotePatterns`，因此用原生 `img` 并显式给出 `alt`（ADR-0010 的样式豁免）。
- 头像与封面同源：任意用户粘贴的外链域名。沿用同一豁免，避免引入 `hostname: '**'` 这种通配白名单，也避免全局 `unoptimized` 让站点所有图片失去优化。

需在 `tasks.md` 的「约定豁免记录」中写明：本 change 对 `styling-conventions` 的「图片走 `next/image`」豁免一次，理由与 `post-card` 相同（ADR-0010）。

### 0.3 已否决的方案

| 决策点 | 采纳 | 否决的方案 | 否决理由 |
| --- | --- | --- | --- |
| 头像图片 | 原生 `<img>` + `onError` 首字符兜底 | `next/image` + `unoptimized` | 任意域名仍需维护 `remotePatterns` 或全局关闭优化；与 `post-card` 的既有豁免重复，多一处配置漂移 |
| 头像图片 | 同上 | `next/image` + `remotePatterns` 通配 `hostname: '**'` | 等于对全网开放图片代理，且新增配置无对应规格要求 |
| 兴趣控件 | `Button` toggle 组（`aria-pressed`） | 原生 `<input type="checkbox">` | 视觉上与既有 `tag-input` 胶囊不一致，需要自定义样式，偏离设计语言 |
| 兴趣控件 | 同上 | 新增 `ui/checkbox` 原子组件 | 违反 YAGNI：当前只有这一处使用，且 `Button` 已能表达切换状态 |
| 页面门禁 | 区分 401/403/423 与 502 | 沿用 `/assistant` 范式（一律跳登录） | 会把后端故障误报成登出，已登录用户被踢回登录页；与 PRD 第 51 行冲突 |
| 错误呈现 | 字段内联 + 动作区就地提示 | 顶部汇总错误横幅 | 汇总横幅与字段距离远，移动端要来回滚动；既有 `credential-form` / `post-form` 均为内联 |
| 表单布局 | 单列（头像区 `md:` 并排） | 桌面双列（左资料、右兴趣） | 字段仅 4 个，双列会让视线在两组之间跳跃，且移动端仍需单列，收益不足 |

---

## 1. 页面结构

### 1.1 路由与文件归属

| 文件 | 类型 | 职责 |
| --- | --- | --- |
| `app/me/page.tsx` | async server component | 会话门禁、取数、三态分流、组合外壳 |
| `app/me/loading.tsx` | server component | 首屏骨架，避免标题与字段跳动 |
| `app/me/actions.ts` | `'use server'` | 重试动作，`revalidatePath('/me')` |
| `components/user/avatar.tsx` | client 叶子 | 头像：图片 / 首字符占位 / 加载失败兜底；供后续外显 change 复用 |
| `components/user/interest-picker.tsx` | client 叶子 | 6 选最多 5 的兴趣 toggle 组 |
| `components/user/profile-form.tsx` | client 叶子 | 四项字段状态、本地校验、提交与错误分流 |

页面组合进 `app/`，业务组件进 `components/user/`（新域），原子组件不新增。

### 1.2 正常态区块层级

```
/me
├── AccountBar（复用，nextPath="/me"）
└── 内容容器：mx-auto w-full max-w-3xl px-4 py-6
    ├── 返回首页链接「← 返回首页」（复用 posts layout 的样式口径）
    ├── 页头
    │   ├── h1「个人资料」（text-2xl font-semibold md:text-3xl）
    │   └── 说明「编辑你的个人资料与兴趣标签。」（text-sm text-muted-foreground）
    └── Card
        ├── CardContent 内的表单（aria-label="个人资料"）
        │   ├── 头像区
        │   │   ├── 预览：96×96 圆形，图片或首字符占位
        │   │   └── 字段：头像地址（Input，type="url"）
        │   ├── 字段：昵称（Input + 右侧计数「n / 32」）
        │   ├── 字段：简介（Textarea + 计数「n / 160」）
        │   ├── 兴趣标签组（role="group"，aria-labelledby 指向组标题）
        │   │   ├── 组说明「最多选择 5 个」与计数「已选 2 / 5」
        │   │   └── 6 个胶囊 toggle（Button，aria-pressed）
        │   └── CardFooter 动作区
        │       ├── Button「保存」（variant="default"）
        │       └── 常驻的 role="status" 提示位
```

说明文字刻意不承诺「会显示在攻略和评论里」——外显属 `expose-author-profile`，本 change 渲染该文案会构成未实现承诺。

### 1.3 整页错误态层级

```
/me（不可达）
├── AccountBar（复用）
└── 错误卡片：role="alert"，border-destructive/40，bg-card，rounded-lg
    ├── h1「个人资料暂时打不开」
    ├── 说明：错误信息（无法连接到后端服务）
    └── 重试入口：复用 RetryButton（label="重试"，pendingLabel="重试中…"）
```

与 `app/posts/[id]/edit/page.tsx` 的错误卡片同构，用户在三处受保护页看到一致的故障呈现。

### 1.4 加载态层级

```
/me/loading
└── 内容容器（同 1.2）
    ├── 标题占位：h-8 w-40 Skeleton
    ├── 说明占位：h-4 w-64 Skeleton
    └── 卡片占位：每项一个 label 条（h-4 w-20）+ 控件条（h-9 w-full），共 4 组
```

`aria-busy="true"` 放在骨架容器上，附 `sr-only`「正在加载个人资料」。

### 1.5 跳转态（不渲染页面内容）

无凭证或 401/403/423 时由 `redirect()` 抛 `NEXT_REDIRECT`，浏览器地址变为 `/login?next=%2Fme`。此状态**不产生任何 `/me` 的可见输出**，也不会渲染表单骨架。

---

## 2. 交互流程

### 2.1 打开页面

```
请求 /me
├── 无 auth_token ────────────────→ 302 /login?next=%2Fme（不请求后端）
├── GET /api/me/profile 返回 401/403/423 → 302 /login?next=%2Fme
├── 502 / 网络失败 / 超时 ────────→ 整页错误态 + 重试
└── 200 ──────────────────────────→ 表单就绪（回填四项）
```

### 2.2 编辑与保存

```
表单就绪
├── 修改任一字段 → 清除上一次的成功提示与该项的错误
├── 本地校验（失焦或提交时）
│   ├── 不通过 → 字段旁错误，不发请求
│   └── 通过 → 进入保存中
├── 保存中：按钮 disabled + aria-busy，重复点击无效
└── PUT /api/me/profile
    ├── 200 → 成功提示「资料已保存」，表单值以响应 data 覆盖，不跳转
    ├── 400 + data.fields → 对应字段旁显示 message，已输入内容不回滚
    ├── 401/403/423 → 就地提示「登录状态已失效，请重新登录」+ 登录链接（沿用 post-form 的 auth 分流，不自动跳转）
    └── 网络失败/超时 → 就地错误 + 保留输入 + 可再次提交
```

### 2.3 重试

```
错误态 → 点击「重试」→ RetryButton pending（「重试中…」）
├── 成功 → 表单就绪
└── 失败 → 留在错误态，pending 结束，可再次点击
```

### 2.4 状态迁移图

| 当前状态 | 事件 | 下一状态 |
| --- | --- | --- |
| 加载中 | 200 | 表单就绪 |
| 加载中 | 401/403/423 | 跳转登录 |
| 加载中 | 502/网络 | 整页错误 |
| 整页错误 | 点击重试 | 重试中 |
| 重试中 | 成功 | 表单就绪 |
| 重试中 | 失败 | 整页错误 |
| 表单就绪 | 修改字段 | 编辑中（脏） |
| 编辑中 | 提交且本地校验失败 | 字段错误 |
| 编辑中 | 提交且本地校验通过 | 保存中 |
| 保存中 | 200 | 已保存 |
| 保存中 | 400 | 字段错误 |
| 保存中 | 401/403/423 | 会话失效提示 |
| 保存中 | 网络失败 | 保存失败（可重试） |
| 已保存 | 修改字段 | 编辑中（脏，成功提示消失） |

---

## 3. 状态矩阵

### 3.1 页面级状态

| # | 状态 | 触发条件 | 桌面 1400 | 移动 390 | 无障碍 |
| --- | --- | --- | --- | --- | --- |
| P1 | 加载中 | 服务端取数未返回 | 内容容器居中，骨架 4 组字段，宽度同上限 768px | 单列骨架，左右各 16px 边距 | 骨架 `aria-busy="true"`，`sr-only`「正在加载个人资料」 |
| P2 | 跳转登录 | 无凭证；401/403/423 | 无可见输出，地址栏变 `/login?next=%2Fme` | 同左 | 不做额外播报，交由登录页 |
| P3 | 整页错误 | 502/网络/超时 | 错误卡片占满内容容器宽度（上限 768px），文案与按钮左对齐 | 卡片全宽，按钮独占一行 | 卡片 `role="alert"`；按钮可键盘聚焦，可见焦点环 |
| P4 | 重试中 | 点击重试 | 按钮文案变「重试中…」并禁用，卡片其余内容不变 | 同左 | 按钮 `disabled`，焦点保持在按钮上 |
| P5 | 表单就绪 | 200 且资料完整 | 卡片内单列；头像预览与地址输入 `md:` 起左右并排 | 全单列，预览在上 | 表单 `aria-label="个人资料"` |
| P6 | 表单就绪·资料全空 | 200，四项均为空（新用户） | 昵称框 placeholder 显示派生名「用户012345」；预览显示首字符；兴趣 0 选中；简介空 | 同左，计数显示 `0 / 32`、`0 / 160` | placeholder 不是标签，label 文案始终可见 |
| P7 | 表单就绪·部分为空 | 无头像、或有简介无兴趣等组合 | 缺项按空值呈现，不显示「未设置」占位文本 | 同左 | 同 P6 |
| P8 | 编辑中（脏） | 任一字段变化 | 保存按钮保持可用；上次成功提示消失 | 同左 | 不播报脏状态，避免干扰 |
| P9 | 保存中 | 提交且本地校验通过 | 保存按钮文案「保存中…」、`disabled`、`aria-busy="true"`；字段仍可编辑但再次提交无效 | 按钮全宽，禁用态可辨 | 按钮可访问名称随文案变化 |
| P10 | 已保存 | PUT 返回 200 | 动作区右侧 `role="status"` 出现「资料已保存」；页面不跳转，滚动位置不变 | 提示在按钮下方单行显示 | 常驻 live region 预置在 DOM，文本由空变非空才播报 |
| P11 | 会话失效 | 保存时 401/403/423 | 动作区上方出现 `role="alert"`：「登录状态已失效，请重新登录」+ 登录链接（`next=%2Fme`） | 同左，链接换行不截断 | 错误可播报；链接可聚焦 |
| P12 | 保存网络失败 | fetch 拒绝或超时 | 同上位置出现「保存失败，请检查网络后重试」，输入全部保留 | 同左 | `role="alert"` |

### 3.2 字段级状态

| # | 状态 | 触发条件 | 呈现（两视口一致） | 无障碍 |
| --- | --- | --- | --- | --- |
| F1 | 昵称空 | 提交时去空白后为空 | 输入框 `aria-invalid`，下方「昵称不能为空」 | `aria-describedby` 指向错误文本，`role="alert"` |
| F2 | 昵称过短 | 去空白后 1 个字符 | 同上，「昵称需 2–32 个字符」 | 同上 |
| F3 | 昵称超长 | 超过 32 个码点 | 同上；计数变 `text-destructive` | 同上；不静默截断输入 |
| F4 | 昵称含控制字符 | 含 `\u0000-\u001F` | 同上，「昵称不能包含控制字符」 | 同上 |
| F5 | 昵称合法 | 2–32 码点 | 计数 `text-muted-foreground`，无错误文本 | 错误节点不渲染 |
| F6 | 头像地址为空 | 清空输入 | 预览立即回到首字符占位，不发请求 | 占位容器 `role="img"` + `aria-label` |
| F7 | 头像地址非 https | `http://` 或非 URL，提交时 | 「头像地址需以 https:// 开头」 | `aria-invalid` + `aria-describedby` |
| F8 | 头像地址超长 | 超过 500 字符 | 「头像地址不能超过 500 个字符」 | 同上 |
| F9 | 头像预览失败 | 图片 onError（404、防盗链、DNS 失败） | 预览切换为首字符圆形占位，不出现破图图标；输入值不清空 | 占位 `role="img"`，`aria-label` 为「头像预览（图片未加载）」 |
| F10 | 简介为空 | 清空 | 计数 `0 / 160`，无错误 | 提交时归一化为 `null`，页面无提示 |
| F11 | 简介超长 | 超过 160 码点 | 「简介不能超过 160 个字符」；计数变 `text-destructive` | 不静默截断 |
| F12 | 兴趣 0 个 | 全部取消 | 计数「已选 0 / 5」，6 个胶囊均未按下 | `aria-pressed="false"` |
| F13 | 兴趣达上限 | 已选 5 个 | 未选中的 3 个胶囊 `disabled` + `opacity` 禁用态；计数「已选 5 / 5」；组说明变「已达上限，取消一个后可再选」 | 禁用项不可聚焦；说明通过 `aria-describedby` 关联到组 |
| F14 | 兴趣解除上限 | 从 5 个减到 4 个 | 未选中项恢复可用，说明回「最多选择 5 个」 | 同上 |
| F15 | 服务端字段错误 | 400 且 `data.fields` 命中某项 | 该字段旁显示服务端 `message`，其余输入不回滚；顶部不出现重复的整表错误 | 错误文本 `role="alert"`，`aria-describedby` 关联 |
| F16 | 多字段同时错误 | 400 返回多项 | 按 `nickname`、`avatarUrl`、`bio`、`interests` 顺序全部呈现，不合并、不省略 | 每项独立关联 |

### 3.3 响应式差异汇总

| 区块 | 移动 390（默认） | 桌面 1400（`md:` 起） |
| --- | --- | --- |
| 内容容器 | `w-full` + `px-4` | `max-w-3xl`（768px）居中，左右自动留白 |
| 页头标题 | `text-2xl` | `text-3xl` |
| 头像区 | 预览在上、地址输入在下，纵向 `gap-3` | 预览与输入左右并排，`gap-6`，输入占满剩余宽度 |
| 兴趣胶囊 | 每行 2–3 个自然换行 | 一行最多 6 个 |
| 保存按钮 | `w-full` | `w-auto`，靠左 |
| 成功提示 | 按钮下方整行 | 与按钮同一行，右侧 |
| 错误卡片 | 全宽，按钮整行 | 左对齐，按钮 `w-auto` |
| 横向溢出 | 无（`min-w-0` 约束输入，长 URL 不断行） | 无 |

---

## 4. 令牌与组件复用清单

### 4.1 复用既有原子组件

| 用途 | 组件 | 用法要点 |
| --- | --- | --- |
| 保存、兴趣切换、登录链接按钮 | `components/ui/button` | 保存 `variant="default"`；兴趣选中 `variant="default"` + `aria-pressed="true"`，未选中 `variant="outline"`；尺寸用默认或 `sm` |
| 昵称、头像地址 | `components/ui/input` | 自带 `aria-invalid` 红边与 `focus-visible` 环；不覆盖颜色 |
| 简介 | `components/ui/textarea` | `resize-none`、`min-h-24`，不写死 `rows` 以外的尺寸 |
| 表单卡片 | `components/ui/card` 全家族 | `Card` + `CardContent` + `CardFooter`；不新造面板容器 |
| 加载骨架 | `components/ui/skeleton` | 只组合尺寸类（`h-*`、`w-*`），不写色值 |
| 页面外壳 | `components/auth/account-bar` | `nextPath="/me"` |
| 重试 | `components/retry-button` | 沿用默认 `label`；其内部色值为既有实现，本 change 不复制到新组件，也不顺手改它 |
| 类名合并 | `@/lib/utils` 的 `cn()` | 条件类名一律经 `cn()` |

### 4.2 复用的设计令牌

| 类别 | 令牌 | 用在哪 |
| --- | --- | --- |
| 背景 | `bg-background`、`bg-card`、`bg-muted`、`bg-primary` | 页面、卡片、占位、主按钮 |
| 前景 | `text-foreground`、`text-muted-foreground`、`text-primary-foreground`、`text-card-foreground` | 标题、说明、计数、主按钮文字 |
| 语义 | `text-destructive`、`border-destructive/40`、`ring-destructive/20`、`aria-invalid` 内建样式 | 字段错误、错误卡片 |
| 边框 | `border-border`、`border-input` | 卡片、输入 |
| 焦点 | `focus-visible:ring-3` + `focus-visible:ring-ring/50`（Button/Input 已内建） | 所有新交互元素 |
| 圆角 | `rounded-lg`（输入）、`rounded-xl`（卡片）、`rounded-full`（头像、胶囊） | 不新增圆角值 |
| 字号 | `text-sm`、`text-xs`、`text-2xl md:text-3xl` | 与既有页面一致 |

不新增色值、圆角、间距令牌；不新增 `components/ui/*` 原子组件。

### 4.3 新增业务组件与职责边界

| 组件 | 输入 | 输出的可观察行为 |
| --- | --- | --- |
| `components/user/avatar.tsx` | `src`、`name`（用于首字符）、`size`（`sm` 32 / `md` 96）、`alt` | 有可用 `src` 渲染圆形图片；`src` 为空或 `onError` 时渲染首字符圆形占位。**不取数、不发请求** |
| `components/user/interest-picker.tsx` | `value: string[]`、`onChange`、`max=5`、`invalid`、`describedBy` | 6 个固定标签；点击切换；达上限时未选项禁用；`aria-pressed` 与 `disabled` 正确 |
| `components/user/profile-form.tsx` | `initial`（四项初值）、`fallbackName`（派生名，用于 placeholder 与头像首字符） | 回填、本地校验、提交、错误分流、成功提示；不含取数 |

### 4.4 头像的图片策略（覆盖 PRD P-Q4）

- 用原生 `<img>`，显式 `alt`、`loading="lazy"`、固定尺寸容器 `size-24` + `rounded-full` + `object-cover`。
- 失败与空值走同一首字符占位：容器 `bg-muted`，文字 `text-2xl font-semibold text-muted-foreground`，外层 `role="img"` + `aria-label`。
- 首字符取「昵称去空白后第一个码点」；昵称为空时取派生名「用户」中的「用」。
- 需在 `eslint-disable-next-line @next/next/no-img-element` 处写明理由，与 `post-card.tsx` 同款注释口径。

---

## 5. 可访问性规格

| 项 | 要求 |
| --- | --- |
| 标签关联 | 四个字段的 `label` 必须 `htmlFor` 指向控件 `id`；兴趣组用 `role="group"` + `aria-labelledby` 指向可见组标题，不用 `fieldset/legend` 之外的重复文案 |
| 焦点顺序 | 返回首页 → 头像地址 → 昵称 → 简介 → 兴趣 1–6 → 保存；DOM 顺序即 Tab 顺序，不用正数 `tabIndex` |
| 焦点环 | 所有可交互元素可见 `focus-visible` 环；Button/Input 自带，原生链接补 `focus-visible:ring-3 focus-visible:ring-ring/50` |
| 错误播报 | 字段错误容器 `role="alert"`；控件 `aria-invalid="true"` + `aria-describedby` 指向错误 `id` |
| 成功播报 | `role="status"` 节点**常驻 DOM**（初始为空文本），成功后填入「资料已保存」；不要条件渲染整个节点，否则读屏不播报 |
| 计数文本 | 「n / 32」「n / 160」「已选 n / 5」通过 `aria-describedby` 关联，不设 `aria-live`，避免逐字播报 |
| 头像 | 外层 `role="img"` + 描述性 `aria-label`（「头像预览」/「头像预览（图片未加载）」）；内部图片与首字符对读屏隐藏 |
| 禁用态 | 达上限的未选胶囊 `disabled` 且不可聚焦；禁用原因写在组说明里，不只靠 `opacity` |
| 减少动效 | 不使用新增动效；骨架沿用 `animate-pulse`，无自定义动画 |
| 语言 | 根 `lang` 已由 `frontend-shell` 固定；本页不引入英文长句 |

**建议项（SHOULD，不阻塞验收）**：400 返回多项字段错误时，把焦点移到 DOM 顺序第一个错误控件，便于移动端用户立即看到问题。

---

## 6. 验收要点

给测试与体验 Agent 的可观察断言，逐条可自动化。

### 6.1 门禁与取数

1. 无 `auth_token` 打开 `/me` → 不请求 `/api/me/profile`，抛 `NEXT_REDIRECT:/login?next=%2Fme`，页面不渲染表单。
2. `/api/me/profile` 返回 401/403/423 → 同上重定向，且只重定向一次。
3. `/api/me/profile` 返回 502 或 fetch 拒绝 → 渲染「个人资料暂时打不开」与「重试」按钮，**不跳转**。
4. 点击「重试」→ 按钮文案变「重试中…」且 `disabled`；成功后渲染表单。

### 6.2 回填与呈现

5. 200 返回完整资料 → 昵称、头像地址、简介三个输入值等于响应值；兴趣选中项与响应数组一致。
6. 200 返回四项全空 → 昵称为空且 `placeholder` 为「用户」+ `id` 末 6 位；头像位显示首字符；计数为 `0 / 32`、`0 / 160`、`已选 0 / 5`。
7. 页面可见文本中**不出现**「上传」「关注」「粉丝」等未实现入口。

### 6.3 保存

8. 提交合法资料 → 请求体恰含 `nickname`、`avatarUrl`、`bio`、`interests` 四键；200 后出现 `role="status"` 文本「资料已保存」，地址栏不变。
9. 提交中再次点击保存 → 只发出一次请求；按钮 `disabled` + `aria-busy="true"`。
10. 昵称为空提交 → 不发请求，字段旁出现错误文本，`aria-invalid="true"`。
11. 400 返回 `field=nickname` → 昵称旁显示服务端 `message`，其余三个字段的输入值不变。
12. 保存时 401 → 出现「登录状态已失效，请重新登录」与指向 `/login?next=%2Fme` 的链接，进度不丢失（输入保留）。
13. 保存时网络失败 → 出现「保存失败，请检查网络后重试」，输入保留，可再次提交。
14. 保存成功后修改任一字段 → 「资料已保存」消失。

### 6.4 头像与兴趣

15. 头像地址从空改为合法 URL 且图片可加载 → 预览区出现 `<img>`，`alt` 非空。
16. 头像地址改为不可加载域名 → 预览区出现首字符占位，无破图；输入框值保持不变。
17. 已选 5 个兴趣 → 未选中的胶囊 `disabled`，计数「已选 5 / 5」，组说明含「已达上限」。
18. 取消一个兴趣 → 其余胶囊恢复可用，计数 `4 / 5`。
19. 兴趣切换可用键盘完成：Tab 到胶囊、空格/回车切换、`aria-pressed` 随之变化。

### 6.5 视口与无障碍

20. 1400 × 900：内容最大宽度 768px 居中，页面无横向滚动条。
21. 390 × 844：单列布局，保存按钮整行宽度，页面无横向滚动条。
22. 键盘从地址栏开始 Tab：顺序为 返回首页 → 头像地址 → 昵称 → 简介 → 兴趣 1–6 → 保存，每站有可见焦点环。
23. 读屏下表单可访问名称为「个人资料」；四个控件均有可访问名称；错误与计数通过描述关联。

### 6.6 明确不做（回归断言）

24. 保存成功后账户区仍显示邮箱本地部分（本 change 不改 `account-session`）。
25. `/me` 不出现兴趣自由输入框、不出现 `/users/[id]` 链接、不出现头像上传控件。

---

## 7. 文案清单（中文为准，英文仅供后续全站改造）

| 位置 | 本 change 使用（中文） | PRD 英文示例（暂不启用） |
| --- | --- | --- |
| 页面标题 | 个人资料 | Profile |
| 页头说明 | 编辑你的个人资料与兴趣标签。 | Edit your profile and interests. |
| 返回入口 | ← 返回首页 | ← Back to home |
| 头像地址 label | 头像地址 | Avatar URL |
| 头像地址 hint | 以 https:// 开头的图片链接 | An image link starting with https:// |
| 头像预览 alt | 头像预览 / 头像预览（图片未加载） | Avatar preview / Avatar preview (image unavailable) |
| 昵称 label | 昵称 | Nickname |
| 昵称 hint | 2–32 个字符 | 2–32 characters |
| 昵称 placeholder | 用户012345（派生名） | User 012345 |
| 简介 label | 简介 | Bio |
| 简介 hint | 最多 160 个字符 | Up to 160 characters |
| 兴趣组标题 | 兴趣标签 | Interests |
| 兴趣组说明 | 最多选择 5 个 / 已达上限，取消一个后可再选 | Pick up to 5 / Limit reached |
| 兴趣计数 | 已选 n / 5 | n of 5 selected |
| 保存按钮 | 保存 / 保存中… | Save / Saving… |
| 成功提示 | 资料已保存 | Profile saved |
| 错误页标题 | 个人资料暂时打不开 | Your profile is unavailable |
| 错误页说明 | 无法连接到后端服务 | Cannot reach the server |
| 重试按钮 | 重试 / 重试中… | Retry / Retrying… |
| 会话失效 | 登录状态已失效，请重新登录 | Session expired, please sign in again |
| 保存网络失败 | 保存失败，请检查网络后重试 | Save failed, check your connection |
| 昵称错误 | 昵称不能为空 / 昵称需 2–32 个字符 / 昵称不能包含控制字符 | Nickname is required / 2–32 characters / No control characters |
| 头像错误 | 头像地址需以 https:// 开头 / 头像地址不能超过 500 个字符 | Must start with https:// / Up to 500 characters |
| 简介错误 | 简介不能超过 160 个字符 | Bio must be 160 characters or fewer |
| 兴趣标签名 | 美食 / 历史 / 自然 / 城市漫步 / 购物 / 夜生活 | Food / History / Nature / City walk / Shopping / Nightlife |

兴趣的存储值固定为 `food`、`history`、`nature`、`city-walk`、`shopping`、`nightlife`；中文名只用于展示，不参与提交。

---

## 8. 任务拆解（交接单格式）

每个任务 2–5 分钟可完成，按 RED → GREEN 顺序排列。验证命令统一在 `frontend/` 下执行。

| ID | 任务 | 涉及文件 | 验收标准 | 验证方式 |
| --- | --- | --- | --- | --- |
| T1 | 写 `/me` 门禁失败测试：无凭证不请求后端、401/403/423 重定向、502 渲染错误态 | `app/me/page.test.tsx` | 三种断言均先失败（RED） | `npm --prefix frontend run test:unit -- app/me` |
| T2 | 实现三态读取与页面分流 | `app/me/page.tsx`、`lib/session.ts`（或新增 `lib/profile.ts`） | T1 全部转绿 | 同上 |
| T3 | 错误态卡片 + 重试动作 | `app/me/page.tsx`、`app/me/actions.ts` | 重试期间按钮禁用，失败可再次点击 | 同上 |
| T4 | 头像组件：图片、首字符、失败兜底 | `components/user/avatar.tsx`、`avatar.test.tsx` | 三个状态各一条断言 | `... run test:unit -- components/user/avatar` |
| T5 | 兴趣选择器：6 选 5、上限禁用、`aria-pressed` | `components/user/interest-picker.tsx`、`interest-picker.test.tsx` | 上限与解除上限、键盘切换 | `... run test:unit -- components/user/interest-picker` |
| T6 | 资料表单：回填、本地校验、保存中、成功/失败分流 | `components/user/profile-form.tsx`、`profile-form.test.tsx` | 第 6.3 节 8–14 条 | `... run test:unit -- components/user/profile-form` |
| T7 | 首屏骨架 | `app/me/loading.tsx` | `aria-busy` 与 4 组占位存在 | 双视口截图 |
| T8 | 双视口走查与令牌审查 | 无新增文件 | 1400/390 无横向溢出；无 hex/任意值类名 | 截图 + `npm --prefix frontend run lint` |

前置条件：`GET/PUT /api/me/profile` 的契约快照与 `api-schema.d.ts` 已由后端 change 生成；否则 T6 的类型派生无法通过。

---

## 9. 未决项与风险

| # | 项 | 现状 | 处理 |
| --- | --- | --- | --- |
| R1 | `PUT /api/me/profile` 的响应体形状 | PRD 未写 | 本方案要求返回更新后的 7 键资料，前端以返回值覆盖本地状态；须在 delta spec 中固定 |
| R2 | `interests` 的排序 | PRD 要求「按固定枚举顺序」 | 前端提交按用户选择顺序，展示按枚举顺序重排；spec 需明确「响应顺序 = 枚举定义顺序」 |
| R3 | 派生名在 `id` 不足 6 位时 | `post-comments` 只写「后 6 位」 | 不足 6 位原样取；与评论一致，不改既有口径 |
| R4 | 长 URL 在移动端的溢出 | 任意外链可能极长 | 输入框 `min-w-0`；错误文本 `break-words`；不渲染 URL 到其他位置 |
| R5 | `RetryButton` 的非令牌色值 | `bg-blue-600` / `bg-gray-400` | 既有技术债，本 change 不扩散；修复留给独立样式整理 |
| R6 | 保存后账户区不更新 | 冲突 2 的裁决 | 用户在本页内能确认保存成功；账户区变化属 `expose-author-profile`，需在其 proposal 中显式承诺 |
| R7 | `/me` 与 `account-session` 门禁口径不同 | 冲突 3 的裁决 | `add-user-profile` 的 delta spec 必须写清 502 → 错误态，避免后续把 `/me` 「修正」成 `/assistant` 范式 |

**回滚方式**：本 change 只新增路由与组件，不改既有响应形状与既有页面。回滚即删除 `app/me/`、`components/user/` 下的新增文件并移除账户区入口（若已添加），不涉及数据回填；`users` 新增的两列在回滚时保留为空列，不影响既有查询。
