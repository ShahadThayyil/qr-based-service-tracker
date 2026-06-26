import React, { useState, useEffect } from 'react';
import { FileText, Archive, Info } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import jsPDF from 'jspdf';
import JSZip from 'jszip';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { doc, getDoc, setDoc, serverTimestamp, collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../../firebase/firebase';

export default function AdminQRGenerator() {
  const PREFIX = 'SRV-'; // Unchangeable prefix
  const [startNum, setStartNum] = useState(1); // Dynamic start number
  const [quantity, setQuantity] = useState(20);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Auto-fetch the next available sequence number from Firebase
  useEffect(() => {
    const fetchNextSequence = async () => {
      try {
        const servicesRef = collection(db, "services");
        // Query to find the highest existing ID starting with the prefix
        const q = query(servicesRef, orderBy("id", "desc"), limit(1));
        const querySnapshot = await getDocs(q);
        
        if (!querySnapshot.empty) {
          const lastDoc = querySnapshot.docs[0];
          const lastId = lastDoc.data().id;
          
          if (lastId && lastId.startsWith(PREFIX)) {
            const numStr = lastId.replace(PREFIX, '');
            const num = parseInt(numStr, 10);
            if (!isNaN(num)) {
              setStartNum(num + 1);
            }
          }
        }
      } catch (err) {
        console.error("Error fetching latest sequence:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchNextSequence();
  }, []);

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  const handleGenerate = async (type) => {
    if (quantity <= 0) return;
    setIsGenerating(true);

    const ids = Array.from(
      { length: quantity },
      (_, i) => `${PREFIX}${startNum + i}`
    );

    try {
      // ---------------- FIREBASE INTEGRATION ----------------
      // Register these IDs in Firebase so the scanner recognizes them
      for (const id of ids) {
        const docRef = doc(db, "services", id);
        const docSnap = await getDoc(docRef);
        
        // Only create the document if it doesn't already exist to prevent overwriting old data
        if (!docSnap.exists()) {
          await setDoc(docRef, {
            id: id,
            status: 'qr_printed', // Indicates a label was printed but no device received yet
            createdAt: serverTimestamp()
          });
        }
      }

      // ---------------- PDF ----------------
      if (type === 'pdf') {
        const doc = new jsPDF('p', 'mm', 'a4');
        let x = 10, y = 10;

        for (let i = 0; i < ids.length; i++) {
          const id = ids[i];
          await sleep(5); // prevents UI freeze

          const canvas = document.getElementById(`qr-${id}`);
          if (!canvas) continue; 

          const imgData = canvas.toDataURL("image/png");

          doc.addImage(imgData, 'PNG', x, y, 30, 30);
          doc.text(id, x + 5, y + 35);

          x += 40;
          if (x > 170) { x = 10; y += 40; }
          if (y > 250) { doc.addPage(); y = 10; }
        }

        const pdfBase64 = doc.output('datauristring').split(',')[1];

        if (Capacitor.getPlatform() === 'web') {
          doc.save(`QR_Labels_${PREFIX}${startNum}-${startNum + quantity - 1}.pdf`);
        } else {
          await Filesystem.writeFile({
            path: `QR_Labels_${PREFIX}${startNum}-${startNum + quantity - 1}.pdf`,
            data: pdfBase64,
            directory: Directory.Documents,
          });
        }
      }

      // ---------------- ZIP ----------------
      if (type === 'zip') {
        const zip = new JSZip();

        for (const id of ids) {
          await sleep(2); // prevents freeze

          const canvas = document.getElementById(`qr-${id}`);
          if (!canvas) continue; 

          const imgData = canvas.toDataURL("image/png").split(',')[1];
          zip.file(`${id}.png`, imgData, { base64: true });
        }

        const blob = await zip.generateAsync({ type: "base64" });

        if (Capacitor.getPlatform() === 'web') {
          const link = document.createElement('a');
          link.href = "data:application/zip;base64," + blob;
          link.download = `QR_Codes_${PREFIX}${startNum}-${startNum + quantity - 1}.zip`;
          link.click();
        } else {
          await Filesystem.writeFile({
            path: `QR_Codes_${PREFIX}${startNum}-${startNum + quantity - 1}.zip`,
            data: blob,
            directory: Directory.Documents,
          });
        }
      }

      // Update start number for next batch automatically
      setStartNum(prev => prev + quantity);

    } catch (err) {
      console.error("Generation Error:", err);
      alert("Failed to generate. Check console for details.");
    }

    setIsGenerating(false);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-[#C82327] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white pb-24 font-sans">

      {/* Hidden QR Generator (Used to capture canvas data) */}
      <div className="hidden">
        {Array.from({ length: quantity }, (_, i) => `${PREFIX}${startNum + i}`).map(id => (
          <QRCodeCanvas
            key={id}
            id={`qr-${id}`}
            value={id}
            size={256}
          />
        ))}
      </div>

      {/* Clean Header */}
      <div className="px-5 pt-10 pb-4 border-b border-gray-100 sticky top-0 bg-white z-10">
        <h1 className="text-2xl font-black text-gray-900">QR Generator</h1>
        <p className="text-gray-400 text-[10px] font-bold mt-0.5 uppercase tracking-wider">
          Batch Create Service Labels
        </p>
      </div>

      {/* Main Content */}
      <div className="px-5 py-6 space-y-6">
        
        {/* Info Box */}
        <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl flex items-start gap-3">
          <Info className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider leading-relaxed">
            The next sequence is automatically calculated. Adjust the quantity and download to register new IDs.
          </p>
        </div>

        {/* Inputs Layout */}
        <div className="grid grid-cols-2 gap-4">
          
          {/* Read-Only Prefix */}
          <div className="col-span-2">
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-wider">
              ID Prefix
            </label>
            <input
              type="text"
              value={PREFIX}
              disabled
              className="w-full p-3.5 border border-gray-100 rounded-xl bg-gray-50 text-sm font-bold text-gray-500 outline-none"
            />
          </div>

          {/* Auto-Calculated Start Number (Read-Only) */}
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-wider">
              Starting Sequence
            </label>
            <input
              type="number"
              value={startNum}
              disabled
              className="w-full p-3.5 border border-gray-100 rounded-xl bg-gray-50 text-sm font-bold text-gray-500 outline-none"
            />
          </div>

          {/* Editable Quantity */}
          <div>
            <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-wider">
              Quantity to Generate
            </label>
            <input
              type="number"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              min="1"
              max="500"
              className="w-full p-3.5 border border-gray-200 rounded-xl bg-white text-sm font-bold text-gray-900 focus:outline-none focus:border-gray-400"
            />
          </div>
        </div>

        <div className="pt-2">
          <p className="text-[10px] font-bold text-gray-400 text-center uppercase tracking-wider mb-4">
            Preview Range: {PREFIX}{startNum} to {PREFIX}{startNum + quantity - 1}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-2 border-t border-gray-100">
          <button
            onClick={() => handleGenerate('pdf')}
            disabled={isGenerating || quantity <= 0}
            className="w-full bg-[#C82327] text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isGenerating ? (
              "Registering & Generating..."
            ) : (
              <>
                <FileText className="w-4 h-4" />
                Download PDF Labels
              </>
            )}
          </button>

          <button
            onClick={() => handleGenerate('zip')}
            disabled={isGenerating || quantity <= 0}
            className="w-full bg-gray-50 border border-gray-100 text-gray-800 py-4 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Archive className="w-4 h-4 text-gray-500" />
            Download ZIP File
          </button>
        </div>

      </div>
    </div>
  );
}