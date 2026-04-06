# Echo — Détection de pitch vocal en temps réel

## Description
Site expérimental de l'écosystème Kossmo. L'utilisateur parle ou chante dans son micro ; sa voix est analysée en temps réel par l'algorithme YIN pour détecter la hauteur et la mapper sur les 12 notes chromatiques. Deux pages visuelles : **Wave** (anneau oscilloscope) et **Melody** (arcs mélodiques). Zéro dépendance externe, 100% Web Audio API + Canvas API.

## URL
- Production : https://echo.kossmo.tech
- Coolify : https://coolify.kossmo.tech (projet : echo)

## Commandes
- `npm start` → http://localhost:4200
- `npm run build` → dist/echo/browser
- `npm test` → tests unitaires

## Stack
- Angular 21, standalone components, signals, OnPush, inject()
- SCSS
- TypeScript strict
- Web Audio API — AudioContext, AnalyserNode, `getFloatTimeDomainData`
- Canvas API (2D context) — rendu 60fps hors NgZone
- **Aucune dépendance externe** au-delà d'Angular

## Structure
```
src/app/
  core/
    models/
      pitch-info.model.ts         → PitchInfo { frequency, noteIndex, noteName, octave, cents }
    services/
      audio-capture.service.ts    → Accès micro, AudioContext, signal state
      pitch-detection.service.ts  → Algorithme YIN, expose waveformBuffer + lastRms
      note-mapper.service.ts      → frequency (Hz) → PitchInfo
      compass-renderer.service.ts → Rendu Canvas (wave ring / melody arcs / note labels)
      session-history.service.ts  → Historique des notes (NoteEvent), stats de session
      scale.service.ts            → Gamme active (Chromatique/Majeure/Mineure/…), computed activeNotes
    config/
      audio.config.ts             → fftSize, silenceThreshold, pitchMin/Max, yinThreshold
      visual.config.ts            → couleurs notes, géométrie roue, constantes wave/melody
  features/
    canvas/
      canvas.component.ts/html/scss → Orchestration : init renderer, boucle audio, ResizeObserver
  shared/
    components/
      mode-nav/                   → Navigation wave ↔ melody + bouton portrait (3 boutons fixes bas-centre)
      scale-selector/             → Sélecteur de gamme fixe haut-gauche (‹ Chromatique ›)
      vocal-portrait/             → Rosette radar des notes chantées (overlay, ouvert via bouton)
public/
  favicon.svg                     → Favicon SVG : "E" noir sur cercle blanc
```

## Routing
```ts
{ path: '',        data: { mode: 'wave' },   loadComponent: CanvasComponent }
{ path: 'melody',  data: { mode: 'melody' }, loadComponent: CanvasComponent }
```
Le micro reste actif lors de la navigation entre les deux pages (AudioCaptureService root-level).

## Détection de pitch — Algorithme YIN
`PitchDetectionService.detect(analyser)` :
1. `getFloatTimeDomainData` → Float32Array pré-alloué (zéro allocation/frame)
2. RMS → silence si < `silenceThreshold` (0.015)
3. **YIN** : difference function → cumulative mean normalized → threshold (0.1) → interpolation parabolique → Hz
4. Filtre tessiture vocale : 60–1050 Hz
5. Retourne `PitchInfo | null`

`waveformBuffer` exposé en getter pour le rendu de l'oscilloscope.

## Mapping fréquence → note
`NoteMapperService.map(frequency)` :
```ts
midi = 69 + 12 * log2(freq / 440)
noteIndex = Math.round(midi) % 12        // 0=C … 11=B
octave    = Math.floor(Math.round(midi) / 12) - 1
cents     = 1200 * log2(freq / idealFrequency)
```

## Couleurs par note
```
C=0°  C#=30°  D=60°  D#=90°  E=120°  F=150°  F#=180°  G=210°  G#=240°  A=270°  A#=300°  B=330°
```

## Rendu — CompassRendererService

### Mode wave (`/`)
- Fond sombre + halo radial teinté par la note active
- **Anneau oscilloscope** : waveformBuffer mappé en coordonnées polaires autour d'un cercle central
  - `baseR = wheelR × 0.55`, `amplitude = wheelR × 0.12`, 512 échantillons
  - Couleur = hue de la note active, stroke fin avec glow
