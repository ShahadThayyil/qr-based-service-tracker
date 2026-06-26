import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import PullToRefresh from 'react-simple-pull-to-refresh';

// 🔥 FIREBASE AUTH IMPORTS
import { auth } from './firebase/firebase';
import { onAuthStateChanged } from 'firebase/auth';

// Components
import AdminLayout from './components/AdminLayout';
import TechLayout from './components/TechLayout';

// Admin Pages
import Login from './pages/app/Login';
import AdminDashboard from './pages/app/AdminDashboard';
import AdminServices from './pages/app/AdminServices';
import AdminNewIntake from './pages/app/AdminNewIntake';
import AdminQRGenerator from './pages/app/AdminQRGenerator';
import AdminTechnicians from './pages/app/AdminTechnicians';
import AdminServiceDetail from './pages/app/AdminServiceDetail';

// Technician Pages
import TechDashboard from './pages/tech/TechDashboard';
import TechTasks from './pages/tech/TechTasks';
import TechScanner from './pages/tech/TechScanner';
import TechTaskDetail from './pages/tech/TechTaskDetail';
import TechProfile from './pages/tech/TechProfile';

// --- ANIMATION WRAPPER ---
const PageWrapper = ({ children }) => {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        className="w-full h-full min-h-screen bg-[#FAFAFA]"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

// --- 🔥 PULL TO REFRESH WRAPPER 🔥 ---
const RefreshWrapper = ({ children }) => {
  const handleRefresh = async () => {
    try {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true);
      }
      window.location.reload();
    } catch (error) {
      console.error("Refresh failed:", error);
    }
  };

  return (
    <PullToRefresh
      onRefresh={handleRefresh}
      pullingContent={
        <div className="flex items-center justify-center py-6 text-xs font-bold text-gray-400">
          ↓ Pull to refresh
        </div>
      }
      refreshingContent={
        <div className="flex items-center justify-center py-6 text-xs font-bold text-[#C82327] animate-pulse">
          ↻ Syncing Firebase Database...
        </div>
      }
    >
      {children}
    </PullToRefresh>
  );
};

const AndroidAppRoutes = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // 🔥 AUTH STATES
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authUser, setAuthUser] = useState(null);

  // 🔥 INITIALIZE AUTH
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setAuthUser(currentUser);
      setCheckingAuth(false);
    });
    return () => unsubscribe();
  }, []);

  // 🔥 SAFE REDIRECT LOGIC
  useEffect(() => {
    if (checkingAuth) return;

    // Redirect logged-in users away from the login page
    if (authUser && location.pathname === "/") {
      if (authUser.email?.includes('admin')) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    }

    // Block logged-out users from protected routes
    const protectedRoutes = ['/admin', '/dashboard'];
    const isProtected = protectedRoutes.some(route => location.pathname.startsWith(route));

    if (!authUser && isProtected) {
      navigate('/', { replace: true });
    }
  }, [authUser, checkingAuth, location.pathname, navigate]);

  // 🔥 LOADING SCREEN
  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex flex-col items-center justify-center">
        <div className="w-14 h-14 border-4 border-[#C82327] border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-5 text-sm font-bold text-gray-500">
          Loading Techno Steel Qr Manager...
        </p>
      </div>
    );
  }

  // Prevent flashing protected content before the redirect processes
  const protectedRoutes = ['/admin', '/dashboard'];
  const isProtected = protectedRoutes.some(route => location.pathname.startsWith(route));
  if (!authUser && isProtected) return null;

  return (
    <Routes location={location}>
      {/* LOGIN */}
      <Route
        path="/"
        element={
          <PageWrapper>
            <Login />
          </PageWrapper>
        }
      />

      {/* ADMIN ROUTES */}
      <Route element={<AdminLayout />}>
        <Route path="/admin/dashboard" element={<RefreshWrapper><AdminDashboard /></RefreshWrapper>} />
        <Route path="/admin/services" element={<RefreshWrapper><AdminServices /></RefreshWrapper>} />
        <Route path="/admin/new-intake" element={<RefreshWrapper><AdminNewIntake /></RefreshWrapper>} />
        <Route path="/admin/qr-generator" element={<AdminQRGenerator />} />
        <Route path="/admin/technicians" element={<RefreshWrapper><AdminTechnicians /></RefreshWrapper>} />
        <Route path="/admin/service/:id" element={<RefreshWrapper><AdminServiceDetail /></RefreshWrapper>} />
      </Route>

      {/* TECH ROUTES */}
      <Route path="/dashboard" element={<TechLayout />}>
        <Route index element={<RefreshWrapper><TechDashboard /></RefreshWrapper>} />
        <Route path="tasks" element={<RefreshWrapper><TechTasks /></RefreshWrapper>} />
        <Route path="scanner" element={<TechScanner />} />
        <Route path="task-detail/:id" element={<RefreshWrapper><TechTaskDetail /></RefreshWrapper>} />
        <Route path="profile" element={<RefreshWrapper><TechProfile /></RefreshWrapper>} />
      </Route>
    </Routes>
  );
};

export default function App() {
  const [platform, setPlatform] = useState('');
  useEffect(() => {
    const setupDevice = async () => {
      if (Capacitor.isNativePlatform()) {
        try {
          // Transparent Top Status Bar
          await StatusBar.setOverlaysWebView({ overlay: true });
          await StatusBar.setStyle({ style: Style.Dark }); 
        } catch (err) {
          console.log("Status bar config failed or not available", err);
        }
      }
    };

    setPlatform(Capacitor.getPlatform());
    setupDevice();
  }, []);

  return (
    <Router>
      <AndroidAppRoutes />
    </Router>
  );
}