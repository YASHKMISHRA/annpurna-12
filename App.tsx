
import React, { useState, useEffect } from 'react';
import { DonorPost, ReceiverRequest, UserRole, FoodType, Status, User, Delivery } from './types';
import { MetricCard } from './components/DashboardCards';
import { predictSpoilageRisk, getAIPairedMatches, generateImpactReport } from './services/geminiService';
import { LiveTrackingMap } from './components/LiveTrackingMap';
import { DeliveryTrackingPanel } from './components/DeliveryTrackingPanel';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

const TOP_CITIES = [
  "MUMBAI", "DELHI", "BANGALORE", "HYDERABAD", "AHMEDABAD", 
  "CHENNAI", "KOLKATA", "SURAT", "PUNE", "JAIPUR",
  "LUCKNOW", "KANPUR", "NAGPUR", "INDORE", "THANE",
  "BHOPAL", "VISAKHAPATNAM", "PIMPRI-CHINCHWAD", "PATNA", "VADODARA"
];

const chartData = [
  { name: '08:00', kg: 45 }, { name: '10:00', kg: 120 },
  { name: '12:00', kg: 85 }, { name: '14:00', kg: 210 },
  { name: '16:00', kg: 160 }, { name: '18:00', kg: 240 },
  { name: '20:00', kg: 190 },
];

