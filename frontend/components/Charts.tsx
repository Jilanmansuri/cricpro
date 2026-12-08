import React from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path, Circle, Line, Polygon, Rect, Text as SvgText, G } from 'react-native-svg';
import { useTheme } from './Theme';

interface ChartDataPoint {
  date: string;
  value: number;
}

interface ChartProps {
  data: ChartDataPoint[];
  colorType?: 'primary' | 'secondary' | 'warning';
  title: string;
  suffix?: string;
}

export const LineChart: React.FC<ChartProps> = ({
  data,
  colorType = 'primary',
  title,
  suffix = '',
}) => {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  if (!data || data.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.surface }]}>
        <Text style={{ color: colors.textMuted }}>No performance history available yet.</Text>
      </View>
    );
  }

  const screenWidth = Math.max(240, windowWidth - 48); // Padding offset
  const chartHeight = 180;
  const paddingLeft = 35;
  const paddingRight = 15;
  const paddingTop = 20;
  const paddingBottom = 30;

  const chartWidth = screenWidth - paddingLeft - paddingRight;
  const chartEffHeight = chartHeight - paddingTop - paddingBottom;

  // Extract values
  const values = data.map(d => d.value);
  const minVal = 0;
  const maxVal = Math.max(...values, 5); // Fallback to 5 to avoid flat rendering

  // Calculate coordinates
  const points = data.map((dp, idx) => {
    const x = paddingLeft + (idx / Math.max(data.length - 1, 1)) * chartWidth;
    const y = paddingTop + chartEffHeight - ((dp.value - minVal) / (maxVal - minVal)) * chartEffHeight;
    const parsedDate = dp.date ? new Date(dp.date) : null;
    const safeLabel =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : String(dp.date || `#${idx + 1}`);
    return { x, y, val: dp.value, label: safeLabel };
  });

  // Construct SVG Path
  let pathD = '';
  if (points.length > 0) {
    pathD = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      pathD += ` L ${points[i].x} ${points[i].y}`;
    }
  }

  // Determine line color
  const strokeColor = colorType === 'primary' 
    ? colors.primary 
    : colorType === 'secondary' 
      ? colors.secondary 
      : colors.warning;

  // Grid lines counts
  const gridLines = 4;

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      
      <Svg width={screenWidth} height={chartHeight}>
        <G>
          {/* Render horizontal grid lines */}
          {Array.from({ length: gridLines }).map((_, idx) => {
            const yVal = paddingTop + (idx / (gridLines - 1)) * chartEffHeight;
            const labelVal = Math.round(maxVal - (idx / (gridLines - 1)) * (maxVal - minVal));
            return (
              <G key={idx}>
                <Line
                  x1={paddingLeft}
                  y1={yVal}
                  x2={screenWidth - paddingRight}
                  y2={yVal}
                  stroke={colors.border}
                  strokeWidth="1"
                  strokeDasharray="4, 4"
                />
                <SvgText
                  x={paddingLeft - 8}
                  y={yVal + 4}
                  fill={colors.textMuted}
                  fontSize="10"
                  textAnchor="end"
                >
                  {labelVal}
                  {suffix}
                </SvgText>
              </G>
            );
          })}

          {/* Render Path line */}
          {points.length > 1 && (
            <Path
              d={pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth="3"
            />
          )}

          {/* Render data points */}
          {points.map((p, idx) => (
            <G key={idx}>
              <Circle
                cx={p.x}
                cy={p.y}
                r="4"
                fill={colors.background}
                stroke={strokeColor}
                strokeWidth="2"
              />
              {/* Show date label at start, middle, and end for clean layout */}
              {(idx === 0 || idx === points.length - 1 || (points.length > 2 && idx === Math.floor(points.length / 2))) && (
                <SvgText
                  x={p.x}
                  y={chartHeight - 8}
                  fill={colors.textMuted}
                  fontSize="10"
                  textAnchor="middle"
                >
                  {p.label}
                </SvgText>
              )}
            </G>
          ))}
        </G>
      </Svg>
    </View>
  );
};

