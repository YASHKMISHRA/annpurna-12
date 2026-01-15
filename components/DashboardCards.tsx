
import React from 'react';

interface CardProps {
  title: string;
  value: string | number;
  icon: string;
  color: string;
}

export const MetricCard: React.FC<CardProps> = ({ title, value, icon, color }) => (
  <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex items-center space-x-3">
    <div className={`${color} w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm shrink-0 shadow-sm`}>
      <i className={`fas ${icon}`}></i>
    </div>
    <div className="min-w-0">
      <p className="text-[8px] text-slate-400 font-black uppercase tracking-widest truncate">{title}</p>
      <h3 className="text-sm font-black text-slate-900 leading-tight">{value}</h3>
    </div>
  </div>
);
