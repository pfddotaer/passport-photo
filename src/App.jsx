import React, { useState, useCallback, useRef } from 'react';
import Cropper from 'react-easy-crop';
import { removeBackground as imglyRemoveBackground } from "@imgly/background-removal";
import { Upload, Download, RefreshCcw, CheckCircle, Loader2, Printer } from 'lucide-react';

// --- UTILS: Canvas Helper to generate final image ---
const createImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.setAttribute('crossOrigin', 'anonymous'); 
    image.src = url;
  });

async function getCroppedImg(imageSrc, pixelCrop) {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  // US Passport requires square aspect ratio, min 600x600.
  // We will output 600x600 for consistency.
  canvas.width = 600;
  canvas.height = 600;

  // Fill white background first (Passport requirement)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw the image onto the canvas using the crop data
  // We draw the image into the 600x600 canvas based on the crop area
  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    600,
    600
  );

  return canvas.toDataURL('image/jpeg', 1.0);
}

// --- COMPONENT: The Main App ---
export default function PassportPhotoApp() {
  const [imageSrc, setImageSrc] = useState(null);
  const [processedImage, setProcessedImage] = useState(null); // The bg-removed version
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [status, setStatus] = useState('idle'); // idle, processing, editing, finished

  const fileInputRef = useRef(null);

  // 1. Handle File Upload
  const onFileChange = async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const imageDataUrl = URL.createObjectURL(file);
      setImageSrc(imageDataUrl);
      processBackground(file);
    }
  };

  // 2. AI Background Removal
  const processBackground = async (imageFile) => {
    setStatus('processing');
    try {
      // Configuration for imgly (optional, helps with performance)
      const config = {
        progress: (key, current, total) => {
          console.log(`Downloading AI Model: ${current}/${total}`);
        },
        debug: false
      };
      
      // The magic happens here: Browser-based AI removal
      const blob = await imglyRemoveBackground(imageFile, config);
      const url = URL.createObjectURL(blob);
      setProcessedImage(url);
      setStatus('editing');
    } catch (error) {
      console.error("Bg removal failed", error);
      alert("Could not process background. Switching to manual mode.");
      // Fallback: use original image if AI fails
      setProcessedImage(imageSrc); 
      setStatus('editing');
    }
  };

  // 3. Track Crop Changes
  const onCropComplete = useCallback((croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  // 4. Generate Final Download
  const handleDownload = async () => {
    try {
      const croppedImage = await getCroppedImg(processedImage, croppedAreaPixels);
      
      // Create download link
      const link = document.createElement('a');
      link.href = croppedImage;
      link.download = 'US-Passport-Photo.jpg';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      setStatus('finished');
    } catch (e) {
      console.error(e);
    }
  };

  // --- NEW FEATURE: Generate 4x6 Printable Sheet ---
  const handleDownloadSheet = async () => {
    try {
      // 1. Create a 4x6 inch canvas at 300 DPI (1800x1200 pixels)
      const canvas = document.createElement('canvas');
      canvas.width = 1800;
      canvas.height = 1200;
      const ctx = canvas.getContext('2d');

      // 2. Fill background with white
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // 3. Load the single cropped image
      // We assume 'processedImage' is the source, but we need the CROPPED version.
      // So we generate the single cropped image again first.
      const singlePhotoUrl = await getCroppedImg(processedImage, croppedAreaPixels);
      const img = await createImage(singlePhotoUrl);

      // 4. Draw the 6 photos (3 columns, 2 rows)
      // Each photo is 600x600.
      const positions = [
        { x: 0, y: 0 },    { x: 600, y: 0 },    { x: 1200, y: 0 }, // Top Row
        { x: 0, y: 600 },  { x: 600, y: 600 },  { x: 1200, y: 600 }  // Bottom Row
      ];

      positions.forEach(pos => {
        ctx.drawImage(img, pos.x, pos.y, 600, 600);
        
        // 5. Add Cut Lines (Light Gray Border)
        // This helps users cut straight on white paper
        ctx.strokeStyle = '#e5e7eb'; // Tailwind gray-200
        ctx.lineWidth = 2;
        ctx.strokeRect(pos.x, pos.y, 600, 600);
      });

      // 6. Download
      const sheetUrl = canvas.toDataURL('image/jpeg', 1.0);
      const link = document.createElement('a');
      link.href = sheetUrl;
      link.download = 'Passport-Photo-4x6-Sheet.jpg';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

    } catch (e) {
      console.error("Sheet generation failed", e);
      alert("Could not generate sheet. Please try again.");
    }
  };

  const reset = () => {
    setImageSrc(null);
    setProcessedImage(null);
    setStatus('idle');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center py-10 font-sans text-gray-800">
      
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-blue-900 mb-2">PassportPro</h1>
        <p className="text-gray-600">Free, secure, browser-based passport photo tool.</p>
      </header>

      <main className="w-full max-w-2xl bg-white shadow-xl rounded-xl p-6 overflow-hidden">
        
        {/* VIEW: UPLOAD */}
        {status === 'idle' && (
          <div 
            onClick={() => fileInputRef.current.click()}
            className="border-2 border-dashed border-blue-200 rounded-lg p-12 text-center cursor-pointer hover:bg-blue-50 transition-colors"
          >
            <input 
              type="file" 
              accept="image/*" 
              ref={fileInputRef} 
              onChange={onFileChange} 
              className="hidden" 
            />
            <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Upload size={32} />
            </div>
            <h3 className="text-lg font-medium">Click to upload a photo</h3>
            <p className="text-sm text-gray-400 mt-2">Use a photo with even lighting and neutral expression.</p>
          </div>
        )}

        {/* VIEW: PROCESSING */}
        {status === 'processing' && (
          <div className="py-20 text-center">
            <Loader2 className="animate-spin h-12 w-12 text-blue-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold">Removing Background...</h3>
            <p className="text-gray-500 text-sm mt-2">This runs locally on your device. It might take a moment.</p>
          </div>
        )}

        {/* VIEW: EDITING (The Critical Part) */}
        {status === 'editing' && (
          <div className="flex flex-col h-[600px]">
            <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-4 text-sm text-yellow-800">
              <strong>Instructions:</strong> Zoom and drag so your head fits inside the oval guide. 
              The chin should be near the bottom curve, and the top of the head near the top curve.
            </div>

            <div className="relative flex-1 bg-gray-200 rounded-lg overflow-hidden border border-gray-300">
              <Cropper
                image={processedImage} // Use the image with BG removed!
                crop={crop}
                zoom={zoom}
                aspect={1} // Square aspect ratio
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
                showGrid={false}
              />
              
              {/* THE US PASSPORT OVERLAY GUIDE */}
              {/* This SVG overlay mimics the biometric requirements */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-50">
                <svg viewBox="0 0 100 100" className="h-[70%] w-[70%]">
                  {/* Outer Head Guide */}
                  <ellipse cx="50" cy="50" rx="30" ry="42" fill="none" stroke="red" strokeWidth="0.5" strokeDasharray="4" />
                  {/* Inner Chin/Face Zone */}
                  <ellipse cx="50" cy="50" rx="20" ry="28" fill="none" stroke="lime" strokeWidth="0.5" />
                  {/* Eye Line Guide */}
                  <line x1="20" y1="45" x2="80" y2="45" stroke="red" strokeWidth="0.2" />
                </svg>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-4">
              <label className="text-sm font-medium text-gray-700">Zoom:</label>
              <input
                type="range"
                value={zoom}
                min={1}
                max={3}
                step={0.1}
                aria-labelledby="Zoom"
                onChange={(e) => setZoom(e.target.value)}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <button 
              onClick={handleDownload}
              className="mt-6 w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-lg flex items-center justify-center gap-2 transition-all"
            >
              <Download size={20} /> Download Passport Photo
            </button>
          </div>
        )}

        {/* VIEW: FINISHED */}
        {status === 'finished' && (
          <div className="text-center py-10">
            <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle size={32} />
            </div>
            <h2 className="text-2xl font-bold mb-2">Photo Ready!</h2>
            <p className="text-gray-600 mb-6 max-w-md mx-auto">
              Your photo is processed. You can download the single image or a 4x6 sheet to print at a pharmacy.
            </p>
            
            <div className="flex flex-col gap-3 max-w-xs mx-auto mb-8">
              {/* Button 1: Download Single */}
              <button 
                onClick={handleDownload}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-all shadow-md"
              >
                <Download size={20} /> Download Single Photo
              </button>

              {/* Button 2: Download Sheet */}
              <button 
                onClick={handleDownloadSheet}
                className="w-full bg-white border-2 border-blue-600 text-blue-700 hover:bg-blue-50 font-semibold py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-all"
              >
                <Printer size={20} /> Download 4x6 Printable Sheet
              </button>
            </div>

            <button 
              onClick={reset}
              className="inline-flex items-center gap-2 text-gray-500 font-medium hover:text-gray-800 hover:underline"
            >
              <RefreshCcw size={16} /> Create Another
            </button>
          </div>
        )}

      </main>
      
      <footer className="mt-8 text-center text-xs text-gray-400">
        <p>Not affiliated with the US Department of State.</p>
        <p>Photos are processed 100% in your browser.</p>
      </footer>
    </div>
  );
}