import React, { useState, useMemo, useEffect, useRef } from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faFilter, faMagnifyingGlass, faSort, faSortDown, faSortUp} from '@fortawesome/free-solid-svg-icons';

export type SortDirection = 'asc' | 'desc' | null;

export interface FilterConfig<T> {
  key: string;
  label: string;
  type: 'text' | 'select' | 'multiselect';
  options?: { value: string; label: string }[];
  filterFn?: (item: T, value: any) => boolean;
  getFilterValue?: (item: T) => string;
}

export interface SortableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  sortFn?: (a: T, b: T) => number;
  className?: string;
  filterable?: boolean;
  filterType?: 'text' | 'select';
  filterOptions?: { value: string; label: string }[];
  getFilterValue?: (item: T) => string;
}

interface SortableTableProps<T> {
  data: T[];
  columns: SortableColumn<T>[];
  renderRow: (item: T, index: number) => React.ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  initialSort?: { key: string; direction: SortDirection };
  filters?: FilterConfig<T>[];
  showSearch?: boolean;
  searchPlaceholder?: string;
  searchKeys?: string[];
}

function SortableTable<T>({
  data,
  columns,
  renderRow,
  className = "data-table",
  headerClassName = "",
  bodyClassName = "",
  initialSort,
  filters = [],
  showSearch = false,
  searchPlaceholder = "Search...",
  searchKeys = []
}: SortableTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(initialSort?.key || null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(initialSort?.direction || null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});
  const [columnFilters, setColumnFilters] = useState<Record<string, any>>({});
  const [openFilterColumn, setOpenFilterColumn] = useState<string | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  // Close filter dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (tableRef.current && !tableRef.current.contains(event.target as Node)) {
        setOpenFilterColumn(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSort = (columnKey: string) => {
    const column = columns.find(col => col.key === columnKey);
    if (!column?.sortable) return;

    if (sortKey === columnKey) {
      // Cycle through: asc -> desc -> null
      setSortDirection(prev => {
        if (prev === 'asc') return 'desc';
        if (prev === 'desc') return null;
        return 'asc';
      });
      if (sortDirection === 'desc') {
        setSortKey(null);
      }
    } else {
      setSortKey(columnKey);
      setSortDirection('asc');
    }
  };

  const handleFilterChange = (filterKey: string, value: any) => {
    setFilterValues(prev => ({
      ...prev,
      [filterKey]: value
    }));
  };

  const handleColumnFilterChange = (columnKey: string, value: any) => {
    setColumnFilters(prev => ({
      ...prev,
      [columnKey]: value
    }));
  };

  const filteredAndSortedData = useMemo(() => {
    let filtered = [...data];

    // Apply search filter
    if (showSearch && searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(item => {
        if (searchKeys.length > 0) {
          return searchKeys.some(key => {
            const value = (item as any)[key];
            return value && value.toString().toLowerCase().includes(query);
          });
        }
        // Fallback: search in all string properties
        return Object.values(item as any).some(value =>
          value && typeof value === 'string' && value.toLowerCase().includes(query)
        );
      });
    }

    // Apply custom filters
    filters.forEach(filter => {
      const filterValue = filterValues[filter.key];
      if (filterValue !== undefined && filterValue !== '') {
        if (filter.filterFn) {
          filtered = filtered.filter(item => filter.filterFn!(item, filterValue));
        } else if (filter.getFilterValue) {
          if (filter.type === 'multiselect' && Array.isArray(filterValue)) {
            if (filterValue.length > 0) {
              filtered = filtered.filter(item =>
                filterValue.includes(filter.getFilterValue!(item))
              );
            }
          } else {
            filtered = filtered.filter(item =>
              filter.getFilterValue!(item) === filterValue
            );
          }
        }
      }
    });

    // Apply column filters
    columns.forEach(column => {
      const filterValue = columnFilters[column.key];
      if (column.filterable && filterValue !== undefined && filterValue !== '') {
        if (column.getFilterValue) {
          if (column.filterType === 'text') {
            const query = filterValue.toLowerCase();
            filtered = filtered.filter(item => {
              const value = column.getFilterValue!(item);
              return value && value.toLowerCase().includes(query);
            });
          } else {
            filtered = filtered.filter(item =>
              column.getFilterValue!(item) === filterValue
            );
          }
        }
      }
    });

    // Apply sorting
    if (sortKey && sortDirection) {
      const column = columns.find(col => col.key === sortKey);
      if (column?.sortFn) {
        filtered.sort(column.sortFn);
        if (sortDirection === 'desc') {
          filtered.reverse();
        }
      }
    }

    return filtered;
  }, [data, sortKey, sortDirection, columns, searchQuery, filterValues, filters, showSearch, searchKeys, columnFilters]);

  const getSortIcon = (columnKey: string) => {
    if (sortKey !== columnKey || !sortDirection) {
      return <FontAwesomeIcon icon={faSort} className="ml-1.5 opacity-50" aria-hidden="true"/>;
    }
    return (
      <FontAwesomeIcon icon={sortDirection === 'asc' ? faSortUp : faSortDown}
                       className="ml-1.5 text-weeb-accent-text" aria-hidden="true"/>
    );
  };

  return (
    <div ref={tableRef}>
      {/* Search and Filters */}
      {(showSearch || filters.length > 0) && (
        <div className="px-5 pt-4 mb-3 space-y-4">
          {/* Search Bar */}
          {showSearch && (
            <div className="field-wrap max-w-sm">
              <FontAwesomeIcon icon={faMagnifyingGlass} className="field-icon" aria-hidden="true"/>
              <input
                type="search"
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="field has-icon"
              />
            </div>
          )}

          {/* Filters */}
          {filters.length > 0 && (
            <div className="flex flex-wrap gap-4">
              {filters.map((filter) => (
                <div key={filter.key} className="flex flex-col">
                  <label className="field-label">
                    {filter.label}
                  </label>
                  {filter.type === 'text' && (
                    <input
                      type="text"
                      value={filterValues[filter.key] || ''}
                      onChange={(e) => handleFilterChange(filter.key, e.target.value)}
                      className="field field--sm"
                    />
                  )}
                  {filter.type === 'select' && (
                    <select
                      value={filterValues[filter.key] || ''}
                      onChange={(e) => handleFilterChange(filter.key, e.target.value)}
                      className="field field--sm"
                    >
                      <option value="">All</option>
                      {filter.options?.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {filter.type === 'multiselect' && (
                    <select
                      multiple
                      value={filterValues[filter.key] || []}
                      onChange={(e) => {
                        const values = Array.from(e.target.selectedOptions, option => option.value);
                        handleFilterChange(filter.key, values);
                      }}
                      className="field field--sm"
                      size={Math.min(filter.options?.length || 1, 4)}
                    >
                      {filter.options?.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Results count */}
      {(showSearch || filters.length > 0) && (
        <div className="px-5 pb-3 text-[13px] text-weeb-fg-muted">
          Showing <span className="num text-weeb-fg-secondary">{filteredAndSortedData.length}</span> of <span className="num text-weeb-fg-secondary">{data.length}</span> results
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
      <table className={className}>
        <thead className={headerClassName}>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={`relative ${column.className || ''}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    className={`flex items-center ${column.sortable ? 'cursor-pointer hover:text-weeb-fg transition-colors' : ''}`}
                    onClick={() => column.sortable && handleSort(column.key)}
                  >
                    {column.label}
                    {column.sortable && getSortIcon(column.key)}
                  </div>

                  {column.filterable && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenFilterColumn(openFilterColumn === column.key ? null : column.key);
                        }}
                        aria-label={`Filter ${column.label}`}
                        aria-expanded={openFilterColumn === column.key}
                        className={`w-6 h-6 inline-flex items-center justify-center rounded-weeb-sm transition-colors hover:bg-weeb-surface-hover hover:text-weeb-fg ${
                          columnFilters[column.key] ? 'text-weeb-accent-text' : 'text-weeb-fg-muted'
                        }`}
                      >
                        <FontAwesomeIcon icon={faFilter} className="text-[10px]"/>
                      </button>

                      {openFilterColumn === column.key && (
                        <div className="absolute top-full right-0 mt-1.5 weeb-floating z-50 min-w-[220px] normal-case tracking-normal font-normal">
                          <div className="p-3">
                            {column.filterType === 'text' ? (
                              <input
                                type="text"
                                placeholder={`Filter ${column.label}...`}
                                value={columnFilters[column.key] || ''}
                                onChange={(e) => handleColumnFilterChange(column.key, e.target.value)}
                                className="field field--sm"
                                autoFocus
                              />
                            ) : (
                              <select
                                value={columnFilters[column.key] || ''}
                                onChange={(e) => handleColumnFilterChange(column.key, e.target.value)}
                                className="field field--sm"
                              >
                                <option value="">All</option>
                                {column.filterOptions?.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            )}
                            {columnFilters[column.key] && (
                              <button
                                type="button"
                                onClick={() => handleColumnFilterChange(column.key, '')}
                                className="mt-2 link link--quiet text-xs"
                              >
                                Clear filter
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={bodyClassName}>
          {filteredAndSortedData.map((item, index) => renderRow(item, index))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

export default SortableTable;