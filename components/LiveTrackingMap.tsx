
import React, { useState } from 'react';
import { DonorPost, ReceiverRequest, Delivery, Status } from '../types';

interface MapProps {
  donors: DonorPost[];
  receivers: ReceiverRequest[];
  deliveries: Delivery[];
  activeCity: string;
}

export const LiveTrackingMap: React.FC<MapProps> = ({ donors, receivers, deliveries, activeCity }) => {
  const [zoom, setZoom] = useState(1);

  // Helper to normalize coordinates for the map visualization
  // Uses a central point for Mumbai and scales based on zoom level
  const normalize = (lat: number, lng: number) => {
    const centerLat = 19.07;
    const centerLng = 72.87;
    const baseScale = 1000; 
    
    // Calculate relative position (50% is center)
    const y = 50 - (lat - centerLat) * baseScale;
    const x = 50 + (lng - centerLng) * baseScale;
    
    return { x, y };
  };

  const getEntityPos = (id: string) => {
    const donor = donors.find(d => d.id === id);
    if (donor) return normalize(donor.location.lat, donor.location.lng);
    const receiver = receivers.find(r => r.id === id);
    if (receiver) return normalize(receiver.location.lat, receiver.location.lng);
    return { x: 50, y: 50 };
  };

  const handleZoom = (direction: 'in' | 'out') => {
    setZoom(prev => {
      if (direction === 'in') return Math.min(prev + 0.5, 4);
      return Math.max(prev - 0.5, 0.5);
    });
  };

  // Function to calculate point on a Quadratic Bezier curve
  const getBezierPoint = (t: number, p0: {x: number, y: number}, p1: {x: number, y: number}, p2: {x: number, y: number}) => {
    const oneMinusT = 1 - t;
    return {
        x: oneMinusT * oneMinusT * p0.x + 2 * oneMinusT * t * p1.x + t * t * p2.x,
        y: oneMinusT * oneMinusT * p0.y + 2 * oneMinusT * t * p1.y + t * t * p2.y
    };
  };

  return (
    <div className="w-full h-full min-h-[500px] bg-[#0f172a] rounded-[3rem] border border-slate-700 relative overflow-hidden shadow-2xl animate-scaleIn group">
      {/* Grid Background */}
      <div className="absolute inset-0 opacity-20 pointer-events-none">
        <div className="w-full h-full" style={{ 
            backgroundImage: 'linear-gradient(#334155 1px, transparent 1px), linear-gradient(90deg, #334155 1px, transparent 1px)', 
            backgroundSize: '40px 40px' 
        }}></div>
      </div>
      
      {/* Radar Sweep Animation */}
      <div className="absolute inset-0 rounded-full border border-emerald-500/10 animate-pulse pointer-events-none"></div>

      {/* Map Content Container with Zoom Transform */}
      <svg className="w-full h-full relative z-10 transition-transform duration-500 ease-out" style={{ transformOrigin: 'center' }}>
        <g style={{ transform: `scale(${zoom})`, transformOrigin: 'center', transition: 'transform 0.5s ease-out' }}>
            
            {/* Connection Lines for Deliveries */}
            {deliveries.map(d => {
                const start = getEntityPos(d.donorId);
                const end = getEntityPos(d.receiverId);
                const isMoving = d.status === Status.IN_TRANSIT;
                
                // Calculate Control Point for Curve (Simulating a road turn)
                // We create an offset perpendicular to the straight line
                const midX = (start.x + end.x) / 2;
                const midY = (start.y + end.y) / 2;
                const controlPoint = { x: midX + (end.y - start.y) * 0.2, y: midY - (end.x - start.x) * 0.2 };

                // Calculate truck position based on progress along the curve
                const truckPos = getBezierPoint(d.progress / 100, start, controlPoint, end);
                
                // SVG Path Data for the full route
                const pathData = `M ${start.x} ${start.y} Q ${controlPoint.x} ${controlPoint.y} ${end.x} ${end.y}`;

                return (
                    <g key={d.id}>
                        {/* Shadow/Outline Route Line (The "Road") */}
                        <path 
                            d={pathData} 
                            stroke="#1e293b" 
                            strokeWidth={8 / zoom} 
                            fill="none" 
                            strokeLinecap="round"
                        />
                        {/* Main Route Line (Greyed out path) */}
                        <path 
                            d={pathData} 
                            stroke="#475569" 
                            strokeWidth={3 / zoom} 
                            fill="none" 
                            strokeDasharray="4,4"
                            className="opacity-50"
                        />
                        
                        {/* Active Progress Line (Colored path tracked by car) */}
                        {isMoving && (
                             <path 
                                d={pathData} 
                                stroke="#E55A1D" 
                                strokeWidth={3 / zoom} 
                                fill="none" 
                                strokeDasharray={`${d.progress * 3} 1000`} // Hacky dashoffset animation
                                pathLength={100}
                             />
                        )}

                        {/* Truck Icon */}
                        {isMoving && (
                            <g transform={`translate(0, 0)`}> 
                                <foreignObject x={`${truckPos.x}%`} y={`${truckPos.y}%`} width="60" height="60" style={{ overflow: 'visible' }}>
                                    <div className="transform -translate-x-1/2 -translate-y-1/2 transition-transform duration-300" style={{ transform: `scale(${1/zoom}) translate(-50%, -50%)` }}>
                                        {/* Car Shadow */}
                                        <div className="absolute top-2 left-0 w-full h-full bg-black/50 blur-sm rounded-full transform scale-75"></div>
                                        {/* Car Body */}
                                        <div className="relative w-10 h-10 bg-white text-[#E55A1D] rounded-full flex items-center justify-center shadow-xl border-2 border-[#E55A1D] z-10">
                                            <i className="fas fa-car-side text-sm transform -scale-x-100"></i>
                                        </div>
                                        {/* Pulse Effect */}
                                        <div className="absolute top-0 left-0 w-10 h-10 border-2 border-[#E55A1D] rounded-full animate-ping opacity-75"></div>
                                    </div>
                                </foreignObject>
                            </g>
                        )}
                    </g>
                );
            })}

            {/* Donors (Green Nodes) */}
            {donors.map(d => {
                const pos = normalize(d.location.lat, d.location.lng);
                return (
                    <g key={d.id} className="cursor-pointer group/marker">
                        {/* Outer Glow */}
                        <circle cx={`${pos.x}%`} cy={`${pos.y}%`} r={12 / zoom} fill="#10b981" className="opacity-20 animate-pulse" />
                        {/* Inner Dot */}
                        <circle cx={`${pos.x}%`} cy={`${pos.y}%`} r={5 / zoom} fill="#10b981" className="stroke-white stroke-2" />
                        
                        <foreignObject x={`${pos.x}%`} y={`${pos.y}%`} width="150" height="60" style={{ overflow: 'visible' }}>
                            <div className="transform -translate-x-1/2 translate-y-4 opacity-0 group-hover/marker:opacity-100 transition-opacity duration-300 pointer-events-none">
                                <div className="bg-[#0f172a] text-white px-3 py-2 rounded-xl text-[9px] font-bold shadow-2xl border border-white/10 whitespace-nowrap flex flex-col items-center" style={{ transform: `scale(${Math.max(0.5, 1/zoom)})` }}>
                                    <span className="text-emerald-400 mb-0.5">PICKUP</span>
                                    {d.donorName}
                                </div>
                            </div>
                        </foreignObject>
                    </g>
                );
            })}

            {/* Receivers (Red Nodes) */}
            {receivers.map(r => {
                const pos = normalize(r.location.lat, r.location.lng);
                return (
                    <g key={r.id} className="cursor-pointer group/marker">
                        <circle cx={`${pos.x}%`} cy={`${pos.y}%`} r={12 / zoom} fill="#f43f5e" className="opacity-20 animate-pulse" />
                        <circle cx={`${pos.x}%`} cy={`${pos.y}%`} r={5 / zoom} fill="#f43f5e" className="stroke-white stroke-2" />
                        
                        <foreignObject x={`${pos.x}%`} y={`${pos.y}%`} width="150" height="60" style={{ overflow: 'visible' }}>
                            <div className="transform -translate-x-1/2 translate-y-4 opacity-0 group-hover/marker:opacity-100 transition-opacity duration-300 pointer-events-none">
                                <div className="bg-[#0f172a] text-white px-3 py-2 rounded-xl text-[9px] font-bold shadow-2xl border border-white/10 whitespace-nowrap flex flex-col items-center" style={{ transform: `scale(${Math.max(0.5, 1/zoom)})` }}>
                                    <span className="text-rose-400 mb-0.5">DROP OFF</span>
                                    {r.receiverName}
                                </div>
                            </div>
                        </foreignObject>
                    </g>
                );
            })}
        </g>
      </svg>
      
      {/* Zoom Controls */}
      <div className="absolute top-6 left-6 flex flex-col gap-2 z-20">
        <button onClick={() => handleZoom('in')} className="w-10 h-10 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white rounded-xl flex items-center justify-center transition-colors border border-white/10 shadow-lg">
            <i className="fas fa-plus text-xs"></i>
        </button>
        <button onClick={() => handleZoom('out')} className="w-10 h-10 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white rounded-xl flex items-center justify-center transition-colors border border-white/10 shadow-lg">
            <i className="fas fa-minus text-xs"></i>
        </button>
      </div>

      {/* Legend */}
      <div className="absolute bottom-6 left-6 bg-black/60 backdrop-blur-xl p-5 rounded-3xl border border-white/10 text-white z-20 shadow-2xl">
        <h4 className="text-[9px] font-black uppercase tracking-widest mb-3 text-slate-400">Live Grid: {activeCity}</h4>
        <div className="space-y-3">
            <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                <span className="text-[10px] font-bold tracking-wide">Pickup Point</span>
            </div>
            <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 bg-rose-500 rounded-full shadow-[0_0_10px_rgba(244,63,94,0.5)]"></div>
                <span className="text-[10px] font-bold tracking-wide">Drop Location</span>
            </div>
            <div className="flex items-center gap-3">
                <div className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E55A1D] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#E55A1D]"></span>
                </div>
                <span className="text-[10px] font-bold tracking-wide">Active Fleet</span>
            </div>
        </div>
      </div>
    </div>
  );
};
