import { serveWorker } from '@/shared/lib/worker/createWorkerClient'
import type { Instance, Placement, Point } from '@/shared/types/problem'
import { ACCESSORY_TEMPLATES, fillOffcuts } from '@/features/offcut-reuse/utils/offcut'
export type ProRequest = {
  instance: Instance
  placements: Placement[]
  objective: 'area' | 'products' | 'value'
  prices: number[]
}
export type ProResult = {
  counts: Record<string, number>
  pieces: { vertices: Point[]; label: string; templateId: string; product: number; pieceId: string }[]
  area: number
  products: number
  value: number
}
serveWorker<ProRequest>(({ instance, placements, objective, prices }) => {
  let best: ProResult = { counts: {}, pieces: [], area: 0, products: 0, value: 0 }
  for (const order of [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ]) {
    const obstacles = [...placements],
      specs = [...instance.pieces],
      result: ProResult = { counts: {}, pieces: [], area: 0, products: 0, value: 0 }
    for (const index of order) {
      const t = ACCESSORY_TEMPLATES[index],
        fit = fillOffcuts({ ...instance, pieces: specs }, obstacles, t)
      result.counts[t.name] = fit.products
      result.area += fit.addedArea
      result.products += fit.products
      result.value += fit.products * prices[index]
      for (const piece of fit.pieces) {
        const id = 'life-' + index + '-' + result.pieces.length
        specs.push({ id, quantity: 1, vertices: piece.vertices })
        obstacles.push({ piece_id: id, set_id: 0, vertices: piece.vertices })
        result.pieces.push({
          vertices: piece.vertices,
          label: t.name,
          templateId: t.id,
          product: piece.product,
          pieceId: piece.pieceId,
        })
      }
    }
    if (
      (objective === 'area' ? result.area : objective === 'value' ? result.value : result.products) >=
      (objective === 'area' ? best.area : objective === 'value' ? best.value : best.products)
    )
      best = result
  }
  return best
})
