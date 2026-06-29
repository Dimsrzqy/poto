// App State
let currentStream = null;
let capturedPhotos = []; // Stores the 4 raw captured data URLs
let selectedFrame = 'polaroid'; // Default polaroid overlay design
let selectedFrameColor = 'white'; // Default frame background color
let isMirrored = true;
let audioEnabled = true;
let isCapturing = false;

// BeautyPlus Color Palette mappings to HEX values (with sage green #B1D3B9)
const colorHexMap = {
  'white': '#faf9f6',
  'black': '#121214',
  'sage': '#B1D3B9', // Sage green
  'pink': '#ffd3e8',
  'blue': '#d0efff',
  'purple': '#ebd5ff',
  'teal': '#1e4d4a'
};

// Helper functions
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Audio Synthesizer (Web Audio API)
function playBeep(freq = 800, duration = 0.12) {
  if (!audioEnabled) return;
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gainNode.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    oscillator.start();
    oscillator.stop(audioCtx.currentTime + duration);
  } catch (e) {
    console.error("Audio synth error (beep):", e);
  }
}

// Camera Shutter Click
function playShutterSound() {
  if (!audioEnabled) return;
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const bufferSize = audioCtx.sampleRate * 0.12; // 120ms
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    const noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    
    const filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'bandpass';
    filterNode.frequency.value = 1200;
    filterNode.Q.value = 3;
    
    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.005, audioCtx.currentTime + 0.12);
    
    noiseNode.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const osc = audioCtx.createOscillator();
    const oscGain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(45, audioCtx.currentTime + 0.06);
    
    oscGain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    oscGain.gain.exponentialRampToValueAtTime(0.005, audioCtx.currentTime + 0.06);
    
    osc.connect(oscGain);
    oscGain.connect(audioCtx.destination);
    
    noiseNode.start();
    osc.start();
    
    noiseNode.stop(audioCtx.currentTime + 0.12);
    osc.stop(audioCtx.currentTime + 0.06);
  } catch (e) {
    console.error("Audio synth error (shutter):", e);
  }
}

// Initialize Camera
async function startCamera(deviceId = null) {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
  }
  
  const constraints = {
    audio: false,
    video: {
      width: { ideal: 1280 },
      height: { ideal: 960 }, // 4:3 Ratio
      facingMode: 'user'
    }
  };
  
  if (deviceId) {
    constraints.video.deviceId = { exact: deviceId };
    delete constraints.video.facingMode;
  }
  
  const videoEl = document.getElementById('video');
  const cameraLoading = document.getElementById('camera-loading');
  const cameraError = document.getElementById('camera-error');
  
  try {
    cameraLoading.classList.remove('hidden');
    cameraError.classList.add('hidden');
    
    currentStream = await navigator.mediaDevices.getUserMedia(constraints);
    videoEl.srcObject = currentStream;
    
    videoEl.onloadedmetadata = () => {
      videoEl.play();
      cameraLoading.classList.add('hidden');
    };
    
    await getCameras();
  } catch (err) {
    console.error("Camera access failed:", err);
    cameraLoading.classList.add('hidden');
    cameraError.classList.remove('hidden');
    
    const errorText = document.getElementById('error-message');
    if (err.name === 'NotAllowedError') {
      errorText.textContent = "Izin ditolak. Izinkan kamera di pengaturan browser lalu segarkan halaman.";
    } else if (err.name === 'NotFoundError') {
      errorText.textContent = "Kamera tidak terdeteksi. Silakan pasang webcam dan coba lagi.";
    } else {
      errorText.textContent = `Gagal: ${err.message || 'Kamera tidak merespon.'}`;
    }
  }
}

// Enumerate Camera Sources
async function getCameras() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter(device => device.kind === 'videoinput');
    const select = document.getElementById('camera-select');
    
    const currentSelected = select.value;
    select.innerHTML = '';
    
    if (videoDevices.length === 0) {
      const opt = document.createElement('option');
      opt.value = "";
      opt.text = "Tidak Ada Kamera";
      select.appendChild(opt);
      return;
    }

    videoDevices.forEach((device, index) => {
      const option = document.createElement('option');
      option.value = device.deviceId;
      option.text = device.label || `Kamera ${index + 1}`;
      if (device.deviceId === currentSelected) {
        option.selected = true;
      }
      select.appendChild(option);
    });

    const selectContainer = document.getElementById('camera-select-container');
    if (videoDevices.length <= 1) {
      selectContainer.classList.add('hidden');
    } else {
      selectContainer.classList.remove('hidden');
    }
  } catch (e) {
    console.error("Listing devices error:", e);
  }
}

