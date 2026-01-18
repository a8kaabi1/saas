import { useMemo, useState } from 'react';
import type {
  FrameworkCorrelationPair,
  FrameworkCorrelationFramework,
} from '../../types/controlsDashboard';

interface FrameworkCorrelationHeatmapProps {
  correlations: FrameworkCorrelationPair[];
  frameworks: FrameworkCorrelationFramework[];
  variant?: 'light' | 'dark';
}

// Get color based on similarity value (0-100)
function getHeatmapColor(value: number, isDark: boolean): string {
  if (value === 0) return isDark ? '#1f2937' : '#f3f4f6'; // gray-800 / gray-100
  if (value < 20) return isDark ? '#1e3a5f' : '#dbeafe'; // blue tints
  if (value < 40) return isDark ? '#1e40af' : '#93c5fd';
  if (value < 60) return isDark ? '#15803d' : '#86efac';
  if (value < 80) return isDark ? '#ca8a04' : '#fde047';
  return isDark ? '#dc2626' : '#fca5a5'; // high correlation
}

function getTextColor(value: number, isDark: boolean): string {
  if (value === 0) return isDark ? '#6b7280' : '#9ca3af';
  if (value < 40) return isDark ? '#93c5fd' : '#1e40af';
  if (value < 60) return isDark ? '#86efac' : '#15803d';
  if (value < 80) return isDark ? '#fde047' : '#854d0e';
  return isDark ? '#fca5a5' : '#991b1b';
}

// Helper to find correlation data between two frameworks
function findCorrelation(
  correlations: FrameworkCorrelationPair[],
  name1: string,
  name2: string
): FrameworkCorrelationPair | undefined {
  return correlations.find(
    (c) =>
      (c.framework1.name === name1 && c.framework2.name === name2) ||
      (c.framework1.name === name2 && c.framework2.name === name1)
  );
}

// Shorten framework name for display
function shortenName(name: string, maxLen: number = 12): string {
  if (name.length <= maxLen) return name;
  return name.substring(0, maxLen - 2) + '..';
}

