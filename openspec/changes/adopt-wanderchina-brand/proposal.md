# Proposal

## Why

产品内容早已按 WanderChina（面向外国游客的中国旅行入口）搭建，但项目的品牌呈现仍停留在脚手架阶段：浏览器标题是「Learn App 脚手架」、没有站点图标与分享元数据、首屏没有任何可见品牌名、主题色是全灰阶。用户已经确定正式名称为 WanderChina，现在不改，每多一次对外演示或分享都在强化「测试项目」的印象，且后续视觉资产越积越多，返工面更大。

## What Changes

- 新增品牌能力：品牌名唯一来源、浏览器标题与描述、站点图标（favicon）、Open Graph 分享元数据
- 首屏 HERO 增加可见的品牌 wordmark「WanderChina」，服务端渲染的初始 HTML 即可见
- 全局设计变量从纯灰阶替换为品牌色板（朱砂红 + 宣纸米 + 墨色），语义 token 不变，组件类名不变
- 站点元数据与文档命名统一为 WanderChina：`README.md`、`docs/product/vision.md`、`openspec/config.yaml` 的 context、`frontend/package.json` 的 name、`backend/pom.xml` 的 description
- **BREAKING**（仅限内部标识）：无

## Capabilities

### New Capabilities

- `brand-identity`: 品牌在对外可见面的统一呈现——品牌名唯一来源、浏览器标题与描述、站点图标、Open Graph 分享元数据，保证任何对外页面都不再出现脚手架名。

### Modified Capabilities

- `homepage-hero`: 「首屏 Hero 内容渲染」要求增加品牌 wordmark，其余渲染、搜索、响应式与可访问性行为不变。
- `ui-foundation`: 「设计变量注入不破坏现有样式」升级为品牌色板注入——注入后主色对比度达标且现有页面无样式回归。

## Impact

- 前端：`app/layout.tsx`（metadata）、`app/icon.svg`（新增）、`app/opengraph-image.tsx`（新增或静态图）、`app/globals.css`（色板）、`components/home/hero.tsx`（wordmark）、`package.json`（name）
- 后端：仅 `pom.xml` 的 description 文案，无代码与接口变化
- 文档与配置：`README.md`、`docs/product/vision.md`、`openspec/config.yaml`
- 不受影响：Java 包根与 Maven 坐标、三个 Git 仓库名称、首页其余区块结构与交互

## Out of Scope

- Java 包根 `com.learn.app`、Maven groupId `com.learn` 的重命名（单独 change，避免机械改动淹没品牌审查）
- GitHub 顶层仓库与两个子仓库的重命名、本地目录改名（外部动作，需单独授权）
- 字体体系替换、插画系统、完整视觉重做（C 档）
- 首页其余区块的结构、文案与交互调整