document.getElementById('camera-select').addEventListener('change', (e) => {
  if (e.target.value) {
    startCamera(e.target.value);
  }
});

// Settings Toggles
function toggleMirror() {
  isMirrored = !isMirrored;
  const video = document.getElementById('video');
  const btn = document.getElementById('mirror-btn');
  
  if (isMirrored) {
    video.classList.add('-scale-x-100');
    btn.classList.add('text-brand');
  } else {
    video.classList.remove('-scale-x-100');
    btn.classList.remove('text-brand');
  }
}

// Global Audio synth state
function toggleAudio() {
  audioEnabled = !audioEnabled;
  const onIcon = document.getElementById('audio-icon-on');
  const offIcon = document.getElementById('audio-icon-off');
  const btn = document.getElementById('audio-btn');
  
  if (audioEnabled) {
    onIcon.classList.remove('hidden');
    offIcon.classList.add('hidden');
    btn.classList.add('text-brand');
  } else {
    onIcon.classList.add('hidden');
    offIcon.classList.remove('hidden');
    btn.classList.remove('text-brand');
  }
}

// Config Selectors (Active highlights style changes in Light Mode)
function selectFrame(frameName) {
  selectedFrame = frameName;
  
  document.querySelectorAll('.frame-card').forEach(btn => {
    btn.classList.remove('border-brand', 'bg-brand-50/80', 'text-brand');
    btn.classList.add('border-slate-200/60', 'bg-white', 'text-slate-700');
  });
  
  const activeBtn = document.getElementById(`btn-frame-${frameName}`);
  if (activeBtn) {
    activeBtn.classList.remove('border-slate-200/60', 'bg-white', 'text-slate-700');
    activeBtn.classList.add('border-brand', 'bg-brand-50/80', 'text-brand');
  }
  
  // Toggle caption input visibility
  const captionContainer = document.getElementById('caption-container');
  if (frameName === 'polaroid' || frameName === 'floral' || frameName === 'y2k') {
    captionContainer.classList.remove('hidden');
  } else {
    captionContainer.classList.add('hidden');
  }
  
  updateLiveFrame();
  
  // Hot re-render if strip is already compiled
  if (capturedPhotos.length === 4 && !isCapturing) {
    renderPhotoStrip();
  }
}

function selectFrameColor(colorName) {
  selectedFrameColor = colorName;
  
  document.querySelectorAll('.color-btn').forEach(btn => {
    btn.classList.remove('ring-4', 'ring-brand', 'ring-offset-2', 'ring-offset-white');
  });
  
  const activeBtn = document.getElementById(`btn-color-${colorName}`);
  if (activeBtn) {
    activeBtn.classList.add('ring-4', 'ring-brand', 'ring-offset-2', 'ring-offset-white');
  }
  
  // Hot re-render if strip is already compiled
  if (capturedPhotos.length === 4 && !isCapturing) {
    renderPhotoStrip();
  }
}

