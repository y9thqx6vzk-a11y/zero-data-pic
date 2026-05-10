import { pipeline, env, RawImage } from '@xenova/transformers';
import { updatePhotoMetrics, saveClientBrief, getAllPhotos } from '../lib/db';

// Disable local models, use CDN cache
env.allowLocalModels = false;
env.useBrowserCache = true;

let classifier = null;

async function getClassifier() {
  if (!classifier) {
    self.postMessage({ type: 'STATUS', message: 'Loading Vision Model (first time may take a minute)...' });
    classifier = await pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32');
    self.postMessage({ type: 'STATUS', message: 'Model Loaded' });
  }
  return classifier;
}

// Calculate color variance using OffscreenCanvas
async function calculateColorVariance(blob) {
  const bmp = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  
  let rSum = 0, gSum = 0, bSum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    rSum += data[i];
    gSum += data[i+1];
    bSum += data[i+2];
    count++;
  }
  const rAvg = rSum / count;
  const gAvg = gSum / count;
  const bAvg = bSum / count;
  
  let varianceSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const rDiff = data[i] - rAvg;
    const gDiff = data[i+1] - gAvg;
    const bDiff = data[i+2] - bAvg;
    varianceSum += (rDiff*rDiff + gDiff*gDiff + bDiff*bDiff) / 3;
  }
  const variance = varianceSum / count;
  return Math.min(1, Math.sqrt(variance) / 128);
}

// Calculate action density using laplacian variance
async function calculateActionDensity(blob) {
  const bmp = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = canvas.getContext('2d');
  
  const scale = 200 / Math.max(bmp.width, bmp.height);
  const w = Math.floor(bmp.width * scale);
  const h = Math.floor(bmp.height * scale);
  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(bmp, 0, 0, w, h);
  
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const grayscale = new Float32Array(w * h);
  for (let i = 0; i < data.length; i += 4) {
    grayscale[i/4] = data[i] * 0.299 + data[i+1] * 0.587 + data[i+2] * 0.114;
  }
  
  let edgeSum = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const val = grayscale[idx] * 4 
                - grayscale[idx - 1] 
                - grayscale[idx + 1] 
                - grayscale[idx - w] 
                - grayscale[idx + w];
      edgeSum += Math.abs(val);
    }
  }
  const meanEdge = edgeSum / ((w-2)*(h-2));
  return Math.min(1, meanEdge / 50); 
}

self.addEventListener('message', async (e) => {
  if (e.data.type === 'ANALYZE_ALL') {
    try {
      const photos = await getAllPhotos();
      if (photos.length === 0) {
        self.postMessage({ type: 'STATUS', message: 'No photos to analyze' });
        return;
      }
      
      const model = await getClassifier();
      let totalEmotion = 0;
      let totalColor = 0;
      let totalAction = 0;
      let count = 0;

      for (const photo of photos) {
        if (photo.metrics) {
            totalEmotion += photo.metrics.emotionalIntensity;
            totalColor += photo.metrics.colorVariance;
            totalAction += photo.metrics.actionDensity;
            count++;
            continue;
        }

        self.postMessage({ type: 'STATUS', message: `Analyzing ${photo.name}...` });
        
        const url = URL.createObjectURL(photo.blob);
        const image = await RawImage.fromURL(url);
        const results = await model(image, ['an emotional face', 'a neutral object']);
        const emotionalIntensity = results.find(r => r.label === 'an emotional face').score;
        
        const colorVariance = await calculateColorVariance(photo.blob);
        const actionDensity = await calculateActionDensity(photo.blob);
        
        URL.revokeObjectURL(url);
        
        const metrics = {
          emotionalIntensity,
          colorVariance,
          actionDensity
        };
        
        await updatePhotoMetrics(photo.id, metrics);
        
        totalEmotion += emotionalIntensity;
        totalColor += colorVariance;
        totalAction += actionDensity;
        count++;
      }
      
      if (count > 0) {
        const clientBrief = {
          avgEmotionalIntensity: totalEmotion / count,
          avgColorVariance: totalColor / count,
          avgActionDensity: totalAction / count,
          totalAnalyzed: count
        };
        await saveClientBrief(clientBrief);
        self.postMessage({ type: 'STATUS', message: 'Analysis Complete' });
        self.postMessage({ type: 'ANALYSIS_COMPLETE', brief: clientBrief });
      }
      
    } catch (err) {
      console.error(err);
      self.postMessage({ type: 'ERROR', error: err.message });
    }
  }
});
