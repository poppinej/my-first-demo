# Design

## Context

`frontend/`（Next.js 16 App Router + React 19 + TS 6 strict + Tailwind 4 + ESLint 9 + Prettier + Vitest）目前没有任何 UI 组件层；首页 8 个单元的技术约束统一指定 Tailwind + shadcn/ui（见 proposal.md - Why）。版本组合（Next 16 + TS 6 + ESLint 9）在此前技术栈切换中已锁定兼容，本 change 是 B0 批次，一次引入基座供后续单元消费。完整单元级 Spec 详见 `docs/specs/homepage-ui-foundation.md`。

## Goals / Non-Goals

**Goals:**

- 一次引入 shadcn/ui 基座：初始化配置 + 6 个基础组件 + `cn` 工具，版本组合只验证一次。
- 确立导入契约（`@/components/ui/*`），供 8 个首页单元统一消费。
- 以冒烟测试固化「组件缺失即失败」的可观察行为。

**Non-Goals:**

- 品牌主题（色板/字体）、暗色模式——待品牌定稿另立 change。
- 任何业务区块组件与首页布局。
- 组件的定制改造（本 change 保持 shadcn 生成原样）。

## Decisions

### D1: 组件基座选 shadcn/ui（源码入库），否决 npm 组件库与手写组件

- **选择**：shadcn/ui，组件源码生成进 `frontend/components/ui/`，可自由定制。
- **否决**：antd / MUI 等 npm 黑盒组件库——自带设计语言与 Tailwind 冲突、包体大、定制受限；手写 6 个组件——重复劳动且质量不可控。
- **理由**：用户技术约束明确指定；Tailwind 4 原生兼容；源码在仓库内，后续主题化直接改源码。

### D2: Tailwind 4 CSS 变量方案，否决旧 tailwind.config 注入

shadcn CLI 检测 Tailwind 4 时走 v4 路径：设计变量以 CSS 变量注入 `app/globals.css`，不生成旧 `tailwind.config.js`。与项目现状（`@tailwindcss/postcss` 4.x，无 config 文件）一致，无迁移成本。

### D3: 一次装齐 6 个组件，否决按需逐单元 add

一次 `add button input card skeleton select scroll-area`，一次依赖审批、一次兼容性验证。**否决按需**：8 个单元各自 add 会造成多次依赖变更、版本漂移风险与重复门禁排查。

### D4: 冒烟测试作为 RED→GREEN 载体

`frontend/components/ui/ui-foundation.test.tsx` 渲染 6 个组件各一个最小用例 + `cn` 行为断言。RED 形态天然成立：组件未装时 import 失败即失败输出（模块不存在），符合「先失败后实现」的 TDD 证据要求；GREEN 后该文件长期作为组件误删的守门测试。

### D5: 生成文件纳入 prettier / lint 管辖，否决加入 ignore

`components/ui/` 生成文件保持与仓库统一格式约定，必要时一次性 `prettier --write` 归一。**否决 `.prettierignore` 豁免**：豁免会造成两套格式标准漂移。

### D6: vitest 复用 tsconfig 路径别名，否决手写 alias 与相对路径导入

`@/*` 只在 `tsconfig.json` 的 `paths` 中定义：Next.js 构建能直接解析，但 vitest 默认不读它（现有测试均用相对路径导入）。在 `vitest.config.ts` 开启 Vite 8 的 `resolve.tsconfigPaths: true`，让 `@/components/ui/*` 契约在测试与构建中同源。

- **否决手写 `resolve.alias`**：别名规则会存在两份（tsconfig + vite），后续任一侧改动即漂移。
- **否决测试改用相对路径**：spec 要求冒烟测试验证的正是 `@/components/ui/*` 导入契约，换成相对路径会让该 Scenario 失去意义。

### D7: 接受 init 附带的 Geist 字体改动，纳入本 change 提交范围

`shadcn init` 的「Updating fonts」步骤改写了 `app/layout.tsx`：引入 `next/font/google` 的 Geist 并挂到 `<html class="font-sans ...">`。这超出 proposal「字体待品牌定稿」的字面边界，但 Geist 是 Next.js 官方默认字体，不是品牌决策；回退会让 `globals.css` 的 `--font-sans` 悬空。

- **决定**：保留，`app/layout.tsx` 纳入 tasks 4.1 提交范围；`next build` 已验证不因字体下载失败。
- **边界**：品牌色与品牌字体仍未做，留给后续 change。

## Risks / Trade-offs

- **[shadcn CLI 与 Next 16 / TS 6 兼容性]** → 先跑 `typecheck`+`lint` 验证；失败时不改生成代码硬闯，锁定 CLI / 依赖兼容版本重装；终极兜底为手工移植官方组件源码（组件本身无黑盒依赖）。
- **[globals.css 注入导致现有页面样式回归]** → 冒烟测试 + 现有页面人工目检（B0 检查点）；回滚方式：revert `frontend/` 子仓库本次 commit。
- **[package-lock.json 大幅变更]** → 提交信息标注依赖引入理由，人类检查点专项审批依赖清单。
- **[组件升级需手动同步（无 npm 版本号）]** → 可接受：6 个组件均为稳定基础件，变更频率低；后续 `npx shadcn@latest add` 同名组件可幂等更新。

**兼容性影响**：仅 `frontend/` 子仓库（`package.json` / lock / `globals.css` / 新增文件）；`backend/` 零触碰；门禁命令不变。

**回滚方式**：`git -C frontend revert <commit>` 后回顶层更新指针即可，无数据迁移、无 API 变更。

## Migration Plan

1. 写冒烟测试（RED：import 失败，保留证据）。
2. `npx shadcn@latest init`（Tailwind 4 路径）→ `npx shadcn@latest add button input card skeleton select scroll-area`。
3. 必要时 `prettier --write` 归一 → `typecheck` / `lint` / `test:unit` / `build` 全绿。
4. 人工检查点（依赖清单 + 浏览器目检）→ 子仓库提交推送 main → 顶层指针提交。