// Real-time Video Overlay (HTML Visual representations of frames)
function updateLiveFrame() {
  const overlayEl = document.getElementById('frame-overlay');
  const captionInput = document.getElementById('caption-input');
  
  if (selectedFrame === 'none') {
    overlayEl.innerHTML = '';
    return;
  }
  
  if (selectedFrame === 'polaroid') {
    overlayEl.innerHTML = `
      <div class="absolute inset-0 border-[8px] border-[#faf9f6] border-b-[30px] shadow-[inset_0_0_8px_rgba(0,0,0,0.15)] flex flex-col justify-end pointer-events-none">
        <div class="absolute bottom-6 left-0 right-0 text-center text-[10px] text-rose-500 font-bold select-none">♥</div>
        <div id="live-caption" class="w-full text-center pb-1 font-handwritten text-xs font-bold text-slate-800 leading-none select-none">
          ${captionInput.value.trim() || ''}
        </div>
      </div>
    `;
  } 
  else if (selectedFrame === 'filmstrip') {
    overlayEl.innerHTML = `
      <div class="absolute inset-y-0 left-0 w-[10%] bg-[#0c0c0e] flex flex-col justify-around py-2 items-center border-r border-white/5 pointer-events-none">
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
      </div>
      <div class="absolute inset-y-0 right-0 w-[10%] bg-[#0c0c0e] flex flex-col justify-around py-2 items-center border-l border-white/5 pointer-events-none">
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
        <div class="w-1 h-2 bg-slate-100 rounded-[1px]"></div>
      </div>
      <div class="absolute top-[45%] left-[2%] text-[5px] text-[#ff6a00] font-mono tracking-widest -rotate-90 origin-left select-none uppercase font-bold">KODAK 400</div>
      <div class="absolute top-[45%] right-[2%] text-[5px] text-[#ff6a00] font-mono tracking-widest rotate-90 origin-right select-none uppercase font-bold">24A</div>
      <div class="absolute inset-y-0 left-[10%] border-r border-[#eab308] opacity-75"></div>
    `;
  } 
  else if (selectedFrame === 'cyberpunk') {
    overlayEl.innerHTML = `
      <div class="absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 border-cyan-400 drop-shadow-[0_0_3px_#00f2fe]"></div>
      <div class="absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-cyan-400 drop-shadow-[0_0_3px_#00f2fe]"></div>
      <div class="absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 border-cyan-400 drop-shadow-[0_0_3px_#00f2fe]"></div>
      <div class="absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-cyan-400 drop-shadow-[0_0_3px_#00f2fe]"></div>
      <div class="absolute top-3.5 left-4 text-[7px] text-cyan-400 font-mono tracking-wider drop-shadow-[0_0_1px_#00f2fe]">REC [●] ON</div>
      <div class="absolute bottom-4 left-6 text-[6px] text-pink-400 font-mono select-none tracking-widest">/ / / /</div>
      <div class="absolute inset-0 flex items-center justify-center">
        <div class="w-8 h-8 border border-dashed border-cyan-400/40 rounded-full flex items-center justify-center">
          <div class="w-1 h-1 bg-cyan-400 rounded-full"></div>
        </div>
      </div>
    `;
  } 
  else if (selectedFrame === 'floral') {
    overlayEl.innerHTML = `
      <div class="absolute inset-0 border-2 border-[#d4af37] m-1.5 pointer-events-none select-none"></div>
      <div class="absolute inset-0 border border-dashed border-[#d4af37]/50 m-2.5 pointer-events-none select-none"></div>
      <div class="absolute top-2.5 left-2.5 w-5 h-5 text-[#d4af37] pointer-events-none">
        <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" class="w-full h-full">
          <path d="M 12,100 Q 100,100 100,12" />
          <path d="M 56,56 Q 34,34 44,24 Q 62,24 56,56" fill="currentColor" />
        </svg>
      </div>
      <div class="absolute top-2.5 right-2.5 w-5 h-5 text-[#d4af37] pointer-events-none rotate-90">
        <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" class="w-full h-full">
          <path d="M 12,100 Q 100,100 100,12" />
          <path d="M 56,56 Q 34,34 44,24 Q 62,24 56,56" fill="currentColor" />
        </svg>
      </div>
      <div id="live-caption-floral" class="absolute bottom-3 left-0 right-0 text-center font-bold text-[8px] text-[#d4af37] tracking-[2px] uppercase select-none leading-none">
        ${captionInput.value.trim() || ''}
      </div>
    `;
  }
  else if (selectedFrame === 'y2k') {
    overlayEl.innerHTML = `
      <div class="absolute top-2 left-2 w-4 h-4 text-pink-400">
        <svg viewBox="0 0 24 24" fill="currentColor" class="w-full h-full">
          <path d="M12,2 L14,10 L22,12 L14,14 L12,22 L10,14 L2,12 L10,10 Z"/>
        </svg>
      </div>
      <div class="absolute top-2 right-2 w-4 h-4 text-slate-300">
        <svg viewBox="0 0 24 24" fill="currentColor" class="w-full h-full">
          <path d="M12,2 L14,10 L22,12 L14,14 L12,22 L10,14 L2,12 L10,10 Z"/>
        </svg>
      </div>
      <div class="absolute bottom-3.5 left-3 w-3 h-3 border border-pink-300/60 rounded-full flex items-center justify-center">
        <div class="w-0.5 h-0.5 bg-pink-400 rounded-full"></div>
      </div>
      <div class="absolute top-10 right-3 w-2 h-2 bg-slate-300/40 rounded-full"></div>
      <div id="live-caption-floral" class="absolute bottom-3 left-0 right-0 text-center font-bold text-[8px] text-pink-400 tracking-[2px] uppercase select-none leading-none">
        ${captionInput.value.trim() || ''}
      </div>
    `;
  }
}