export function FrameworkCorrelationHeatmap({
  correlations,
  frameworks,
  variant = 'light',
}: FrameworkCorrelationHeatmapProps) {
  const isDark = variant === 'dark';
  const [hoveredCell, setHoveredCell] = useState<{ row: number; col: number } | null>(null);
  const [tooltipData, setTooltipData] = useState<{
    x: number;
    y: number;
    correlation: FrameworkCorrelationPair | null;
    framework1: string;
    framework2: string;
    value: number;
  } | null>(null);

  // Build the correlation matrix
  const { matrix, names } = useMemo(() => {
    const names = frameworks.map((f) => f.name);
    const n = names.length;
    const matrix: number[][] = Array(n)
      .fill(null)
      .map(() => Array(n).fill(0));

    // Fill diagonal with 100 (self-correlation)
    for (let i = 0; i < n; i++) {
      matrix[i][i] = 100;
    }

    // Fill matrix with correlation values
    correlations.forEach(({ framework1, framework2, similarity }) => {
      const i = names.indexOf(framework1.name);
      const j = names.indexOf(framework2.name);
      if (i !== -1 && j !== -1) {
        const value = Math.round(similarity * 100);
        matrix[i][j] = value;
        matrix[j][i] = value;
      }
    });

    return { matrix, names };
  }, [correlations, frameworks]);

  if (frameworks.length < 2) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
          Need at least 2 frameworks to show heatmap
        </p>
      </div>
    );
  }

  const handleCellHover = (
    row: number,
    col: number,
    event: React.MouseEvent<HTMLDivElement>
  ) => {
    setHoveredCell({ row, col });
    const rect = event.currentTarget.getBoundingClientRect();
    const correlation = row !== col ? findCorrelation(correlations, names[row], names[col]) ?? null : null;
    setTooltipData({
      x: rect.left + rect.width / 2,
      y: rect.top - 10,
      correlation,
      framework1: names[row],
      framework2: names[col],
      value: matrix[row][col],
    });
  };

  const handleCellLeave = () => {
    setHoveredCell(null);
    setTooltipData(null);
  };

  return (
    <div className="relative">
      {/* Heatmap Grid */}
      <div className="overflow-x-auto">
        <div className="inline-block min-w-full">
          {/* Header row with framework names */}
          <div className="flex">
            {/* Empty corner cell */}
            <div className="w-24 flex-shrink-0" />
            {/* Column headers */}
            {names.map((name, i) => (
              <div
                key={`header-${i}`}
                className={`w-14 h-20 flex-shrink-0 flex items-end justify-center pb-1 ${
                  isDark ? 'text-gray-400' : 'text-gray-600'
                }`}
              >
                <span
                  className="text-xs font-medium transform -rotate-45 origin-bottom-left whitespace-nowrap"
                  title={name}
                >
                  {shortenName(name)}
                </span>
              </div>
            ))}
          </div>

          {/* Matrix rows */}
          {names.map((rowName, rowIndex) => (
            <div key={`row-${rowIndex}`} className="flex">
              {/* Row label */}
              <div
                className={`w-24 flex-shrink-0 flex items-center justify-end pr-2 text-xs font-medium ${
                  isDark ? 'text-gray-400' : 'text-gray-600'
                }`}
                title={rowName}
              >
                {shortenName(rowName)}
              </div>

              {/* Matrix cells */}
              {matrix[rowIndex].map((value, colIndex) => {
                const isHovered =
                  hoveredCell?.row === rowIndex && hoveredCell?.col === colIndex;
                const isRowHovered = hoveredCell?.row === rowIndex;
                const isColHovered = hoveredCell?.col === colIndex;
                const isDiagonal = rowIndex === colIndex;

                return (
                  <div
                    key={`cell-${rowIndex}-${colIndex}`}
                    className={`w-14 h-10 flex-shrink-0 flex items-center justify-center text-xs font-medium cursor-pointer transition-all duration-150 border ${
                      isHovered
                        ? 'ring-2 ring-offset-1 ring-blue-500 z-10'
                        : isRowHovered || isColHovered
                          ? isDark
                            ? 'brightness-125'
                            : 'brightness-95'
                          : ''
                    } ${
                      isDark
                        ? 'border-gray-700'
                        : 'border-gray-200'
                    }`}
                    style={{
                      backgroundColor: getHeatmapColor(value, isDark),
                      color: getTextColor(value, isDark),
                    }}
                    onMouseEnter={(e) => handleCellHover(rowIndex, colIndex, e)}
                    onMouseLeave={handleCellLeave}
                  >
                    {isDiagonal ? '-' : value > 0 ? `${value}%` : '0'}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Color Legend */}
      <div className={`mt-4 pt-3 border-t ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
        <div className="flex items-center justify-center gap-2">
          <span className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
            Low
          </span>
          <div className="flex">
            {[0, 20, 40, 60, 80].map((val) => (
              <div
                key={val}
                className={`w-8 h-4 ${isDark ? 'border-gray-600' : 'border-gray-300'} border-r last:border-r-0`}
                style={{ backgroundColor: getHeatmapColor(val + 10, isDark) }}
              />
            ))}
          </div>
          <span className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
            High
          </span>
        </div>
      </div>

      {/* Tooltip */}
      {tooltipData && (
        <div
          className={`fixed z-50 px-3 py-2 rounded-lg shadow-lg transform -translate-x-1/2 -translate-y-full pointer-events-none ${
            isDark
              ? 'bg-gray-800 border border-gray-600'
              : 'bg-white border border-gray-200'
          }`}
          style={{
            left: tooltipData.x,
            top: tooltipData.y,
          }}
        >
          {tooltipData.framework1 === tooltipData.framework2 ? (
            <div className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
              <span className="font-medium">{tooltipData.framework1}</span>
              <span className={`ml-2 text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                (self)
              </span>
            </div>
          ) : (
            <>
              <div className={`text-sm font-medium mb-1 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                {tooltipData.framework1}
                <span className={`mx-2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>↔</span>
                {tooltipData.framework2}
              </div>
              <div className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                Similarity:{' '}
                <span
                  className={`font-bold ${
                    tooltipData.value >= 70
                      ? 'text-green-500'
                      : tooltipData.value >= 40
                        ? 'text-amber-500'
                        : isDark
                          ? 'text-gray-400'
                          : 'text-gray-600'
                  }`}
                >
                  {tooltipData.value}%
                </span>
              </div>
              {tooltipData.correlation && tooltipData.correlation.sharedCategories.length > 0 && (
                <div className={`text-xs mt-1 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  {tooltipData.correlation.sharedCategories.length} shared categories
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default FrameworkCorrelationHeatmap;
