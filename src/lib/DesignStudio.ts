export interface ClientBrief {
  avgEmotionalIntensity: number;
  avgColorVariance: number;
  avgActionDensity: number;
  totalAnalyzed: number;
  survey?: {
    vibe?: string;
    color?: string;
  };
}

export type DesignVector = [number, number, number, number, number, number, number, number, number, number];

export interface Theme {
  pageBg: string;
  frameColor: string;
  frameWidth: string;
  frameStyle: string;
}

export interface DesignConcept {
  vector: DesignVector;
  theme: Theme;
}

export interface DesignConcepts {
  purist: DesignConcept;
  storyteller: DesignConcept;
  provocateur: DesignConcept;
}

export class DesignStudio {
  static readonly DIMENSIONS = [
    'whitespace', 'cornerRadius', 'contrast', 'animationSpeed', 
    'gridIrregularity', 'typographyScale', 'colorSaturation', 
    'shadowDepth', 'overlayOpacity', 'asymmetry'
  ];

  static generateConcepts(brief: ClientBrief): DesignConcepts {
    const e = brief.avgEmotionalIntensity;
    const c = brief.avgColorVariance;
    const a = brief.avgActionDensity;
    const vibe = brief.survey?.vibe || 'minimal';
    const colorPref = brief.survey?.color || 'natural';

    // 1. The Purist: Minimal, rational
    const purist: DesignVector = [
      0.7 + 0.3 * Math.cos(a * Math.PI),            
      0.05 + 0.1 * e,                               
      0.3 + 0.3 * c,                                
      0.1 + 0.2 * a,                                
      0.0,                                          
      0.2 + 0.3 * Math.sin(e * Math.PI / 2),        
      colorPref === 'bw' ? 0 : (0.1 + 0.4 * c),                                
      0.05 + 0.1 * e,                               
      0.0,                                          
      0.0                                           
    ];

    // Apply Survey Vibe Modifiers to the mathematical vector
    const applyVibe = (vec: DesignVector): DesignVector => {
      let [w, rad, cont, anim, grid, typo, sat, shad, over, asym] = vec;
      if (vibe === 'minimal') {
        w = w * 1.4; // More whitespace
        grid = grid * 0.2; // Destroy chaos
        asym = asym * 0.3; // Center things
        cont = cont * 0.7; // Lower contrast
        rad = 0; // Sharp edges
      } else if (vibe === 'bold') {
        grid = grid * 1.8; // Maximize chaos
        cont = cont * 1.5; // Maximize contrast
        asym = asym * 1.8; // Throw off balance
        w = w * 0.5; // Cramp the whitespace
        typo = typo * 1.5; // Huge anchor images
      } else if (vibe === 'cinematic') {
        typo = typo * 1.4; // Strong hierarchy
        shad = shad * 1.5; // Deep shadows
        over = over * 1.5; // Moody overlays
        rad = rad * 1.5; // Organic curves
      }
      return [w, rad, cont, anim, grid, typo, sat, shad, over, asym];
    };

    const puristTheme: Theme = {
      pageBg: colorPref === 'warm' ? '#faf7f2' : (colorPref === 'bw' ? '#f0f0f0' : (vibe === 'bold' ? '#000000' : '#ffffff')),
      frameColor: vibe === 'bold' ? '#ff3f34' : '#e5e5e5',
      frameWidth: vibe === 'bold' ? '4px' : '1px',
      frameStyle: 'solid'
    };

    // 2. The Storyteller: Emotional, flowing
    const storyteller: DesignVector = [
      0.4 + 0.3 * Math.sin(e * Math.PI),            
      0.6 + 0.4 * Math.sin(e * Math.PI / 2),        
      0.5 + 0.3 * c,                                
      0.3 + 0.4 * Math.sin(((e + a) / 2) * Math.PI),
      0.3 + 0.3 * Math.sin(e * Math.PI),            
      0.5 + 0.4 * e,                                
      colorPref === 'bw' ? 0 : (0.5 + 0.5 * c),                                
      0.4 + 0.4 * Math.sin(c * Math.PI / 2),        
      0.3 + 0.3 * e,                                
      0.2 + 0.3 * Math.sin(e * Math.PI)             
    ];

    const storytellerTheme: Theme = {
      pageBg: vibe === 'cinematic' ? '#1a1a1a' : (colorPref === 'warm' ? '#e2d3c1' : (vibe === 'bold' ? '#111111' : '#f8f9fa')),
      frameColor: vibe === 'cinematic' ? '#444' : (vibe === 'bold' ? '#ff9ff3' : '#dcdde1'),
      frameWidth: vibe === 'cinematic' ? '4px' : (vibe === 'bold' ? '10px' : '8px'),
      frameStyle: vibe === 'bold' ? 'solid' : 'double'
    };

    // 3. The Provocateur: Disruptive
    const provocateur: DesignVector = [
      0.1 + 0.9 * Math.pow(a, 2),                   
      0.0,                                          
      0.8 + 0.2 * Math.sin(c * Math.PI / 2),        
      0.7 + 0.3 * Math.sin(a * Math.PI / 2),        
      0.7 + 0.3 * a,                                
      0.8 + 0.2 * Math.cos(e * Math.PI),            
      colorPref === 'bw' ? 0 : Math.abs(Math.sin(c * Math.PI * 1.5)),        
      0.8 * a,                                      
      0.5 + 0.5 * Math.sin(a * Math.PI),            
      0.8 + 0.2 * a                                 
    ];

    const provocateurTheme: Theme = {
      pageBg: vibe === 'bold' ? '#ff3f34' : (colorPref === 'bw' ? '#111111' : (vibe === 'minimal' ? '#fdfdfd' : '#ffeaa7')),
      frameColor: colorPref === 'bw' ? '#ffffff' : (vibe === 'minimal' ? '#333333' : '#000000'),
      frameWidth: vibe === 'minimal' ? '2px' : '12px',
      frameStyle: vibe === 'cinematic' ? 'dashed' : 'solid'
    };

    return {
      purist: { vector: this.clampVector(applyVibe(purist)), theme: puristTheme },
      storyteller: { vector: this.clampVector(applyVibe(storyteller)), theme: storytellerTheme },
      provocateur: { vector: this.clampVector(applyVibe(provocateur)), theme: provocateurTheme }
    };
  }

  private static clampVector(v: DesignVector): DesignVector {
    return v.map(val => Math.max(0, Math.min(1, val))) as DesignVector;
  }

  static getDistance(v1: DesignVector, v2: DesignVector): number {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      sum += Math.pow(v1[i] - v2[i], 2);
    }
    return Math.sqrt(sum);
  }
}
