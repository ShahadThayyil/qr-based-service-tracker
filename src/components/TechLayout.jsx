import React, { useState } from 'react';
import { useLocation, useNavigate, Outlet } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, User, LogOut, Camera, AlertTriangle } from 'lucide-react';
import { signOut } from 'firebase/auth'; 
import { auth } from '../firebase/firebase'; 

export default function TechLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const navItems = [
    { path: '/dashboard', icon: LayoutDashboard, label: 'Home' },
    { path: '/dashboard/tasks', icon: ClipboardList, label: 'Tasks' },
    { path: '/dashboard/profile', icon: User, label: 'Profile' }
  ];

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setShowLogoutModal(false);
      navigate('/');
    } catch (error) {
      console.error("Error signing out: ", error);
    }
  };

  const isScannerPage = location.pathname === '/dashboard/scanner';

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col relative font-sans pt-safe pb-safe">

      {/* --- LOGOUT MODAL --- */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div 
            onClick={() => setShowLogoutModal(false)}
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
          />
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 relative z-10 border border-gray-100">
            <div className="w-14 h-14 bg-red-50 text-[#C82327] rounded-full flex items-center justify-center mb-5 mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-black text-gray-900 text-center mb-2 tracking-tight">
              End Session?
            </h3>
            <p className="text-sm font-medium text-gray-500 text-center mb-8">
              Are you sure you want to log out of your account?
            </p>
            
            <div className="flex gap-3">
              <button 
                onClick={() => setShowLogoutModal(false)} 
                className="flex-1 py-3.5 rounded-xl font-bold text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 active:scale-95 transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleLogout} 
                className="flex-1 py-3.5 rounded-xl font-bold text-sm text-white bg-[#C82327] hover:bg-red-800 active:scale-95 transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- HEADER --- */}
      <header className="fixed top-0 left-0 w-full z-40 bg-white border-b border-gray-100 px-6 py-3 pt-safe-top flex justify-between items-center">
        <div className="flex items-center gap-2">
          <img
            src="https://res.cloudinary.com/dmtzmgbkj/image/upload/v1780389055/gr3hhut9ld3k0dp00mhe-removebg-preview_cgqsfv.png"
            alt="Company Logo"
            className="h-10 w-auto object-contain"
          /> 
        </div>
        <button 
          onClick={() => setShowLogoutModal(true)}
          className="text-gray-600 rounded-xl flex items-center justify-center hover:bg-red-50 hover:text-[#C82327] active:scale-95 transition-colors"
          aria-label="Logout"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      {/* --- PAGE CONTENT --- */}
      <main className="flex-1 w-full pt-16 pb-24">
        <Outlet />
      </main>

      {/* --- FLOATING ACTION BUTTON (SCANNER) --- */}
      {!isScannerPage && (
        <button
          onClick={() => navigate('/dashboard/scanner')}
          className="fixed bottom-24 right-6 z-50 bg-[#C82327] text-white p-4 rounded-full flex items-center justify-center active:scale-95 transition-transform"
          aria-label="Open Scanner"
        >
          <Camera className="w-6 h-6" />
        </button>
      )}

      {/* --- BOTTOM NAVIGATION --- */}
      <nav className="fixed bottom-0 left-0 w-full z-40 bg-white border-t border-gray-100 px-4 py-2 pb-safe-bottom">
        <div className="flex justify-between items-center max-w-md mx-auto">
          {navItems.map((item) => {
            const isActive = item.path === '/dashboard' 
              ? location.pathname === '/dashboard' 
              : location.pathname.startsWith(item.path);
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
                
                <Icon className={`w-5 h-5 transition-colors relative z-10 ${isActive ? 'text-[#C82327]' : 'text-gray-400'}`} />
                <span className={`text-[9px] font-bold mt-1 uppercase tracking-wider relative z-10 transition-colors ${isActive ? 'text-[#C82327]' : 'text-gray-400'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      
    </div>
  );
}