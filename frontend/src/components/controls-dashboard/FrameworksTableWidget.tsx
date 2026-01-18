import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { FrameworkSummary } from '../../types/controlsDashboard';

interface FrameworksTableWidgetProps {
  frameworks: FrameworkSummary[] | null;
  loading: boolean;
  variant?: 'light' | 'dark';
  linkPrefix?: string;
}

type SortField = 'name' | 'controlCount' | 'createdAt';
type SortOrder = 'asc' | 'desc';

export function FrameworksTableWidget({
  frameworks,
  loading,
  variant = 'light',
  linkPrefix = '/control-extraction',
}: FrameworksTableWidgetProps) {
  const isDark = variant === 'dark';
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const sortedFrameworks = [...(frameworks || [])].sort((a, b) => {
    let comparison = 0;
    switch (sortField) {
      case 'name':
        comparison = a.name.localeCompare(b.name);
        break;
      case 'controlCount':
        comparison = a.controlCount - b.controlCount;
        break;
      case 'createdAt':
        comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        break;
    }
    return sortOrder === 'asc' ? comparison : -comparison;
  });

  if (loading) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <div className={`h-5 w-32 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded animate-pulse mb-4`} />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`h-12 ${isDark ? 'bg-gray-700' : 'bg-gray-100'} rounded animate-pulse`} />
          ))}
        </div>
      </div>
    );
  }

  if (!frameworks || frameworks.length === 0) {
    return (
      <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'} mb-4`}>
          Frameworks
        </h3>
        <div className="flex items-center justify-center h-32">
          <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            No frameworks available
          </p>
        </div>
      </div>
    );
  }

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) {
      return (
        <svg className="w-4 h-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      );
    }
    return sortOrder === 'asc' ? (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    ) : (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    );
  };

  return (
    <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>
          Frameworks
        </h3>
        <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
          {frameworks.length} total
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className={`text-left text-xs font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'} uppercase tracking-wider`}>
              <th className="pb-3 pr-4">
                <button
                  onClick={() => handleSort('name')}
                  className="flex items-center gap-1 hover:text-gray-300"
                >
                  Name
                  <SortIcon field="name" />
                </button>
              </th>
              <th className="pb-3 pr-4">Version</th>
              <th className="pb-3 pr-4">
                <button
                  onClick={() => handleSort('controlCount')}
                  className="flex items-center gap-1 hover:text-gray-300"
                >
                  Controls
                  <SortIcon field="controlCount" />
                </button>
              </th>
              <th className="pb-3 pr-4">Status</th>
              <th className="pb-3">
                <button
                  onClick={() => handleSort('createdAt')}
                  className="flex items-center gap-1 hover:text-gray-300"
                >
                  Created
                  <SortIcon field="createdAt" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {sortedFrameworks.slice(0, 10).map((framework) => (
              <tr key={framework.id} className={`${isDark ? 'hover:bg-gray-700/50' : 'hover:bg-gray-50'}`}>
                <td className="py-3 pr-4">
                  <Link
                    to={`${linkPrefix}?framework=${framework.slug}`}
                    className={`font-medium ${isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-500'}`}
                  >
                    {framework.name}
                  </Link>
                </td>
                <td className={`py-3 pr-4 text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  {framework.version}
                </td>
                <td className={`py-3 pr-4 text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                  {framework.controlCount}
                </td>
                <td className="py-3 pr-4">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                      framework.isActive
                        ? isDark ? 'bg-green-900/30 text-green-400' : 'bg-green-100 text-green-800'
                        : isDark ? 'bg-gray-700 text-gray-400' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {framework.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className={`py-3 text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  {new Date(framework.createdAt).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sortedFrameworks.length > 10 && (
        <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} mt-3 text-center`}>
          Showing 10 of {sortedFrameworks.length} frameworks
        </p>
      )}
    </div>
  );
}

export default FrameworksTableWidget;
