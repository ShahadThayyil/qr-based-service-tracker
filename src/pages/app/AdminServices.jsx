import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, Download, Calendar, Wrench, CheckCircle, Clock, 
  Package, MessageCircle, Trash2, Phone, AlertTriangle, PhoneCall,
  UserX
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { collection, onSnapshot, query, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../../firebase/firebase'; 

export default function AdminServices() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // 1. Fetch Real-time Firebase Data
  useEffect(() => {
    const q = query(collection(db, "services"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setServices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching services:", error);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);
  
  // States
  const [activeSection, setActiveSection] = useState('all'); 
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState(''); // 'YYYY-MM-DD'
  
  // Delete Modal State
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null });

  // Filter valid services (ignoring blank QR docs)
  const validServices = useMemo(() => services.filter(s => s.customerName), [services]);

  // Section-specific filtering (so counts accurately reflect the current tab)
  const sectionServices = useMemo(() => {
    return validServices.filter(service => {
      if (activeSection === 'mine' && service.techName !== 'admin') return false;
      if (activeSection === 'pending_msg' && (service.status !== 'completed' || service.clientMessaged)) return false;
      return true;
    });
  }, [validServices, activeSection]);

  // Calculate Status Counts dynamically based on the current active tab
  const counts = useMemo(() => {
    return {
      all: sectionServices.length,
      pending: sectionServices.filter(s => s.status === 'pending').length,
      in_progress: sectionServices.filter(s => s.status === 'in_progress').length,
      completed: sectionServices.filter(s => s.status === 'completed').length,
      delivered: sectionServices.filter(s => s.status === 'delivered').length,
    };
  }, [sectionServices]);

  // 3. Final Filtering & Sorting Logic
  const filteredServices = useMemo(() => {
    const filtered = sectionServices.filter(service => {
      // --- Standard Filters ---
      const matchesSearch = (service.customerName?.toLowerCase() || '').includes(searchTerm.toLowerCase()) || 
                            (service.id?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                            (service.customerPhone || service.phone || '').includes(searchTerm);
      
      const matchesStatus = statusFilter === 'all' || service.status === statusFilter;
      
      const received = service.receivedAt || service.receivedDate || '';
      const matchesDate = dateFilter ? received === dateFilter : true;
      
      return matchesSearch && matchesStatus && matchesDate;
    });

    // --- Sort Newest First ---
    return filtered.sort((a, b) => {
      const timeA = a.createdAt?.toMillis?.() || new Date(a.receivedAt || a.receivedDate || 0).getTime() || 0;
      const timeB = b.createdAt?.toMillis?.() || new Date(b.receivedAt || b.receivedDate || 0).getTime() || 0;
      return timeB - timeA;
    });

  }, [sectionServices, searchTerm, statusFilter, dateFilter]);

  // 4. Dynamic Chart Data
  const chartData = [
    { name: 'Pending', count: counts.pending, color: '#f97316' },
    { name: 'In Prog', count: counts.in_progress, color: '#3b82f6' },
    { name: 'Completed', count: counts.completed, color: '#10b981' },
    { name: 'Delivered', count: counts.delivered, color: '#8b5cf6' }, 
  ];

  // Export to Excel
  const exportToExcel = () => {
    const exportData = filteredServices.map((s) => ({
      ID: s.id, 
      Customer: s.customerName, 
      Phone: s.customerPhone || s.phone, 
      Item: s.productType || s.item, 
      Brand: s.productBrand,
      Status: s.status?.toUpperCase(), 
      'Received Date': s.receivedAt || s.receivedDate, 
      Technician: s.techName || s.tech,
      'Bill Amount (₹)': s.amount || 0,
      'Client Messaged': s.clientMessaged ? 'Yes' : 'No'
    }));
    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Service_Records");
    XLSX.writeFile(workbook, `Techno_Services_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // UI Helpers
  const handleWhatsAppAlert = (service) => {
    const phone = service.customerPhone || service.phone;
    const item = service.productType || service.item;
    const msg = `Hello ${service.customerName}, your ${item} (ID: ${service.id}) is successfully repaired and ready for pickup! Total Bill: ₹${service.amount || 0}.`;
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleCall = (service) => {
    const phone = service.customerPhone || service.phone;
    if (phone) {
      window.open(`tel:${phone}`, '_self');
    } else {
      alert("No phone number available for this customer.");
    }
  };

  const markContacted = async (e, id) => {
    e.stopPropagation();
    try {
      await updateDoc(doc(db, "services", id), { clientMessaged: true });
    } catch (error) {
      console.error("Error updating contact status:", error);
      alert("Failed to update status.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteDoc(doc(db, "services", deleteModal.id));
      setDeleteModal({ isOpen: false, id: null });
    } catch (error) {
      console.error("Error deleting document:", error);
      alert("Failed to delete service.");
    }
  };

  const StatusBadge = ({ status }) => {
    const configs = {
      pending: { color: 'text-orange-700', bg: 'bg-orange-50 border-orange-100', icon: Clock, label: 'Pending' },
      in_progress: { color: 'text-blue-700', bg: 'bg-blue-50 border-blue-100', icon: Wrench, label: 'In Progress' },
      completed: { color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-100', icon: CheckCircle, label: 'Completed' },
      delivered: { color: 'text-purple-700', bg: 'bg-purple-50 border-purple-100', icon: Package, label: 'Delivered' }
    };
    const config = configs[status] || configs.pending;
    const Icon = config.icon;

    return (
      <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${config.bg} ${config.color}`}>
        <Icon className="w-3 h-3" />
        {config.label}
      </span>
    );
  };

  const getCardStyle = (status) => {
    switch(status) {
      case 'pending': return 'border-orange-100 bg-white';
      case 'in_progress': return 'border-blue-100 bg-white';
      case 'completed': return 'border-emerald-100 bg-white';
      case 'delivered': return 'border-purple-100 bg-white';
      default: return 'border-gray-100 bg-white';
    }
  };

  const getTabLabel = (key) => {
    switch(key) {
      case 'all': return 'All Services';
      case 'mine': return 'My Services';
      case 'pending_msg': return 'To Message';
      default: return key;
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col relative pb-24">
      
      {/* HEADER */}
      <div className="bg-white px-5 pt-10 pb-4 border-b border-gray-100 flex justify-between items-center sticky top-0 z-30">
        <h1 className="text-2xl font-black text-gray-900">Service Records</h1>
        <button 
          onClick={exportToExcel} 
          className="flex items-center gap-1.5 bg-[#C82327] text-white px-4 py-2 rounded-xl font-bold text-[10px] uppercase tracking-wider transition-colors active:bg-red-800"
        >
          <Download className="w-3.5 h-3.5" /> Export
        </button>
      </div>

      {/* TABS */}
      <div className="flex border-b border-gray-100 bg-white">
        {['all', 'mine', 'pending_msg'].map((s) => (
          <button 
            key={s} 
            onClick={() => {
              setActiveSection(s);
              setStatusFilter('all'); // Reset filter when switching tabs
            }} 
            className={`flex-1 py-4 text-xs font-bold text-center border-b-2 transition-colors ${
              activeSection === s 
                ? 'border-[#C82327] text-[#C82327]' 
                : 'border-transparent text-gray-400 hover:text-gray-600'
            }`}
          >
            {getTabLabel(s)}
          </button>
        ))}
      </div>

      <div className="p-5 flex-1 flex flex-col gap-5">
        
        {/* CHART (Flat) - Hidden in 'My Services' and 'To Message' */}
        {activeSection === 'all' && (
          <div className="border border-gray-100 rounded-2xl p-4 bg-gray-50/50">
            <h2 className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">Current Status Overview</h2>
            <div className="h-40 w-full min-h-[160px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 0, left: -25, bottom: 0 }}>
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#9CA3AF', fontWeight: 'bold' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9CA3AF' }} allowDecimals={false} />
                  <Tooltip cursor={{fill: '#F3F4F6'}} contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                  <Bar isAnimationActive={false} dataKey="count" radius={[4, 4, 0, 0]} barSize={32}>
                    {chartData.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* FILTERS & SEARCH - Moved below chart */}
        <div className="flex flex-col gap-3">
          {/* Search - Full Width */}
          <div className="relative w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Search ID, name, or phone..." 
              value={searchTerm} 
              onChange={(e) => setSearchTerm(e.target.value)} 
              className="w-full bg-gray-50 text-sm font-medium pl-10 pr-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-200" 
            />
          </div>

          {/* Filter Row */}
          <div className="flex gap-2">
            <input 
              type="date" 
              title="Date Filter"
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
              title="Status Filter"
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 bg-gray-50 text-xs font-bold px-3 py-3 rounded-xl border border-gray-100 text-gray-600 outline-none cursor-pointer"
            >
              <option value="all">All ({counts.all})</option>
              <option value="pending">Pending ({counts.pending})</option>
              <option value="in_progress">In Progress ({counts.in_progress})</option>
              <option value="completed">Completed ({counts.completed})</option>
              <option value="delivered">Delivered ({counts.delivered})</option>
            </select>
          </div>
        </div>

        {/* LIST OF SERVICES */}
        <div className="space-y-3">
          {isLoading ? (
            // Skeleton Loader
            [1, 2, 3, 4].map((i) => (
              <div key={i} className="animate-pulse border border-gray-100 rounded-2xl p-4 bg-gray-50">
                <div className="h-4 bg-gray-200 rounded w-1/3 mb-2"></div>
                <div className="h-6 bg-gray-200 rounded w-1/2 mb-4"></div>
                <div className="h-10 bg-gray-200 rounded w-full"></div>
              </div>
            ))
          ) : filteredServices.length > 0 ? (
            filteredServices.map(service => (
              <div 
                key={service.id} 
                onClick={() => activeSection !== 'pending_msg' && navigate(`/admin/service/${service.id}`)} 
                className={`p-4 rounded-2xl border transition-colors ${getCardStyle(service.status)} ${activeSection !== 'pending_msg' ? 'cursor-pointer hover:bg-gray-50' : ''}`}
              >
                {/* Header: ID, Name, Status & Delete */}
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{service.id}</span>
                    <h3 className="text-base font-bold text-gray-900 mt-0.5 flex items-center gap-2">
                      {service.customerName}
                    </h3>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={service.status} />
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteModal({ isOpen: true, id: service.id });
                        }} 
                        className="p-1.5 text-gray-400 hover:text-[#C82327] bg-gray-50 rounded-lg transition-colors border border-gray-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {/* Explicit Not Contacted Tag for 'To Message' Tab */}
                    {activeSection === 'pending_msg' && !service.clientMessaged && (
                      <span className="text-[9px] font-bold text-red-500 uppercase tracking-wider flex items-center gap-1">
                        <UserX className="w-3 h-3" /> Not Contacted
                      </span>
                    )}
                  </div>
                </div>

                {/* DETAILS GRID */}
                <div className="grid grid-cols-2 gap-y-2 mt-3 text-xs font-medium border-t border-gray-100 pt-3">
                  <div className="text-gray-500">
                    Item: <span className="text-gray-900 font-bold ml-1">{service.productType || service.item || 'N/A'}</span>
                  </div>
                  <div className="text-gray-500 flex justify-end items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span className="text-gray-900 font-bold">{service.receivedAt || service.receivedDate || 'N/A'}</span>
                  </div>
                  <div className="text-gray-500 flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    <span className="text-gray-900 font-bold">{service.customerPhone || service.phone || 'N/A'}</span>
                  </div>
                  <div className="text-gray-500 flex justify-end items-center">
                    Tech: <span className="text-gray-900 font-bold ml-1">{service.techName || service.tech || 'Unassigned'}</span>
                  </div>
                  <div className="col-span-2 text-gray-500 mt-1">
                    Problem: <span className="text-gray-900 font-bold ml-1 line-clamp-2">{service.problem || 'Not specified'}</span>
                  </div>
                </div>

                {/* Actions for 'To Message' Tab */}
                {activeSection === 'pending_msg' && (
                  <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-gray-100">
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleCall(service)} 
                        className="flex-1 py-3 rounded-xl font-bold text-xs text-blue-700 bg-blue-50 border border-blue-100 flex items-center justify-center gap-1.5 transition-colors hover:bg-blue-100"
                      >
                        <PhoneCall className="w-4 h-4" /> Call Now
                      </button>
                      <button 
                        onClick={() => handleWhatsAppAlert(service)} 
                        className="flex-1 py-3 rounded-xl font-bold text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 flex items-center justify-center gap-1.5 transition-colors hover:bg-emerald-100"
                      >
                        <MessageCircle className="w-4 h-4" /> WhatsApp
                      </button>
                    </div>
                    {/* Mark Contacted Button - Removes card from tab */}
                    <button 
                      onClick={(e) => markContacted(e, service.id)} 
                      className="w-full py-3 rounded-xl font-bold text-xs text-gray-700 bg-gray-100 border border-gray-200 flex items-center justify-center gap-1.5 transition-colors hover:bg-gray-200"
                    >
                      <CheckCircle className="w-4 h-4" /> Mark as Contacted
                    </button>
                  </div>
                )}                
              </div>
            ))
          ) : (
            // Empty State
            <div className="text-center py-10 border border-gray-100 rounded-2xl bg-gray-50">
              <Package className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-gray-400">No services found matching filters.</p>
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
            <h3 className="text-lg font-black text-gray-900 text-center mb-2">Delete Record?</h3>
            <p className="text-xs text-gray-500 text-center mb-6">
              This action cannot be undone. This service record will be permanently removed from the database.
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