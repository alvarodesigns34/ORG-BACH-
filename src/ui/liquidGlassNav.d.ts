export interface LiquidGlassNavOptions {
  labels: string[]
  selected: number
  badges?: (number | undefined)[]
  onSelect: (index: number) => void
}
export function createLiquidGlassNav(stage: HTMLElement, canvas: HTMLCanvasElement, tabs: HTMLElement, options: LiquidGlassNavOptions): {setSelected(index: number): void; destroy(): void}
