import React from 'react';
import { Hammer } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
  step: string;
}

export const PlaceholderPage: React.FC<PlaceholderPageProps> = ({ title, step }) => {
  return (
    <div className="bg-white rounded-xl border border-[#E6DDD8] p-8 text-center max-w-xl mx-auto mt-10">
      <div className="w-12 h-12 rounded-xl bg-[#4E342E]/10 text-[#4E342E] flex items-center justify-center mx-auto mb-3">
        <Hammer className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-bold text-[#4E342E]">{title}</h2>
      <p className="text-sm text-[#795548] mt-1">
        Màn hình này sẽ được hoàn thiện ở {step} theo lộ trình.
      </p>
    </div>
  );
};