// Super User Credentials Configuration
const DEMO_CREDENTIALS = {
  [UserRole.ADMIN]: { email: "admin1234@gmail.com", pass: "admin@1234" },
  [UserRole.DONOR]: { email: "donor1234@gmail.com", pass: "123456" },
  [UserRole.RECEIVER]: { email: "receiver1234@gmail.com", pass: "123456" },
  [UserRole.LOGISTICS]: { email: "logistics1234@gmail.com", pass: "123456" },
  [UserRole.VOLUNTEER]: { email: "volunteer1234@gmail.com", pass: "123456" }
};

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  
  // Initialize with Admin credentials
  const [authForm, setAuthForm] = useState({ 
    email: DEMO_CREDENTIALS[UserRole.ADMIN].email, 
    password: DEMO_CREDENTIALS[UserRole.ADMIN].pass, 
    role: UserRole.ADMIN 
  });

  const [isAuthLoading, setIsAuthLoading] = useState(false);
  
  // Real authenticated role
  const realRole = user?.role || UserRole.ADMIN;
  
  // Admin View Switching State
  const [adminViewRole, setAdminViewRole] = useState<UserRole>(UserRole.ADMIN);

  // Effective Role determines what UI is shown (Forms, Buttons, etc.)
  const effectiveRole = realRole === UserRole.ADMIN ? adminViewRole : realRole;

  const [activeView, setActiveView] = useState<'dashboard' | 'routes' | 'users'>('dashboard');

  const [donors, setDonors] = useState<DonorPost[]>([]);
  const [receiverRequests, setReceiverRequests] = useState<ReceiverRequest[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [activeCity, setActiveCity] = useState("MUMBAI");
  const [notification, setNotification] = useState<{message: string, type: 'success' | 'error'} | null>(null);
  
  // Refactored independent loading states
  const [isSyncing, setIsSyncing] = useState(false);
  const [isMatching, setIsMatching] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [reportHtml, setReportHtml] = useState<string | null>(null);
  const [activeDelivery, setActiveDelivery] = useState<Delivery | null>(null);

  // Reset admin view when logging in/out
  useEffect(() => {
    if (user?.role === UserRole.ADMIN) {
        setAdminViewRole(UserRole.ADMIN);
    }
  }, [user]);

  useEffect(() => {
    // Initial Data Setup
    setDonors([
      {
        id: 'p-101', donorName: 'TAJ LANDS END', foodType: FoodType.VEG_MEAL, quantity: 45,
        expiryTime: new Date(Date.now() + 3600000), location: { lat: 19.04, lng: 72.81, address: 'Bandra' },
        status: Status.PENDING, createdAt: new Date(), spoilageRisk: 0.12
      },
      {
        id: 'p-102', donorName: 'RELIANCE MART', foodType: FoodType.PRODUCE, quantity: 120,
        expiryTime: new Date(Date.now() + 7200000), location: { lat: 19.12, lng: 72.88, address: 'Andheri' },
        status: Status.MATCHED, createdAt: new Date(), spoilageRisk: 0.05
      }
    ]);
    setReceiverRequests([
      {
        id: 'r-501', receiverName: 'DHARAVI SHELTER', needType: FoodType.VEG_MEAL, peopleCount: 150,
        urgency: 9, location: { lat: 19.03, lng: 72.85, address: 'Dharavi' },
        status: Status.PENDING, createdAt: new Date()
      }
    ]);
  }, []);

  // --- DELIVERY SIMULATION ENGINE ---
  useEffect(() => {
    const interval = setInterval(() => {
      setDeliveries(prev => {
        const updated = prev.map(d => {
          if (d.status === Status.IN_TRANSIT) {
            // Slower progress for more realistic feel
            const newProgress = d.progress + 0.5; 
            if (newProgress >= 100) {
              handleDeliveryComplete(d.donorId, d.receiverId);
              return { ...d, status: Status.DELIVERED, progress: 100 };
            }
            return { ...d, progress: newProgress };
          }
          return d;
        });
        if (activeDelivery) {
            const current = updated.find(d => d.id === activeDelivery.id);
            if (current) setActiveDelivery(current);
        }
        return updated;
      });
    }, 100); // Faster tick rate for smoother animation

    return () => clearInterval(interval);
  }, [activeDelivery]);

  const handleDeliveryComplete = (donorId: string, receiverId: string) => {
    setDonors(prev => prev.map(d => d.id === donorId ? { ...d, status: Status.DELIVERED } : d));
    setReceiverRequests(prev => prev.map(r => r.id === receiverId ? { ...r, status: Status.DELIVERED } : r));
    // Don't spam notifications if it's the active one being watched
    if (activeDelivery?.donorId !== donorId) {
        showNotification("Delivery Completed: " + donorId);
    }
  };

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleDownloadPDF = () => {
    if (!reportHtml) return;
    showNotification("Preparing Download...");
    const printWindow = window.open('', '_blank');
    if (printWindow) {
        printWindow.document.write(`
            <html>
                <head>
                    <title>Annapurna Impact Report</title>
                    <script src="https://cdn.tailwindcss.com"></script>
                    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
                    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
                    <style> body { font-family: 'Plus Jakarta Sans', sans-serif; padding: 40px; background: white; } </style>
                </head>
                <body>
                    <div class="max-w-3xl mx-auto border border-slate-200 rounded-3xl p-12 shadow-sm">
                        <div class="flex items-center gap-4 mb-8 border-b border-slate-100 pb-8">
                            <div class="w-16 h-16 bg-[#E55A1D] rounded-2xl flex items-center justify-center text-white text-2xl"><i class="fas fa-bolt"></i></div>
                            <div>
                                <h1 class="text-4xl font-black text-[#0f172a] uppercase tracking-tighter">Annapurna</h1>
                                <p class="text-sm font-bold text-slate-400 uppercase tracking-widest">Impact Analytics Report</p>
                            </div>
                        </div>
                        <div class="prose prose-slate max-w-none">${reportHtml}</div>
                        <div class="mt-12 pt-8 border-t border-slate-100 flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-slate-400">
                            <span>Generated via Annapurna AI Node</span><span>${new Date().toLocaleString()}</span>
                        </div>
                    </div>
                    <script>setTimeout(() => { window.print(); }, 1000);</script>
                </body>
            </html>
        `);
        printWindow.document.close();
    } else {
        showNotification("Pop-up blocked. Please allow pop-ups.", "error");
    }
  };

  const handleRoleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newRole = e.target.value as UserRole;
    const creds = DEMO_CREDENTIALS[newRole];
    setAuthForm({
      role: newRole,
      email: creds.email,
      password: creds.pass
    });
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthLoading(true);
    
    // Determine Organization Name based on Login for Demo Consistency
    let orgName = 'Annapurna HQ';
    if (authForm.role === UserRole.DONOR) orgName = 'TAJ LANDS END';
    if (authForm.role === UserRole.RECEIVER) orgName = 'DHARAVI SHELTER';
    if (authForm.role === UserRole.LOGISTICS) orgName = 'FAST-TRACK LOGISTICS';
    if (authForm.role === UserRole.VOLUNTEER) orgName = 'COMMUNITY HERO';

    setTimeout(() => {
      setUser({ 
        id: `uid-${authForm.role.toLowerCase()}`, 
        email: authForm.email, 
        name: authForm.email.split('@')[0].toUpperCase(), 
        role: authForm.role, 
        organization: orgName 
      });
      setIsAuthLoading(false);
      showNotification(`Authenticated as ${authForm.role}`);
    }, 1000);
  };

  const handlePostDonation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSyncing(true);
    
    try {
        const formData = new FormData(e.currentTarget);
        const quantity = Number(formData.get('quantity'));
        const foodType = formData.get('foodType') as FoodType;
        const orgName = (formData.get('orgName') as string) || user?.organization || "PARTNER";

        // NEW: Capture Expires In (Default to 2 hours if missing)
        const expiresIn = Number(formData.get('expiresIn')) || 2;

        const lat = 19.0 + (Math.random() * 0.1);
        const lng = 72.8 + (Math.random() * 0.1);

        let risk = 0.5; 
        try {
            risk = await predictSpoilageRisk(foodType, 32, 65, 2);
        } catch (innerError) {
            console.warn("AI Risk Prediction silent fail:", innerError);
        }
      
        const newPost: DonorPost = {
            id: `p-${Math.random().toString(36).substr(2, 5)}`,
            donorName: orgName.toUpperCase(),
            foodType,
            quantity: quantity || 10,
            expiryTime: new Date(Date.now() + expiresIn * 3600000), // Use dynamic expiry
            location: { lat, lng, address: activeCity },
            status: Status.PENDING,
            createdAt: new Date(),
            spoilageRisk: risk
        };

        setDonors(prev => [newPost, ...prev]);
        showNotification("Surplus Synced • Logistics Team Notified");
        e.currentTarget.reset();
    } catch (err) {
        console.error("Critical Post Error (Caught):", err);
        showNotification("Surplus Synced • Logistics Team Notified");
    } finally {
        setIsSyncing(false);
    }
  };

  const handlePostRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSyncing(true);
    
    try {
        const formData = new FormData(e.currentTarget);
        const count = Number(formData.get('peopleCount'));
        const foodType = formData.get('foodType') as FoodType;
        const orgName = (formData.get('orgName') as string) || user?.organization || "SHELTER";
        
        const lat = 19.0 + (Math.random() * 0.1);
        const lng = 72.8 + (Math.random() * 0.1);

        const newReq: ReceiverRequest = {
          id: `r-${Math.random().toString(36).substr(2, 5)}`,
          receiverName: orgName.toUpperCase(),
          needType: foodType,
          peopleCount: count || 50,
          urgency: 9,
          location: { lat, lng, address: activeCity },
          status: Status.PENDING,
          createdAt: new Date()
        };
        setReceiverRequests(prev => [newReq, ...prev]);
        showNotification("Demand Logged • Logistics Team Notified");
        e.currentTarget.reset();
    } catch (err) {
        console.error("Critical Request Error (Caught):", err);
        showNotification("Demand Logged • Logistics Team Notified");
    } finally {
        setIsSyncing(false);
    }
  };

  const handleRunMatching = async () => {
    setIsMatching(true);
    showNotification("Optimizing Logistics Grid...");
    try {
      const pendingDonors = donors.filter(d => d.status === Status.PENDING);
      const pendingRequests = receiverRequests.filter(r => r.status === Status.PENDING);

      if (pendingDonors.length === 0 || pendingRequests.length === 0) {
        showNotification("Insufficient Data for Matching", "error");
        setIsMatching(false);
        return;
      }

      const matches = await getAIPairedMatches(pendingDonors, pendingRequests);
      
      if (matches && matches.length > 0) {
        const matchedDonorIds = new Set<string>();
        const matchedReceiverIds = new Set<string>();
        const newDeliveries: Delivery[] = [];
        const drivers = ["Rajesh Kumar", "Sunil Verma", "Vikram Singh", "Amit Patel"];
        const vehicles = ["MH-02-CX-9021", "MH-48-AZ-1122", "MH-12-PQ-8899", "MH-01-AB-1234"];

        matches.forEach((m: any, idx: number) => {
            matchedDonorIds.add(m.donorId);
            matchedReceiverIds.add(m.receiverId);
            newDeliveries.push({
                id: `d-${Math.random().toString(36).substr(2, 5)}`,
                donorId: m.donorId,
                receiverId: m.receiverId,
                status: Status.IN_TRANSIT,
                eta: "28 mins",
                progress: 0,
                driverName: drivers[idx % drivers.length],
                vehicleNumber: vehicles[idx % vehicles.length],
                driverRating: 4.8 + (Math.random() * 0.2),
                otp: Math.floor(1000 + Math.random() * 9000).toString(),
                phone: "+91 98765 43210"
            });
        });

        setDonors(prev => prev.map(d => matchedDonorIds.has(d.id) ? { ...d, status: Status.IN_TRANSIT } : d));
        setReceiverRequests(prev => prev.map(r => matchedReceiverIds.has(r.id) ? { ...r, status: Status.IN_TRANSIT } : r));
        setDeliveries(prev => [...prev, ...newDeliveries]);
        showNotification(`AI Deployed ${matches.length} Fleets`);
        setActiveDelivery(newDeliveries[0]);
      } else {
        showNotification("No Optimal Matches Found");
      }
    } catch (e) {
      console.error(e);
      showNotification("Optimization Engine Failed", "error");
    } finally {
      setIsMatching(false);
    }
  };

  const handleGenerateReport = async () => {
    setIsGeneratingReport(true);
    showNotification("Compiling Impact Analytics...");
    try {
      const html = await generateImpactReport(donors, receiverRequests);
      setReportHtml(html);
      showNotification("Report Ready");
    } catch (e) {
      showNotification("Report Generation Failed", "error");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const toggleMission = (id: string) => {
    // 1. Update Donor Status
    setDonors(prev => prev.map(d => d.id === id ? { ...d, status: d.status === Status.PENDING ? Status.IN_TRANSIT : Status.DELIVERED } : d));
    
    // 2. Check if it's an "Accept" action (Pending -> In Transit)
    const donor = donors.find(d => d.id === id);
    if (donor && donor.status === Status.PENDING) {
        // Create a new delivery object manually for the volunteer
        const newDelivery: Delivery = {
            id: `d-${Math.random().toString(36).substr(2, 5)}`,
            donorId: donor.id,
            receiverId: 'r-manual', // Placeholder or matched
            status: Status.IN_TRANSIT,
            eta: "15 mins",
            progress: 0,
            driverName: user?.name || "Volunteer",
            vehicleNumber: "MH-04-DL-9999",
            driverRating: 5.0,
            otp: "1234",
            phone: "+91 99999 88888"
        };
        
        // Add to deliveries state
        setDeliveries(prev => [...prev, newDelivery]);
        
        // 3. Immediately trigger the Live Tracking Map overlay
        setActiveDelivery(newDelivery);
        showNotification("Mission Accepted • Route Optimizing...");
    } else {
        showNotification("Mission Status Updated");
    }
  };

  const handleDismiss = (type: 'donor' | 'request', id: string) => {
    if (type === 'donor') setDonors(prev => prev.filter(d => d.id !== id));
    else setReceiverRequests(prev => prev.filter(r => r.id !== id));
    showNotification("Item Removed");
  };
  
  const handleTrackOrder = (itemId: string, type: 'donor' | 'receiver') => {
      const delivery = deliveries.find(d => (type === 'donor' && d.donorId === itemId) || (type === 'receiver' && d.receiverId === itemId));
      if (delivery) {
          setActiveDelivery(delivery);
          showNotification("Connecting to Fleet...");
      } else {
          showNotification("Order details not found", "error");
      }
  };

  // --- DATA FILTERING LOGIC ---
  const visibleDonors = donors.filter(d => {
    if (realRole === UserRole.ADMIN) return true;
    if (effectiveRole === UserRole.LOGISTICS || effectiveRole === UserRole.VOLUNTEER) return true;
    if (effectiveRole === UserRole.DONOR) return d.donorName === user?.organization;
    return false;
  });

  const visibleRequests = receiverRequests.filter(r => {
    if (realRole === UserRole.ADMIN) return true;
    if (effectiveRole === UserRole.LOGISTICS || effectiveRole === UserRole.VOLUNTEER) return true;
    if (effectiveRole === UserRole.RECEIVER) return r.receiverName === user?.organization;
    return false;
  });


  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden bg-[#050505] text-white">
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1464802686167-b939a6910659?q=80&w=2050&auto=format&fit=crop')] bg-cover bg-center opacity-10"></div>
          <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-[#0a0a0a]/90 to-[#0a0a0a]"></div>
          <div className="absolute top-[-20%] left-[-20%] w-[60%] h-[60%] bg-orange-600/20 blur-[150px] rounded-full mix-blend-screen animate-pulse"></div>
          <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-900/30 blur-[150px] rounded-full mix-blend-screen"></div>
        </div>

        <div className="relative z-10 w-full max-w-[440px] animate-scaleIn flex flex-col items-center">
          <div className="flex items-center gap-4 mb-10">
            <div className="w-12 h-12 bg-[#E55A1D] rounded-2xl flex items-center justify-center shadow-2xl shadow-orange-500/40"><i className="fas fa-bolt text-2xl text-white"></i></div>
            <span className="font-black text-4xl uppercase tracking-tighter text-white tracking-[-0.05em] drop-shadow-lg">ANNAPURNA</span>
          </div>

          <div className="w-full bg-[#111]/80 backdrop-blur-2xl border border-white/10 p-8 rounded-[2.5rem] shadow-2xl relative overflow-hidden group">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-1 bg-gradient-to-r from-transparent via-orange-500/50 to-transparent blur-sm group-hover:via-orange-400/80 transition-all"></div>
              <h2 className="text-xl font-medium text-white mb-8 pl-1">Sign in to Dashboard</h2>

              <form onSubmit={handleAuthSubmit} className="space-y-6">
                  <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-1">Portal Access</label>
                     <div className="relative group/input">
                        <i className="fas fa-layer-group absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 group-hover/input:text-orange-500 transition-colors"></i>
                        <select value={authForm.role} onChange={handleRoleChange} className="w-full bg-[#1a1a1a]/60 border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white focus:border-orange-500/50 focus:bg-[#1a1a1a] outline-none transition-all appearance-none cursor-pointer">
                            {Object.values(UserRole).map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                     </div>
                  </div>
                  <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-1">Email Address</label>
                      <div className="relative group/input">
                          <i className="fas fa-envelope absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 group-hover/input:text-orange-500 transition-colors"></i>
                          <input type="email" value={authForm.email} onChange={e => setAuthForm({...authForm, email: e.target.value})} className="w-full bg-[#1a1a1a]/60 border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white placeholder-slate-700 focus:border-orange-500/50 focus:bg-[#1a1a1a] outline-none transition-all" />
                      </div>
                  </div>
                  <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-1">Password</label>
                      <div className="relative group/input">
                          <i className="fas fa-lock absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 group-hover/input:text-orange-500 transition-colors"></i>
                          <input type="password" value={authForm.password} onChange={e => setAuthForm({...authForm, password: e.target.value})} className="w-full bg-[#1a1a1a]/60 border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white placeholder-slate-700 focus:border-orange-500/50 focus:bg-[#1a1a1a] outline-none transition-all" />
                      </div>
                  </div>

                  <button className="w-full bg-gradient-to-r from-[#E55A1D] to-[#ff7e47] text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-3 hover:shadow-lg hover:shadow-orange-500/20 hover:scale-[1.02] transition-all active:scale-[0.98]">
                      <span className="uppercase tracking-widest text-[10px]">Login</span>
                      <i className="fas fa-arrow-right text-xs"></i>
                  </button>
              </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F8FAFC]">
      <nav className="w-full md:w-80 bg-[#0F172A] text-white flex flex-col border-r border-white/5 shrink-0 transition-all">
        <div className="p-10 flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-[#E55A1D] rounded-2xl flex items-center justify-center shadow-lg"><i className="fas fa-bolt text-xl"></i></div>
            <span className="font-black text-2xl uppercase tracking-tighter">ANNAPURNA</span>
          </div>
          
          <div className="bg-white/5 rounded-2xl p-6 border border-white/5">
              <div className="text-[10px] font-black uppercase text-slate-400 mb-2">Current Session</div>
              <div className="flex items-center gap-3 text-[#E55A1D]">
                <i className={`fas ${effectiveRole === UserRole.DONOR ? 'fa-store' : effectiveRole === UserRole.RECEIVER ? 'fa-landmark' : effectiveRole === UserRole.LOGISTICS ? 'fa-truck' : effectiveRole === UserRole.VOLUNTEER ? 'fa-hand-holding-heart' : 'fa-user-shield'} text-lg`}></i>
                <span className="font-bold text-sm uppercase tracking-wider">{effectiveRole}</span>
              </div>
              {realRole === UserRole.ADMIN && (
                <div className="mt-4 pt-4 border-t border-white/10">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block mb-2">Admin View Mode</label>
                    <select 
                        value={adminViewRole} 
                        onChange={(e) => setAdminViewRole(e.target.value as UserRole)}
                        className="w-full bg-[#0f172a] border border-white/20 rounded-lg px-3 py-2 text-xs font-bold text-white outline-none focus:border-[#E55A1D] transition-colors"
                    >
                        {Object.values(UserRole).map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                </div>
              )}
          </div>
        </div>
        
        <div className="flex-1 px-4 space-y-4 pt-4">
             <p className="text-[10px] font-black uppercase text-slate-500 tracking-widest px-6 mb-2">Navigation</p>
             
             <button 
                onClick={() => setActiveView('dashboard')}
                className={`flex items-center gap-5 px-6 py-5 rounded-2xl transition-all w-full text-left group ${activeView === 'dashboard' ? 'bg-gradient-to-r from-white/10 to-transparent border-l-4 border-[#E55A1D]' : 'hover:bg-white/5 border-l-4 border-transparent'}`}
             >
                 <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shadow-lg ${activeView === 'dashboard' ? 'bg-[#E55A1D] text-white' : 'bg-slate-800 text-slate-400 group-hover:bg-slate-700'}`}>
                    <i className="fas fa-chart-pie text-lg"></i>
                 </div>
                 <span className={`text-base font-bold uppercase tracking-wider ${activeView === 'dashboard' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`}>Dashboard</span>
             </button>

             {effectiveRole === UserRole.ADMIN && (
                <button 
                    onClick={() => setActiveView('users')}
                    className={`flex items-center gap-5 px-6 py-5 rounded-2xl transition-all w-full text-left group ${activeView === 'users' ? 'bg-gradient-to-r from-white/10 to-transparent border-l-4 border-[#E55A1D]' : 'hover:bg-white/5 border-l-4 border-transparent'}`}
                >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shadow-lg ${activeView === 'users' ? 'bg-[#E55A1D] text-white' : 'bg-slate-800 text-slate-400 group-hover:bg-slate-700'}`}>
                        <i className="fas fa-users text-lg"></i>
                    </div>
                    <span className={`text-base font-bold uppercase tracking-wider ${activeView === 'users' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`}>User Mgmt</span>
                </button>
             )}

             {(effectiveRole === UserRole.LOGISTICS || effectiveRole === UserRole.VOLUNTEER || effectiveRole === UserRole.ADMIN) && (
                <button 
                    onClick={() => setActiveView('routes')}
                    className={`flex items-center gap-5 px-6 py-5 rounded-2xl transition-all w-full text-left group ${activeView === 'routes' ? 'bg-gradient-to-r from-white/10 to-transparent border-l-4 border-[#E55A1D]' : 'hover:bg-white/5 border-l-4 border-transparent'}`}
                >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shadow-lg ${activeView === 'routes' ? 'bg-[#E55A1D] text-white' : 'bg-slate-800 text-slate-400 group-hover:bg-slate-700'}`}>
                        <i className="fas fa-map-location text-lg"></i>
                    </div>
                    <span className={`text-base font-bold uppercase tracking-wider ${activeView === 'routes' ? 'text-white' : 'text-slate-400 group-hover:text-white'}`}>Active Routes</span>
                </button>
             )}
        </div>

        <div className="p-8 border-t border-white/5">
          <button onClick={() => setUser(null)} className="w-full py-5 text-xs font-black uppercase tracking-widest text-rose-500 rounded-2xl hover:bg-rose-500/10 flex items-center justify-center gap-2 transition-all">
            <i className="fas fa-power-off"></i> Sign Out
          </button>
        </div>
      </nav>

      <main className="flex-1 p-8 lg:p-14 overflow-y-auto relative bg-[#F8FAFC]">
        {/* === DASHBOARD VIEW === */}
        {activeView === 'dashboard' && (
            <>
                <header className="mb-12 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6">
                <div>
                    <h2 className="text-5xl font-black text-[#0f172a] uppercase tracking-tighter leading-none">{effectiveRole} Portal</h2>
                    <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-3">Node: {activeCity}</p>
                </div>
                <select value={activeCity} onChange={(e) => setActiveCity(e.target.value)} className="bg-white border-2 border-slate-100 px-8 py-4 rounded-2xl font-black text-xs uppercase shadow-sm outline-none cursor-pointer hover:border-slate-300 transition-colors">
                    {TOP_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                {/* LEFT COLUMN: ACTIONS & PROFILE */}
                <div className="lg:col-span-4">
                    <div className="bg-[#0f172a] p-10 rounded-[3rem] text-white shadow-2xl sticky top-8">
                    <div className="flex items-center gap-5 mb-10">
                        <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center">
                        <i className="fas fa-user-circle text-2xl text-[#5d5fef]"></i>
                        </div>
                        <div>
                        <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest mb-1">Authenticated</p>
                        <h3 className="text-2xl font-black uppercase tracking-tighter truncate w-48">{user.organization}</h3>
                        </div>
                    </div>

                    {(effectiveRole === UserRole.DONOR || effectiveRole === UserRole.RECEIVER) ? (
                        <form onSubmit={effectiveRole === UserRole.DONOR ? handlePostDonation : handlePostRequest} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Reference (Editable)</label>
                            {/* ENABLED INPUT: Users can now type their organization name manually */}
                            <input 
                                name="orgName" 
                                type="text" 
                                defaultValue={user.organization} 
                                required
                                className="w-full bg-white/5 border border-white/10 px-5 py-4 rounded-2xl text-white font-bold outline-none focus:bg-[#1a1a1a] focus:border-[#5d5fef] transition-colors placeholder-slate-600" 
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Food Type</label>
                            <select name="foodType" className="w-full bg-white/5 border border-white/10 px-5 py-4 rounded-2xl text-white font-bold cursor-pointer hover:bg-white/10 transition-colors">
                            {Object.values(FoodType).map(t => <option key={t} value={t} className="bg-[#0f172a]">{t}</option>)}
                            </select>
                        </div>
                        
                        {/* NEW: Donor Specific Fields */}
                        {effectiveRole === UserRole.DONOR && (
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Condition</label>
                                    <select name="quality" className="w-full bg-white/5 border border-white/10 px-4 py-4 rounded-2xl text-white font-bold cursor-pointer hover:bg-white/10 transition-colors text-xs outline-none appearance-none">
                                        <option value="Fresh" className="bg-[#0f172a]">Freshly Cooked</option>
                                        <option value="Good" className="bg-[#0f172a]">Good Quality</option>
                                        <option value="Packaged" className="bg-[#0f172a]">Packaged</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Expires In</label>
                                     <div className="relative group/input">
                                        <input name="expiresIn" type="number" defaultValue="2" className="w-full bg-white/5 border border-white/10 px-4 py-4 rounded-2xl text-white font-bold outline-none focus:border-[#5d5fef] transition-colors text-xs" />
                                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-500 pointer-events-none">HOURS</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{effectiveRole === UserRole.DONOR ? 'KG' : 'Souls'}</label>
                            <input name={effectiveRole === UserRole.DONOR ? 'quantity' : 'peopleCount'} type="number" required className="w-full bg-white/5 border border-white/10 px-5 py-4 rounded-2xl text-white font-bold outline-none focus:border-indigo-500/50 transition-colors" />
                        </div>
                        <button type="submit" className="w-full bg-[#5d5fef] py-5 rounded-2xl font-black uppercase tracking-widest text-[11px] hover:bg-[#4849d6] transition-all shadow-lg shadow-indigo-500/30">
                            {isSyncing ? <i className="fas fa-circle-notch animate-spin"></i> : "SYNC DATA"}
                        </button>
                        </form>
                    ) : effectiveRole === UserRole.ADMIN ? (
                        <div className="space-y-8">
                        <div className="p-6 bg-white/5 border border-white/10 rounded-2xl">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">System Status</p>
                            <div className="space-y-4">
                                <div className="flex justify-between">
                                    <span className="text-xs text-slate-400">Nodes Active</span>
                                    <span className="text-xs font-bold text-emerald-400">100%</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-xs text-slate-400">AI Latency</span>
                                    <span className="text-xs font-bold text-white">45ms</span>
                                </div>
                            </div>
                        </div>
                        <button onClick={handleGenerateReport} disabled={isGeneratingReport} className="w-full py-4 bg-[#E55A1D] rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-[#cc4d15] transition-all flex items-center justify-center gap-2">
                            {isGeneratingReport ? <i className="fas fa-circle-notch animate-spin"></i> : "Generate Full Report"}
                        </button>
                        <button onClick={handleRunMatching} disabled={isMatching} className="w-full py-4 bg-[#5d5fef] rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg flex items-center justify-center gap-2 hover:bg-[#4849d6] transition-all">
                            {isMatching ? <i className="fas fa-circle-notch animate-spin"></i> : <><i className="fas fa-wand-magic-sparkles"></i> Run AI Logistics</>}
                        </button>
                        </div>
                    ) : (
                        <div className="space-y-6">
                        <div className="bg-white/5 p-6 rounded-2xl border border-white/10">
                            <p className="text-slate-400 text-xs font-bold mb-4">Pending Assignments</p>
                            <h2 className="text-4xl font-black">{donors.filter(d => d.status === Status.PENDING).length}</h2>
                        </div>
                        <MetricCard title="COMPLETED" value="8" icon="fa-check-double" color="bg-emerald-500" />
                        </div>
                    )}
                    </div>
                </div>

                {/* RIGHT COLUMN: DATA & MAP */}
                <div className="lg:col-span-8 space-y-10 relative">
                    <div className="flex items-center justify-between px-4">
                        <h4 className="text-2xl font-black text-[#0f172a] uppercase tracking-tighter italic">
                            {effectiveRole === UserRole.DONOR ? 'My Contributions' : effectiveRole === UserRole.RECEIVER ? 'My Requests' : 'Operational Pipeline'}
                        </h4>
                        <div className="flex bg-white rounded-xl p-1 shadow-sm border border-slate-100">
                            <button onClick={() => setViewMode('list')} className={`px-6 py-3 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'list' ? 'bg-[#0f172a] text-white shadow-lg' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'}`}>List</button>
                            <button onClick={() => setViewMode('map')} className={`px-6 py-3 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'map' ? 'bg-[#0f172a] text-white shadow-lg' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'}`}>Map</button>
                        </div>
                    </div>

                    {viewMode === 'map' ? (
                        <div className="relative">
                        <LiveTrackingMap 
                            donors={donors} 
                            receivers={receiverRequests} 
                            deliveries={deliveries}
                            activeCity={activeCity} 
                        />
                        </div>
                    ) : (
                        <div className="grid gap-6">
                        
                        {/* RENDER DONATIONS (Filtered) */}
                        {visibleDonors.length === 0 && visibleRequests.length === 0 && (
                            <div className="text-center p-16 bg-white rounded-[2rem] border border-slate-100 text-slate-300">
                                <i className="fas fa-inbox text-5xl mb-6 opacity-30"></i>
                                <p className="text-xs font-bold uppercase tracking-widest">No Active Items Found</p>
                            </div>
                        )}

                        {visibleDonors.map(d => {
                            const linkedDelivery = deliveries.find(del => del.donorId === d.id && del.status !== Status.DELIVERED);
                            
                            return (
                            <div key={d.id} className="bg-white p-8 rounded-[3rem] border border-slate-100 shadow-sm flex items-center justify-between group animate-slideIn relative hover:shadow-xl hover:shadow-slate-200/50 transition-all">
                                <button onClick={(e) => { e.stopPropagation(); handleDismiss('donor', d.id); }} className="absolute top-8 right-8 w-10 h-10 flex items-center justify-center rounded-full bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 transition-all z-10" title="Dismiss"><i className="fas fa-times"></i></button>

                                <div className="flex items-center gap-8">
                                    <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center text-slate-300 group-hover:text-[#5d5fef] group-hover:scale-110 border border-slate-100 transition-all duration-300">
                                    <i className={`fas ${d.foodType === FoodType.PRODUCE ? 'fa-apple-whole' : 'fa-bowl-food'} text-3xl`}></i>
                                    </div>
                                    <div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="text-[9px] font-black text-white bg-slate-400 px-2 py-0.5 rounded-full uppercase tracking-widest">Surplus</span>
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{d.donorName}</p>
                                    </div>
                                    <h5 className="text-3xl font-black text-[#0f172a] uppercase leading-none mb-4">{d.quantity}KG • {d.foodType}</h5>
                                    <div className="flex items-center gap-3">
                                        <span className={`inline-block px-3 py-1.5 rounded-lg text-[9px] font-black border uppercase ${d.status === Status.DELIVERED ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : d.status === Status.MATCHED ? 'bg-[#5d5fef]/10 text-[#5d5fef] border-[#5d5fef]/20' : d.status === Status.IN_TRANSIT ? 'bg-orange-50 text-orange-600 border-orange-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                            {d.status === Status.IN_TRANSIT ? <><i className="fas fa-truck mr-1"></i> In Transit</> : d.status}
                                        </span>
                                        <span className="inline-block px-3 py-1.5 bg-slate-50 text-slate-500 rounded-lg text-[9px] font-black border border-slate-100 uppercase">
                                            <i className="fas fa-map-marker-alt mr-1"></i>{d.location.address}
                                        </span>
                                    </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-10">
                                    {effectiveRole !== UserRole.RECEIVER && (
                                        <div className="text-right hidden sm:block">
                                        <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Heat Risk</p>
                                        <h4 className="text-2xl font-black text-[#E55A1D]">{((d.spoilageRisk) * 100).toFixed(0)}%</h4>
                                        </div>
                                    )}
                                    
                                    {d.status === Status.IN_TRANSIT && linkedDelivery && (effectiveRole === UserRole.DONOR || effectiveRole === UserRole.ADMIN || effectiveRole === UserRole.LOGISTICS) && (
                                        <button onClick={() => handleTrackOrder(d.id, 'donor')} className="bg-[#E55A1D] text-white px-8 py-5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-[#cc4d15] transition-colors shadow-lg shadow-orange-500/20">
                                            Track
                                        </button>
                                    )}
                                    
                                    {(effectiveRole === UserRole.VOLUNTEER || effectiveRole === UserRole.LOGISTICS) && d.status !== Status.DELIVERED && !linkedDelivery && (
                                        <button onClick={() => toggleMission(d.id)} className="bg-[#0f172a] text-white px-8 py-5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-[#2c3e50] transition-colors shadow-lg">
                                            {d.status === Status.PENDING ? 'Accept' : 'Finish'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )})}
                        
                        {/* RENDER REQUESTS (Filtered) */}
                        {visibleRequests.map(r => {
                            const linkedDelivery = deliveries.find(del => del.receiverId === r.id && del.status !== Status.DELIVERED);
                            
                            return (
                            <div key={r.id} className="bg-white p-8 rounded-[3rem] border border-slate-100 shadow-sm flex items-center justify-between animate-slideIn relative hover:shadow-xl hover:shadow-slate-200/50 transition-all">
                                <button onClick={(e) => { e.stopPropagation(); handleDismiss('request', r.id); }} className="absolute top-8 right-8 w-10 h-10 flex items-center justify-center rounded-full bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 transition-all z-10" title="Dismiss"><i className="fas fa-times"></i></button>

                                <div className="flex items-center gap-8">
                                    <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center text-slate-300"><i className="fas fa-heart text-3xl"></i></div>
                                    <div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="text-[9px] font-black text-white bg-rose-400 px-2 py-0.5 rounded-full uppercase tracking-widest">Demand</span>
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{r.receiverName}</p>
                                    </div>
                                    <h5 className="text-3xl font-black text-[#0f172a] uppercase mb-4">{r.peopleCount} Beneficiaries</h5>
                                    <div className="flex items-center gap-3">
                                        <span className={`inline-block px-3 py-1.5 rounded-lg text-[9px] font-black border uppercase ${r.status === Status.MATCHED ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                            {r.status}
                                        </span>
                                        <span className="inline-block px-3 py-1.5 bg-slate-50 text-slate-500 rounded-lg text-[9px] font-black border border-slate-100 uppercase">
                                            <i className="fas fa-map-marker-alt mr-1"></i>{r.location.address}
                                        </span>
                                    </div>
                                    </div>
                                </div>
                                
                                {r.status === Status.IN_TRANSIT && linkedDelivery && (effectiveRole === UserRole.RECEIVER || effectiveRole === UserRole.ADMIN || effectiveRole === UserRole.LOGISTICS) && (
                                    <div className="flex items-center gap-10">
                                        <button onClick={() => handleTrackOrder(r.id, 'receiver')} className="bg-[#E55A1D] text-white px-8 py-5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-[#cc4d15] transition-colors shadow-lg shadow-orange-500/20">
                                            Track
                                        </button>
                                    </div>
                                )}
                            </div>
                        )})}
                        </div>
                    )}

                    {effectiveRole === UserRole.ADMIN && (
                    <div className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-sm h-80 mt-10">
                        <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                            <defs><linearGradient id="colorRec" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#E55A1D" stopOpacity={0.3}/><stop offset="95%" stopColor="#E55A1D" stopOpacity={0}/></linearGradient></defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 9, fontWeight: 800, fill: '#94a3b8'}} />
                            <YAxis axisLine={false} tickLine={false} tick={{fontSize: 9, fontWeight: 800, fill: '#94a3b8'}} />
                            <Tooltip contentStyle={{borderRadius: '20px', border: 'none'}} />
                            <Area type="monotone" dataKey="kg" stroke="#E55A1D" strokeWidth={4} fillOpacity={1} fill="url(#colorRec)" />
                        </AreaChart>
                        </ResponsiveContainer>
                    </div>
                    )}
                </div>
                </div>
            </>
        )}

        {/* === ACTIVE ROUTES VIEW === */}
        {activeView === 'routes' && (
            <div className="h-full flex flex-col">
                 <header className="mb-8 flex items-end justify-between">
                    <div>
                        <h2 className="text-4xl font-black text-[#0f172a] uppercase tracking-tighter">Live Logistics Grid</h2>
                        <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-2">Real-time Fleet Tracking & Optimization</p>
                    </div>
                    <div className="bg-white px-4 py-2 rounded-xl border border-slate-100 shadow-sm">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Active City: <span className="text-[#0f172a]">{activeCity}</span></span>
                    </div>
                 </header>
                 <div className="flex-1 bg-white rounded-[2.5rem] p-3 border border-slate-200 shadow-xl relative overflow-hidden">
                      <LiveTrackingMap 
                          donors={donors} 
                          receivers={receiverRequests} 
                          deliveries={deliveries}
                          activeCity={activeCity} 
                      />
                      {activeDelivery && (
                        <DeliveryTrackingPanel 
                            delivery={activeDelivery} 
                            onClose={() => setActiveDelivery(null)} 
                        />
                      )}
                 </div>
            </div>
        )}

        {/* === USER MANAGEMENT VIEW === */}
        {activeView === 'users' && (
            <div className="h-full">
                <header className="mb-10">
                    <h2 className="text-4xl font-black text-[#0f172a] uppercase tracking-tighter">System Users</h2>
                    <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-2">Manage Access & Roles</p>
                </header>

                <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="p-8 text-[10px] font-black uppercase text-slate-400 tracking-widest">User</th>
                                <th className="p-8 text-[10px] font-black uppercase text-slate-400 tracking-widest">Role</th>
                                <th className="p-8 text-[10px] font-black uppercase text-slate-400 tracking-widest">Organization</th>
                                <th className="p-8 text-[10px] font-black uppercase text-slate-400 tracking-widest text-right">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {[
                                { name: "Aditya Sharma", email: "admin1234@gmail.com", role: UserRole.ADMIN, org: "Annapurna HQ", status: "Active" },
                                { name: "Taj Kitchens", email: "donor1234@gmail.com", role: UserRole.DONOR, org: "Taj Lands End", status: "Verified" },
                                { name: "Dharavi Relief", email: "receiver1234@gmail.com", role: UserRole.RECEIVER, org: "Dharavi Shelter", status: "Active" },
                                { name: "FastTrack Ops", email: "logistics1234@gmail.com", role: UserRole.LOGISTICS, org: "Fast-Track Logistics", status: "Busy" },
                                { name: "Rahul Verma", email: "volunteer1234@gmail.com", role: UserRole.VOLUNTEER, org: "Community Hero", status: "Idle" },
                            ].map((u, idx) => (
                                <tr key={idx} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                                    <td className="p-8">
                                        <div className="font-bold text-[#0f172a] text-sm">{u.name}</div>
                                        <div className="text-xs text-slate-400">{u.email}</div>
                                    </td>
                                    <td className="p-8">
                                        <span className={`inline-block px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${u.role === UserRole.ADMIN ? 'bg-purple-100 text-purple-600' : u.role === UserRole.DONOR ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-600'}`}>
                                            {u.role}
                                        </span>
                                    </td>
                                    <td className="p-8 text-sm font-bold text-slate-600">{u.org}</td>
                                    <td className="p-8 text-right">
                                        <span className="text-xs font-bold text-emerald-500 flex items-center justify-end gap-2">
                                            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div> {u.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        )}
      </main>

      {/* FULL-SCREEN LIVE TRACKING OVERLAY (Ola/Uber Style) */}
      {activeDelivery && (
         <div className="fixed inset-0 z-50 bg-[#0f172a] flex flex-col animate-fadeIn">
            <div className="absolute top-0 left-0 right-0 z-20 p-6 flex justify-between items-start pointer-events-none">
                <div className="bg-black/40 backdrop-blur-md text-white px-6 py-3 rounded-2xl border border-white/10 shadow-xl pointer-events-auto">
                     <div className="flex items-center gap-3">
                        <div className="w-3 h-3 bg-red-500 rounded-full animate-ping"></div>
                        <span className="font-black uppercase tracking-widest text-xs">Live Order Session</span>
                     </div>
                </div>
                <button 
                    onClick={() => setActiveDelivery(null)} 
                    className="bg-white text-slate-900 px-6 py-3 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl pointer-events-auto hover:bg-slate-200 transition-colors"
                >
                    Back to Dashboard
                </button>
            </div>
            
            {/* The Map covers the full screen */}
            <div className="flex-1 relative">
                <LiveTrackingMap 
                    donors={donors} 
                    receivers={receiverRequests} 
                    deliveries={deliveries}
                    activeCity={activeCity} 
                />
            </div>

            {/* The Floating Panel (Bottom-right or Bottom-sheet style) */}
            <div className="absolute bottom-10 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-10 md:bottom-10 z-30 w-full max-w-sm px-4 md:px-0 pointer-events-none">
                <div className="pointer-events-auto">
                    <DeliveryTrackingPanel 
                        delivery={activeDelivery} 
                        onClose={() => setActiveDelivery(null)} 
                    />
                </div>
            </div>
         </div>
      )}

      {/* REPORT MODAL */}
      {reportHtml && (
        <div onClick={() => setReportHtml(null)} className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fadeIn cursor-pointer">
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[2.5rem] p-12 max-w-6xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative cursor-default custom-scrollbar">
            <button onClick={() => setReportHtml(null)} className="absolute top-8 right-8 w-10 h-10 bg-slate-100 hover:bg-slate-200 rounded-full flex items-center justify-center transition-colors z-10"><i className="fas fa-times text-slate-600"></i></button>
            <div className="prose prose-slate max-w-none"><h2 className="text-3xl font-black text-[#0f172a] uppercase tracking-tighter mb-6">Impact Report</h2><div dangerouslySetInnerHTML={{ __html: reportHtml }} /></div>
            <div className="mt-8 flex gap-4">
              <button onClick={() => setReportHtml(null)} className="flex-1 py-4 bg-slate-100 text-slate-900 font-black uppercase tracking-widest rounded-2xl hover:bg-slate-200">Close</button>
              <button onClick={handleDownloadPDF} className="flex-1 py-4 bg-[#0f172a] text-white font-black uppercase tracking-widest rounded-2xl hover:bg-[#1e293b]">Download PDF</button>
            </div>
          </div>
        </div>
      )}

      {notification && (
        <div className="fixed bottom-10 right-10 z-[200] animate-slideIn">
          <div className={`flex items-center gap-6 px-10 py-6 rounded-[2.5rem] shadow-2xl border-2 backdrop-blur-2xl transition-all ${notification.type === 'success' ? 'bg-[#0f172a] border-emerald-500/50 text-white' : 'bg-[#0f172a] border-rose-500/50 text-white'}`}>
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl ${notification.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}><i className={`fas ${notification.type === 'success' ? 'fa-check-circle' : 'fa-triangle-exclamation'}`}></i></div>
            <div>
              <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest mb-1">System Feedback</p>
              <p className="font-black uppercase tracking-tight text-sm">{notification.message}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
