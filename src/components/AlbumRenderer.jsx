import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Edit3, Type, Save } from 'lucide-react';
import html2pdf from 'html2pdf.js';

export default function AlbumRenderer({ conceptName, vector, theme, photos, surveyAnswers, onBack }) {
  const [currentPage, setCurrentPage] = useState(0);
  const pdfRef = useRef(null);
  
  // Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [texts, setTexts] = useState({}); // { pageIndex: [{ id, text, x, y, size, color }] }
  const [draggingText, setDraggingText] = useState(null);

  // Map the 10D Vector back to variables for CSS/Layout logic
  // [whitespace, cornerRadius, contrast, animationSpeed, gridIrregularity, typographyScale, colorSaturation, shadowDepth, overlayOpacity, asymmetry]
  const [
    whitespace, 
    cornerRadius, 
    contrast, 
    animSpeed, 
    gridIrregularity, 
    hierarchy, 
    colorSaturation, 
    shadowDepth, 
    overlayOpacity, 
    asymmetry
  ] = vector;

  // Calculate core styles based on the math vector
  const pagePadding = `${whitespace * 6 + 1}rem`;
  const gap = `${whitespace * 4 + 0.5}rem`;
  const br = `${cornerRadius * 2}rem`; // 0 to 2rem (sharp to highly rounded)
  const filter = `contrast(${0.8 + contrast * 0.7}) saturate(${colorSaturation * 2}) brightness(${1 - overlayOpacity * 0.2})`;
  const shadow = `0 ${shadowDepth * 20}px ${shadowDepth * 40}px rgba(0,0,0,${shadowDepth * 0.5})`;
  
  // Calculate bleed (if whitespace is very low, images bleed to the edge)
  const isBleed = whitespace < 0.2;
  const containerStyle = {
    padding: isBleed ? '0' : pagePadding,
    transition: `all ${0.2 + (1 - animSpeed) * 0.8}s ease-in-out`,
  };

  // Chronological Clustering Logic
  const sortedPhotos = [...photos].sort((a, b) => a.createdAt - b.createdAt);
  
  // Detect if photos lack real metadata (e.g., WhatsApp images downloaded simultaneously)
  const timeSpan = sortedPhotos.length > 1 ? sortedPhotos[sortedPhotos.length - 1].createdAt - sortedPhotos[0].createdAt : 0;
  const lacksMetadata = sortedPhotos.length > 10 && timeSpan < 60000; // Less than 1 minute span for 10+ photos

  const chapters = [];
  let currentChapter = [];
  const timeframe = surveyAnswers?.timeframe || 'days';
  
  for (let i = 0; i < sortedPhotos.length; i++) {
     if (currentChapter.length === 0) {
        currentChapter.push(sortedPhotos[i]);
     } else {
        let isNewChapter = false;

        if (lacksMetadata) {
          // If no metadata, just chunk them evenly to avoid massive single chapters
          isNewChapter = currentChapter.length >= 12; 
        } else {
          const dateA = new Date(currentChapter[currentChapter.length - 1].createdAt);
          const dateB = new Date(sortedPhotos[i].createdAt);

          if (timeframe === 'hours') {
            isNewChapter = (dateB.getTime() - dateA.getTime()) > (2 * 60 * 60 * 1000); // 2 hour gap
          } else if (timeframe === 'days') {
            isNewChapter = dateA.getDate() !== dateB.getDate() || dateA.getMonth() !== dateB.getMonth();
          } else if (timeframe === 'months') {
            isNewChapter = dateA.getMonth() !== dateB.getMonth() || dateA.getFullYear() !== dateB.getFullYear();
          } else if (timeframe === 'years') {
            isNewChapter = dateA.getFullYear() !== dateB.getFullYear();
          }

          // Failsafe: if a chapter gets insanely huge, force a split
          if (currentChapter.length > 40) isNewChapter = true;
        }

        if (isNewChapter) {
           chapters.push(currentChapter);
           currentChapter = [sortedPhotos[i]];
        } else {
           currentChapter.push(sortedPhotos[i]);
        }
     }
  }
  if (currentChapter.length > 0) chapters.push(currentChapter);

  // Convert Chapters to Spreads
  const photosPerPage = gridIrregularity > 0.6 ? 3 : (whitespace > 0.7 ? 2 : 4);
  const pages = [];
  
  const getChapterTitle = (photo, timeframe, idx) => {
    if (lacksMetadata) return `Part 0${idx + 1}`;
    
    const d = new Date(photo.createdAt);
    if (timeframe === 'hours') return `Chapter ${d.getHours()}:00`;
    if (timeframe === 'days') return d.toLocaleDateString('en-US', { weekday: 'long' });
    if (timeframe === 'months') return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    if (timeframe === 'years') return d.getFullYear().toString();
    return `Part 0${idx + 1}`;
  };

  chapters.forEach((chapterPhotos, idx) => {
    // 1. Chapter Title Page (1 photo backdrop)
    pages.push({ type: 'title', title: getChapterTitle(chapterPhotos[0], timeframe, idx), photos: [chapterPhotos[0]] });
    
    // 2. Sequential Pages
    const rest = chapterPhotos.slice(1);
    for (let i = 0; i < rest.length; i += photosPerPage) {
      pages.push({ type: 'grid', photos: rest.slice(i, i + photosPerPage) });
    }
    
    // 3. Spontaneous Memory Page (10% chance to disrupt the flow with random past photos)
    if (Math.random() > 0.9 && sortedPhotos.length > 5) {
      const randomPhotos = [...sortedPhotos].sort(() => 0.5 - Math.random()).slice(0, 3);
      pages.push({ type: 'memory', title: 'Faded Memories', photos: randomPhotos });
    }
  });

  const nextPage = () => setCurrentPage(p => Math.min(pages.length - 1, p + 1));
  const prevPage = () => setCurrentPage(p => Math.max(0, p - 1));

  // Edit Mode Functions
  const addText = () => {
    const newText = { id: Date.now(), text: 'Double click to edit', x: 50, y: 50, size: 48, color: theme.frameColor === '#ffffff' ? '#000000' : theme.frameColor };
    setTexts(prev => ({ ...prev, [currentPage]: [...(prev[currentPage] || []), newText] }));
  };

  const handleMouseMove = (e) => {
    if (!draggingText || !pdfRef.current) return;
    const rect = pdfRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setTexts(prev => {
      const pageTexts = prev[currentPage].map(t => 
        t.id === draggingText ? { ...t, x, y } : t
      );
      return { ...prev, [currentPage]: pageTexts };
    });
  };

  const handleMouseUp = () => setDraggingText(null);

  const updateTextProps = (id, newProps) => {
    setTexts(prev => {
      const pageTexts = prev[currentPage].map(t => 
        t.id === id ? { ...t, ...newProps } : t
      );
      return { ...prev, [currentPage]: pageTexts };
    });
  };

  const removeText = (id) => {
    setTexts(prev => {
      const pageTexts = prev[currentPage].filter(t => t.id !== id);
      return { ...prev, [currentPage]: pageTexts };
    });
    setDraggingText(null);
  };

  const renderSpread = (spread) => {
    if (!spread) return null;

    if (spread.type === 'title') {
       return (
         <div className="w-full h-full min-h-[60vh] flex flex-col items-center justify-center relative rounded-2xl overflow-hidden shadow-xl" style={{ border: `${theme.frameWidth} ${theme.frameStyle} ${theme.frameColor}` }}>
            <h2 
              className="relative z-10 font-bold uppercase tracking-widest text-center"
              style={{ fontSize: `${hierarchy * 3 + 3}rem`, color: theme.frameColor === '#ffffff' ? '#ffffff' : '#1a1a1a' }}
            >
              {spread.title}
            </h2>
            {spread.photos[0] && (
               <img 
                 src={URL.createObjectURL(spread.photos[0].blob)} 
                 className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm mix-blend-multiply" 
                 style={{ filter: `contrast(${0.8 + contrast * 0.7}) saturate(${colorSaturation * 2}) grayscale(${colorSaturation === 0 ? 1 : 0})` }}
               />
            )}
         </div>
       );
    }

    if (spread.type === 'memory') {
       return (
         <div className="w-full h-full min-h-[60vh] flex flex-col items-center justify-center gap-8 relative bg-gray-900 text-white rounded-xl p-12">
            <h3 className="text-3xl font-serif italic text-gray-300">{spread.title}</h3>
            <div className="flex gap-4 opacity-70 sepia transition-opacity hover:opacity-100">
               {spread.photos.map(p => (
                 <img key={p.id} src={URL.createObjectURL(p.blob)} className="w-48 h-48 object-cover rounded-full border-4 border-gray-700 shadow-2xl" />
               ))}
            </div>
         </div>
       );
    }

    const spreadPhotos = spread.photos;
    // Determine the grid layout mathematically based on Hierarchy and Irregularity
    
    // Base grid columns
    const columns = asymmetry > 0.7 ? 'repeat(12, 1fr)' : (gridIrregularity > 0.5 ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)');
    
    return (
      <div 
        className="w-full h-full min-h-[60vh] grid"
        style={{ 
          gridTemplateColumns: columns,
          gap: gap,
          alignItems: asymmetry > 0.5 ? 'start' : 'center'
        }}
      >
        {spreadPhotos.map((photo, index) => {
          // Calculate individual photo sizing/spanning based on Hierarchy (typographyScale logic)
          let spanStyle = {};
          
          if (gridIrregularity > 0.5) {
            // Chaotic/Asymmetric Layout
            if (index === 0 && hierarchy > 0.6) {
              // Anchor image
              spanStyle = { gridColumn: asymmetry > 0.7 ? 'span 8' : 'span 2', gridRow: 'span 2' };
            } else {
              spanStyle = { 
                gridColumn: asymmetry > 0.7 ? `span ${Math.floor(Math.random() * 3) + 3}` : 'span 1',
                marginTop: asymmetry > 0.5 && index % 2 !== 0 ? `${asymmetry * 4}rem` : '0' 
              };
            }
          } else {
            // Clean/Symmetrical Layout
            if (index === 0 && hierarchy > 0.8) {
               spanStyle = { gridColumn: '1 / -1' }; // Full width anchor
            }
          }

          let overlapStyle = {};
          if (gridIrregularity > 0.6) {
             const rot = Math.random() * 12 - 6; // -6 to 6 deg rotation
             const z = Math.floor(Math.random() * 10);
             overlapStyle = { transform: `rotate(${rot}deg) scale(${1 + Math.random()*0.1})`, zIndex: z };
          }

          return (
            <div 
              key={photo.id} 
              style={{ 
                ...spanStyle, 
                ...overlapStyle,
                borderRadius: br, 
                overflow: 'hidden', 
                boxShadow: shadow,
                border: `${theme.frameWidth} ${theme.frameStyle} ${theme.frameColor}`,
                boxSizing: 'border-box',
                transition: 'transform 0.3s'
              }}
              className="relative group w-full h-full flex hover:z-50"
            >
              <img 
                src={URL.createObjectURL(photo.blob)} 
                alt={photo.name}
                className="w-full h-full object-cover"
                style={{ filter }}
                onLoad={(e) => URL.revokeObjectURL(e.target.src)}
              />
              {overlayOpacity > 0.3 && (
                <div 
                  className="absolute inset-0 pointer-events-none mix-blend-multiply"
                  style={{ backgroundColor: `rgba(40, 20, 60, ${overlayOpacity * 0.3})` }}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  if (pages.length === 0) return null;

  const downloadPDF = () => {
    const element = pdfRef.current;
    const opt = {
      margin: 0,
      filename: `Album_${conceptName}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'landscape' }
    };
    html2pdf().set(opt).from(element).save();
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: theme.pageBg }}>
      {/* Top Bar */}
      <div className="bg-white/90 backdrop-blur px-6 py-4 border-b flex justify-between items-center sticky top-0 z-10 shadow-sm">
        <button onClick={onBack} className="flex items-center gap-2 text-gray-600 hover:text-indigo-600 transition-colors font-medium">
          <ArrowLeft className="w-5 h-5" /> Back to Studio
        </button>
        <div className="text-sm font-bold text-gray-800 uppercase tracking-widest">
          {conceptName} Layout
        </div>
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setIsEditing(!isEditing)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${isEditing ? 'bg-indigo-100 text-indigo-700' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            {isEditing ? <Save className="w-4 h-4" /> : <Edit3 className="w-4 h-4" />} 
            {isEditing ? 'Done Editing' : 'Edit Album'}
          </button>
          
          <div className="h-6 w-px bg-gray-200 mx-2" />

          <div className="text-gray-400 text-sm font-mono mr-2">
            Spread {currentPage + 1} / {pages.length}
          </div>
          <button 
            onClick={downloadPDF}
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-indigo-700 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" /> Download PDF
          </button>
        </div>
      </div>

      {/* Edit Mode Context Toolbar */}
      {isEditing && draggingText && texts[currentPage]?.find(t => t.id === draggingText) && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 bg-gray-900 text-white rounded-full px-6 py-3 flex gap-6 items-center shadow-2xl z-[200]">
           <span className="text-xs font-mono text-gray-400 uppercase">Text Editor</span>
           <div className="flex gap-2">
             <button onClick={() => updateTextProps(draggingText, { size: texts[currentPage].find(t=>t.id===draggingText).size + 4 })} className="p-2 hover:bg-gray-800 rounded font-bold">A+</button>
             <button onClick={() => updateTextProps(draggingText, { size: Math.max(12, texts[currentPage].find(t=>t.id===draggingText).size - 4) })} className="p-2 hover:bg-gray-800 rounded font-bold">A-</button>
           </div>
           <input 
             type="color" 
             value={texts[currentPage].find(t=>t.id===draggingText).color}
             onChange={(e) => updateTextProps(draggingText, { color: e.target.value })} 
             className="w-8 h-8 rounded cursor-pointer"
           />
           <div className="w-px h-6 bg-gray-700" />
           <button onClick={() => removeText(draggingText)} className="text-red-400 hover:text-red-300 text-sm font-bold">Delete</button>
        </div>
      )}

      {/* Album Canvas */}
      <div 
        className="flex-1 flex items-center justify-center p-4 md:p-8 overflow-hidden"
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {/* The "Book" container */}
        <div 
          ref={pdfRef}
          className="w-full max-w-6xl shadow-2xl relative overflow-hidden"
          style={{ ...containerStyle, backgroundColor: theme.pageBg, position: 'relative' }}
        >
          {renderSpread(pages[currentPage])}
          
          {/* Render Editable Texts */}
          {texts[currentPage]?.map(t => (
            <div 
              key={t.id}
              style={{
                position: 'absolute',
                left: t.x,
                top: t.y,
                transform: 'translate(-50%, -50%)',
                zIndex: 100,
                cursor: isEditing ? 'move' : 'default'
              }}
              onMouseDown={() => isEditing && setDraggingText(t.id)}
            >
              {isEditing ? (
                <input 
                  type="text" 
                  value={t.text}
                  onChange={(e) => updateTextProps(t.id, { text: e.target.value })}
                  className="bg-transparent border-2 border-dashed border-indigo-500 outline-none text-center p-2 rounded"
                  style={{ fontSize: t.size, color: t.color, fontWeight: 'bold', minWidth: '300px' }}
                />
              ) : (
                <span style={{ fontSize: t.size, color: t.color, fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                  {t.text}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Navigation & Edit Controls */}
      <div className="bg-white border-t p-6 flex justify-between items-center z-10">
        
        {isEditing ? (
          <div className="flex gap-4">
             <button onClick={addText} className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 text-sm font-bold">
               <Type className="w-4 h-4" /> Add Text
             </button>
          </div>
        ) : (
          <div className="w-24" /> // Spacer
        )}

        <div className="flex gap-8 items-center">
          <button 
            onClick={prevPage} 
            disabled={currentPage === 0}
            className="p-4 rounded-full bg-gray-50 text-gray-800 hover:bg-gray-100 disabled:opacity-30 transition-all"
          >
            <ChevronLeft className="w-8 h-8" />
          </button>
          
          <div className="flex gap-2">
            {pages.map((_, i) => (
              <div key={i} className={`h-2 rounded-full transition-all ${i === currentPage ? 'w-8 bg-indigo-600' : 'w-2 bg-gray-300'}`} />
            ))}
          </div>

          <button 
            onClick={nextPage} 
            disabled={currentPage === pages.length - 1}
            className="p-4 rounded-full bg-gray-50 text-gray-800 hover:bg-gray-100 disabled:opacity-30 transition-all"
          >
            <ChevronRight className="w-8 h-8" />
          </button>
        </div>
        
        <div className="w-24" /> {/* Spacer */}
      </div>
    </div>
  );
}
