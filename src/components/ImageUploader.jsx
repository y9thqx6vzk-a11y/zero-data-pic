import React, { useState, useRef, useEffect } from 'react';
import { Upload, Image as ImageIcon, Trash2, Camera, Activity, Brain, Palette } from 'lucide-react';
import { addPhoto, getAllPhotos, deletePhoto, getClientBrief } from '../lib/db';
import { DesignStudio } from '../lib/DesignStudio';

export default function ImageUploader() {
  const [photos, setPhotos] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState('');
  const [brief, setBrief] = useState(null);
  const workerRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    loadPhotos();
    loadBrief();
    
    // Initialize Worker
    workerRef.current = new Worker(new URL('../workers/analysis.worker.js', import.meta.url), {
      type: 'module'
    });
    
    workerRef.current.onmessage = (e) => {
      const { type, message, error, brief } = e.data;
      if (type === 'STATUS') setStatus(message);
      if (type === 'ERROR') setStatus(`Error: ${error}`);
      if (type === 'ANALYSIS_COMPLETE') {
        setBrief(brief);
        loadPhotos(); // Reload to get updated metrics per photo
        setTimeout(() => setStatus(''), 3000);
      }
    };
    
    return () => workerRef.current?.terminate();
  }, []);

  const loadBrief = async () => {
    const b = await getClientBrief();
    if (b) setBrief(b);
  };

  const startAnalysis = () => {
    if (photos.length === 0) return;
    setStatus('Initializing Worker...');
    workerRef.current.postMessage({ type: 'ANALYZE_ALL' });
  };

  const loadPhotos = async () => {
    try {
      const storedPhotos = await getAllPhotos();
      setPhotos(storedPhotos.sort((a, b) => b.createdAt - a.createdAt));
    } catch (error) {
      console.error("Failed to load photos:", error);
    }
  };

  const handleFile = async (file) => {
    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file');
      return;
    }
    
    try {
      await addPhoto(file);
      await loadPhotos();
    } catch (error) {
      console.error("Failed to save photo:", error);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFile(e.target.files[0]);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deletePhoto(id);
      await loadPhotos();
    } catch (error) {
      console.error("Failed to delete photo:", error);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-4xl font-bold text-gray-900 flex items-center justify-center gap-3">
          <Camera className="w-10 h-10 text-indigo-600" />
          Zero-Data Album
        </h1>
        <p className="text-gray-500 max-w-xl mx-auto">
          Your photos stay safely on your device. Powered by IndexedDB. No server uploads.
        </p>
      </div>

      {brief && (
        <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-6 mb-8 flex flex-wrap gap-6 items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-100 rounded-full text-indigo-600"><Brain className="w-6 h-6" /></div>
            <div>
              <h3 className="font-semibold text-indigo-900">Client Brief (AI Analyzed)</h3>
              <p className="text-sm text-indigo-600/80">{brief.totalAnalyzed} photos processed</p>
            </div>
          </div>
          <div className="flex gap-4 flex-wrap">
            <div className="bg-white px-4 py-2 rounded-xl shadow-sm border border-indigo-50">
              <span className="text-xs text-gray-500 block">Avg Emotion</span>
              <span className="font-semibold text-indigo-600">{(brief.avgEmotionalIntensity * 100).toFixed(0)}%</span>
            </div>
            <div className="bg-white px-4 py-2 rounded-xl shadow-sm border border-indigo-50">
              <span className="text-xs text-gray-500 block">Avg Color</span>
              <span className="font-semibold text-pink-600">{(brief.avgColorVariance * 100).toFixed(0)}%</span>
            </div>
            <div className="bg-white px-4 py-2 rounded-xl shadow-sm border border-indigo-50">
              <span className="text-xs text-gray-500 block">Avg Action</span>
              <span className="font-semibold text-orange-600">{(brief.avgActionDensity * 100).toFixed(0)}%</span>
            </div>
          </div>
        </div>
      )}

      {brief && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 mb-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-purple-100 rounded-full text-purple-600"><Palette className="w-6 h-6" /></div>
            <div>
              <h3 className="font-semibold text-gray-900">Design Studio Output</h3>
              <p className="text-sm text-gray-500">10-Dimensional Vector Mapping (Linear & Sinusoidal)</p>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Object.entries(DesignStudio.generateConcepts(brief)).map(([name, vector]) => (
              <div key={name} className="border border-gray-100 rounded-xl p-4 bg-gray-50">
                <h4 className="font-bold text-gray-800 capitalize mb-3 border-b pb-2">{name}</h4>
                <div className="space-y-2">
                  {DesignStudio.DIMENSIONS.map((dim, i) => (
                    <div key={dim} className="flex items-center justify-between text-xs">
                      <span className="text-gray-500 w-24 truncate">{dim}</span>
                      <div className="flex-1 mx-2 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${name === 'purist' ? 'bg-blue-500' : name === 'storyteller' ? 'bg-pink-500' : 'bg-red-500'}`} 
                          style={{ width: `${vector[i] * 100}%` }}
                        />
                      </div>
                      <span className="text-gray-700 font-mono w-8 text-right">{vector[i].toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          
          <div className="mt-6 pt-4 border-t border-gray-100 text-xs text-gray-500 font-mono text-center">
            Distance (Purist ↔ Provocateur): {DesignStudio.getDistance(DesignStudio.generateConcepts(brief).purist, DesignStudio.generateConcepts(brief).provocateur).toFixed(2)}
          </div>
        </div>
      )}

      <div className="flex justify-between items-center px-2">
        <div className="text-sm text-gray-500 font-medium">
          {status && <span className="flex items-center gap-2 animate-pulse"><Activity className="w-4 h-4" /> {status}</span>}
        </div>
        <button 
          onClick={startAnalysis}
          disabled={photos.length === 0 || !!status}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2 rounded-full font-medium shadow-sm transition-all flex items-center gap-2"
        >
          <Brain className="w-4 h-4" /> Run AI Analysis
        </button>
      </div>

      <div 
        className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all cursor-pointer bg-white
          ${isDragging ? 'border-indigo-500 bg-indigo-50 scale-[1.02]' : 'border-gray-300 hover:border-indigo-400 hover:bg-gray-50'}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
      >
        <input 
          type="file" 
          ref={fileInputRef}
          onChange={handleFileInput}
          accept="image/*"
          className="hidden" 
        />
        <div className="flex flex-col items-center gap-4">
          <div className="p-4 bg-indigo-100 text-indigo-600 rounded-full">
            <Upload className="w-8 h-8" />
          </div>
          <div>
            <p className="text-xl font-semibold text-gray-700">Click or drag image to upload</p>
            <p className="text-sm text-gray-500 mt-1">Supports JPG, PNG, WEBP</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {photos.map((photo) => (
          <div key={photo.id} className="group relative aspect-square rounded-2xl overflow-hidden bg-gray-100 shadow-sm hover:shadow-md transition-all">
            <img 
              src={URL.createObjectURL(photo.blob)} 
              alt={photo.name}
              className="w-full h-full object-cover"
              onLoad={(e) => URL.revokeObjectURL(e.target.src)}
            />
            {photo.metrics && (
              <div className="absolute top-2 left-2 flex gap-1">
                 <span className="bg-black/60 text-white text-[10px] px-2 py-1 rounded-full backdrop-blur-sm" title="Emotion">{(photo.metrics.emotionalIntensity * 100).toFixed(0)}%</span>
                 <span className="bg-black/60 text-white text-[10px] px-2 py-1 rounded-full backdrop-blur-sm" title="Color">{(photo.metrics.colorVariance * 100).toFixed(0)}%</span>
                 <span className="bg-black/60 text-white text-[10px] px-2 py-1 rounded-full backdrop-blur-sm" title="Action">{(photo.metrics.actionDensity * 100).toFixed(0)}%</span>
              </div>
            )}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(photo.id);
                }}
                className="p-3 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors transform hover:scale-110"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        ))}
        {photos.length === 0 && (
          <div className="col-span-full py-12 flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-200 rounded-2xl bg-white">
            <ImageIcon className="w-12 h-12 mb-3 text-gray-300" />
            <p>Your album is empty</p>
          </div>
        )}
      </div>
    </div>
  );
}
