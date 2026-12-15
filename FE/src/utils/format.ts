export function formatNumber(value: number | string | null | undefined, maxDecimals = 3): string {
  if (value === null || value === undefined || value === '') return '0';
  const num = typeof value === 'string' ? Number(value) : value;
  if (Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(num);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const parts = value.slice(0, 10).split('-');
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TX_TYPE_LABELS: Record<string, string> = {
  STOCK_IN: 'Nhập kho',
  STOCK_OUT: 'Xuất kho',
  WASTE_OUT: 'Xuất hủy',
  STOCKTAKE: 'Kiểm kê',
  LOAN_OUT: 'Mượn hàng chi nhánh',
  LOAN_RETURN: 'Trả hàng chi nhánh',
};

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const normalized = url.startsWith('/') ? url : `/${url}`;
  const mediaBase = import.meta.env.VITE_MEDIA_BASE_URL || (import.meta.env.DEV ? 'http://localhost:8080' : '');
  return `${mediaBase}${normalized}`;
}
