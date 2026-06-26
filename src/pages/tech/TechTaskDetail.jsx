import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, Save, User, Package, Settings, Phone, MapPin, 
  Plus, Trash2, Image as ImageIcon, X, Camera, PhoneCall, MessageCircle, Activity,
  Database
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db, auth } from '../../firebase/firebase';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';

export default function TechTaskDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const fileInputRef = useRef(null);
  
  const [formData, setFormData] = useState({
    id: '', status: 'pending', receivedAt: '', completedAt: '',
    techName: '', techPhone: '', customerName: '', customerPhone: '',
    customerLocation: '', productBrand: '', productType: '', problem: '',
    amount: '', images: [], inspectionPoints: []
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [viewingImage, setViewingImage] = useState(null); 
  const [isMine, setIsMine] = useState(false);
  const [currentTechName, setCurrentTechName] = useState('');
  const [previewImages, setPreviewImages] = useState([]);

  const statusOrder = ['pending', 'in_progress', 'completed', 'delivered'];

  // --- FIREBASE: FETCH INITIAL DATA ---
  useEffect(() => {
    const fetchServiceData = async () => {
      if (!id) return;
      try {
        if (auth.currentUser) {
          const techSnap = await getDoc(doc(db, "technicians", auth.currentUser.uid));
          if (techSnap.exists()) setCurrentTechName(techSnap.data().fullName || '');
        }

        const docRef = doc(db, "services", id);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          const data = docSnap.data();
          data.images = Array.isArray(data.images) ? data.images : [];
          data.inspectionPoints = Array.isArray(data.inspectionPoints) ? data.inspectionPoints : [];
          
          setFormData({ id: docSnap.id, ...data });

          const belongsToMe = 
            data.assignedTo === auth.currentUser?.uid || 
            (data.techName && currentTechName && data.techName === currentTechName);
            
          setIsMine(belongsToMe);
        } else {
          alert("Service record not found!");
          navigate(-1);
        }
      } catch (error) {
        console.error("Error fetching document:", error);
        alert("Failed to fetch data.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchServiceData();
  }, [id, navigate, currentTechName]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // --- STATUS LOGIC (ONE-WAY PROGRESSION & VALIDATION) ---
  const handleStatusChange = (newStatus) => {
    const current = formData.status;

    // Strict override: if not mine, can ONLY change from completed to delivered
    if (!isMine) {
      if (current !== 'completed' || newStatus !== 'delivered') {
        alert('You can only mark a completed service as delivered.');
        return;
      }
    }
    
    const currentIndex = statusOrder.indexOf(current);
    const newIndex = statusOrder.indexOf(newStatus);

    // Prevent backwards movement
    if (newIndex < currentIndex) {
      alert('You cannot move the status backward.');
      return;
    }

    // Prevent skipping steps
    if (newStatus === 'completed' && current === 'pending') {
      alert('You must move the task to "In Progress" first.');
      return;
    }

    setFormData(prev => ({
      ...prev, 
      status: newStatus,
      completedAt: (newStatus === 'completed' || newStatus === 'delivered') 
        ? (prev.completedAt || new Date().toISOString().split('T')[0]) 
        : prev.completedAt
    }));
  };

  // --- POINTS LOGIC ---
  const handlePointChange = (index, value) => {
    const updatedPoints = [...formData.inspectionPoints];
    updatedPoints[index] = value;
    setFormData(prev => ({ ...prev, inspectionPoints: updatedPoints }));
  };

  const addPoint = () => setFormData(prev => ({ ...prev, inspectionPoints: [...(prev.inspectionPoints || []), ''] }));
  const removePoint = (index) => setFormData(prev => ({ ...prev, inspectionPoints: formData.inspectionPoints.filter((_, i) => i !== index) }));

  // --- CLOUDINARY UPLOAD: CAMERA ---
  const handleNativeImageUpload = async () => {
    if (!isMine) return;
    try {
      const image = await CapacitorCamera.getPhoto({
        quality: 70,
        allowEditing: false,
        resultType: CameraResultType.DataUrl, 
        source: CameraSource.Camera 
      });

      // Instant preview
      setPreviewImages(prev => [...prev, image.dataUrl]);
      setIsUploading(true);

      const uploadData = new FormData();
      uploadData.append("file", image.dataUrl);
      uploadData.append("upload_preset", "techno-service-manager"); 
      uploadData.append("cloud_name", "dmtzmgbkj"); 

      const res = await fetch("https://api.cloudinary.com/v1_1/dmtzmgbkj/image/upload", {
        method: "POST",
        body: uploadData,
      });
      const json = await res.json();
      
      if (json.secure_url) {
        setFormData(prev => ({ ...prev, images: [...(prev.images || []), json.secure_url] }));
      }
    } catch (e) {
      if (e.message !== 'User cancelled photos app') {
         console.error("Camera error:", e);
         alert(`Camera failed: ${e.message}`);
      }
    } finally {
      setPreviewImages([]); // Clear temporary preview
      setIsUploading(false);
    }
  };

  // --- CLOUDINARY UPLOAD: GALLERY ---
  const handleFallbackImageUpload = async (e) => {
    if (!isMine) return;
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    // Instant preview
    const localPreviews = files.map(file => URL.createObjectURL(file));
    setPreviewImages(prev => [...prev, ...localPreviews]);
    setIsUploading(true);

    const uploadedUrls = [];
    for (const file of files) {
      const uploadData = new FormData();
      uploadData.append("file", file);
      uploadData.append("upload_preset", "techno-service-manager"); 
      uploadData.append("cloud_name", "dmtzmgbkj"); 

      try {
        const res = await fetch("https://api.cloudinary.com/v1_1/dmtzmgbkj/image/upload", {
          method: "POST",
          body: uploadData,
        });
        const json = await res.json();
        if (json.secure_url) uploadedUrls.push(json.secure_url);
      } catch (err) {
        console.error("Upload failed", err);
      }
    }

    if (uploadedUrls.length > 0) {
      setFormData(prev => ({ ...prev, images: [...(prev.images || []), ...uploadedUrls] }));
    }
    
    setPreviewImages([]); // Clear temporary previews
    setIsUploading(false);
  };

  const removeImage = (indexToRemove) => {
    setFormData(prev => ({ ...prev, images: prev.images.filter((_, idx) => idx !== indexToRemove) }));
  };

  // --- COMMUNICATION ---
  const handleWhatsApp = () => {
    if (!formData.customerPhone) return;
    const msg = `Hello ${formData.customerName}, your service for the ${formData.productBrand} ${formData.productType} (ID: ${formData.id}) is complete. Total Bill: ₹${formData.amount || 0}. Please collect it. Thanks, Techno Steel.`;
    window.open(`https://wa.me/91${formData.customerPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleCall = () => {
    if (!formData.customerPhone) return;
    window.open(`tel:${formData.customerPhone}`, '_self');
  };

  // --- FIREBASE: SAVE DATA ---
  const handleSave = async () => {
    // Final sanity check before saving
    if ((formData.status === 'completed' || formData.status === 'delivered') && !formData.amount) {
      alert("Total Bill Amount is required to save this service as Completed or Delivered.");
      return;
    }

    setIsSaving(true);
    try {
      const docRef = doc(db, "services", id);
      await updateDoc(docRef, formData);

      // Update Technician's active task
      if (isMine && auth.currentUser) {
        const techRef = doc(db, 'technicians', auth.currentUser.uid);
        await updateDoc(techRef, {
          currentTask: formData.status === 'delivered' 
            ? null 
            : { id: formData.id || id, item: formData.productType }
        });
      }

      alert('Service Details Successfully Saved!');
      navigate(-1);
    } catch (error) {
      console.error("Error updating document:", error);
      alert('Failed to save changes. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-[#C82327] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // Combine real images with instant preview images for UI rendering
  const displayImages = [...(formData.images || []), ...previewImages];
  
  // Determine if Save button should be visible (Mine OR Not Mine but they are interacting with delivery)
  const canSave = isMine || (!isMine && (formData.status === 'completed' || formData.status === 'delivered'));

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans">
      
      {/* Full-Screen Image Viewer Modal */}
      {viewingImage && (
        <div 
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 md:p-8"
          onClick={() => setViewingImage(null)}
        >
          <div 
            className="relative bg-white p-2 rounded-2xl max-w-3xl w-full flex flex-col items-center"
            onClick={(e) => e.stopPropagation()} 
          >
            <button 
              className="absolute -top-4 -right-4 p-2.5 bg-[#C82327] rounded-full text-white hover:scale-105 active:scale-95 transition-all z-10"
              onClick={() => setViewingImage(null)}
            >
              <X className="w-5 h-5" />
            </button>
            <div className="w-full bg-gray-100 rounded-xl overflow-hidden flex items-center justify-center">
              <img src={viewingImage} alt="Enlarged product" className="max-w-full max-h-[80vh] object-contain" />
            </div>
          </div>
        </div>
      )}

      {/* Header Section */}
      <div className="bg-white border-b border-gray-100 px-5 pt-10 pb-4 relative z-20 flex items-center gap-3 sticky top-0">
        <button 
          onClick={() => navigate(-1)} 
          className="w-10 h-10 bg-gray-50 hover:bg-gray-100 rounded-xl flex items-center justify-center transition-all text-gray-700 active:scale-95"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-gray-900 tracking-tight">Service Details</h1>
          <p className="text-gray-400 text-[10px] font-bold uppercase mt-0.5">ID: {formData.id}</p>
        </div>
      </div>

      {/* Main Form Content */}
      <div className="flex-1 overflow-y-auto px-5 py-6 pb-24"> 
        <div className="space-y-0">
          
          {/* Status & Assignment Section */}
          <div className="pb-8 border-b border-gray-100">
            <div className="flex items-center gap-2 mb-5 text-[#C82327]">
              <Settings className="w-4 h-4" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-900">Workflow Status</h2>
            </div>
            
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Current Phase</label>
                  <div className="grid grid-cols-2 gap-3">
                    {statusOrder.map((status) => {
                      const active = formData.status === status;
                      const isDisabled = (!isMine && !(formData.status === 'completed' && status === 'delivered')) || formData.status === 'delivered';

                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleStatusChange(status)}
                          className={`py-3.5 rounded-xl text-xs font-black transition-all border active:scale-95
                          ${active ? 'bg-[#C82327] text-white border-[#C82327]' : 'bg-gray-50 text-gray-500 border-gray-100'}
                          ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {status.replace('_', ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fully Editable Dates */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Intake Date</label>
                  <input 
                    type="date" name="receivedAt" value={formData.receivedAt || ''} onChange={handleChange} disabled={!isMine}
                    className="w-full bg-gray-50 text-xs font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 disabled:opacity-70" 
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Completion Date</label>
                  <input 
                    type="date" name="completedAt" value={formData.completedAt || ''} onChange={handleChange} disabled={!isMine}
                    className="w-full bg-gray-50 text-xs font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 disabled:opacity-70" 
                  />
                </div>
                
                <div className="col-span-2 grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Tech Name</label>
                    <input type="text" value={formData.techName || ''} disabled className="w-full bg-gray-50 text-xs font-bold text-gray-700 px-4 py-3.5 rounded-xl border border-gray-100 outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Tech Phone</label>
                    <input type="tel" value={formData.techPhone || ''} disabled className="w-full bg-gray-50 text-xs font-bold text-gray-700 px-4 py-3.5 rounded-xl border border-gray-100 outline-none" />
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Customer Details Section */}
          <div className="py-8 border-b border-gray-100">
            <div className="flex items-center gap-2 mb-5 text-[#C82327]">
              <User className="w-4 h-4" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-900">Client Information</h2>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Full Name</label>
                <input type="text" name="customerName" value={formData.customerName || ''} onChange={handleChange} disabled={!isMine} className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 disabled:opacity-70" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="tel" name="customerPhone" value={formData.customerPhone || ''} onChange={handleChange} disabled={!isMine} className="w-full bg-gray-50 text-sm font-bold text-gray-900 pl-10 pr-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 disabled:opacity-70" />
                </div>
              </div>

              {formData.customerPhone && (
                <div className="flex gap-3 mt-2">
                  <button 
                    onClick={handleCall}
                    className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-xs transition-all bg-blue-50 text-blue-600 border border-blue-100 active:scale-95"
                  >
                    <PhoneCall className="w-4 h-4" /> Call
                  </button>
                  <button 
                    onClick={handleWhatsApp}
                    className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-xs transition-all bg-emerald-50 text-emerald-600 border border-emerald-100 active:scale-95"
                  >
                    <MessageCircle className="w-4 h-4" /> Message
                  </button>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Location/Address</label>
                <div className="relative">
                  <MapPin className="absolute left-4 top-4 w-4 h-4 text-gray-400" />
                  <textarea name="customerLocation" value={formData.customerLocation || ''} onChange={handleChange} rows="2" disabled={!isMine} className="w-full bg-gray-50 text-sm font-bold text-gray-900 pl-10 pr-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 resize-none disabled:opacity-70"></textarea>
                </div>
              </div>
            </div>
          </div>

          {/* Product & Billing Info Section */}
          <div className="pt-8">
            <div className="flex items-center gap-2 mb-5 text-[#C82327]">
              <Package className="w-4 h-4" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-900">Appliance Details</h2>
            </div>
            
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Brand</label>
                  <input type="text" name="productBrand" value={formData.productBrand || ''} onChange={handleChange} disabled={!isMine} className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 disabled:opacity-70" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Category</label>
                  <input type="text" name="productType" value={formData.productType || ''} onChange={handleChange} disabled={!isMine} className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 disabled:opacity-70" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Issue Description</label>
                <textarea name="problem" value={formData.problem || ''} onChange={handleChange} rows="2" disabled={!isMine} className="w-full bg-gray-50 text-sm font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 resize-none disabled:opacity-70"></textarea>
              </div>

              {/* Product Images */}
              <div className="pt-4">
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5" /> Visual Records</span>
                  {isMine && (
                    <div className="flex gap-2">
                      <button 
                        onClick={() => fileInputRef.current?.click()} 
                        disabled={isUploading}
                        className="text-gray-600 font-bold text-[10px] bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-md active:scale-95 transition-transform disabled:opacity-50"
                      >
                        Gallery
                      </button>
                      <button 
                        onClick={handleNativeImageUpload} 
                        disabled={isUploading}
                        className="text-white font-bold text-[10px] bg-gray-900 px-3 py-1.5 rounded-md flex items-center gap-1 active:scale-95 transition-transform disabled:opacity-50"
                      >
                        <Camera className="w-3 h-3" /> Camera
                      </button>
                    </div>
                  )}
                </label>
                <input type="file" multiple accept="image/*" ref={fileInputRef} className="hidden" onChange={handleFallbackImageUpload} />
                
                {displayImages.length > 0 ? (
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {displayImages.map((img, idx) => (
                      <div 
                        key={idx} 
                        onClick={() => setViewingImage(img)}
                        className={`w-24 h-24 flex-shrink-0 relative rounded-xl border border-gray-200 overflow-hidden cursor-pointer group ${isUploading && previewImages.includes(img) ? 'opacity-50 animate-pulse' : ''}`}
                      >
                        <img src={img} alt={`Product ${idx+1}`} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110" />
                        <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition-colors"></div>
                        
                        {isMine && !previewImages.includes(img) && (
                          <button 
                            onClick={(e) => { e.stopPropagation(); removeImage(idx); }} 
                            className="absolute top-1 right-1 bg-white border border-gray-100 text-red-500 rounded-full p-1 z-10 opacity-80 hover:opacity-100"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-gray-400 font-bold italic">No images attached.</p>
                )}
              </div>

              {/* Inspection Notes List */}
              <div className="pt-6 mt-4 border-t border-gray-100">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Service Log Notes</h3>
                  {isMine && (
                    <button onClick={addPoint} className="text-[#C82327] flex items-center gap-1 text-[10px] font-bold bg-red-50 border border-red-100 px-3 py-1.5 rounded-md active:scale-95 transition-transform">
                      <Plus className="w-3 h-3" /> Add Note
                    </button>
                  )}
                </div>
                
                <div className="space-y-3">
                  {(formData.inspectionPoints || []).map((point, index) => (
                    <div key={index} className="flex gap-2 items-center">
                      <span className="text-gray-300 font-black text-lg leading-none">•</span>
                      <input 
                        type="text" placeholder="e.g. Broken dial replaced" value={point} onChange={(e) => handlePointChange(index, e.target.value)} disabled={!isMine}
                        className="flex-1 bg-gray-50 text-xs font-bold text-gray-900 px-4 py-3.5 rounded-xl border border-gray-100 focus:outline-none focus:border-gray-300 disabled:opacity-70" 
                      />
                      {isMine && (
                        <button onClick={() => removePoint(index)} className="p-3 text-gray-400 hover:text-red-500 transition-colors bg-gray-50 border border-gray-100 rounded-xl active:scale-95">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  {(!formData.inspectionPoints || formData.inspectionPoints.length === 0) && (
                    <p className="text-[10px] text-gray-400 font-bold italic">No logs recorded.</p>
                  )}
                </div>
              </div>
              
              {/* Billing section - conditionally rendered */}
              {(formData.status === 'completed' || formData.status === 'delivered') && (
                <div className="pt-6 mt-4 border-t border-gray-100">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-900 uppercase tracking-wider mb-4">
                    <Activity className="w-4 h-4 text-[#C82327]" /> Billing Details
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5 flex justify-between">
                      <span>Final Invoice Amount (₹)</span>
                    </label>
                    <input 
                      type="number" 
                      name="amount" 
                      value={formData.amount || ''} 
                      onChange={handleChange} 
                      disabled={!isMine || formData.status === 'delivered'}
                      className="w-full bg-gray-50 text-lg font-black text-gray-900 px-4 py-3.5 rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 disabled:opacity-70" 
                      placeholder="0.00" 
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Standard Save Button */}
          {canSave && (
            <div className="bg-white p-4 border-t border-gray-100 sticky bottom-0 z-[50]">
              <button 
                onClick={handleSave}
                disabled={isSaving || isUploading}
                className="w-full flex items-center justify-center gap-2 bg-[#C82327] text-white py-4 rounded-xl font-bold disabled:opacity-70 transition-all active:scale-95"
              >
                {isSaving ? (
                  <span>Saving Changes...</span>
                ) : (
                  <>
                    <Database className="w-5 h-5" />
                    Update Service Record
                  </>
                )}
              </button>
            </div>
          )}

        </div>
    </div>
    </div>
  );
}