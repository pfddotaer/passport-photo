import React, { useState, useCallback, useRef } from 'react';
import Cropper from 'react-easy-crop';
import { removeBackground as imglyRemoveBackground } from "@imgly/background-removal";
import { Upload, Download, RefreshCcw, CheckCircle, Loader2 } from 'lucide-react';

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
            <p className="text-gray-600 mb-8">Your photo has been downloaded. </p>
            <button 
              onClick={reset}
              className="inline-flex items-center gap-2 text-blue-600 font-semibold hover:underline"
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