// Sync text captions
document.getElementById('caption-input').addEventListener('input', (e) => {
  const text = e.target.value;
  document.getElementById('char-counter').textContent = `${text.length} / 24`;
  
  const livePolaroidCap = document.getElementById('live-caption');
  if (livePolaroidCap) livePolaroidCap.textContent = text;
  
  const liveFloralCap = document.getElementById('live-caption-floral');
  if (liveFloralCap) liveFloralCap.textContent = text;
  
  if (capturedPhotos.length === 4 && !isCapturing) {
    renderPhotoStrip();
  }
});

// Capture Sequence Flow
async function startCaptureFlow() {
  if (isCapturing) return;
  isCapturing = true;
  capturedPhotos = [];
  
  toggleButtonsState(true);
  
  // Set stage viewport configurations
  document.getElementById('camera-workspace').classList.remove('hidden');
  document.getElementById('preview-workspace').classList.add('hidden');
  document.getElementById('customizer-controls-panel').classList.add('hidden');
  
  const countdownSelect = document.getElementById('countdown-select');
  const baseCountdown = parseInt(countdownSelect.value);
  
  const countdownEl = document.getElementById('countdown');
  const poseIndicator = document.getElementById('pose-indicator');
  const statusIndicator = document.getElementById('session-status');
  
  // Clear tracker slots using Light Theme style
  for (let i = 0; i < 4; i++) {
    const slot = document.getElementById(`slot-${i}`);
    slot.innerHTML = `
      <span class="text-xs font-black">${i + 1}</span>
      <span class="text-[8px] font-bold text-slate-500 mt-0.5 uppercase tracking-widest">Pose ${i + 1}</span>
    `;
    slot.className = "slot-tracker aspect-[4/3] flex-1 bg-white/70 border border-slate-200/60 rounded-xl overflow-hidden flex flex-col items-center justify-center text-slate-400 relative transition-all duration-300 shadow-sm";
  }
  
  // Capture 4 Poses Loop
  for (let step = 0; step < 4; step++) {
    // Highlight current active slot
    for (let j = 0; j < 4; j++) {
      const slot = document.getElementById(`slot-${j}`);
      if (j === step) {
        slot.className = "slot-tracker aspect-[4/3] flex-1 bg-white/95 border border-brand rounded-xl overflow-hidden flex flex-col items-center justify-center text-brand relative transition-all duration-300 shadow-sm animate-active-slot";
      } else if (j > step) {
        slot.className = "slot-tracker aspect-[4/3] flex-1 bg-white/70 border border-slate-200/60 rounded-xl overflow-hidden flex flex-col items-center justify-center text-slate-400 relative transition-all duration-300 shadow-sm";
      } else {
        slot.className = "slot-tracker aspect-[4/3] flex-1 bg-white/95 border border-emerald-500/30 rounded-xl overflow-hidden flex flex-col items-center justify-center text-emerald-600 relative transition-all duration-300 shadow-sm";
      }
    }
    
    poseIndicator.textContent = `POSE ${step + 1} DARI 4`;
    statusIndicator.textContent = `POSE ${step + 1} - BERSIAP!`;
    
    const count = (step === 0) ? baseCountdown : 3;
    
    if (count > 0) {
      countdownEl.classList.remove('hidden');
      for (let t = count; t > 0; t--) {
        countdownEl.textContent = t;
        
        countdownEl.style.transform = 'scale(0.4)';
        countdownEl.style.opacity = '0';
        void countdownEl.offsetWidth; // Reflow
        
        countdownEl.style.transition = 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        countdownEl.style.transform = 'scale(1.2)';
        countdownEl.style.opacity = '1';
        
        playBeep(900, 0.12);
        await sleep(1000);
        
        countdownEl.style.transition = 'all 0.1s ease-out';
        countdownEl.style.transform = 'scale(0.8)';
        countdownEl.style.opacity = '0';
        await sleep(100);
      }
      countdownEl.classList.add('hidden');
    } else {
      await sleep(500);
    }
    
    // Shutter Snapshot
    const flashEl = document.getElementById('flash-effect');
    flashEl.classList.remove('hidden');
    flashEl.classList.add('animate-flash');
    
    playShutterSound();
    
    captureIndividualShot(step);
    
    setTimeout(() => {
      flashEl.classList.add('hidden');
      flashEl.classList.remove('animate-flash');
    }, 500);
    
    // Intermission
    if (step < 3) {
      statusIndicator.textContent = `Bagus! Pose ke-${step + 2} bersiap...`;
      await sleep(1800);
    }
  }
  
  statusIndicator.textContent = "MENGGABUNGKAN STRIP FOTO...";
  await sleep(1000);
  
  await renderPhotoStrip();
  isCapturing = false;
  
  // Transition views to edit mode
  document.getElementById('camera-workspace').classList.add('hidden');
  document.getElementById('preview-workspace').classList.remove('hidden');
  document.getElementById('customizer-controls-panel').classList.remove('hidden');
  
  toggleButtonsState(false);
}

