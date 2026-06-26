import React, { useState, useEffect } from 'react';
import { PieChart, User } from 'lucide-react';
import { collection, onSnapshot, query, doc, getDoc } from 'firebase/firestore';
import { db, auth } from '../../firebase/firebase';

export default function TechProfile() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentTechName, setCurrentTechName] = useState('');

  useEffect(() => {
    const fetchTechData = async () => {
      if (auth.currentUser) {
        const techSnap = await getDoc(doc(db, "technicians", auth.currentUser.uid));
        if (techSnap.exists()) setCurrentTechName(techSnap.data().fullName || '');
      }
    };
    fetchTechData();
  }, []);

  useEffect(() => {
    const q = query(collection(db, "services"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const allTasks = snapshot.docs.map(doc => doc.data());
      const myTasks = allTasks.filter(task => {
        if (!task.customerName || task.status === 'qr_printed') return false; 
        return task.assignedTo === auth.currentUser?.uid || 
               (task.techName && currentTechName && task.techName === currentTechName);
      });
      setTasks(myTasks);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [currentTechName]);

  const completedCount = tasks.filter(t => t.status === 'completed' || t.status === 'delivered').length;
  const pendingCount = tasks.filter(t => t.status === 'pending' || t.status === 'in_progress').length;
  const total = tasks.length || 1;

  const expertiseCounts = tasks.reduce((acc, task) => {
    const type = task.productType || 'Other';
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  const expertiseData = Object.entries(expertiseCounts)
    .map(([label, count]) => ({ label, count, percent: Math.round((count / total) * 100) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4); 

  const successRate = tasks.length > 0 ? Math.round((completedCount / total) * 100) : 0;

  if (loading) return <div className="min-h-screen flex items-center justify-center text-gray-400 font-bold text-sm">Loading Profile...</div>;

  return (
    <div className="px-5 py-8 space-y-6 font-sans bg-white min-h-screen pb-24">
      
      {/* Profile Header */}
      <div className="flex flex-col items-center pt-4">
        <div className="w-24 h-24 bg-gray-50 border border-gray-200 rounded-full flex items-center justify-center text-3xl font-black text-gray-400 mb-4 overflow-hidden">
          {auth.currentUser?.email ? (
            auth.currentUser.email.charAt(0).toUpperCase()
          ) : (
            <User className="w-10 h-10 text-gray-300" />
          )}
        </div>
        <h2 className="text-xl font-black text-gray-900">{currentTechName || 'Technician'}</h2>
        <p className="text-xs font-bold text-gray-400 mt-1">{auth.currentUser?.email || 'No email associated'}</p>
      </div>

      {/* Account Status */}
      <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Account Status</p>
          <p className="text-sm font-black text-gray-900">Verified Technician</p>
        </div>
        <div className="bg-emerald-100/50 px-4 py-2 rounded-xl border border-emerald-100">
          <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider">Active</span>
        </div>
      </div>

      {/* Radial Stats */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100">
        <h3 className="text-[11px] font-bold text-gray-500 mb-6 flex items-center gap-2 uppercase tracking-wider">
          <PieChart className="w-4 h-4 text-[#C82327]"/> Service Record
        </h3>
        <div className="flex items-center justify-between px-2">
          <div className="relative w-24 h-24">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="40" fill="transparent" stroke="#F3F4F6" strokeWidth="10" />
              <circle 
                cx="50" cy="50" r="40" 
                fill="transparent" 
                stroke="#10B981" 
                strokeWidth="10" 
                strokeLinecap="round" 
                strokeDasharray="251" 
                strokeDashoffset={251 - (251 * (completedCount / total))} 
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-black text-gray-900">{tasks.length}</span>
              <span className="text-[9px] font-bold text-gray-400 uppercase">Total</span>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-emerald-500" />
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider leading-none mb-1">Completed</p>
                <p className="text-sm font-black text-gray-900 leading-none">{completedCount}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-orange-400" />
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider leading-none mb-1">Ongoing</p>
                <p className="text-sm font-black text-gray-900 leading-none">{pendingCount}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Expertise Matrix */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100">
        <h3 className="text-[11px] font-bold text-gray-500 mb-6 uppercase tracking-wider">Most Serviced Appliances</h3>
        {expertiseData.length > 0 ? (
          <div className="space-y-5">
            {expertiseData.map((category, index) => (
              <div key={index}>
                <div className="flex justify-between text-xs font-bold text-gray-700 mb-2">
                  <span>{category.label}</span>
                  <span className="text-gray-400">{category.percent}%</span>
                </div>
                <div className="h-2 w-full bg-gray-50 rounded-full overflow-hidden border border-gray-100">
                  <div style={{ width: `${category.percent}%` }} className="h-full bg-[#C82327]" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs font-bold text-gray-400 italic">No appliance data recorded yet.</p>
        )}
      </div>

      {/* Quality Score */}
      <div className="bg-gray-50 p-6 rounded-2xl border border-gray-100">
        <h3 className="text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">Success Rate</h3>
        <p className="text-[10px] font-bold text-gray-400 mb-4">Percentage of services successfully completed</p>
        <div className="flex items-baseline gap-2">
            <span className="text-4xl font-black text-gray-900">{successRate}%</span>
            {successRate >= 80 ? (
              <span className="text-xs font-bold text-emerald-600 mb-1.5">Excellent</span>
            ) : successRate >= 50 ? (
              <span className="text-xs font-bold text-orange-500 mb-1.5">Good</span>
            ) : (
              <span className="text-xs font-bold text-gray-500 mb-1.5">Needs Improvement</span>
            )}
        </div>
      </div>

    </div>
  );
}