- Note centrale (nom + octave) avec fondu selon l'intensité
- Tuner bar ±50 cents en bas (vert si |cents| < 8)

### Mode melody (`/melody`)
- Fond sombre + halo radial
- **12 labels en cercle** (C, C♯, D…) à `innerR × 1.28`, glowant selon l'intensité
- **Arcs Bézier** entre les 20 derniers changements de note :
  - Start/End : milieu du segment de chaque note sur le cercle intérieur
  - Control point : centre + offset aléatoire fixé à la création
  - Gradient hue noteA → noteB, opacity croissante avec la récence
  - L'historique est **conservé lors du passage wave → melody** (pas de reset), les arcs sont visibles immédiatement
- Tuner bar ±50 cents

### Intensité par note
Chaque frame : `intensity[i] *= 0.96` (decay). Si note active : `intensity += volume × 0.4`.
Utilisée pour le glow des labels et le fondu de la note centrale.

### Détection de mélodie répétée
Après chaque changement de note : si les 3 dernières notes apparaissent déjà dans l'historique → `repeatFlash = 1.0`.
Effet : anneau expansif blanc (`repeatFlash *= 0.97` par frame, rayon croissant).

### Gamme active
`update()` reçoit `activeNotes: Set<number> | null`. Notes hors gamme → alpha × 0.08, pas de glow.

### Boucle RAF
```ts
zone.runOutsideAngular(() => {
  const tick = () => { rafId = requestAnimationFrame(tick); render(); };
  rafId = requestAnimationFrame(tick);
});
```

## Features additionnelles

### Portrait vocal (VocalPortraitComponent)
- Rosette radar : 12 pétales, rayon ∝ temps passé sur chaque note
- Stats texte : lowest/highest midi, note la plus chantée
- **Accessible uniquement via le bouton "portrait" dans mode-nav** (pas de déclenchement automatique)
- Output `(close)` pour fermer l'overlay

### Sélecteur de gamme (ScaleSelectorComponent)
- Fixe haut-gauche : `‹ Chromatique ›`
- 6 gammes : Chromatique (aucun filtre), Majeure, Mineure, Pentatonique, Blues, Dorien
- `ScaleService` : `activeNotes` computed → `Set<number> | null`

### Transition de route
```scss
:host { animation: route-in 0.3s ease both; }
@keyframes route-in {
  from { opacity: 0; transform: scale(0.97); }
  to   { opacity: 1; transform: scale(1); }
}
```

## UX Flow
1. Page chargée → demande d'accès micro automatique (dialog navigateur natif)
2. Si accordé → visualisation démarre immédiatement
3. Navigation wave ↔ melody via les boutons bas-centre (micro reste actif)
4. Bouton "portrait" → ouvre la rosette des notes chantées

## AudioContext — Point d'attention critique
`AudioContext` créé hors geste utilisateur → Chrome le suspend automatiquement.
Fix dans `AudioCaptureService.requestMicrophone()` :
1. `await audioContext.resume()` juste après `getUserMedia` résout
2. Fallback : listener `{ once: true }` sur click/keydown/touchstart pour `resume()` si encore suspendu

## Responsive
- Canvas `100vw × 100dvh`, `position: fixed`
- `ResizeObserver` sur le canvas → `compassRenderer.resize()`
- `devicePixelRatio` capé à 2×
- `touch-action: none` sur body

## Points d'attention
- **YIN** : `smoothingTimeConstant: 0` obligatoire — le signal doit être brut pour la détection de pitch
- **Tessiture** : filtre 60–1050 Hz, en dehors = `null` (pas de note affichée)
- **Arcs melody** : le control point est fixé à la création de l'arc pour éviter que les courbes bougent quand l'historique évolue
- **Signals hors NgZone** : ne jamais mettre à jour un signal Angular depuis `runOutsideAngular` — utiliser `zone.run()` ou des getters simples

## Déploiement
```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx ng build --configuration=production

FROM nginx:alpine
COPY --from=build /app/dist/echo/browser /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
```
`nginx.conf` : `try_files $uri $uri/ /index.html;`
