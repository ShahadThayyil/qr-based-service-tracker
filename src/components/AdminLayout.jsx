import React, { useState } from 'react';
import { useLocation, useNavigate, Outlet } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, QrCode, Users, PlusCircle, LogOut } from 'lucide-react';
import { auth } from '../firebase/firebase';
import { signOut } from 'firebase/auth';

export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [showDropdown, setShowDropdown] = useState(false);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      localStorage.clear();
      sessionStorage.clear();
      setShowDropdown(false);
      navigate('/', { replace: true });
    } catch (error) {
      console.error("Logout Error:", error);
    }
  };

  const navItems = [
    { path: '/admin/dashboard', icon: LayoutDashboard, label: 'Home' },
    { path: '/admin/services', icon: ClipboardList, label: 'Services' },
    { path: '/admin/qr-generator', icon: QrCode, label: 'QR Gen' },
    { path: '/admin/technicians', icon: Users, label: 'Staff' }
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col relative overflow-x-hidden pt-safe pb-safe">

      {/* ================= HEADER ================= */}
      <header className="fixed top-0 left-0 w-full z-40 bg-white border-b border-gray-100 flex justify-between items-center px-6 py-3 pt-safe-top">
        
        {/* LOGO w/ DROPDOWN */}
        <div className="relative">
          <button 
            onClick={() => setShowDropdown(!showDropdown)}
            className="flex items-center gap-2 outline-none focus:outline-none"
          >
            <img
              src="https://res.cloudinary.com/dmtzmgbkj/image/upload/v1780389055/gr3hhut9ld3k0dp00mhe-removebg-preview_cgqsfv.png"
              alt="Company Logo"
              className="h-10 w-auto object-contain"
            /> 
          </button>

          {/* SIMPLE DROPDOWN MENU */}
          {showDropdown && (
            <>
              {/* Invisible backdrop to close dropdown when clicking outside */}
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setShowDropdown(false)} 
              />
              <div className="absolute left-0 mt-2 w-48 bg-white border border-gray-100 rounded-xl z-50 flex flex-col overflow-hidden">
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-gray-700 hover:bg-gray-50 hover:text-[#C82327] transition-colors w-full text-left"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* ================= PAGE CONTENT ================= */}
      <div className="flex-1 w-full pt-16 pb-24">
        <Outlet />
      </div>

      {/* ================= FLOATING INTAKE BUTTON ================= */}
      <button
        onClick={() => navigate('/admin/new-intake')}
        className="fixed bottom-24 right-6 z-50 bg-[#C82327] text-white p-4 rounded-full flex items-center justify-center active:scale-95 transition-transform"
      >
        <PlusCircle className="w-6 h-6" />
      </button>

      {/* ================= BOTTOM NAV ================= */}
      <div className="fixed bottom-0 left-0 w-full z-40 bg-white border-t border-gray-100 px-4 py-2 pb-safe-bottom">
        <div className="flex justify-between items-center max-w-md mx-auto">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            const Icon = item.icon;

            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className="relative flex flex-col items-center justify-center w-14 h-12"
              >
                {/* ACTIVE BACKGROUND */}
                {isActive && (
                  <div className="absolute inset-0 bg-red-50 rounded-xl -z-10" />
                )}

                <Icon
                  className={`w-5 h-5 transition-colors relative z-10 ${
                    isActive ? 'text-[#C82327]' : 'text-gray-400'
                  }`}
                />

                <span
                  className={`text-[9px] font-bold mt-1 relative z-10 ${
                    isActive ? 'text-[#C82327]' : 'text-gray-400'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

    </div>
  );
}