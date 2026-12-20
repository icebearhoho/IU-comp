import React, { useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Line, Polygon, Rect } from 'react-native-svg'
import { colorForKey, colors, formatNumber } from '../theme'
import type { Instance, Placement } from '../types'

interface LayoutSvgProps {
  instance: Instance
  placements: Placement[]
  height?: number
}

export function LayoutSvg({ instance, placements, height = 130 }: LayoutSvgProps) {
  const { L, W, pieces } = instance
  const radii = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of pieces) {
      if ('radius' in p) map.set(p.id, p.radius)
    }
    return map
  }, [pieces])

  const viewBox = `0 0 ${L} ${W}`

  return (
    <View style={styles.wrap}>
      <View style={[styles.canvas, { height }]}>
        <Svg width="100%" height="100%" viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
          <Rect x={0} y={0} width={L} height={W} fill={colors.fabric} stroke={colors.ruleStrong} strokeWidth={12} />
          {/* Subtle 1000 mm gridlines */}
          {Array.from({ length: Math.floor(L / 1000) }).map((_, i) => {
            const x = (i + 1) * 1000
            if (x >= L) return null
            return <Line key={`gx-${x}`} x1={x} y1={0} x2={x} y2={W} stroke={colors.grid} strokeWidth={6} />
          })}
          <Line x1={0} y1={W / 2} x2={L} y2={W / 2} stroke={colors.grid} strokeWidth={6} />

          {placements.map((pl, idx) => {
            const fill = colorForKey(pl.piece_id)
            if ('center' in pl) {
              const r = radii.get(pl.piece_id) ?? 0
              return (
                <Circle
                  key={`${pl.set_id}-${pl.piece_id}-${idx}`}
                  cx={pl.center[0]}
                  cy={W - pl.center[1]}
                  r={r}
                  fill={fill}
                  fillOpacity={0.82}
                  stroke={colors.ink}
                  strokeOpacity={0.45}
                  strokeWidth={4}
                />
              )
            }
            const pts = pl.vertices.map(([x, y]) => `${x},${W - y}`).join(' ')
            return (
              <Polygon
                key={`${pl.set_id}-${pl.piece_id}-${idx}`}
                points={pts}
                fill={fill}
                fillOpacity={0.82}
                stroke={colors.ink}
                strokeOpacity={0.45}
                strokeWidth={4}
              />
            )
          })}
        </Svg>
      </View>
      <Text style={styles.caption}>
        Khổ vải {formatNumber(L)} × {formatNumber(W)} mm · {formatNumber(placements.length)} mảnh (trục y đã lật về hệ toạ độ đề)
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  canvas: {
    width: '100%',
    backgroundColor: colors.table,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.rule,
    overflow: 'hidden',
    padding: 6,
  },
  caption: {
    fontSize: 11,
    color: colors.ink3,
    textAlign: 'center',
  },
})
