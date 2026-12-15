import React from 'react';

export const TableRowsSkeleton: React.FC<{ cols: number; rows?: number }> = ({
  cols,
  rows = 5,
}) => (
  <>
    {Array.from({ length: rows }).map((_, rIdx) => (
      <tr key={rIdx} className="animate-pulse">
        {Array.from({ length: cols }).map((__, cIdx) => (
          <td key={cIdx} className="px-4 py-3.5">
            <div className="h-3.5 bg-[#EFE8E3] rounded-full w-4/5" />
          </td>
        ))}
      </tr>
    ))}
  </>
);

export const CardsSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="space-y-2.5">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="bg-white rounded-2xl border border-[#EAE2DC] p-4 space-y-2.5 animate-pulse"
      >
        <div className="h-4 bg-[#EFE8E3] rounded-full w-1/3" />
        <div className="h-3 bg-[#F3ECE6] rounded-full w-2/3" />
        <div className="h-10 bg-[#FAF6F2] rounded-xl w-full" />
      </div>
    ))}
  </div>
);
