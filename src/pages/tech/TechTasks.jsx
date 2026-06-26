import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Search, Calendar, Trash2, User, Phone } from 'lucide-react';
import { collection, onSnapshot, query, doc, getDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../../firebase/firebase';

export default function TechTasks() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('mine'); 
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState(''); // 'YYYY-MM-DD'
  const [currentTechName, setCurrentTechName] = useState('');

  // 1. Fetch current logged-in technician's details to match "My Services"
  useEffect(() => {
    const fetchTechData = async () => {
      if (auth.currentUser) {
        const techSnap = await getDoc(doc(db, "technicians", auth.currentUser.uid));
        if (techSnap.exists()) {
          setCurrentTechName(techSnap.data().fullName || '');
        }
      }
    };
    fetchTechData();
  }, []);

  // 2. Fetch Services data from Firebase in Real-time
  useEffect(() => {
    const q = query(collection(db, "services"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTasks(data);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 3. Filter valid tasks (Ignore blank QR codes)
  const validTasks = useMemo(() => tasks.filter(task => task.customerName && task.status !== 'qr_printed'), [tasks]);

  // 4. Filter by active tab (Mine vs All) to calculate accurate counts
  const tabTasks = useMemo(() => {
    return validTasks.filter(task => {
      const isMine = 
        task.assignedTo === auth.currentUser?.uid || 
        (task.techName && currentTechName && task.techName === currentTechName);
      
      if (activeTab === 'mine' && !isMine) return false;
      return true;
    });
  }, [validTasks, activeTab, currentTechName]);

  // 5. Calculate Status Counts based on the current tab
  const counts = useMemo(() => {
    return {
      all: tabTasks.length,
      pending: tabTasks.filter(t => t.status === 'pending').length,
      in_progress: tabTasks.filter(t => t.status === 'in_progress').length,
      completed: tabTasks.filter(t => t.status === 'completed').length,
      delivered: tabTasks.filter(t => t.status === 'delivered').length,
    };
  }, [tabTasks]);

  // 6. Apply final Search, Status, and Date Filters
  const filteredTasks = useMemo(() => {
    return tabTasks.filter(task => {
      // Status Filter
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;
      
      // Date Filter
      const received = task.receivedAt || task.receivedDate || '';
      if (dateFilter && received !== dateFilter) return false;

      // Search Query
      const q = searchQuery.toLowerCase();
      if (q) {
        const idMatch = task.id?.toLowerCase().includes(q);
        const nameMatch = task.customerName?.toLowerCase().includes(q);
        const typeMatch = task.productType?.toLowerCase().includes(q);
        const brandMatch = task.productBrand?.toLowerCase().includes(q);
        const phoneMatch = task.customerPhone?.includes(q) || task.phone?.includes(q);
        
        if (!idMatch && !nameMatch && !typeMatch && !brandMatch && !phoneMatch) return false;
      }

      return true;
    }).sort((a, b) => {
      // Sort newest first
      const timeA = a.createdAt?.toMillis?.() || new Date(a.receivedAt || 0).getTime() || 0;
      const timeB = b.createdAt?.toMillis?.() || new Date(b.receivedAt || 0).getTime() || 0;
      return timeB - timeA;
    });
  }, [tabTasks, statusFilter, dateFilter, searchQuery]);

  // Delete Handler
  const handleDelete = async (taskId, e) => {
    e.stopPropagation(); // Prevents clicking the row and navigating
    const confirmDelete = window.confirm("Are you sure you want to delete this service?");
    if (confirmDelete) {
      try {
        await deleteDoc(doc(db, "services", taskId));
      } catch (err) {
        console.error("Error deleting document: ", err);
        alert("Failed to delete the service.");
      }
    }
  };

  // Modern Flat Status Badge Component
  const StatusBadge = ({ status }) => {
    let colorClass = 'text-gray-500 border-gray-200 bg-gray-50';
    let label = status?.replace('_', ' ') || 'Unknown';

    if (status === 'pending') {
      colorClass = 'text-orange-600 border-orange-100 bg-orange-50';
    } else if (status === 'in_progress') {
      colorClass = 'text-blue-600 border-blue-100 bg-blue-50';
      label = 'Working';
    } else if (status === 'completed') {
      colorClass = 'text-emerald-600 border-emerald-100 bg-emerald-50';
      label = 'Done';
    } else if (status === 'delivered') {
      colorClass = 'text-purple-600 border-purple-100 bg-purple-50';
    }

    return (
      <span className={`px-2.5 py-1 rounded-md border text-[9px] font-bold uppercase tracking-wider ${colorClass}`}>
        {label}
      </span>
    );
  };

  return (
    <div className="flex flex-col min-h-screen bg-white font-sans pb-24 relative">
      
      {/* Sticky Header */}
      <div className="bg-white px-5 pt-10 pb-0 sticky top-0 z-30 border-b border-gray-100">
        <h2 className="text-2xl font-black text-gray-900 mb-4">Service Board</h2>

        {/* Tab Switcher (Flat Design) */}
        <div className="flex border-b border-gray-100">
          <button 
            onClick={() => { setActiveTab('mine'); setStatusFilter('all'); }} 
            className={`flex-1 py-4 text-xs font-bold text-center border-b-2 transition-colors ${activeTab === 'mine' ? 'border-[#C82327] text-[#C82327]' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
          >
            My Services
          </button>
          <button 
            onClick={() => { setActiveTab('all'); setStatusFilter('all'); }} 
            className={`flex-1 py-4 text-xs font-bold text-center border-b-2 transition-colors ${activeTab === 'all' ? 'border-[#C82327] text-[#C82327]' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
          >
            All Services
          </button>
        </div>
      </div>

      <div className="px-5 py-5 flex-1 flex flex-col gap-5">
        
        {/* Search & Filters */}
        <div className="flex flex-col gap-3">
          {/* Search */}
          <div className="relative w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Search ID, Name, Brand, or Phone..." 
              value={searchQuery} 
              onChange={(e) => setSearchQuery(e.target.value)} 
              className="w-full bg-gray-50 text-sm font-medium pl-10 pr-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-200" 
            />
          </div>

          {/* Filter Row */}
          <div className="flex gap-2">
            <input 
              type="date" 
              value={dateFilter} 
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 bg-gray-50 text-xs font-bold px-3 py-3 rounded-xl border border-gray-100 text-gray-600 outline-none"
            />
            
            <button 
              onClick={() => setDateFilter(new Date().toISOString().split('T')[0])}
              className="bg-gray-50 border border-gray-100 text-gray-600 px-4 py-3 rounded-xl text-xs font-bold"
            >
              Today
            </button>

            <select 
              value={statusFilter} 
              onChange={(e) => setStatusFilter(e.target.value)} 
              className="flex-1 bg-gray-50 text-xs font-bold px-3 py-3 rounded-xl border border-gray-100 text-gray-600 outline-none cursor-pointer"
            >
              <option value="all">All ({counts.all})</option>
              <option value="pending">Pending ({counts.pending})</option>
              <option value="in_progress">Working ({counts.in_progress})</option>
              <option value="completed">Done ({counts.completed})</option>
              <option value="delivered">Delivered ({counts.delivered})</option>
            </select>
          </div>
        </div>

        {/* Task List (Card-Free) */}
        <div className="space-y-3 pt-2">
          {loading ? (
            // Skeleton Loader
            [1, 2, 3, 4].map((i) => (
              <div key={i} className="p-4 border border-gray-100 rounded-2xl animate-pulse bg-gray-50">
                <div className="flex justify-between mb-3">
                  <div className="w-1/2">
                    <div className="h-3 bg-gray-200 rounded w-16 mb-2"></div>
                    <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                  </div>
                  <div className="h-6 bg-gray-200 rounded w-16"></div>
                </div>
                <div className="h-3 bg-gray-200 rounded w-full mb-2"></div>
                <div className="h-3 bg-gray-200 rounded w-2/3 mb-4"></div>
                <div className="flex gap-4">
                  <div className="h-3 bg-gray-200 rounded w-1/4"></div>
                  <div className="h-3 bg-gray-200 rounded w-1/4"></div>
                </div>
              </div>
            ))
          ) : filteredTasks.length > 0 ? (
            filteredTasks.map((task) => {
              const isMine = 
                task.assignedTo === auth.currentUser?.uid || 
                (task.techName && currentTechName && task.techName === currentTechName);

              return (
                <div 
                  key={task.id}
                  onClick={() => navigate(`/dashboard/task-detail/${task.id}`)}
                  className="p-4 border border-gray-100 rounded-2xl cursor-pointer hover:bg-gray-50 transition-colors"
                >
                  {/* Top Row: Details & Badge */}
                  <div className="flex justify-between items-start mb-2">
                    <div className="min-w-0 pr-4">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">{task.id}</p>
                      <h4 className="text-base font-black text-gray-900 truncate">{task.customerName}</h4>
                      
                      <div className="flex items-center gap-1.5 mt-1 text-gray-500">
                        <Phone className="w-3 h-3 text-gray-400" />
                        <span className="text-[10px] font-bold truncate">
                          {task.customerPhone || task.phone || 'No phone provided'}
                        </span>
                      </div>
                    </div>
                    
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <StatusBadge status={task.status} />
                      {isMine && (
                        <button 
                          onClick={(e) => handleDelete(task.id, e)} 
                          className="p-1.5 text-gray-400 hover:text-[#C82327] bg-gray-50 rounded-lg transition-colors border border-gray-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  
                  {/* Problem Description */}
                  <div className="text-xs font-medium text-gray-500 mb-3 line-clamp-2 mt-2">
                    <span className="font-bold text-gray-700">Issue:</span> {task.problem || 'No description provided'}
                  </div>

                  {/* Bottom Info Row */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 pt-3 border-t border-gray-50">
                    <div className="flex items-center gap-1.5 text-gray-500">
                      <Package className="w-3.5 h-3.5 text-gray-400" />
                      <span className="text-[10px] font-bold truncate max-w-[140px]">
                        {task.productBrand ? `${task.productBrand} ` : ''}{task.productType || 'Unknown Item'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-gray-500">
                      <Calendar className="w-3.5 h-3.5 text-gray-400" />
                      <span className="text-[10px] font-bold">{task.receivedAt || 'N/A'}</span>
                    </div>
                    {activeTab === 'all' && task.techName && (
                      <div className="flex items-center gap-1.5 text-gray-500 ml-auto">
                        <User className="w-3.5 h-3.5 text-gray-400" />
                        <span className="text-[10px] font-bold truncate max-w-[80px]">{task.techName}</span>
                      </div>
                    )}
                  </div>

                </div>
              );
            })
          ) : (
            <div className="text-center py-10 bg-gray-50 rounded-2xl border border-gray-100">
              <Package className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-gray-400">No services found matching filters.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}