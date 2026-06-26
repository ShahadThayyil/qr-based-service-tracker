import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Wrench, 
  CheckCircle, 
  PhoneCall, 
  MessageCircle,
  Trash2,
  AlertTriangle,
  Mail,
  Phone
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  Cell 
} from 'recharts';

// Firebase
import { db } from '../../firebase/firebase';
import { collection, onSnapshot, doc, deleteDoc } from 'firebase/firestore';

export default function AdminTechnicians() {
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Delete Modal State
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null });

  // ==============================
  // FETCH TECHNICIANS FROM FIREBASE
  // ==============================
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'technicians'),
      (snapshot) => {
        const techs = snapshot.docs.map((doc) => ({
          uid: doc.id,
          ...doc.data()
        }));

        setTechnicians(techs);
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching technicians:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // ==============================
  // FILTER TECHNICIANS
  // ==============================
  const filteredTechs = technicians.filter((tech) => {
    const name = tech.fullName || '';
    const phone = tech.phone || '';
    const email = tech.email || '';

    return (
      name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      phone.includes(searchTerm) ||
      email.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  // ==============================
  // CHART DATA
  // ==============================
  // Added safe fallbacks and limit to Top 5 to ensure it renders properly
  const chartData = filteredTechs
    .map((t) => ({
      name: t.fullName?.split(' ')[0] || 'Tech',
      completed: t.stats?.completed || 0
    }))
    .sort((a, b) => b.completed - a.completed)
    .slice(0, 5); 

  // ==============================
  // ACTIONS
  // ==============================
  const handleCall = (phone) => {
    if (phone) window.open(`tel:${phone}`, '_self');
  };

  const handleWhatsApp = (phone, name) => {
    if (!phone) return;
    const cleanPhone = phone.replace(/\D/g, '');
    const msg = `Hello ${name}, an update regarding your tasks:`;

    window.open(
      `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`,
      '_blank'
    );
  };

  const confirmDelete = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteDoc(doc(db, "technicians", deleteModal.id));
      setDeleteModal({ isOpen: false, id: null });
    } catch (error) {
      console.error("Error deleting document:", error);
      alert("Failed to delete staff member.");
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans relative pb-24">

      {/* Clean Header */}
      <div className="px-5 pt-10 pb-4 border-b border-gray-100 sticky top-0 bg-white z-10 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Staff Monitor</h1>
          <p className="text-gray-400 text-[10px] font-bold mt-0.5 uppercase tracking-wider">
            Track technician performance
          </p>
        </div>

        {/* Total Staff Count (Free text, no card) */}
        <div className="text-right">
          <span className="text-gray-900 font-black text-2xl leading-none">
            {technicians.length}
          </span>
          <span className="block text-gray-400 text-[9px] uppercase tracking-wider mt-0.5 font-bold">
            Total Staff
          </span>
        </div>
      </div>

      <div className="flex-1 px-5 py-6 space-y-6">

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, phone, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-gray-50 text-sm font-bold text-gray-900 pl-10 pr-4 py-3.5 rounded-xl focus:outline-none focus:border-gray-300 border border-gray-100"
          />
        </div>

        {/* Chart */}
        {!loading && filteredTechs.length > 0 && chartData.some(d => d.completed > 0) && (
          <div className="bg-white p-4 rounded-2xl border border-gray-100">
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">
              Top Performers (Completed)
            </h2>

            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 0, left: -25, bottom: 0 }}
                >
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 9, fill: '#9CA3AF', fontWeight: 'bold' }}
                    dy={10}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: '#9CA3AF' }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F3F4F6' }}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB', fontSize: '12px' }}
                  />
                  <Bar dataKey="completed" radius={[4, 4, 0, 0]} barSize={24}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === 0 ? '#C82327' : '#1F2937'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Technician List */}
        <div className="space-y-4">
          <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            Staff Directory
          </h2>
          
          {loading ? (
            // Skeleton Loading UI
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse bg-white p-5 rounded-2xl border border-gray-100 flex flex-col gap-4">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-gray-200 rounded-full shrink-0"></div>
                      <div className="flex flex-col gap-2 w-32">
                        <div className="h-4 bg-gray-200 rounded w-full"></div>
                        <div className="h-3 bg-gray-200 rounded w-3/4"></div>
                        <div className="h-3 bg-gray-200 rounded w-2/3"></div>
                      </div>
                    </div>
                    <div className="flex gap-1.5 flex-col items-end">
                      <div className="flex gap-1.5">
                        <div className="w-8 h-8 bg-gray-200 rounded-lg"></div>
                        <div className="w-8 h-8 bg-gray-200 rounded-lg"></div>
                      </div>
                      <div className="w-full h-8 bg-gray-200 rounded-lg mt-1"></div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100 mt-1">
                    <div className="h-10 bg-gray-200 rounded-lg"></div>
                    <div className="h-10 bg-gray-200 rounded-lg"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredTechs.length > 0 ? (
            filteredTechs.map((tech) => (
              <div key={tech.uid} className="bg-white p-5 rounded-2xl border border-gray-100 flex flex-col gap-4">
                
                {/* Top Row: Info & Actions */}
                <div className="flex justify-between items-start gap-2">
                  
                  {/* Avatar & User Info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center border border-gray-100 text-gray-700 font-bold text-lg shrink-0">
                      {tech.fullName?.charAt(0) || 'T'}
                    </div>

                    <div className="min-w-0 flex flex-col gap-1">
                      <h3 className="text-sm font-extrabold text-gray-900 truncate">
                        {tech.fullName || 'Unknown Technician'}
                      </h3>
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 truncate">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{tech.email || 'No email provided'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 truncate">
                        <Phone className="w-3 h-3 shrink-0" />
                        <span>{tech.phone || 'No phone provided'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-1.5 shrink-0 flex-col items-end">
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleCall(tech.phone)}
                        className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors border border-blue-100"
                        aria-label="Call technician"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleWhatsApp(tech.phone, tech.fullName)}
                        className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors border border-emerald-100"
                        aria-label="Message on WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      onClick={() => setDeleteModal({ isOpen: true, id: tech.uid })}
                      className="p-2 w-full flex justify-center bg-gray-50 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-gray-100 mt-1"
                      aria-label="Delete technician"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Stats Row */}
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100 mt-1">
                  
                  {/* Completed */}
                  <div className="flex items-center gap-3">
                    <div className="bg-emerald-50 border border-emerald-100 p-2 rounded-xl text-emerald-600 shrink-0">
                      <CheckCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Completed
                      </p>
                      <p className="text-sm font-extrabold text-gray-900">
                        {tech.stats?.completed || 0}
                      </p>
                    </div>
                  </div>

                  {/* Pending Tasks */}
                  <div className="flex items-center gap-3">
                    <div className="bg-orange-50 border border-orange-100 p-2 rounded-xl text-orange-500 shrink-0">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Pending
                      </p>
                      <p className="text-sm font-extrabold text-gray-900">
                        {tech.stats?.pending || 0}
                      </p>
                    </div>
                  </div>
                </div>

              </div>
            ))
          ) : (
            <div className="text-center text-gray-400 mt-10 font-bold text-xs bg-gray-50 p-6 rounded-2xl border border-gray-100">
              No technicians found.
            </div>
          )}
        </div>

      </div>

      {/* CUSTOM DELETE CONFIRMATION POPUP */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 border border-gray-100">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-4 mx-auto border border-red-100">
              <AlertTriangle className="w-6 h-6 text-[#C82327]" />
            </div>
            <h3 className="text-lg font-black text-gray-900 text-center mb-2">Delete Staff Member?</h3>
            <p className="text-xs text-gray-500 text-center mb-6 leading-relaxed">
              This action cannot be undone. This technician will be permanently removed from the system.
            </p>
            <div className="flex gap-3">
              <button 
                onClick={() => setDeleteModal({ isOpen: false, id: null })} 
                className="flex-1 py-3 text-xs font-bold text-gray-600 bg-gray-50 rounded-xl border border-gray-200"
              >
                Cancel
              </button>
              <button 
                onClick={confirmDelete} 
                className="flex-1 py-3 text-xs font-bold text-white bg-[#C82327] rounded-xl"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}