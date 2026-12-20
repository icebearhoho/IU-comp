import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Rect, Text as SvgText } from 'react-native-svg'
import { colorForKey, colors, formatNumber } from '../theme'
import type { FittedPiece } from '../types'

interface RemnantFitSvgProps {
  lengthMm: number
  widthMm: number
  pieces: FittedPiece[]
}

export function RemnantFitSvg({ lengthMm, widthMm, pieces }: RemnantFitSvgProps) {
  const aspect = widthMm > 0 ? lengthMm / widthMm : 1.5
  const height = Math.max(110, Math.min(220, Math.round(280 / Math.max(0.6, Math.min(3.5, aspect)))))
  const strokeW = Math.max(0.6, Math.max(lengthMm, widthMm) / 280)
  const fontSize = Math.max(8, Math.min(lengthMm, widthMm) / 14)

  return (
    <View style={styles.wrap}>
      <View style={[styles.canvas, { height }]}>
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${lengthMm} ${widthMm}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <Rect
            x={0}
            y={0}
            width={lengthMm}
            height={widthMm}
            fill={colors.fabric}
            stroke={colors.ruleStrong}
            strokeWidth={strokeW * 1.4}
          />
          {pieces.map((p, idx) => {
            const fill = colorForKey(`p-${p.product}`)
            const yTop = widthMm - (p.y + p.h)
            return (
              <React.Fragment key={`${p.product}-${p.piece_id}-${idx}`}>
                <Rect
                  x={p.x}
                  y={yTop}
                  width={p.w}
                  height={p.h}
                  fill={fill}
                  fillOpacity={0.82}
                  stroke={colors.ink}
                  strokeOpacity={0.5}
                  strokeWidth={strokeW}
                />
                {p.w > fontSize * 1.8 && p.h > fontSize * 1.4 && (
                  <SvgText
                    x={p.x + p.w / 2}
                    y={yTop + p.h / 2 + fontSize * 0.32}
                    fill="#ffffff"
                    fontSize={fontSize}
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    #{p.product}
                  </SvgText>
                )}
              </React.Fragment>
            )
          })}
        </Svg>
      </View>
      <Text style={styles.caption}>
        Vùng chữ nhật {formatNumber(lengthMm)} × {formatNumber(widthMm)} mm · Khe tối thiểu 1,001 mm
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    gap: 4,
    marginTop: 8,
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
