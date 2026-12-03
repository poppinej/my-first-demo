import { expect, type Locator } from '@playwright/test'

export type Box = { x: number; y: number; width: number; height: number }

/** 取元素边界盒；元素不可见时直接失败，避免后续断言对 null 做算术。 */
export async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error(`元素不可见，无法获取边界盒: ${locator}`)
  }
  return box
}

/** 断言 inner 的水平中心与 container 的水平中心对齐。 */
export async function expectHorizontallyCentered(
  inner: Locator,
  container: Locator,
  tolerance = 2,
): Promise<void> {
  const containerBox = await boxOf(container)
  const innerBox = await boxOf(inner)
  const containerCenter = containerBox.x + containerBox.width / 2
  const innerCenter = innerBox.x + innerBox.width / 2
  expect(Math.abs(innerCenter - containerCenter)).toBeLessThanOrEqual(tolerance)
}

/** 断言元素宽度在 (min, max] 区间内，并返回边界盒供后续断言复用。 */
export async function expectMaxWidth(
  locator: Locator,
  bounds: { min?: number; max: number },
): Promise<Box> {
  const box = await boxOf(locator)
  if (bounds.min !== undefined) {
    expect(box.width).toBeGreaterThan(bounds.min)
  }
  expect(box.width).toBeLessThanOrEqual(bounds.max)
  return box
}

/** 断言两个元素的垂直中心对齐（用于并排布局）。 */
export async function expectAlignedCentersY(a: Locator, b: Locator, tolerance = 2): Promise<void> {
  const boxA = await boxOf(a)
  const boxB = await boxOf(b)
  const centerA = boxA.y + boxA.height / 2
  const centerB = boxB.y + boxB.height / 2
  expect(Math.abs(centerA - centerB)).toBeLessThanOrEqual(tolerance)
}

/** 断言元素按传入顺序自上而下堆叠，彼此不重叠。 */
export async function expectVerticallyStacked(...locators: Locator[]): Promise<void> {
  for (let index = 0; index < locators.length - 1; index += 1) {
    const above = await boxOf(locators[index]!)
    const below = await boxOf(locators[index + 1]!)
    expect(above.y + above.height).toBeLessThanOrEqual(below.y + 1)
  }
}

/** 断言 inner 完全落在 container 的边界内（用于“不被裁切”）。 */
export async function expectInside(inner: Locator, container: Locator, tolerance = 1): Promise<void> {
  const innerBox = await boxOf(inner)
  const containerBox = await boxOf(container)
  expect(innerBox.y).toBeGreaterThanOrEqual(containerBox.y - tolerance)
  expect(innerBox.y + innerBox.height).toBeLessThanOrEqual(
    containerBox.y + containerBox.height + tolerance,
  )
  expect(innerBox.x).toBeGreaterThanOrEqual(containerBox.x - tolerance)
  expect(innerBox.x + innerBox.width).toBeLessThanOrEqual(
    containerBox.x + containerBox.width + tolerance,
  )
}

/** 断言元素自身不产生横向滚动（scrollWidth 不超出 clientWidth）。 */
export async function expectNoHorizontalOverflow(locator: Locator, tolerance = 1): Promise<void> {
  const overflow = await locator.evaluate((element) => element.scrollWidth - element.clientWidth)
  expect(overflow).toBeLessThanOrEqual(tolerance)
}
