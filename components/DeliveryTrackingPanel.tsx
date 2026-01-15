
import React from 'react';
import { Delivery, Status } from '../types';

interface PanelProps {
  delivery: Delivery;
  onClose: () => void;
}

export const DeliveryTrackingPanel: React.FC<PanelProps> = ({ delivery, onClose }) => {
  return (
    <div className="absolute top-6 right-6 z-20 w-96 bg-white/95 backdrop-blur-xl rounded-[2.5rem] shadow-2xl border border-white/20 overflow-hidden animate-slideIn">
      {/* Header */}
      <div className="bg-[#0f172a] p-6 text-white relative">
        <button onClick={onClose} className="absolute top-6 right-6 w-8 h-8 flex items-center justify-center bg-white/10 rounded-full hover:bg-white/20 transition-all">
          <i className="fas fa-times"></i>
        </button>
        <div className="flex items-center gap-4 mb-4">
          <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
             <i className="fas fa-box-open text-xl"></i>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Order Status</p>
            <h3 className="text-xl font-black uppercase tracking-tighter">{delivery.status}</h3>
          </div>
        </div>
        
        {/* Progress Bar */}
        <div className="relative pt-4 pb-2">
            <div className="flex justify-between text-[9px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                <span>Pickup</span>
                <span>Drop</span>
            </div>
            <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-[#E55A1D] rounded-full transition-all duration-1000" style={{ width: `${delivery.progress}%` }}></div>
            </div>
            <div className="mt-2 text-center">
                <span className="inline-block bg-[#E55A1D] text-white text-[9px] font-black px-2 py-1 rounded-md">
                    ETA: {delivery.eta}
                </span>
            </div>
        </div>
      </div>

      {/* Driver Info */}
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-slate-100 rounded-full flex items-center justify-center text-slate-300 border-2 border-white shadow-lg">
                <i className="fas fa-user text-2xl"></i>
            </div>
            <div className="flex-1">
                <h4 className="font-black text-[#0f172a] uppercase">{delivery.driverName || "Assigning Driver..."}</h4>
                <div className="flex items-center gap-2 text-xs">
                    <span className="text-amber-500"><i className="fas fa-star"></i> {delivery.driverRating?.toFixed(1) || 4.8}</span>
                    <span className="text-slate-300">•</span>
                    <span className="font-bold text-slate-500">{delivery.vehicleNumber || "MH-02-CX-2024"}</span>
                </div>
            </div>
            <a href={`tel:${delivery.phone}`} className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center hover:bg-emerald-100 transition-colors">
                <i className="fas fa-phone"></i>
            </a>
        </div>

        {/* OTP Section */}
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 flex justify-between items-center">
            <div>
                <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Secure OTP</p>
                <p className="text-2xl font-black text-[#0f172a] tracking-widest">{delivery.otp || "8921"}</p>
            </div>
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-900 shadow-sm">
                <i className="fas fa-key"></i>
            </div>
        </div>

        {/* Timeline */}
        <div className="relative pl-4 space-y-6 border-l-2 border-slate-100 ml-2">
            <div className="relative">
                <div className="absolute -left-[21px] top-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white shadow-sm"></div>
                <p className="text-[9px] font-black uppercase text-emerald-600 tracking-widest mb-0.5">Completed</p>
                <p className="text-xs font-bold text-slate-600">Order Picked Up</p>
            </div>
            <div className="relative">
                <div className={`absolute -left-[21px] top-1 w-3 h-3 rounded-full border-2 border-white shadow-sm ${delivery.progress > 50 ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                <p className={`text-[9px] font-black uppercase tracking-widest mb-0.5 ${delivery.progress > 50 ? 'text-emerald-600' : 'text-slate-400'}`}>In Transit</p>
                <p className="text-xs font-bold text-slate-600">On the way to Shelter</p>
            </div>
            <div className="relative">
                <div className="absolute -left-[21px] top-1 w-3 h-3 bg-slate-300 rounded-full border-2 border-white shadow-sm"></div>
                <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest mb-0.5">Pending</p>
                <p className="text-xs font-bold text-slate-600">Delivery Confirmation</p>
            </div>
        </div>
      </div>
    </div>
  );
};
