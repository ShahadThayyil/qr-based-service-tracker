import React, { useState, useEffect } from 'react';
import { 
  ClipboardList, TrendingUp, IndianRupee, 
  ChevronRight, Wallet,
  Clock, CheckCircle, Package, Download 
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot, query } from 'firebase/firestore'; 
import { db } from '../../firebase/firebase'; 
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  BarChart, Bar, Cell, CartesianGrid 
} from 'recharts';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);

  // Fetch real-time data from Firebase
  useEffect(() => {
    const q = query(collection(db, "services"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubscribe();
  }, []);

  // ONLY keep actual registered services for the recent list
  const registeredTasks = tasks.filter(t => t.customerName && t.customerName.trim() !== '');

  // Sort registered tasks by latest added (newest first)
  const recentTasks = [...registeredTasks].sort((a, b) => {
    const timeA = a.createdAt?.toMillis?.() || new Date(a.receivedAt || 0).getTime() || 0;
    const timeB = b.createdAt?.toMillis?.() || new Date(b.receivedAt || 0).getTime() || 0;
    return timeB - timeA;
  });

  // Calculate live stats using actual service dates
  const todayDate = new Date().toISOString().split('T')[0];
  
  const stats = {
    totalServices: registeredTasks.length, 
    pending: registeredTasks.filter(t => t.status === 'pending' || t.status === 'in_progress').length,
    completed: registeredTasks.filter(t => t.status === 'completed').length,
    delivered: registeredTasks.filter(t => t.status === 'delivered').length,
    totalRevenue: registeredTasks.reduce((acc, t) => acc + (Number(t.amount) || 0), 0).toLocaleString(),
    todayEarnings: registeredTasks.filter(t => 
      (t.completedAt === todayDate || t.receivedAt === todayDate) && 
      (t.status === 'completed' || t.status === 'delivered')
    ).reduce((acc, t) => acc + (Number(t.amount) || 0), 0).toLocaleString()
  };

  // --- CSV / EXCEL DOWNLOAD LOGIC ---
  const downloadTodayEarnings = () => {
    const todayTasks = registeredTasks.filter(t => 
      (t.completedAt === todayDate || t.receivedAt === todayDate) && 
      (t.status === 'completed' || t.status === 'delivered')
    );

    if (todayTasks.length === 0) {
      alert('No completed or delivered earnings recorded for today.');
      return;
    }

    // CSV Headers
    const headers = ['Service ID', 'Customer Name', 'Phone', 'Brand', 'Item Type', 'Completed Date', 'Amount (INR)'];
    
    // CSV Rows (Escaping strings to handle commas in names)
    const rows = todayTasks.map(t => [
      t.id || 'N/A',
      `"${t.customerName || 'N/A'}"`,
      `"${t.customerPhone || 'N/A'}"`,
      `"${t.productBrand || 'N/A'}"`,
      `"${t.productType || 'N/A'}"`,
      t.completedAt || t.receivedAt || 'N/A',
      t.amount || 0
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Today_Earnings_${todayDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- CHART DATA PROCESSING ---
  const statusData = [
    { name: 'Pending', count: stats.pending, color: '#f97316' },
    { name: 'Completed', count: stats.completed, color: '#3b82f6' },
    { name: 'Delivered', count: stats.delivered, color: '#10b981' }
  ];

  const processRevenueTrend = () => {
    const revMap = {};
    registeredTasks.forEach(t => {
      if ((t.status === 'completed' || t.status === 'delivered') && t.amount) {
        const d = t.completedAt || t.receivedAt;
        if (d) {
          revMap[d] = (revMap[d] || 0) + Number(t.amount);
        }
      }
    });
    
    const sortedDates = Object.keys(revMap).sort().slice(-5);
    const trendData = sortedDates.map(d => ({
      date: d.slice(5), 
      revenue: revMap[d]
    }));
    
    return trendData.length > 0 ? trendData : [{ date: 'Today', revenue: 0 }];
  };
  const revenueTrendData = processRevenueTrend();

  return (
    <div className="min-h-screen bg-white pb-24 pt-6 px-6 space-y-8">
      
      {/* Revenue Section (Card-Free) */}
      <div className="flex items-center justify-between pb-6 border-b border-gray-100">
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Total Revenue</p>
          <h2 className="text-3xl font-black text-gray-900">₹{stats.totalRevenue}</h2>
        </div>
        <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600">
          <IndianRupee size={24} />
        </div>
      </div>

      {/* Revenue Trend Area Chart - MOVED TO TOP */}
      <div className="pb-8 border-b border-gray-100">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-[#C82327]" />
          <h2 className="text-sm font-black text-gray-900">Revenue Trend</h2>
        </div>
        <div className="w-full h-40 min-h-[160px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={revenueTrendData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#C82327" stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#C82327" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F3F4F6" />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9CA3AF', fontWeight: 'bold' }} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
              <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #F3F4F6', fontSize: '12px', fontWeight: 'bold' }} itemStyle={{ color: '#C82327' }} />
              <Area isAnimationActive={false} type="monotone" dataKey="revenue" stroke="#C82327" strokeWidth={3} fillOpacity={1} fill="url(#colorRevenue)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Today Earned with Download Button */}
      <div className="flex items-center justify-between bg-gray-50 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-1.5 mb-1 text-red-500">
            <Wallet size={14} />
            <span className="text-[10px] font-bold uppercase tracking-wider">Today Earned</span>
          </div>
          <p className="text-2xl font-black text-gray-900">₹{stats.todayEarnings}</p>
        </div>
        <button 
          onClick={downloadTodayEarnings}
          className="bg-[#C82327] text-white px-4 py-2.5 rounded-xl flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider"
        >
          <Download size={14} />
          Export
        </button>
      </div>

      {/* Flat Stats Grid - ADDED BORDERS */}
      <div className="grid grid-cols-2 gap-0 border border-gray-100 rounded-2xl overflow-hidden">
        
        {/* Total Services */}
        <div className="flex flex-col p-5 border-r border-b border-gray-100">
          <div className="flex items-center gap-1.5 mb-1.5 text-blue-500">
            <ClipboardList size={14} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Total Services</span>
          </div>
          <span className="text-xl font-black text-gray-900">{stats.totalServices}</span>
        </div>

        {/* Pending */}
        <div className="flex flex-col p-5 border-b border-gray-100">
          <div className="flex items-center gap-1.5 mb-1.5 text-orange-500">
            <Clock size={14} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Pending</span>
          </div>
          <span className="text-xl font-black text-gray-900">{stats.pending}</span>
        </div>

        {/* Completed */}
        <div className="flex flex-col p-5 border-r border-gray-100">
          <div className="flex items-center gap-1.5 mb-1.5 text-blue-500">
            <CheckCircle size={14} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Completed</span>
          </div>
          <span className="text-xl font-black text-gray-900">{stats.completed}</span>
        </div>

        {/* Delivered */}
        <div className="flex flex-col p-5">
          <div className="flex items-center gap-1.5 mb-1.5 text-emerald-500">
            <Package size={14} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Delivered</span>
          </div>
          <span className="text-xl font-black text-gray-900">{stats.delivered}</span>
        </div>
      </div>

      {/* Status Overview Bar Chart */}
      <div className="pb-8 border-b border-gray-100">
        <h2 className="text-sm font-black text-gray-900 mb-4">Workload Overview</h2>
        <div className="w-full h-40 min-h-[160px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={statusData} margin={{ top: 10, right: 0, left: -25, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F3F4F6" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#6B7280', fontWeight: 'bold' }} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
              <Tooltip cursor={{ fill: '#F9FAFB' }} contentStyle={{ borderRadius: '8px', border: '1px solid #F3F4F6', fontSize: '12px' }} />
              <Bar isAnimationActive={false} dataKey="count" radius={[4, 4, 0, 0]} barSize={28}>
                {statusData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Services List (Card-Free) */}
      <div>
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-sm font-black text-gray-900">Recent Services</h2>
          <button onClick={() => navigate('/admin/services')} className="text-[10px] font-bold text-[#C82327] flex items-center">
            View All <ChevronRight className="w-3 h-3 ml-0.5" />
          </button>
        </div>
        
        <div className="space-y-0">
          {recentTasks.slice(0, 4).map((task) => (
            <div key={task.id} className="flex justify-between items-center py-3 border-b border-gray-50 last:border-0">
              <div>
                <p className="text-xs font-black text-gray-900">{task.customerName}</p>
                <p className="text-[10px] text-gray-400 font-medium mt-0.5">{task.productType || 'Pending details'}</p>
              </div>
              <span className={`text-[9px] font-bold px-2.5 py-1.5 rounded-md uppercase tracking-wider ${
                task.status === 'completed' || task.status === 'delivered' ? 'bg-emerald-50 text-emerald-600' : 
                task.status === 'in_progress' ? 'bg-blue-50 text-blue-600' : 'bg-orange-50 text-orange-600'
              }`}>
                {task.status?.replace('_', ' ')}
              </span>
            </div>
          ))}
          {recentTasks.length === 0 && (
            <div className="py-8 flex flex-col items-center justify-center opacity-50">
              <ClipboardList className="w-8 h-8 text-gray-400 mb-2" />
              <p className="text-xs text-gray-500 font-bold italic text-center">No services recorded yet.</p>
            </div>
          )}
        </div>
      </div>

    </div> 
  );
}