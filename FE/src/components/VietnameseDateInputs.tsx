import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';

interface MonthInputProps {
  value: string; // YYYY-MM
  onChange: (value: string) => void;
  className?: string;
}

export const VietnameseMonthInput: React.FC<MonthInputProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const [yStr, mStr] = (value || new Date().toISOString().slice(0, 7)).split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || new Date().getMonth() + 1;

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 7 }, (_, i) => currentYear - 3 + i);
  if (!years.includes(year)) years.push(year);
  years.sort((a, b) => a - b);

  return (
    <div
      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#DDD3CC] bg-white text-xs font-semibold text-[#2D1E1B] ${className}`}
    >
      <Calendar className="w-3.5 h-3.5 text-[#795548] shrink-0 mr-0.5" />
      <select
        aria-label="Chọn tháng"
        value={month}
        onChange={(e) => {
          const mm = String(Number(e.target.value)).padStart(2, '0');
          onChange(`${year}-${mm}`);
        }}
        className="bg-transparent focus:outline-none cursor-pointer pr-0.5"
      >
        {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
          <option key={m} value={m}>
            Tháng {m}
          </option>
        ))}
      </select>
      <span className="text-[#8D6E63]">/</span>
      <select
        aria-label="Chọn năm"
        value={year}
        onChange={(e) => {
          const mm = String(month).padStart(2, '0');
          onChange(`${e.target.value}-${mm}`);
        }}
        className="bg-transparent focus:outline-none cursor-pointer"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
};

interface DateInputProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
}

export const VietnameseDateInput: React.FC<DateInputProps> = ({
  value,
  onChange,
  className = '',
  required = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const formatted = (() => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Chọn ngày';
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  })();

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
      } else {
        el.focus();
        el.click();
      }
    } catch {
      el.focus();
    }
  };

  return (
    <div
      onClick={openPicker}
      className={`relative inline-flex items-center justify-between gap-2 px-3.5 py-2 border border-[#DDD3CC] bg-white text-xs font-medium text-[#2D1E1B] cursor-pointer select-none ${
        className || 'rounded-full'
      }`}
    >
      <span className="tabular-nums">{formatted}</span>
      <Calendar className="w-3.5 h-3.5 text-[#795548] shrink-0" />
      <input
        ref={inputRef}
        type="date"
        lang="vi"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Chọn ngày"
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};