// Grab Raw Video frame and crop to 4:3 landscape
function captureIndividualShot(index) {
  const video = document.getElementById('video');
  const tempCanvas = document.createElement('canvas');
  const tempCtx = tempCanvas.getContext('2d');
  
  const targetW = 800;
  const targetH = 600;
  tempCanvas.width = targetW;
  tempCanvas.height = targetH;
  
  const vW = video.videoWidth;
  const vHeight = video.videoHeight;
  
  if (!vW || !vHeight) {
    console.error("Video dimension is invalid.");
    return;
  }
  
  const targetRatio = targetW / targetH;
  const videoRatio = vW / vHeight;
  let sx = 0, sy = 0, sWidth = vW, sHeight = vHeight;
  
  if (videoRatio > targetRatio) {
    sWidth = vHeight * targetRatio;
    sx = (vW - sWidth) / 2;
  } else {
    sHeight = vW / targetRatio;
    sy = (vHeight - sHeight) / 2;
  }
  
  if (isMirrored) {
    tempCtx.save();
    tempCtx.translate(targetW, 0);
    tempCtx.scale(-1, 1);
    tempCtx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, targetW, targetH);
    tempCtx.restore();
  } else {
    tempCtx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, targetW, targetH);
  }
  
  const dataURL = tempCanvas.toDataURL('image/png');
  capturedPhotos.push(dataURL);
  
  const slot = document.getElementById(`slot-${index}`);
  slot.innerHTML = `
    <img src="${dataURL}" class="absolute inset-0 w-full h-full object-cover animate-pop transition-all duration-300" alt="Pose ${index + 1}"/>
  `;
}

// Asynchronous Image Loader
function loadImages(sources) {
  const promises = sources.map(src => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Gagal memuat gambar."));
      img.src = src;
    });
  });
  return Promise.all(promises);
}