export const RadarChart: React.FC<{
  dimensions: Array<{ label: string; score: number }>;
  secondaryDimensions?: Array<{ label: string; score: number }>;
  primaryName?: string;
  secondaryName?: string;
  title?: string;
}> = ({ dimensions, secondaryDimensions, primaryName, secondaryName, title }) => {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  if (!dimensions || dimensions.length < 3) {
    return null;
  }

  const size = Math.min(280, Math.max(220, windowWidth - 72));
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const levels = 4;
  const n = dimensions.length;

  const angleOf = (idx: number) => (Math.PI * 2 * idx) / n - Math.PI / 2;
  const pointAt = (idx: number, pct: number) => {
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    const a = angleOf(idx);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  };

  const primaryPoints = dimensions
    .map((d, i) => {
      const p = pointAt(i, d.score);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const secondaryPoints =
    secondaryDimensions && secondaryDimensions.length === n
      ? secondaryDimensions
          .map((d, i) => {
            const p = pointAt(i, d.score);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ')
      : null;

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
      {title ? <Text style={[styles.title, { color: colors.text, alignSelf: 'flex-start' }]}>{title}</Text> : null}
      <Svg width={size} height={size}>
        <G>
          {Array.from({ length: levels }).map((_, lvlIdx) => {
            const pct = ((lvlIdx + 1) / levels) * 100;
            const ringPts = dimensions
              .map((__, i) => {
                const p = pointAt(i, pct);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <Polygon
                key={lvlIdx}
                points={ringPts}
                fill="none"
                stroke={colors.border}
                strokeWidth="1"
              />
            );
          })}

          {dimensions.map((d, idx) => {
            const outer = pointAt(idx, 100);
            const labelPt = pointAt(idx, 124);
            return (
              <G key={d.label}>
                <Line x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke={colors.border} strokeWidth="1" />
                <SvgText
                  x={labelPt.x}
                  y={labelPt.y + 3}
                  fill={colors.textMuted}
                  fontSize="10"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {d.label}
                </SvgText>
              </G>
            );
          })}

          {secondaryPoints ? (
            <Polygon
              points={secondaryPoints}
              fill={colors.secondary + '28'}
              stroke={colors.secondary}
              strokeWidth="2"
            />
          ) : null}

          <Polygon
            points={primaryPoints}
            fill={colors.primary + '36'}
            stroke={colors.primary}
            strokeWidth="2.5"
          />

          {dimensions.map((d, idx) => {
            const p = pointAt(idx, d.score);
            return <Circle key={idx} cx={p.x} cy={p.y} r="3.5" fill={colors.primary} />;
          })}
        </G>
      </Svg>

      {primaryName && secondaryName ? (
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{primaryName}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.secondary }} />
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{secondaryName}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
};

export const HorizontalBarChart: React.FC<{
  title: string;
  unit?: string;
  items: Array<{ label: string; value: number }>;
}> = ({ title, unit = '', items }) => {
  const { colors } = useTheme();
  if (!items || items.length === 0) return null;

  const maxVal = Math.max(...items.map((i) => Math.abs(i.value)), 1);

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <View style={{ gap: 10 }}>
        {items.map((item, idx) => {
          const pct = Math.max(4, Math.min(100, (Math.abs(item.value) / maxVal) * 100));
          return (
            <View key={`${item.label}_${idx}`} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {item.label}
                </Text>
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>
                  {item.value}{unit ? ` ${unit}` : ''}
                </Text>
              </View>
              <View style={{ height: 8, backgroundColor: colors.surfaceLighter, borderRadius: 4, overflow: 'hidden' }}>
                <View style={{ width: `${pct}%`, height: '100%', backgroundColor: colors.primary, borderRadius: 4 }} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

export const MomentumChart: React.FC<{
  title: string;
  teamAName: string;
  teamBName: string;
  points: Array<{
    over: number;
    teamACumulative: number;
    teamBCumulative: number;
    teamAWickets: number;
    teamBWickets: number;
    teamARuns: number;
    teamBRuns: number;
  }>;
  mode?: 'cumulative' | 'perOver';
}> = ({ title, teamAName, teamBName, points, mode = 'cumulative' }) => {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  if (!points || points.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.surface }]}>
        <Text style={{ color: colors.textMuted }}>No over progression data recorded.</Text>
      </View>
    );
  }

  const screenWidth = Math.max(260, windowWidth - 56);
  const chartHeight = 200;
  const padL = 38;
  const padR = 14;
  const padT = 18;
  const padB = 28;
  const effW = screenWidth - padL - padR;
  const effH = chartHeight - padT - padB;

  const hasTeamB = points.some((p) => p.teamBCumulative > 0 || p.teamBRuns > 0);
  const maxY = Math.max(
    5,
    ...points.map((p) =>
      mode === 'cumulative'
        ? Math.max(p.teamACumulative, p.teamBCumulative)
        : Math.max(p.teamARuns, p.teamBRuns)
    )
  );

  const xOf = (idx: number) => padL + (idx / Math.max(points.length - 1, 1)) * effW;
  const yOf = (val: number) => padT + effH - (val / maxY) * effH;

  const pathA = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.teamACumulative).toFixed(1)}`)
    .join(' ');
  const pathB = hasTeamB
    ? points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.teamBCumulative).toFixed(1)}`)
        .join(' ')
    : '';

  const barW = Math.max(4, Math.min(14, effW / (points.length * (hasTeamB ? 2.6 : 1.5))));

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Svg width={screenWidth} height={chartHeight}>
        <G>
          {[0, 0.33, 0.66, 1].map((frac, idx) => {
            const y = padT + effH * (1 - frac);
            const val = Math.round(maxY * frac);
            return (
              <G key={idx}>
                <Line x1={padL} y1={y} x2={screenWidth - padR} y2={y} stroke={colors.border} strokeDasharray="3,3" strokeWidth="1" />
                <SvgText x={padL - 6} y={y + 4} fill={colors.textMuted} fontSize="10" textAnchor="end">
                  {val}
                </SvgText>
              </G>
            );
          })}

          {mode === 'cumulative' ? (
            <G>
              {points.length > 1 ? <Path d={pathA} fill="none" stroke={colors.primary} strokeWidth="2.5" /> : null}
              {hasTeamB && points.length > 1 ? <Path d={pathB} fill="none" stroke={colors.secondary} strokeWidth="2.5" /> : null}
              {points.map((p, idx) => (
                <G key={p.over}>
                  {p.teamAWickets > 0 ? (
                    <Circle cx={xOf(idx)} cy={yOf(p.teamACumulative)} r="4" fill={colors.error} stroke={colors.surface} strokeWidth="1.5" />
                  ) : null}
                  {hasTeamB && p.teamBWickets > 0 ? (
                    <Circle cx={xOf(idx)} cy={yOf(p.teamBCumulative)} r="4" fill={colors.warning} stroke={colors.surface} strokeWidth="1.5" />
                  ) : null}
                </G>
              ))}
            </G>
          ) : (
            <G>
              {points.map((p, idx) => {
                const centerX = padL + ((idx + 0.5) / Math.max(points.length, 1)) * effW;
                const hA = (p.teamARuns / maxY) * effH;
                const hB = (p.teamBRuns / maxY) * effH;
                return (
                  <G key={p.over}>
                    <Rect
                      x={hasTeamB ? centerX - barW - 1 : centerX - barW / 2}
                      y={padT + effH - hA}
                      width={barW}
                      height={Math.max(1, hA)}
                      rx="2"
                      fill={colors.primary}
                    />
                    {hasTeamB ? (
                      <Rect
                        x={centerX + 1}
                        y={padT + effH - hB}
                        width={barW}
                        height={Math.max(1, hB)}
                        rx="2"
                        fill={colors.secondary}
                      />
                    ) : null}
                  </G>
                );
              })}
            </G>
          )}

          {points.map((p, idx) => {
            if (idx === 0 || idx === points.length - 1 || p.over % 5 === 0) {
              return (
                <SvgText
                  key={`x_${p.over}`}
                  x={mode === 'cumulative' ? xOf(idx) : padL + ((idx + 0.5) / Math.max(points.length, 1)) * effW}
                  y={chartHeight - 6}
                  fill={colors.textMuted}
                  fontSize="10"
                  textAnchor="middle"
                >
                  Ov {p.over}
                </SvgText>
              );
            }
            return null;
          })}
        </G>
      </Svg>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
          <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{teamAName}</Text>
        </View>
        {hasTeamB ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.secondary }} />
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{teamBName}</Text>
          </View>
        ) : null}
        {mode === 'cumulative' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.error }} />
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>Wickets</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    width: '100%',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  emptyContainer: {
    height: 180,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    width: '100%',
  },
});
export default LineChart;
