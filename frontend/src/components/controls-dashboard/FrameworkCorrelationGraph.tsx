import { ResponsiveChord } from '@nivo/chord';
import { useMemo } from 'react';
import type {
  FrameworkCorrelationPair,
  FrameworkCorrelationFramework,
} from '../../types/controlsDashboard';

interface FrameworkCorrelationGraphProps {
  correlations: FrameworkCorrelationPair[];
  frameworks: FrameworkCorrelationFramework[];
  variant?: 'light' | 'dark';
}

interface ChordData {
  keys: string[];
  matrix: number[][];
}

// More vibrant, distinct color palette
const FRAMEWORK_COLORS = [
  '#6366f1', // indigo
  '#22c55e', // green
  '#f59e0b', // amber
  '#ef4444', // red
  '#a855f7', // purple
  '#14b8a6', // teal
  '#f97316', // orange
  '#ec4899', // pink
  '#3b82f6', // blue
  '#84cc16', // lime
  '#06b6d4', // cyan
  '#eab308', // yellow
];

function transformToChordMatrix(
  correlations: FrameworkCorrelationPair[],
  frameworks: FrameworkCorrelationFramework[]
): ChordData {
  const keys = frameworks.map((f) => f.name);
  const n = keys.length;

  // Initialize matrix with zeros
  const matrix: number[][] = Array(n)
    .fill(null)
    .map(() => Array(n).fill(0));

  // Fill matrix with similarity values (as percentages)
  correlations.forEach(({ framework1, framework2, similarity }) => {
    const i = keys.indexOf(framework1.name);
    const j = keys.indexOf(framework2.name);
    if (i !== -1 && j !== -1) {
      const value = Math.round(similarity * 100);
      matrix[i][j] = value;
      matrix[j][i] = value;
    }
  });

  return { keys, matrix };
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

export function FrameworkCorrelationGraph({
  correlations,
  frameworks,
  variant = 'light',
}: FrameworkCorrelationGraphProps) {
  const isDark = variant === 'dark';

  const { keys, matrix } = useMemo(
    () => transformToChordMatrix(correlations, frameworks),
    [correlations, frameworks]
  );

  // Create a color map for the legend
  const colorMap = useMemo(() => {
    const map: Record<string, string> = {};
    keys.forEach((key, index) => {
      map[key] = FRAMEWORK_COLORS[index % FRAMEWORK_COLORS.length];
    });
    return map;
  }, [keys]);

  if (frameworks.length < 2) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
          Need at least 2 frameworks to show correlation graph
        </p>
      </div>
    );
  }

  // Check if all matrix values are zero (no correlations)
  const hasCorrelations = matrix.some((row) => row.some((val) => val > 0));
  if (!hasCorrelations) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
          No correlations found between frameworks
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Chord Diagram */}
      <div className="h-72">
        <ResponsiveChord
          data={matrix}
          keys={keys}
          margin={{ top: 20, right: 20, bottom: 20, left: 20 }}
          padAngle={0.06}
          innerRadiusRatio={0.9}
          innerRadiusOffset={0.02}
          arcOpacity={1}
          arcBorderWidth={2}
          arcBorderColor={{
            from: 'color',
            modifiers: [['darker', 0.6]],
          }}
          ribbonOpacity={0.6}
          ribbonBorderWidth={1}
          ribbonBorderColor={{
            from: 'color',
            modifiers: [['darker', 0.4]],
          }}
          enableLabel={false}
          colors={FRAMEWORK_COLORS}
          isInteractive={true}
          activeRibbonOpacity={0.9}
          inactiveRibbonOpacity={0.15}
          activeArcOpacity={1}
          inactiveArcOpacity={0.25}
          animate={true}
          motionConfig="gentle"
          arcTooltip={({ arc }) => {
            const framework = frameworks.find((f) => f.name === arc.id);
            return (
              <div
                className={`px-3 py-2 rounded-lg shadow-lg ${
                  isDark
                    ? 'bg-gray-800 border border-gray-600'
                    : 'bg-white border border-gray-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: arc.color }}
                  />
                  <span
                    className={`font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}
                  >
                    {arc.id}
                  </span>
                </div>
                {framework && (
                  <div className={`text-xs mt-1.5 space-y-0.5 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    <div>{framework.controlCount} controls</div>
                    <div>{framework.categoryCount} categories</div>
                  </div>
                )}
              </div>
            );
          }}
          ribbonTooltip={({ ribbon }) => {
            const correlation = findCorrelation(
              correlations,
              ribbon.source.id,
              ribbon.target.id
            );
            return (
              <div
                className={`px-3 py-2 rounded-lg shadow-lg max-w-xs ${
                  isDark
                    ? 'bg-gray-800 border border-gray-600'
                    : 'bg-white border border-gray-200'
                }`}
              >
                {/* Framework pair header */}
                <div className="flex items-center gap-2 mb-2">
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: ribbon.source.color }}
                  />
                  <span
                    className={`font-medium text-sm truncate ${isDark ? 'text-white' : 'text-gray-900'}`}
                  >
                    {ribbon.source.id}
                  </span>
                  <svg
                    className={`w-4 h-4 flex-shrink-0 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                    />
                  </svg>
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: ribbon.target.color }}
                  />
                  <span
                    className={`font-medium text-sm truncate ${isDark ? 'text-white' : 'text-gray-900'}`}
                  >
                    {ribbon.target.id}
                  </span>
                </div>

                {/* Similarity score */}
                <div className={`text-sm mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                  Similarity:{' '}
                  <span className={`font-bold ${
                    ribbon.source.value >= 70
                      ? 'text-green-500'
                      : ribbon.source.value >= 40
                        ? 'text-amber-500'
                        : 'text-gray-500'
                  }`}>
                    {ribbon.source.value}%
                  </span>
                </div>

                {/* Shared categories */}
                {correlation && correlation.sharedCategories.length > 0 && (
                  <div>
                    <div className={`text-xs font-medium mb-1 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                      Shared Categories ({correlation.sharedCategories.length}):
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {correlation.sharedCategories.slice(0, 5).map((cat, i) => (
                        <span
                          key={i}
                          className={`text-xs px-1.5 py-0.5 rounded ${
                            isDark
                              ? 'bg-gray-700 text-gray-300'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {cat.length > 20 ? cat.substring(0, 18) + '...' : cat}
                        </span>
                      ))}
                      {correlation.sharedCategories.length > 5 && (
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded ${
                            isDark
                              ? 'bg-gray-700 text-gray-400'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          +{correlation.sharedCategories.length - 5} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          }}
        />
      </div>

      {/* Framework Legend */}
      <div className={`mt-2 pt-3 border-t ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 justify-center">
          {keys.map((name) => (
            <div key={name} className="flex items-center gap-1.5">
              <div
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: colorMap[name] }}
              />
              <span className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                {name.length > 25 ? name.substring(0, 22) + '...' : name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default FrameworkCorrelationGraph;
