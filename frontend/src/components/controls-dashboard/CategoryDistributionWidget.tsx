import type { CategoryDistribution } from '../../types/controlsDashboard';

interface CategoryDistributionWidgetProps {
  categories: CategoryDistribution[] | null;
  total: number;
  loading: boolean;
  variant?: 'light' | 'dark';
}

const CATEGORY_COLORS: Record<string, string> = {
  'Access Control': 'bg-blue-500',
  'Risk Management': 'bg-red-500',
  'Data Protection': 'bg-purple-500',
  'Security': 'bg-orange-500',
  'Governance': 'bg-teal-500',
  'Compliance': 'bg-indigo-500',
  'Privacy': 'bg-pink-500',
  'Audit': 'bg-green-500',
  'Documentation': 'bg-yellow-500',
  'Training': 'bg-cyan-500',
  'Incident Response': 'bg-rose-500',
  'Business Continuity': 'bg-emerald-500',
  'Uncategorized': 'bg-gray-400',
};

function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || 'bg-indigo-500';
}

export function CategoryDistributionWidget({
  categories,
  total,
  loading,
  variant = 'light',
}: CategoryDistributionWidgetProps) {
  const isDark = variant === 'dark';

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-48 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <div className={`h-4 w-24 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse`} />
              <div className={`flex-1 h-4 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse`} />
              <div className={`h-4 w-12 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse`} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const displayCategories = (categories || []).slice(0, 10);

  if (displayCategories.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Category Distribution
        </h3>
        <div className="flex items-center justify-center h-48">
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            No categories available
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-2`}>
        Category Distribution
      </h3>
      <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'} mb-4`}>
        {total} controls across {displayCategories.length} categories
      </p>
      <div className="space-y-3">
        {displayCategories.map((category) => (
          <div key={category.name} className="flex items-center gap-3">
            <div
              className={`w-28 text-sm ${isDark ? 'text-gray-300' : 'text-gray-600'} truncate`}
              title={category.name}
            >
              {category.name}
            </div>
            <div className="flex-1">
              <div
                className={`h-5 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded-full overflow-hidden`}
              >
                <div
                  className={`h-full ${getCategoryColor(category.name)} transition-all duration-500`}
                  style={{ width: `${category.percentage}%` }}
                />
              </div>
            </div>
            <div className={`w-16 text-right text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'} font-medium`}>
              {category.count} ({category.percentage}%)
            </div>
          </div>
        ))}
      </div>
      {categories && categories.length > 10 && (
        <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-4 text-center`}>
          Showing top 10 of {categories.length} categories
        </p>
      )}
    </div>
  );
}

export default CategoryDistributionWidget;
