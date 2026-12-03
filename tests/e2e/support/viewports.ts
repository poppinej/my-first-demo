/** 视图尺寸。与 test.use({ viewport }) 的类型兼容，避免用例里散落魔数。 */
export type Viewport = { width: number; height: number }

/** 桌面端验收视口。 */
export const DESKTOP_VIEWPORT: Viewport = { width: 1280, height: 720 }

/** 移动端验收视口。 */
export const MOBILE_VIEWPORT: Viewport = { width: 375, height: 667 }
