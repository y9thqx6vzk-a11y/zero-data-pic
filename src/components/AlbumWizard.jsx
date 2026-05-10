import React, { useState, useRef, useEffect } from 'react';
import { Upload, Image as ImageIcon, Trash2, Camera, Activity, Brain, Palette, CheckCircle2, ArrowRight } from 'lucide-react';
import { addPhoto, getAllPhotos, deletePhoto, getClientBrief, saveClientBrief } from '../lib/db';
import { DesignStudio } from '../lib/DesignStudio';
import AlbumRenderer from './AlbumRenderer';
import exifr from 'exifr';

const SURVEY_QUESTIONS = [
  {
    id: 'timeframe',
    title: 'איך לחלק את האלבום לפרקים?',
    options: [
      { id: 'hours', label: 'לפי אירועים (שעות)', value: 'hours' },
      { id: 'days', label: 'לפי ימים', value: 'days' },
      { id: 'months', label: 'לפי חודשים', value: 'months' },
      { id: 'years', label: 'לפי שנים', value: 'years' }
    ]
  },
  {
    id: 'vibe',
    title: 'What vibe are you going for?',
    options: [
      { id: 'minimal', label: 'Minimal & Clean', description: 'Let the photos breathe' },
      { id: 'cinematic', label: 'Cinematic & Flowing', description: 'Tell a story' },
      { id: 'bold', label: 'Bold & Edgy', description: 'High contrast and chaotic' }
    ]
  },
  {
    id: 'color',
    title: 'Color preferences?',
    options: [
      { id: 'natural', label: 'Natural', description: 'Keep original colors' },
      { id: 'warm', label: 'Warm & Moody', description: 'Nostalgic feels' },
      { id: 'bw', label: 'Black & White', description: 'Timeless elegance' }
    ]
  }
];