// 4-Point Star Drawing Helper
function draw4PointStar(ctx, cx, cy, outerRadius, innerRadius, color) {
  ctx.save();
  ctx.beginPath();
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    ctx.lineTo(cx + Math.cos(angle) * outerRadius, cy + Math.sin(angle) * outerRadius);
    const innerAngle = angle + Math.PI / 4;
    ctx.lineTo(cx + Math.cos(innerAngle) * innerRadius, cy + Math.sin(innerAngle) * innerRadius);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Sparkle Cross Drawing Helper
function drawSparkle(ctx, cx, cy, radius, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius); ctx.lineTo(cx, cy + radius);
  ctx.stroke();
  
  ctx.beginPath();
  ctx.fillStyle = "#ffffff";
  ctx.arc(cx, cy, radius * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Compile the 4 Captured pictures into a single 600x1800 px Strip
async function renderPhotoStrip() {
  if (capturedPhotos.length < 4) return;
  
  try {
    const images = await loadImages(capturedPhotos);
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    const canvasW = 600;
    const canvasH = 1800;
    canvas.width = canvasW;
    canvas.height = canvasH;
    
    // 1. Draw solid background frame color
    ctx.fillStyle = colorHexMap[selectedFrameColor];
    ctx.fillRect(0, 0, canvasW, canvasH);
    
    // Layout positions
    const imgW = 520;
    const imgH = 390; // 4:3 Ratio
    const x = 40; // Centered
    const topMargin = 50;
    const gap = 20;
    
    // 2. Draw the 4 photos without filters
    for (let i = 0; i < 4; i++) {
      const y = topMargin + i * (imgH + gap);
      
      ctx.save();
      ctx.drawImage(images[i], x, y, imgW, imgH);
      ctx.restore();
      
      // Draw sub-borders around individual slots
      drawIndividualPhotoFrame(ctx, x, y, imgW, imgH, i);
    }
    
    // 3. Draw overall decorative overlay frames
    drawOverallFrameDesigns(ctx, canvasW, canvasH);
    
    // 4. Draw customizable caption and date stamp
    drawStripCaption(ctx, canvasW, canvasH);
    
    // 5. Convert canvas to static PNG download URL
    const url = canvas.toDataURL('image/png');
    document.getElementById('preview-image').src = url;
    
    const downloadBtn = document.getElementById('download-btn');
    downloadBtn.href = url;
    
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    
    downloadBtn.download = `prism_strip_${yyyy}${mm}${dd}_${hh}${min}${ss}.png`;
  } catch (err) {
    console.error("Gagal menggambar strip foto:", err);
  }
}

// Individual Photo Slot Borders (Upgraded Designs)
function drawIndividualPhotoFrame(ctx, x, y, w, h, index) {
  if (selectedFrame === 'cyberpunk') {
    ctx.strokeStyle = "#00f2fe";
    ctx.lineWidth = 3.5;
    ctx.shadowColor = "#00f2fe";
    ctx.shadowBlur = 8;
    
    const len = 24;
    // Corners
    ctx.beginPath();
    ctx.moveTo(x + len, y); ctx.lineTo(x, y); ctx.lineTo(x, y + len);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(x + len, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - len);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
    ctx.stroke();
    
    ctx.shadowBlur = 0; // reset
  } 
  else if (selectedFrame === 'polaroid') {
    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
    ctx.fillRect(x - 2, y - 2, w + 4, h + 5);
    ctx.restore();
    
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  } 
  else if (selectedFrame === 'floral') {
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  }
  else if (selectedFrame === 'y2k') {
    ctx.strokeStyle = "rgba(203, 213, 225, 0.6)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  }
}

// Overall Overlay layout styling (Upgraded Designs)
function drawOverallFrameDesigns(ctx, w, h) {
  if (selectedFrame === 'filmstrip') {
    const margin = 70;
    ctx.fillStyle = "#0c0c0e";
    ctx.fillRect(0, 0, margin, h);
    ctx.fillRect(w - margin, 0, margin, h);
    
    // Holes
    ctx.fillStyle = "#faf9f6";
    const holeW = 16;
    const holeH = 26;
    const spacing = 52;
    const rx = 5;
    for (let y = 15; y < h; y += spacing) {
      ctx.beginPath();
      ctx.roundRect((margin - holeW) / 2, y, holeW, holeH, rx);
      ctx.fill();
      
      ctx.beginPath();
      ctx.roundRect(w - margin + (margin - holeW) / 2, y, holeW, holeH, rx);
      ctx.fill();
    }
    
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(margin + 2, 0);
    ctx.lineTo(margin + 2, h);
    ctx.stroke();
    
    ctx.fillStyle = "#ff6a00";
    ctx.font = "bold 18px monospace";
    ctx.textAlign = "center";
    
    ctx.save();
    ctx.translate(22, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("KODAK PORTRA 400", 0, 0);
    ctx.restore();
    
    ctx.save();
    ctx.translate(w - 22, h / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillText("SAFETY FILM  ►  24A", 0, 0);
    ctx.restore();
    
    ctx.textAlign = "left";
    ctx.font = "bold 13px monospace";
    const imgH = 390;
    const topMargin = 50;
    const gap = 20;
    for (let i = 0; i < 4; i++) {
      const y = topMargin + i * (imgH + gap);
      ctx.fillText(`F_0${i + 1}`, 22, y + 25);
    }
  } 
  else if (selectedFrame === 'floral') {
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.setLineDash([]); // reset
    
    const drawCornerLeaf = (tx, ty, sx, sy) => {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(sx, sy);
      ctx.strokeStyle = "#d4af37";
      ctx.fillStyle = "#d4af37";
      ctx.lineWidth = 3;
      
      ctx.beginPath();
      ctx.moveTo(12, 80);
      ctx.quadraticCurveTo(80, 80, 80, 12);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(48, 48);
      ctx.quadraticCurveTo(28, 28, 38, 18);
      ctx.quadraticCurveTo(54, 18, 48, 48);
      ctx.fill();
      
      ctx.beginPath();
      ctx.moveTo(68, 28);
      ctx.quadraticCurveTo(52, 10, 62, 5);
      ctx.quadraticCurveTo(72, 5, 68, 28);
      ctx.fill();
      
      ctx.beginPath();
      ctx.moveTo(28, 68);
      ctx.quadraticCurveTo(10, 52, 20, 46);
      ctx.quadraticCurveTo(30, 46, 28, 68);
      ctx.fill();
      
      ctx.restore();
    };
    
    drawCornerLeaf(24, 24, 0.7, 0.7);
    drawCornerLeaf(w - 24, 24, -0.7, 0.7);
    drawCornerLeaf(24, h - 24, 0.7, -0.7);
    drawCornerLeaf(w - 24, h - 24, -0.7, -0.7);
  }
  else if (selectedFrame === 'y2k') {
    ctx.save();
    ctx.fillStyle = "rgba(244, 114, 182, 0.25)";
    ctx.beginPath(); ctx.arc(32, 220, 16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w - 28, 650, 22, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, 1100, 14, 0, Math.PI * 2); ctx.fill();
    
    ctx.fillStyle = "rgba(203, 213, 225, 0.35)";
    ctx.beginPath(); ctx.arc(w - 30, 360, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(26, 920, 20, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w - 32, 1320, 15, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    
    draw4PointStar(ctx, 40, 40, 20, 7, "#f472b6");
    draw4PointStar(ctx, w - 40, 40, 20, 7, "#cbd5e1");
    draw4PointStar(ctx, 40, h - 45, 18, 6, "#cbd5e1");
    draw4PointStar(ctx, w - 40, h - 45, 22, 8, "#f472b6");
    
    drawSparkle(ctx, 24, 500, 11, "#ffffff");
    drawSparkle(ctx, w - 24, 760, 9, "#ffffff");
    drawSparkle(ctx, 24, 1150, 13, "#ffffff");
    drawSparkle(ctx, w - 24, 1450, 11, "#ffffff");
  }
}

// Draw caption text and date-stamp
function drawStripCaption(ctx, w, h) {
  const isDarkBg = (selectedFrameColor === 'black' || selectedFrameColor === 'teal');
  const textContrastColor = isDarkBg ? '#f8fafc' : '#1e293b';
  
  const captionText = document.getElementById('caption-input').value.trim();
  
  if (captionText) {
    if (selectedFrame === 'floral') {
      ctx.fillStyle = "#d4af37";
      ctx.font = "italic bold 32px 'Outfit', sans-serif";
      ctx.textAlign = "center";
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "6px";
      ctx.fillText(captionText.toUpperCase(), w / 2, h - 80);
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "0px";
    } 
    else if (selectedFrame === 'y2k') {
      ctx.fillStyle = "#f472b6";
      ctx.font = "bold 32px 'Outfit', sans-serif";
      ctx.textAlign = "center";
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "4px";
      ctx.fillText(captionText.toUpperCase(), w / 2, h - 90);
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "0px";
      
      draw4PointStar(ctx, w / 2 - 170, h - 100, 10, 4, "#cbd5e1");
      draw4PointStar(ctx, w / 2 + 170, h - 100, 10, 4, "#cbd5e1");
    }
    else {
      ctx.fillStyle = textContrastColor;
      ctx.font = "bold 52px 'Caveat', cursive";
      ctx.textAlign = "center";
      ctx.fillText(captionText, w / 2, h - 75);
    }
  }
  
  if (selectedFrame === 'polaroid') {
    ctx.fillStyle = "#e11d48";
    ctx.font = "36px Arial";
    ctx.textAlign = "center";
    ctx.fillText("♥", w / 2, h - 135);
  }
  
  if (selectedFrame === 'cyberpunk') {
    ctx.fillStyle = textContrastColor;
    const bx = w / 2 - 45;
    const by = h - 110;
    const lines = [2, 4, 1, 3, 2, 5, 1, 2, 4, 2, 1, 3, 2, 4, 1];
    let offset = 0;
    for (let lw of lines) {
      ctx.fillRect(bx + offset, by, lw, 35);
      offset += lw + 2;
    }
  }
  
  const now = new Date();
  const dateStr = String(now.getDate()).padStart(2, '0') + '.' + 
                  String(now.getMonth() + 1).padStart(2, '0') + '.' + 
                  now.getFullYear();
                  
  ctx.fillStyle = isDarkBg ? 'rgba(255, 255, 255, 0.35)' : 'rgba(30, 41, 59, 0.35)';
  ctx.font = "bold 13px 'Outfit', sans-serif";
  ctx.textAlign = "center";
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "3px";
  
  const labelText = `PRISM 4-CUT STUDIO  •  ${dateStr}`;
  ctx.fillText(labelText.toUpperCase(), w / 2, h - 30);
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "0px";
}

// Reset photo strip flow to camera
function retakePhoto() {
  // Show camera video layout, hide static image preview
  document.getElementById('camera-workspace').classList.remove('hidden');
  document.getElementById('preview-workspace').classList.add('hidden');
  document.getElementById('customizer-controls-panel').classList.add('hidden');
  
  const statusIndicator = document.getElementById('session-status');
  statusIndicator.textContent = "KAMERA SIAP";
  
  const poseIndicator = document.getElementById('pose-indicator');
  poseIndicator.textContent = "POSE 1 DARI 4";
  
  for (let i = 0; i < 4; i++) {
    const slot = document.getElementById(`slot-${i}`);
    slot.className = "slot-tracker aspect-[4/3] flex-1 bg-white/70 border border-slate-200/60 rounded-xl overflow-hidden flex flex-col items-center justify-center text-slate-400 relative transition-all duration-300 shadow-sm";
    if (i === 0) {
      slot.className = "slot-tracker aspect-[4/3] flex-1 bg-white/95 border border-brand rounded-xl overflow-hidden flex flex-col items-center justify-center text-brand relative transition-all duration-300 shadow-sm animate-active-slot";
    }
  }
  
  updateLiveFrame();
}

// Disable/enable inputs during capture
function toggleButtonsState(disabled) {
  const inputs = ['camera-select', 'mirror-btn', 'audio-btn', 'countdown-select', 'snap-btn', 'caption-input'];
  inputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.disabled = disabled;
      if (disabled) {
        el.classList.add('opacity-40', 'cursor-not-allowed');
      } else {
        el.classList.remove('opacity-40', 'cursor-not-allowed');
      }
    }
  });
  
  const cards = document.querySelectorAll('.selection-card');
  cards.forEach(card => {
    if (disabled) {
      card.classList.add('pointer-events-none', 'opacity-40');
    } else {
      card.classList.remove('pointer-events-none', 'opacity-40');
    }
  });
}

// Initialize Application
window.addEventListener('DOMContentLoaded', () => {
  selectFrame('polaroid');
  selectFrameColor('white');
  
  const video = document.getElementById('video');
  video.classList.add('-scale-x-100');
  
  startCamera();
});
