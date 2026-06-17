import { ReactNode, useMemo } from "react";
import { List, type RowComponentProps } from "react-window";

/**
 * Phase 7 — Reusable virtualization wrapper for long lists.
 * Plain render when items.length < threshold; react-window v2 List otherwise.
 */

interface VirtualizedListProps<T> {
  items: T[];
  rowHeight?: number;
  renderRow: (item: T, index: number) => ReactNode;
  getKey: (item: T, index: number) => string | number;
  height?: number;
  threshold?: number;
  className?: string;
  emptyState?: ReactNode;
}

interface RowExtraProps<T> {
  items: T[];
  renderRow: (item: T, index: number) => ReactNode;
  getKey: (item: T, index: number) => string | number;
}

function VirtualRow<T>(props: RowComponentProps<RowExtraProps<T>>) {
  const { index, style, items, renderRow, getKey } = props;
  const item = items[index];
  return (
    <div style={style} key={getKey(item, index)}>
      {renderRow(item, index)}
    </div>
  );
}

export function VirtualizedList<T>({
  items,
  rowHeight = 140,
  renderRow,
  getKey,
  height = 600,
  threshold = 100,
  className,
  emptyState,
}: VirtualizedListProps<T>) {
  const rowProps = useMemo(
    () => ({ items, renderRow, getKey }),
    [items, renderRow, getKey],
  );

  if (items.length === 0) return <>{emptyState ?? null}</>;

  if (items.length < threshold) {
    return (
      <div className={className}>
        {items.map((it, i) => (
          <div key={getKey(it, i)}>{renderRow(it, i)}</div>
        ))}
      </div>
    );
  }

  return (
    <div className={className} style={{ height }}>
      <List
        rowCount={items.length}
        rowHeight={rowHeight}
        rowComponent={VirtualRow<T>}
        rowProps={rowProps}
        overscanCount={6}
      />
    </div>
  );
}