export default function AlbumWizard() {
  const [step, setStep] = useState(1); // 1: Upload, 2: Survey & Analysis, 3: Concepts
  
  // Upload State
  const [photos, setPhotos] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  // Analysis State
  const [analysisStatus, setAnalysisStatus] = useState('');
  const [brief, setBrief] = useState(null);
  const workerRef = useRef(null);
  const [isWorkerDone, setIsWorkerDone] = useState(false);

  // Survey State
  const [surveyAnswers, setSurveyAnswers] = useState({});
  const [isSurveyDone, setIsSurveyDone] = useState(false);

  // Layout State
  const [selectedConcept, setSelectedConcept] = useState(null);

  useEffect(() => {
    loadPhotos();
    
    // Initialize Worker
    workerRef.current = new Worker(new URL('../workers/analysis.worker.js', import.meta.url), {
      type: 'module'
    });
    
    workerRef.current.onmessage = (e) => {
      const { type, message, error, brief: resultBrief } = e.data;
      if (type === 'STATUS') {
        setAnalysisStatus(message);
        if (message === 'Analysis Complete') {
          setIsWorkerDone(true);
        }
      }
      if (type === 'ERROR') setAnalysisStatus(`Error: ${error}`);
      if (type === 'ANALYSIS_COMPLETE') {
        setBrief(resultBrief);
        loadPhotos(); // Reload metrics
      }
    };
    
    return () => workerRef.current?.terminate();
  }, []);

  useEffect(() => {
    // If both are done, move to step 3
    if (step === 2 && isWorkerDone && isSurveyDone && brief) {
      setTimeout(() => setStep(3), 1000); // Small delay for effect
    }
  }, [step, isWorkerDone, isSurveyDone, brief]);

  const loadPhotos = async () => {
    const storedPhotos = await getAllPhotos();
    setPhotos(storedPhotos.sort((a, b) => b.createdAt - a.createdAt));
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList).filter(f => f.type.startsWith('image/'));
    if (files.length === 0) return;
    
    // Add all files concurrently or sequentially
    for (const file of files) {
      let dateTaken = file.lastModified;
      try {
        const exifData = await exifr.parse(file, ['DateTimeOriginal']);
        if (exifData && exifData.DateTimeOriginal) {
          dateTaken = new Date(exifData.DateTimeOriginal).getTime();
        }
      } catch (err) {
        console.warn('Could not read EXIF for', file.name);
      }
      await addPhoto(file, dateTaken);
    }
    await loadPhotos();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  };

  const startAnalysisAndSurvey = () => {
    if (photos.length === 0) return;
    setStep(2);
    setAnalysisStatus('Initializing AI Engine...');
    workerRef.current.postMessage({ type: 'ANALYZE_ALL' });
  };

  const handleSurveyAnswer = (questionId, optionId) => {
    const newAnswers = { ...surveyAnswers, [questionId]: optionId };
    setSurveyAnswers(newAnswers);
    
    if (Object.keys(newAnswers).length === SURVEY_QUESTIONS.length) {
      setIsSurveyDone(true);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8">
      {/* Header (Hidden in step 4) */}
      {step < 4 && (
        <div className="text-center space-y-2 mb-12">
          <h1 className="text-4xl font-bold text-gray-900 flex items-center justify-center gap-3">
            <Camera className="w-10 h-10 text-indigo-600" />
            Zero-Data Studio
          </h1>
          <p className="text-gray-500">
            Your photos. Your device. Your story.
          </p>
          
          {/* Step Indicator */}
          <div className="flex justify-center items-center gap-4 mt-6">
            <div className={`h-2 w-16 rounded-full ${step >= 1 ? 'bg-indigo-600' : 'bg-gray-200'}`} />
            <div className={`h-2 w-16 rounded-full ${step >= 2 ? 'bg-indigo-600' : 'bg-gray-200'}`} />
            <div className={`h-2 w-16 rounded-full ${step >= 3 ? 'bg-indigo-600' : 'bg-gray-200'}`} />
          </div>
        </div>
      )}

      {/* STEP 1: UPLOAD */}
      {step === 1 && (
        <div className="space-y-8 animate-in fade-in zoom-in duration-500">
          <div 
            className={`border-2 border-dashed rounded-3xl p-12 text-center transition-all cursor-pointer bg-white
              ${isDragging ? 'border-indigo-500 bg-indigo-50 scale-[1.02]' : 'border-gray-300 hover:border-indigo-400 hover:bg-gray-50 shadow-sm'}`}
            onDrop={handleDrop}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onClick={() => fileInputRef.current?.click()}
          >
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={(e) => { if(e.target.files) handleFiles(e.target.files); }} 
              accept="image/*" 
              webkitdirectory="true"
              directory="true"
              multiple
              className="hidden" 
            />
            <div className="flex flex-col items-center gap-4">
              <div className="p-5 bg-indigo-100 text-indigo-600 rounded-full">
                <Upload className="w-10 h-10" />
              </div>
              <div>
                <p className="text-2xl font-semibold text-gray-800">Click to select folder or drop photos</p>
                <p className="text-gray-500 mt-2">{photos.length} photos loaded in local memory</p>
              </div>
            </div>
          </div>

          {photos.length > 0 && (
            <div className="flex flex-col items-center gap-6">
              <div className="flex -space-x-4 overflow-hidden p-2">
                {photos.slice(0, 5).map((photo, i) => (
                  <img key={photo.id} src={URL.createObjectURL(photo.blob)} className="inline-block h-16 w-16 rounded-full ring-4 ring-white object-cover" />
                ))}
                {photos.length > 5 && (
                  <div className="flex items-center justify-center h-16 w-16 rounded-full ring-4 ring-white bg-gray-100 text-gray-500 font-bold z-10 relative">
                    +{photos.length - 5}
                  </div>
                )}
              </div>
              <button 
                onClick={startAnalysisAndSurvey}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-4 rounded-full font-bold shadow-lg shadow-indigo-200 transition-all flex items-center gap-2 text-lg transform hover:scale-105"
              >
                Proceed to Studio <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: HYBRID UI (SURVEY + AI BACKGROUND WORKER) */}
      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 animate-in slide-in-from-right duration-500">
          
          {/* Left: AI Status Panel */}
          <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 h-fit">
            <div className="flex items-center gap-4 mb-8">
              <div className={`p-4 rounded-2xl ${isWorkerDone ? 'bg-green-100 text-green-600' : 'bg-indigo-100 text-indigo-600 animate-pulse'}`}>
                <Brain className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900">AI Local Engine</h2>
                <p className="text-gray-500">Analyzing your {photos.length} photos on-device</p>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                <div className="flex justify-between text-sm mb-2 font-medium">
                  <span className="text-gray-600">Current Task</span>
                  <span className="text-indigo-600 flex items-center gap-2">
                    {!isWorkerDone && <Activity className="w-4 h-4 animate-spin" />}
                    {isWorkerDone ? 'Complete' : 'Processing'}
                  </span>
                </div>
                <p className="text-lg text-gray-800 font-mono tracking-tight">{analysisStatus}</p>
              </div>

              {isWorkerDone && brief && (
                <div className="bg-green-50 text-green-800 p-4 rounded-xl flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 mt-0.5" />
                  <div>
                    <p className="font-semibold">Analysis Complete</p>
                    <p className="text-sm opacity-80">Metrics extracted successfully.</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: The Survey */}
          <div className="space-y-8">
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-2">Help us curate</h2>
              <p className="text-gray-500">While the engine analyzes your photos, tell us about your vision.</p>
            </div>

            {SURVEY_QUESTIONS.map((q, i) => (
              <div key={q.id} className={`transition-opacity duration-500 ${i > 0 && !surveyAnswers[SURVEY_QUESTIONS[0].id] ? 'opacity-30 pointer-events-none' : 'opacity-100'}`}>
                <h3 className="text-xl font-semibold mb-4 text-gray-800">{q.title}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {q.options.map(opt => (
                    <button
                      key={opt.id}
                      onClick={() => handleSurveyAnswer(q.id, opt.id)}
                      className={`text-left p-4 rounded-2xl border-2 transition-all ${
                        surveyAnswers[q.id] === opt.id 
                          ? 'border-indigo-600 bg-indigo-50 shadow-md' 
                          : 'border-gray-200 bg-white hover:border-indigo-300'
                      }`}
                    >
                      <div className="font-bold text-gray-900">{opt.label}</div>
                      <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {isSurveyDone && !isWorkerDone && (
              <div className="text-center p-6 bg-gray-50 rounded-2xl animate-pulse">
                <p className="text-gray-600 font-medium">Survey complete! Waiting for AI analysis to finish...</p>
              </div>
            )}
          </div>

        </div>
      )}

      {/* STEP 3: DESIGN CONCEPTS */}
      {step === 3 && brief && (
        <div className="animate-in slide-in-from-bottom duration-700">
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center p-4 bg-purple-100 text-purple-600 rounded-full mb-6">
              <Palette className="w-10 h-10" />
            </div>
            <h2 className="text-4xl font-bold text-gray-900 mb-4">Your Custom Directions</h2>
            <p className="text-xl text-gray-500 max-w-2xl mx-auto">
              Our Triangulation Engine merged your survey answers with the {brief.totalAnalyzed} photos' visual metrics to generate exactly 3 mathematically distinct concepts.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {Object.entries(DesignStudio.generateConcepts({ ...brief, survey: surveyAnswers })).map(([name, concept]) => {
              const { vector, theme } = concept;
              // Map themes
              let themeColor = 'bg-blue-600';
              let themeBg = 'bg-blue-50';
              let themeBorder = 'border-blue-200';
              let desc = '';

              if (name === 'purist') {
                themeColor = 'bg-slate-800'; themeBg = 'bg-slate-50'; themeBorder = 'border-slate-200';
                desc = 'Classic & Elegant. Uses whitespace to calm high action. Restrained colors.';
              } else if (name === 'storyteller') {
                themeColor = 'bg-rose-600'; themeBg = 'bg-rose-50'; themeBorder = 'border-rose-200';
                desc = 'Cinematic & Flowing. Chronological pacing. Amplifies emotional intensity.';
              } else if (name === 'provocateur') {
                themeColor = 'bg-orange-600'; themeBg = 'bg-orange-50'; themeBorder = 'border-orange-200';
                desc = 'Avant-Garde & Wild. Highly asymmetric grid, brutalist scale rhythm.';
              }

              return (
                <div key={name} className={`bg-white border-2 ${themeBorder} rounded-3xl overflow-hidden shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-1`}>
                  <div className={`${themeBg} p-8 border-b ${themeBorder}`}>
                    <h3 className="text-3xl font-black capitalize text-gray-900 mb-2">{name}</h3>
                    <p className="text-gray-600 text-sm leading-relaxed h-16">{desc}</p>
                  </div>
                  
                  <div className="p-6 space-y-4">
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Mathematical Fingerprint</h4>
                    {DesignStudio.DIMENSIONS.map((dim, i) => (
                      <div key={dim} className="flex items-center text-sm">
                        <span className="w-1/3 text-gray-600 font-medium truncate pr-2">{dim}</span>
                        <div className="w-2/3 h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${themeColor} rounded-full transition-all duration-1000 ease-out`} 
                            style={{ width: `${vector[i] * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                    
                    <button 
                      onClick={() => { setSelectedConcept({ name, vector, theme }); setStep(4); }}
                      className={`w-full mt-8 py-4 rounded-xl text-white font-bold text-lg ${themeColor} hover:opacity-90 transition-opacity`}
                    >
                      Select {name}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-12 text-center text-gray-400 font-mono text-sm">
            Euclidean Variance (Purist ↔ Provocateur): {DesignStudio.getDistance(
              DesignStudio.generateConcepts({ ...brief, survey: surveyAnswers }).purist.vector, 
              DesignStudio.generateConcepts({ ...brief, survey: surveyAnswers }).provocateur.vector
            ).toFixed(3)}
          </div>
        </div>
      )}

      {/* STEP 4: ALBUM RENDERER */}
      {step === 4 && selectedConcept && (
        <div className="fixed inset-0 z-50 bg-white overflow-y-auto">
          <AlbumRenderer 
            conceptName={selectedConcept.name}
            vector={selectedConcept.vector}
            theme={selectedConcept.theme}
            photos={photos}
            surveyAnswers={surveyAnswers}
            onBack={() => setStep(3)}
          />
        </div>
      )}
    </div>
  );
}
