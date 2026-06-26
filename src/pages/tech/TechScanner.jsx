import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  User,
  Package,
  Image as ImageIcon,
  Plus,
  Trash2,
  AlertCircle,
  Database,
  Settings,
  Activity,
  MessageCircle,
  PhoneCall,
  Camera,
  ArrowLeft
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db } from '../../firebase/firebase';

export default function TechScanner() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const scannerStarted = useRef(false);

  // =========================
  // UI STATES
  // =========================
  const [scanResult, setScanResult] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [viewingImage, setViewingImage] = useState(null);

  // Tracks if this task belongs to another technician
  const [isOtherTech, setIsOtherTech] = useState(false);

  // =========================
  // FORM DATA
  // =========================
  const [formData, setFormData] = useState({
    id: '',
    status: 'pending',
    receivedAt: new Date().toISOString().split('T')[0],
    completedAt: '',
    techName: '',
    techPhone: '',
    customerName: '',
    customerPhone: '',
    customerLocation: '',
    productBrand: '',
    productType: '',
    problem: '',
    amount: '',
    images: [],
    inspectionPoints: [],
    createdAt: null
  });

  // =========================
  // CLOUDINARY UPLOAD
  // =========================
  const uploadToCloudinary = async (file) => {
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
    const data = new FormData();
    data.append('file', file);
    data.append('upload_preset', uploadPreset);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: 'POST',
        body: data
      }
    );

    const uploaded = await res.json();
    console.log(uploaded);

    if (!uploaded.secure_url) {
      throw new Error(
        uploaded.error?.message || 'Cloudinary upload failed'
      );
    }
    return uploaded.secure_url;
  };

  // =========================
  // START SCANNER
  // =========================
  useEffect(() => {
    if (scannerStarted.current) return;
    scannerStarted.current = true;

    const startScanner = async () => {
      try {
        // Request ML Kit permissions
        const { camera } = await BarcodeScanner.requestPermissions();

        if (camera !== 'granted' && camera !== 'limited') {
          alert('Camera permission denied. Please allow camera access in settings to scan QR codes.');
          navigate('/dashboard/tasks');
          return;
        }

        // Start ML Kit scan
        const result = await BarcodeScanner.scan();

        // Cancelled or no result
        if (!result || !result.barcodes || result.barcodes.length === 0) {
          navigate('/dashboard/tasks');
          return;
        }

        const scannedId = result.barcodes[0].rawValue;

        try {
          const currentUser = auth.currentUser;
          let technicianName = '';
          let technicianPhone = '';

          if (currentUser) {
            const techRef = doc(db, 'technicians', currentUser.uid);
            const techSnap = await getDoc(techRef);

            if (techSnap.exists()) {
              const techData = techSnap.data();
              technicianName = techData.fullName || '';
              technicianPhone = techData.phone || '';
            }
          }

          const serviceRef = doc(db, 'services', scannedId);
          const serviceSnap = await getDoc(serviceRef);

          if (serviceSnap.exists()) {
            const existingData = serviceSnap.data();

            const otherTechClaimed =
              existingData.techName &&
              technicianName &&
              existingData.techName !== technicianName;

            setIsOtherTech(otherTechClaimed);

            // FIX: If status is 'qr_printed' (blank scan), force it to 'pending'
            let finalStatus = existingData.status || 'pending';
            if (finalStatus === 'qr_printed') {
              finalStatus = 'pending';
            }

            setFormData((prev) => ({
              ...prev,
              ...existingData,
              id: scannedId,
              status: finalStatus,
              receivedAt:
                existingData.receivedAt ||
                new Date().toISOString().split('T')[0],
              completedAt: existingData.completedAt || '',
              // FIX: Automatically assign to current tech if unassigned or if it's a new intake
              techName: otherTechClaimed
                ? existingData.techName
                : existingData.techName || technicianName,
              techPhone: otherTechClaimed
                ? existingData.techPhone
                : existingData.techPhone || technicianPhone,
              images: (existingData.images || [])
                .map((img) =>
                  typeof img === 'string'
                    ? img
                    : img?.secure_url || img?.url
                )
                .filter(Boolean),
              inspectionPoints: existingData.inspectionPoints || []
            }));

            // FIX: Treat 'qr_printed' documents as 'new' for UI purposes (shows the Register Header)
            setScanResult(existingData.status === 'qr_printed' ? 'new' : 'existing');
            
          } else {
            const today = new Date().toISOString().split('T')[0];
            setIsOtherTech(false);

            setFormData((prev) => ({
              ...prev,
              id: scannedId,
              status: 'pending',
              receivedAt: today,
              completedAt: '',
              techName: technicianName,
              techPhone: technicianPhone,
              customerName: '',
              customerPhone: '',
              customerLocation: '',
              productBrand: '',
              productType: '',
              problem: '',
              amount: '',
              images: [],
              inspectionPoints: []
            }));

            setScanResult('new');
          }
        } catch (err) {
          console.error(err);
          alert('Failed to load service data from database.');
          navigate('/dashboard/tasks');
        }
      } catch (err) {
        console.error('Scanner error:', err);
        // Do not alert if the user simply cancelled/closed the camera
        if (err.message && !err.message.toLowerCase().includes('canceled')) {
          alert(`Scanner Error: ${err.message || 'Something went wrong while scanning.'}`);
        }
        navigate('/dashboard/tasks');
      }
    };

    startScanner();
  }, [navigate]);

  // =========================
  // HANDLE INPUT
  // =========================
  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  // =========================
  // STATUS
  // =========================
  const handleStatusChange = (newStatus) => {
    const current = formData.status;
    const flow = ['pending', 'in_progress', 'completed', 'delivered'];

    const currentIndex = flow.indexOf(current);
    const newIndex = flow.indexOf(newStatus);

    // prevent going backwards
    if (newIndex < currentIndex) {
      alert('You cannot move status backward');
      return;
    }

    // enforce order skipping
    if (newStatus === 'completed' && current !== 'in_progress') {
      alert('Move to In Progress first');
      return;
    }

    setFormData(prev => ({
      ...prev,
      status: newStatus,
      completedAt:
        newStatus === 'completed' || newStatus === 'delivered'
          ? prev.completedAt || new Date().toISOString().split('T')[0]
          : ''
    }));
  };

  // Dynamically resolve allowed statuses
  let allowedStatuses = ['pending', 'in_progress', 'completed'];
  if (formData.status === 'completed' || formData.status === 'delivered') {
    allowedStatuses.push('delivered');
  }
  if (isOtherTech) {
    allowedStatuses = [formData.status, 'delivered'];
  }
  allowedStatuses = [...new Set(allowedStatuses)];

  // =========================
  // NOTES
  // =========================
  const handlePointChange = (index, value) => {
    const updated = [...(formData.inspectionPoints || [])];
    updated[index] = value;
    setFormData({
      ...formData,
      inspectionPoints: updated
    });
  };

  const addPoint = () => {
    setFormData({
      ...formData,
      inspectionPoints: [...(formData.inspectionPoints || []), '']
    });
  };

  const removePoint = (index) => {
    setFormData({
      ...formData,
      inspectionPoints: (formData.inspectionPoints || []).filter(
        (_, i) => i !== index
      )
    });
  };

  // =========================
  // IMAGE UPLOAD (GALLERY)
  // =========================
  const handleImageUpload = async (e) => {
    try {
      const files = Array.from(e.target.files);
      if (!files.length) return;

      setIsUploading(true); 
      const uploadedUrls = [];

      for (const file of files) {
        const imageUrl = await uploadToCloudinary(file);
        if (imageUrl) {
          uploadedUrls.push(imageUrl);
        }
      }

      setFormData((prev) => ({
        ...prev,
        images: [...(prev.images || []), ...uploadedUrls]
      }));
    } catch (err) {
      console.error(err);
      alert('Image upload failed. Please try again.');
    } finally {
      setIsUploading(false); 
    }
  };

  // =========================
  // IMAGE UPLOAD (CAMERA)
  // =========================
  const handleNativeImageUpload = async () => {
    if (isOtherTech) return;
    try {
      const image = await CapacitorCamera.getPhoto({
        quality: 70,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera
      });

      setIsUploading(true); 
      const imageUrl = await uploadToCloudinary(image.dataUrl);

      if (imageUrl) {
        setFormData((prev) => ({
          ...prev,
          images: [...(prev.images || []), imageUrl]
        }));
      }
    } catch (err) {
      if (err.message !== 'User cancelled photos app') {
        console.error(err);
        alert('Camera upload failed. Please try again.');
      }
    } finally {
      setIsUploading(false); 
    }
  };

  const removeImage = (index) => {
    setFormData({
      ...formData,
      images: (formData.images || []).filter((_, i) => i !== index)
    });
  };

  // =========================
  // COMMUNICATION
  // =========================
  const handleWhatsApp = () => {
    if (!formData.customerPhone) return;
    const msg = `Hello ${formData.customerName}, your service for the ${formData.productBrand} ${formData.productType} (ID: ${formData.id}) is complete. Total Bill: ₹${formData.amount || 0}. Please collect it. Thanks, Techno Steel.`;
    window.open(
      `https://wa.me/91${formData.customerPhone}?text=${encodeURIComponent(msg)}`,
      '_blank'
    );
  };

  const handleCall = () => {
    if (!formData.customerPhone) return;
    window.open(`tel:${formData.customerPhone}`, '_self');
  };

  // =========================
  // SAVE
  // =========================
  const handleSave = async () => {
    if (!formData.customerName || !formData.productType) {
      alert('Please fill customer name and item type before saving.');
      return;
    }

    // BILL AMOUNT REQUIRED
    if (
      (formData.status === 'completed' || formData.status === 'delivered') &&
      !formData.amount
    ) {
      alert('Bill amount required for completed or delivered status.');
      return;
    }

    setIsSaving(true);

    try {
      const cleanData = {
        id: formData.id || '',
        status: formData.status || 'pending',
        receivedAt: formData.receivedAt || '',
        completedAt:
          (formData.status === 'completed' || formData.status === 'delivered')
            ? (formData.completedAt || new Date().toISOString().split('T')[0])
            : '',
        techName: formData.techName || '',
        techPhone: formData.techPhone || '',
        customerName: formData.customerName || '',
        customerPhone: formData.customerPhone || '',
        customerLocation: formData.customerLocation || '',
        productBrand: formData.productBrand || '',
        productType: formData.productType || '',
        problem: formData.problem || '',
        amount: formData.amount || '',
        images: Array.isArray(formData.images)
          ? formData.images.filter(Boolean)
          : [],
        inspectionPoints: Array.isArray(formData.inspectionPoints)
          ? formData.inspectionPoints.filter(Boolean)
          : []
      };

      const serviceRef = doc(db, 'services', cleanData.id);

      if (scanResult === 'new') {
        await setDoc(serviceRef, {
          ...cleanData,
          createdAt: serverTimestamp()
        });
      } else {
        await updateDoc(serviceRef, cleanData);
      }

      const currentUser = auth.currentUser;

      // UPDATE TECHNICIAN ACTIVE TASK
      if (currentUser && !isOtherTech) {
        const techRef = doc(db, 'technicians', currentUser.uid);

        // CLEAR TASK IF DELIVERED
        if (cleanData.status === 'delivered') {
          await updateDoc(techRef, { currentTask: null });
        } else {
          await updateDoc(techRef, {
            currentTask: {
              id: cleanData.id,
              item: cleanData.productType
            }
          });
        }
      }

      alert(scanResult === 'new' ? 'New Service Registered Successfully!' : 'Service Updated Successfully!');
      navigate('/dashboard/tasks');

    } catch (err) {
      console.error('Firebase Save Error:', err);
      alert('Failed to save to database. Please check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-transparent font-sans flex flex-col w-full pb-24">

      {/* IMAGE VIEWER */}
      {viewingImage && (
        <div
          className="fixed inset-0 z-[80] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setViewingImage(null)}
        >
          <div
            className="relative bg-white p-2 rounded-2xl max-w-3xl w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="absolute -top-4 -right-4 p-2 bg-[#C82327] rounded-full text-white border border-red-700"
              onClick={() => setViewingImage(null)}
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={viewingImage}
              alt=""
              className="max-w-full max-h-[80vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      {/* MAIN CONTENT (FULL PAGE LAYOUT) */}
      {scanResult && (
        <div className="flex flex-col w-full h-full">

          {/* HEADER */}
          <div className="bg-white px-5 pt-10 pb-4 flex justify-between items-center border-b border-gray-100 sticky top-0 z-[50]">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/dashboard/tasks')}
                className="w-10 h-10 bg-gray-50 hover:bg-gray-100 rounded-xl flex items-center justify-center transition-all text-gray-700 active:scale-95"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h3 className="text-xl font-black text-gray-900">
                  {scanResult === 'new' ? 'Register Service' : 'Service Details'}
                </h3>
                <p className="text-[10px] font-bold text-[#C82327] uppercase mt-0.5">
                  ID : {formData.id}
                </p>
              </div>
            </div>
          </div>

          {/* FORM SECTIONS */}
          <div className="px-5 py-6 space-y-0 bg-white">

            {/* ALERT FOR NEW */}
            {scanResult === 'new' && (
              <div className="bg-orange-50 border border-orange-100 p-4 rounded-xl flex items-start gap-3 mb-6">
                <AlertCircle className="w-4 h-4 text-orange-500 mt-0.5 shrink-0" />
                <p className="text-[10px] font-bold text-orange-800 uppercase tracking-wider">
                  New QR detected. Fill the form below to register this service.
                </p>
              </div>
            )}

            {/* ALERT FOR LOCKED RECORD */}
            {isOtherTech && (
              <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl flex items-start gap-3 mb-6">
                <AlertCircle className="w-4 h-4 text-gray-500 mt-0.5 shrink-0" />
                <p className="text-[10px] font-bold text-gray-700 uppercase tracking-wider">
                  This service is managed by {formData.techName}. Fields are locked, but you can mark it as delivered.
                </p>
              </div>
            )}

            {/* STATUS */}
            <div className="py-6 border-b border-gray-100">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#C82327] uppercase mb-4">
                <Settings className="w-4 h-4" /> Workflow Status
              </div>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Current Phase</label>
                  <div className="grid grid-cols-2 gap-3">
                    {allowedStatuses.map((s) => (
                      <button
                        key={s}
                        onClick={() => handleStatusChange(s)}
                        className={`py-3.5 rounded-xl text-xs font-black border ${
                          (formData.status || 'pending') === s
                            ? 'bg-[#C82327] text-white border-[#C82327]'
                            : 'bg-gray-50 text-gray-500 border-gray-100'
                        }`}
                      >
                        {s.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="col-span-2 grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
                      Intake Date
                    </label>
                    <input
                      type="date"
                      name="receivedAt"
                      value={formData.receivedAt || ''}
                      disabled
                      className="w-full bg-gray-50 text-xs font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
                      Completion Date
                    </label>
                    <input
                      type="date"
                      name="completedAt"
                      value={formData.completedAt}
                      onChange={handleChange}
                      disabled
                      className="w-full bg-gray-50 text-xs font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* TECH */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Assigned Technician</label>
                  <input
                    type="text"
                    value={formData.techName}
                    disabled
                    className="w-full bg-gray-50 border border-gray-100 text-xs font-bold text-gray-700 px-4 py-3.5 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Technician Contact</label>
                  <input
                    type="text"
                    value={formData.techPhone}
                    disabled
                    className="w-full bg-gray-50 border border-gray-100 text-xs font-bold text-gray-700 px-4 py-3.5 rounded-xl outline-none"
                  />
                </div>
              </div>
            </div>

            {/* CUSTOMER */}
            <div className="py-8 border-b border-gray-100">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#C82327] uppercase mb-4">
                <User className="w-4 h-4" /> Client Information
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Full Name</label>
                  <input
                    type="text"
                    name="customerName"
                    placeholder="Customer Name"
                    value={formData.customerName}
                    onChange={handleChange}
                    disabled={isOtherTech}
                    className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 outline-none disabled:opacity-60"
                  />
                </div>
                
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Phone Number</label>
                  <div className="relative">
                    <PhoneCall className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="tel"
                      name="customerPhone"
                      placeholder="Phone"
                      value={formData.customerPhone}
                      onChange={handleChange}
                      disabled={isOtherTech}
                      className="w-full bg-gray-50 text-sm font-bold text-gray-900 pl-10 pr-4 py-3.5 rounded-xl border border-gray-100 outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* FIX: Always active Communication Buttons as long as there is a phone number */}
                {formData.customerPhone && (
                  <div className="flex gap-3 mt-2">
                    <button
                      onClick={handleCall}
                      className="flex-1 py-3.5 bg-blue-50 text-blue-600 border border-blue-100 rounded-xl font-bold text-xs flex justify-center items-center gap-2"
                    >
                      <PhoneCall className="w-4 h-4" /> Call Now
                    </button>
                    <button
                      onClick={handleWhatsApp}
                      className="flex-1 py-3.5 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-xl font-bold text-xs flex justify-center items-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" /> WhatsApp
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Location/Address</label>
                  <textarea
                    name="customerLocation"
                    rows="2"
                    placeholder="Location"
                    value={formData.customerLocation}
                    onChange={handleChange}
                    disabled={isOtherTech}
                    className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 outline-none resize-none disabled:opacity-60"
                  />
                </div>
              </div>
            </div>

            {/* PRODUCT */}
            <div className="py-8 border-b border-gray-100">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#C82327] uppercase mb-4">
                <Package className="w-4 h-4" /> Appliance Details
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Brand</label>
                    <input
                      type="text"
                      name="productBrand"
                      placeholder="Brand"
                      value={formData.productBrand}
                      onChange={handleChange}
                      disabled={isOtherTech}
                      className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Category</label>
                    <input
                      type="text"
                      name="productType"
                      placeholder="Item Type"
                      value={formData.productType}
                      onChange={handleChange}
                      disabled={isOtherTech}
                      className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Issue Description</label>
                  <textarea
                    name="problem"
                    rows="2"
                    placeholder="Problem Description"
                    value={formData.problem}
                    onChange={handleChange}
                    disabled={isOtherTech}
                    className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 resize-none outline-none disabled:opacity-60"
                  />
                </div>

                {/* IMAGES */}
                <div className="pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4" /> Visual Records
                    </label>

                    {!isOtherTech && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploading}
                          className="text-gray-600 font-bold text-[10px] bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-md disabled:opacity-50"
                        >
                          Gallery
                        </button>
                        <button
                          onClick={handleNativeImageUpload}
                          disabled={isUploading}
                          className="text-white font-bold text-[10px] bg-gray-900 px-3 py-1.5 rounded-md flex items-center gap-1 disabled:opacity-50"
                        >
                          <Camera className="w-3 h-3" /> Camera
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                  />

                  {(formData.images || []).length > 0 && (
                    <div className="flex gap-3 overflow-x-auto pb-2">
                      {formData.images.map((img, index) => (
                        <div
                          key={index}
                          className="relative w-24 h-24 rounded-xl overflow-hidden border border-gray-200 flex-shrink-0"
                        >
                          <img
                            src={img}
                            alt=""
                            onClick={() => setViewingImage(img)}
                            className="w-full h-full object-cover cursor-pointer"
                          />
                          {!isOtherTech && (
                            <button
                              onClick={() => removeImage(index)}
                              className="absolute top-1 right-1 bg-white border border-gray-100 text-red-500 rounded-full p-1"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* NOTES */}
            <div className="py-8 border-b border-gray-100">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  Service Log Notes
                </h3>
                {!isOtherTech && (
                  <button
                    onClick={addPoint}
                    className="flex items-center gap-1 text-[#C82327] text-[10px] font-bold bg-red-50 border border-red-100 px-3 py-1.5 rounded-md"
                  >
                    <Plus className="w-3 h-3" /> Add Note
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {(formData.inspectionPoints || []).map((point, index) => (
                  <div key={index} className="flex gap-2 items-center">
                    <span className="text-gray-300 font-black text-lg leading-none">•</span>
                    <input
                      type="text"
                      value={point}
                      onChange={(e) => handlePointChange(index, e.target.value)}
                      disabled={isOtherTech}
                      placeholder="e.g. Broken dial replaced"
                      className="flex-1 bg-gray-50 text-xs font-bold px-4 py-3.5 rounded-xl border border-gray-100 outline-none disabled:opacity-60"
                    />
                    {!isOtherTech && (
                      <button
                        onClick={() => removePoint(index)}
                        className="p-3.5 bg-gray-50 border border-gray-100 rounded-xl text-gray-400 hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
                {(formData.inspectionPoints || []).length === 0 && (
                  <p className="text-[10px] text-gray-400 font-bold italic">
                    No logs recorded.
                  </p>
                )}
              </div>
            </div>

            {/* BILLING & ADMIN */}
            {(formData.status === 'completed' || formData.status === 'delivered') && (
              <div className="py-8">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-900 uppercase tracking-wider mb-4">
                  <Activity className="w-3.5 h-3.5 text-[#C82327]" />
                  Billing Details
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5 flex justify-between">
                    <span>Final Invoice Amount (₹)</span>
                  </label>
                  <input
                    type="number"
                    name="amount"
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={handleChange}
                    disabled={isOtherTech}
                    className="w-full bg-gray-50 text-lg font-black text-gray-900 px-4 py-3.5 rounded-xl border border-gray-200 outline-none mb-3 disabled:opacity-70"
                  />
                </div>
              </div>
            )}
          </div>

          {/* SAVE BUTTON (Sticky Bottom) */}
          <div className="bg-white p-4 border-t border-gray-100 sticky bottom-0 z-[50]">
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-white bg-[#C82327] disabled:opacity-70"
            >
              {isSaving ? (
                'Saving...'
              ) : (
                <>
                  <Database className="w-5 h-5" />
                  {scanResult === 'new' ? 'Register Service' : 'Update Service Record'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}