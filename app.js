/**
 * Studio Photobooth Application Engine
 * Handles webcam stream, photo strip capture, real-time frame styling,
 * filters, HTML5 canvas rendering, PNG export, local storage gallery, and UI navigation.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Check which page we are on
    const isGalleryPage = document.getElementById('webcam-feed') !== null || document.querySelector('.photo-strip-preview') !== null;

    // Setup Mobile Navigation Toggle across all pages
    setupMobileMenu();

    // Glassmorphism scroll effect listener
    setupHeaderScrollEffect();

    if (isGalleryPage) {
        initPhotobooth();
    }
});

// Header scroll effect for glassmorphism
function setupHeaderScrollEffect() {
    const header = document.querySelector('header') || document.querySelector('nav');
    if (!header) return;

    window.addEventListener('scroll', () => {
        if (window.scrollY > 20) {
            header.classList.add('shadow-md', 'border-outline-variant/60');
        } else {
            header.classList.remove('shadow-md', 'border-outline-variant/60');
        }
    });
}

// Mobile Navigation Toggle
function setupMobileMenu() {
    const menuButtons = document.querySelectorAll('button:has(.material-symbols-outlined)');
    menuButtons.forEach(btn => {
        const icon = btn.querySelector('.material-symbols-outlined');
        if (icon && (icon.textContent.trim() === 'menu' || icon.textContent.trim() === 'close')) {
            btn.addEventListener('click', () => {
                let mobileNav = document.getElementById('mobile-nav-drawer');
                if (!mobileNav) {
                    mobileNav = createMobileNavDrawer();
                }
                mobileNav.classList.toggle('hidden');
                mobileNav.classList.toggle('flex');
            });
        }
    });
}

function createMobileNavDrawer() {
    const drawer = document.createElement('div');
    drawer.id = 'mobile-nav-drawer';
    drawer.className = 'hidden fixed inset-0 z-50 bg-surface/95 dark:bg-surface-dim/95 backdrop-blur-xl flex-col items-center justify-center gap-8 p-8 text-center transition-all duration-300';
    drawer.innerHTML = `
        <button id="close-mobile-nav" class="absolute top-6 right-6 text-primary p-2 focus:outline-none">
            <span class="material-symbols-outlined text-4xl">close</span>
        </button>
        <a class="font-display-lg text-3xl md:text-4xl text-primary tracking-tight" href="index.html">FrameKenangan</a>
        <nav class="flex flex-col gap-6 font-label-sm text-lg uppercase tracking-widest text-primary">
            <a href="index.html" class="hover:opacity-70 transition-opacity">Home</a>
            <a href="gallery.html" class="hover:opacity-70 transition-opacity">Gallery / Photobooth</a>
            <a href="about.html" class="hover:opacity-70 transition-opacity">About & Features</a>
        </nav>
        <a href="gallery.html" class="mt-4 bg-primary text-on-primary font-label-sm text-sm uppercase tracking-widest px-8 py-4 rounded shadow-lg">
            Capture Now
        </a>
    `;
    document.body.appendChild(drawer);
    document.getElementById('close-mobile-nav')?.addEventListener('click', () => {
        drawer.classList.add('hidden');
        drawer.classList.remove('flex');
    });
    return drawer;
}

// Photobooth State
const photoboothState = {
    stream: null,
    cameraActive: false,
    photos: [null, null, null, null], // Up to 4 frames
    currentSlot: 0,
    isCapturing: false,
    frameColor: '#ffffff', // Default white frame matte
    textColor: '#181512',
    borderStyle: 'hairline', // 'hairline', 'classic', 'polaroid'
    layout: '4x1', // '4x1', '2x2'
    filter: 'normal', // 'normal', 'monochrome', 'warm', 'noir', 'vintage'
    caption: 'Frame Kenangan',
    dateText: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
    demoImages: [
        'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=800&h=600&q=80',
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&h=600&q=80',
        'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=800&h=600&q=80',
        'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=800&h=600&q=80'
    ]
};

// Main Photobooth Initialization
function initPhotobooth() {
    const videoEl = document.getElementById('webcam-feed');
    const captureBtn = document.getElementById('capture-btn');
    const retakeBtn = document.getElementById('retake-btn');
    const downloadBtn = document.getElementById('download-btn');
    const applyBtn = document.getElementById('apply-btn');
    const switchCameraBtn = document.getElementById('switch-camera-btn');
    const openGalleryBtn = document.getElementById('open-gallery-btn');

    // Parse URL params for direct preset application
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('tab')) {
        activateSidebarTab(urlParams.get('tab'));
    }
    if (urlParams.get('layout')) {
        photoboothState.layout = urlParams.get('layout');
    }
    if (urlParams.get('filter')) {
        photoboothState.filter = urlParams.get('filter');
    }

    // Start Webcam
    startWebcam(videoEl);

    // Event Listeners
    if (captureBtn) {
        captureBtn.addEventListener('click', () => triggerCaptureSequence(videoEl));
    }
    if (retakeBtn) {
        retakeBtn.addEventListener('click', resetPhotos);
    }
    if (downloadBtn) {
        downloadBtn.addEventListener('click', downloadPhotoStrip);
    }
    const printBtn = document.getElementById('print-btn');
    if (printBtn) {
        printBtn.addEventListener('click', printPhotoStrip);
    }
    if (applyBtn) {
        applyBtn.addEventListener('click', () => {
            updatePhotoStripPreview();
            showNotification('Changes applied to photo strip!');
        });
    }
    if (switchCameraBtn) {
        switchCameraBtn.addEventListener('click', () => toggleDemoMode(videoEl));
    }
    if (openGalleryBtn) {
        openGalleryBtn.addEventListener('click', toggleSavedGalleryModal);
    }

    // Setup Sidebar Controls
    setupSidebarControls();

    // Initial Preview Render
    updatePhotoStripPreview();

    // Check if gallery modal requested via URL
    if (urlParams.get('view') === 'gallery') {
        setTimeout(toggleSavedGalleryModal, 300);
    }
}

// Webcam Management
async function startWebcam(videoEl) {
    if (!videoEl) return;
    const statusText = document.getElementById('camera-status-text');

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' },
            audio: false
        });
        videoEl.srcObject = stream;
        photoboothState.stream = stream;
        photoboothState.cameraActive = true;
        if (statusText) statusText.textContent = 'REC • LIVE CAMERA';
        videoEl.style.display = 'block';
        document.getElementById('webcam-fallback')?.classList.add('hidden');
    } catch (err) {
        console.warn('Camera access error or unavailable, switching to interactive simulation mode:', err);
        photoboothState.cameraActive = false;
        if (statusText) statusText.textContent = 'DEMO MODE (No Camera)';
        // Show demo fallback UI inside viewfinder
        showDemoFallbackViewfinder(videoEl);
    }
}

function showDemoFallbackViewfinder(videoEl) {
    if (videoEl) videoEl.style.display = 'none';
    const fallback = document.getElementById('webcam-fallback');
    if (fallback) {
        fallback.classList.remove('hidden');
    }
}

function toggleDemoMode(videoEl) {
    if (photoboothState.cameraActive) {
        if (photoboothState.stream) {
            photoboothState.stream.getTracks().forEach(track => track.stop());
        }
        photoboothState.cameraActive = false;
        showDemoFallbackViewfinder(videoEl);
        const statusText = document.getElementById('camera-status-text');
        if (statusText) statusText.textContent = 'DEMO MODE';
        showNotification('Switched to Demo Simulation Mode');
    } else {
        startWebcam(videoEl);
    }
}

// Countdown & Capture Sequence
function triggerCaptureSequence(videoEl) {
    if (photoboothState.isCapturing) return;

    // Check if strip is full
    const emptySlotIndex = photoboothState.photos.findIndex(p => p === null);
    if (emptySlotIndex === -1) {
        showNotification('Strip is full! Click "Retake" to start a new session.');
        return;
    }

    photoboothState.isCapturing = true;
    const captureBtn = document.getElementById('capture-btn');
    if (captureBtn) captureBtn.disabled = true;

    // Countdown Overlay UI
    const viewfinder = document.getElementById('viewfinder-container');
    let countdownOverlay = document.getElementById('countdown-overlay');

    if (!countdownOverlay) {
        countdownOverlay = document.createElement('div');
        countdownOverlay.id = 'countdown-overlay';
        countdownOverlay.className = 'absolute inset-0 bg-primary/40 backdrop-blur-xs flex items-center justify-center text-on-primary font-display-lg text-8xl z-30 pointer-events-none transition-all duration-300';
        viewfinder.appendChild(countdownOverlay);
    }

    let count = 3;
    countdownOverlay.textContent = count;
    countdownOverlay.style.opacity = '1';

    const timer = setInterval(() => {
        count--;
        if (count > 0) {
            countdownOverlay.textContent = count;
        } else {
            clearInterval(timer);
            countdownOverlay.textContent = '📸';

            // Screen Flash
            triggerFlashEffect(viewfinder);

            // Capture Frame
            snapFrame(videoEl, emptySlotIndex);

            setTimeout(() => {
                countdownOverlay.style.opacity = '0';
                photoboothState.isCapturing = false;
                if (captureBtn) captureBtn.disabled = false;
            }, 500);
        }
    }, 800);
}

function triggerFlashEffect(container) {
    const flash = document.createElement('div');
    flash.className = 'absolute inset-0 bg-white z-40 animate-ping opacity-90';
    container.appendChild(flash);
    setTimeout(() => flash.remove(), 400);
}

// Global Filter Grading Presets
const filterCssMap = {
    normal: 'none',
    monochrome: 'grayscale(100%) contrast(120%)',
    noir: 'grayscale(100%) contrast(175%) brightness(85%)',
    warm: 'sepia(45%) contrast(110%) saturate(125%) hue-rotate(-10deg)',
    vintage: 'sepia(30%) contrast(95%) saturate(130%) hue-rotate(10deg)',
    soft: 'brightness(108%) contrast(95%) saturate(110%) sepia(15%)',
    cool: 'contrast(115%) saturate(110%) hue-rotate(180deg) brightness(95%)'
};

// Snap Frame into state slot
function snapFrame(videoEl, slotIndex) {
    let dataUrl;

    if (photoboothState.cameraActive && videoEl && videoEl.videoWidth) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = videoEl.videoWidth;
        tempCanvas.height = videoEl.videoHeight;
        const ctx = tempCanvas.getContext('2d');

        // Mirror photo horizontally for natural selfie perspective
        ctx.translate(tempCanvas.width, 0);
        ctx.scale(-1, 1);
        ctx.save();
        ctx.filter = filterCssMap[photoboothState.filter] || 'none';
        ctx.drawImage(videoEl, 0, 0, tempCanvas.width, tempCanvas.height);
        ctx.restore();
        dataUrl = tempCanvas.toDataURL('image/jpeg', 0.92);
    } else {
        // Use high-res demo image for current slot
        dataUrl = photoboothState.demoImages[slotIndex % photoboothState.demoImages.length];
    }

    photoboothState.photos[slotIndex] = dataUrl;
    updatePhotoStripPreview();
    showNotification(`Captured Photo ${slotIndex + 1} of 4!`);
}

function resetPhotos() {
    photoboothState.photos = [null, null, null, null];
    photoboothState.currentSlot = 0;
    updatePhotoStripPreview();
    showNotification('Photos reset. Ready for a new capture!');
}

// Sidebar Interactive Controls
function setupSidebarControls() {
    // 1. Color Swatches & Custom Picker
    const colorButtons = document.querySelectorAll('[data-color]');
    colorButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const color = btn.getAttribute('data-color');
            const textColor = btn.getAttribute('data-text-color') || '#181512';
            photoboothState.frameColor = color;
            photoboothState.textColor = textColor;

            colorButtons.forEach(b => b.classList.remove('ring-2', 'ring-primary', 'scale-110'));
            btn.classList.add('ring-2', 'ring-primary', 'scale-110');

            updatePhotoStripPreview();
        });
    });

    const customColorInput = document.getElementById('custom-frame-color');
    if (customColorInput) {
        customColorInput.addEventListener('input', (e) => {
            photoboothState.frameColor = e.target.value;
            updatePhotoStripPreview();
        });
    }

    // 2. Border Styles
    const borderButtons = document.querySelectorAll('[data-border]');
    borderButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            photoboothState.borderStyle = btn.getAttribute('data-border');
            borderButtons.forEach(b => {
                b.classList.remove('text-primary', 'font-bold', 'border-b', 'border-primary');
                b.classList.add('text-secondary');
            });
            btn.classList.remove('text-secondary');
            btn.classList.add('text-primary', 'font-bold', 'border-b', 'border-primary');
            updatePhotoStripPreview();
        });
    });

    // 3. Layout Selector (4x1 vs 2x2)
    const layoutOptions = document.querySelectorAll('[data-layout]');
    layoutOptions.forEach(opt => {
        opt.addEventListener('click', () => {
            photoboothState.layout = opt.getAttribute('data-layout');
            layoutOptions.forEach(o => o.classList.add('opacity-50'));
            opt.classList.remove('opacity-50');
            updatePhotoStripPreview();
        });
    });

    // 4. Filter Options
    const filterButtons = document.querySelectorAll('[data-filter]');
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            photoboothState.filter = btn.getAttribute('data-filter');
            updatePhotoStripPreview();
        });
    });

    // 5. Text Customization Inputs
    const captionInput = document.getElementById('strip-caption-input');
    if (captionInput) {
        captionInput.value = photoboothState.caption;
        captionInput.addEventListener('input', (e) => {
            photoboothState.caption = e.target.value;
            updatePhotoStripPreview();
        });
    }
}

// Update DOM Preview of Photo Strip
function updatePhotoStripPreview() {
    const stripContainer = document.querySelector('.photo-strip-preview');
    const activeFilterCss = filterCssMap[photoboothState.filter] || 'none';

    // Apply Filter to Live Camera Feed
    const videoEl = document.getElementById('webcam-feed');
    if (videoEl) {
        videoEl.style.filter = activeFilterCss;
    }

    // Highlight Active Filter Button UI
    const filterButtons = document.querySelectorAll('[data-filter]');
    filterButtons.forEach(btn => {
        const f = btn.getAttribute('data-filter');
        if (f === photoboothState.filter) {
            btn.classList.remove('bg-secondary-container', 'text-on-secondary-container');
            btn.classList.add('bg-primary', 'text-on-primary');
        } else {
            btn.classList.remove('bg-primary', 'text-on-primary');
            btn.classList.add('bg-secondary-container', 'text-on-secondary-container');
        }
    });

    if (!stripContainer) return;

    // Apply Frame Background Color & Border Style
    stripContainer.style.backgroundColor = photoboothState.frameColor;
    stripContainer.style.color = photoboothState.textColor;

    // Padding & Border configuration
    if (photoboothState.borderStyle === 'hairline') {
        stripContainer.style.padding = '12px';
        stripContainer.style.paddingBottom = '24px';
    } else if (photoboothState.borderStyle === 'classic') {
        stripContainer.style.padding = '24px';
        stripContainer.style.paddingBottom = '36px';
    } else if (photoboothState.borderStyle === 'polaroid') {
        stripContainer.style.padding = '16px';
        stripContainer.style.paddingBottom = '60px'; // Polaroid bottom heavy
    }

    // Grid vs Vertical Layout Class Toggle
    const slotsGrid = stripContainer.querySelector('.strip-slots-grid');
    if (slotsGrid) {
        if (photoboothState.layout === '2x2') {
            slotsGrid.className = 'strip-slots-grid grid grid-cols-2 gap-2 w-full';
        } else {
            slotsGrid.className = 'strip-slots-grid flex flex-col gap-3 w-full';
        }
    }

    // Update Photo Slots
    const photoSlots = stripContainer.querySelectorAll('.strip-photo-slot');
    photoSlots.forEach((slot, index) => {
        const img = slot.querySelector('img');
        const placeholder = slot.querySelector('.slot-placeholder');
        const photoData = photoboothState.photos[index];

        if (photoData) {
            if (img) {
                img.src = photoData;
                img.style.filter = activeFilterCss;
                img.classList.remove('hidden');
            }
            if (placeholder) placeholder.classList.add('hidden');
        } else {
            if (img) img.classList.add('hidden');
            if (placeholder) placeholder.classList.remove('hidden');
        }
    });

    // Update Text Caption & Date
    const captionEl = stripContainer.querySelector('.strip-caption-text');
    if (captionEl) {
        captionEl.textContent = photoboothState.caption || 'Frame Kenangan';
        captionEl.style.color = photoboothState.textColor;
    }

    const dateEl = stripContainer.querySelector('.strip-date-text');
    if (dateEl) {
        dateEl.textContent = photoboothState.dateText;
        dateEl.style.color = photoboothState.textColor;
        dateEl.style.opacity = '0.7';
    }
}

// Canvas High-Res Export & PNG Download
// Canvas High-Res Export Generator
async function generatePhotoStripCanvasDataUrl() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const isGrid = photoboothState.layout === '2x2';
    const numPhotos = 4;

    // Canvas dimensions (2x scale for crisp printing) - Landscape aspect ratio (4:3)
    const photoW = 500;
    const photoH = 375;
    const padding = photoboothState.borderStyle === 'classic' ? 48 : (photoboothState.borderStyle === 'polaroid' ? 32 : 24);
    const gap = 16;
    const bottomSpace = photoboothState.borderStyle === 'polaroid' ? 140 : 100;

    if (isGrid) {
        canvas.width = (photoW * 2) + (padding * 2) + gap;
        canvas.height = (photoH * 2) + (padding * 2) + gap + bottomSpace;
    } else {
        canvas.width = photoW + (padding * 2);
        canvas.height = (photoH * 4) + (padding * 2) + (gap * 3) + bottomSpace;
    }

    // 1. Draw Frame Background
    ctx.fillStyle = photoboothState.frameColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Draw Subtle Border Outline if hairline
    if (photoboothState.borderStyle === 'hairline') {
        ctx.strokeStyle = '#e3e2e0';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    }

    // 3. Render Each Photo Slot
    for (let i = 0; i < numPhotos; i++) {
        let col = isGrid ? (i % 2) : 0;
        let row = isGrid ? Math.floor(i / 2) : i;

        let x = padding + (col * (photoW + gap));
        let y = padding + (row * (photoH + gap));

        const photoSource = photoboothState.photos[i] || photoboothState.demoImages[i % photoboothState.demoImages.length];

        try {
            const imgObj = await loadImage(photoSource);
            ctx.save();
            ctx.filter = filterCssMap[photoboothState.filter] || 'none';

            // Draw image with cover crop math
            drawCoverImage(ctx, imgObj, x, y, photoW, photoH);
            ctx.restore();

            // Inner border for image slot
            ctx.strokeStyle = photoboothState.textColor === '#ffffff' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, photoW, photoH);

        } catch (e) {
            console.error('Error drawing image on canvas slot:', e);
        }
    }

    // 4. Render Caption & Date Text at bottom
    ctx.fillStyle = photoboothState.textColor;
    ctx.textAlign = 'center';

    const textY = canvas.height - (bottomSpace / 2) - 10;

    // Caption
    ctx.font = 'normal 26px "Libre Caslon Text", serif';
    ctx.fillText((photoboothState.caption || 'FRAME KENANGAN').toUpperCase(), canvas.width / 2, textY);

    // Date Subtitle
    ctx.font = '600 14px "Hanken Grotesk", sans-serif';
    ctx.fillStyle = photoboothState.textColor;
    ctx.globalAlpha = 0.7;
    ctx.fillText(photoboothState.dateText, canvas.width / 2, textY + 28);
    ctx.globalAlpha = 1.0;

    return canvas.toDataURL('image/png');
}

// Download PNG Action
async function downloadPhotoStrip() {
    showNotification('Generating high-resolution PNG...');
    const dataUrl = await generatePhotoStripCanvasDataUrl();

    const link = document.createElement('a');
    link.download = `FrameKenangan-photostrip-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();

    saveStripToLocalStorage(dataUrl);
    showNotification('Photo strip downloaded & saved to Gallery!');
}

// Print Action from Main Studio
async function printPhotoStrip() {
    showNotification('Preparing print view...');
    const dataUrl = await generatePhotoStripCanvasDataUrl();
    saveStripToLocalStorage(dataUrl);
    printImage(dataUrl, photoboothState.caption || 'Studio Photo Strip');
}

// Print Helper Window
function printImage(dataUrl, title = 'Photo Strip') {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        // Fallback if popup blocked
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.write(`
            <html>
            <head>
                <style>
                    @page { size: auto; margin: 10mm; }
                    body { margin: 0; display: flex; justify-content: center; align-items: center; }
                    img { max-width: 100%; height: auto; }
                </style>
            </head>
            <body>
                <img src="${dataUrl}" onload="window.print();" />
            </body>
            </html>
        `);
        doc.close();
        setTimeout(() => iframe.remove(), 6000);
        return;
    }

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Print - ${title}</title>
            <style>
                @page { size: auto; margin: 10mm; }
                body {
                    margin: 0;
                    padding: 20px;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    min-height: 100vh;
                    background: #f4f3f1;
                    font-family: sans-serif;
                }
                img {
                    max-width: 90vw;
                    max-height: 90vh;
                    box-shadow: 0 10px 30px rgba(0,0,0,0.15);
                    background: #ffffff;
                }
                @media print {
                    body { padding: 0; background: #ffffff; min-height: auto; }
                    img { max-width: 100%; max-height: 100vh; box-shadow: none; }
                }
            </style>
        </head>
        <body>
            <img src="${dataUrl}" onload="setTimeout(() => { window.focus(); window.print(); }, 250);" />
        </body>
        </html>
    `);
    printWindow.document.close();
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = (e) => reject(e);
        img.src = src;
    });
}

function drawCoverImage(ctx, img, x, y, targetWidth, targetHeight) {
    const imgRatio = img.width / img.height;
    const targetRatio = targetWidth / targetHeight;

    let sourceX = 0, sourceY = 0, sourceWidth = img.width, sourceHeight = img.height;

    if (imgRatio > targetRatio) {
        sourceWidth = img.height * targetRatio;
        sourceX = (img.width - sourceWidth) / 2;
    } else {
        sourceHeight = img.width / targetRatio;
        sourceY = (img.height - sourceHeight) / 2;
    }

    ctx.drawImage(img, sourceX, sourceY, sourceWidth, sourceHeight, x, y, targetWidth, targetHeight);
}

// Local Storage Saved Gallery System
function saveStripToLocalStorage(dataUrl) {
    try {
        let saved = JSON.parse(localStorage.getItem('studio_saved_strips') || '[]');
        saved.unshift({
            id: Date.now(),
            dataUrl: dataUrl,
            caption: photoboothState.caption,
            date: photoboothState.dateText
        });
        // Limit to 20 saved strips max
        if (saved.length > 20) saved = saved.slice(0, 20);
        localStorage.setItem('studio_saved_strips', JSON.stringify(saved));
    } catch (e) {
        console.warn('LocalStorage quota or save error:', e);
    }
}

function toggleSavedGalleryModal() {
    let modal = document.getElementById('saved-gallery-modal');
    if (!modal) {
        modal = createSavedGalleryModal();
    }
    renderSavedGalleryItems();
    modal.classList.toggle('hidden');
    modal.classList.toggle('flex');
}

function createSavedGalleryModal() {
    const modal = document.createElement('div');
    modal.id = 'saved-gallery-modal';
    modal.className = 'hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-md items-center justify-center p-4 md:p-8';
    modal.innerHTML = `
        <div class="bg-surface dark:bg-surface-dim rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-outline-variant shadow-2xl">
            <div class="flex justify-between items-center px-6 py-4 border-b border-outline-variant">
                <div>
                    <h2 class="font-headline-lg text-2xl text-primary">Saved Photo Gallery</h2>
                    <p class="font-body-md text-xs text-secondary">Your captured memories & photobooth strips</p>
                </div>
                <button id="close-gallery-modal" class="text-primary hover:opacity-70">
                    <span class="material-symbols-outlined text-2xl">close</span>
                </button>
            </div>
            <div id="saved-gallery-grid" class="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                <!-- Dynamic Content -->
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('close-gallery-modal')?.addEventListener('click', () => {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    });
    return modal;
}

function renderSavedGalleryItems() {
    const grid = document.getElementById('saved-gallery-grid');
    if (!grid) return;

    let saved = [];
    try {
        saved = JSON.parse(localStorage.getItem('studio_saved_strips') || '[]');
    } catch (e) {
        saved = [];
    }

    if (saved.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full py-12 text-center text-secondary">
                <span class="material-symbols-outlined text-5xl mb-2 opacity-50">photo_library</span>
                <p class="font-headline-lg text-lg">No saved photo strips yet</p>
                <p class="text-sm mt-1">Capture photos and click "Download" or "Print" to save them to your gallery.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = saved.map(item => `
        <div class="bg-surface-container rounded-lg p-3 border border-outline-variant flex flex-col gap-3 group relative object-shadow">
            <div class="aspect-[1/2] w-full overflow-hidden rounded bg-black/5 flex items-center justify-center">
                <img src="${item.dataUrl}" class="w-full h-full object-contain transition-transform duration-500 group-hover:scale-105" />
            </div>
            <div class="flex justify-between items-center">
                <div>
                    <p class="font-headline-lg text-xs text-primary truncate max-w-[120px]">${item.caption || 'Photo Strip'}</p>
                    <p class="text-[10px] text-secondary">${item.date}</p>
                </div>
                <div class="flex gap-1.5">
                    <a href="${item.dataUrl}" download="photostrip-${item.id}.png" class="p-1.5 bg-primary text-on-primary rounded hover:bg-tertiary transition-colors" title="Download PNG">
                        <span class="material-symbols-outlined text-base">download</span>
                    </a>
                    <button onclick="printSavedStrip(${item.id})" class="p-1.5 bg-secondary-container text-primary border border-outline-variant rounded hover:bg-primary hover:text-on-primary transition-colors" title="Print / Cetak">
                        <span class="material-symbols-outlined text-base">print</span>
                    </button>
                    <button onclick="deleteSavedStrip(${item.id})" class="p-1.5 bg-error-container text-on-error-container rounded hover:bg-error hover:text-on-error transition-colors" title="Delete">
                        <span class="material-symbols-outlined text-base">delete</span>
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}

// Global helper for print saved strip
window.printSavedStrip = function (id) {
    try {
        let saved = JSON.parse(localStorage.getItem('studio_saved_strips') || '[]');
        const item = saved.find(s => s.id === id);
        if (item) {
            printImage(item.dataUrl, item.caption || 'Saved Photo Strip');
        }
    } catch (e) {
        console.error('Print saved strip error:', e);
    }
};

// Global helper for delete
window.deleteSavedStrip = function (id) {
    try {
        let saved = JSON.parse(localStorage.getItem('studio_saved_strips') || '[]');
        saved = saved.filter(item => item.id !== id);
        localStorage.setItem('studio_saved_strips', JSON.stringify(saved));
        renderSavedGalleryItems();
        showNotification('Photo strip deleted');
    } catch (e) {
        console.error(e);
    }
};

// UI Notification Toast
function showNotification(msg) {
    let toast = document.getElementById('studio-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'studio-toast';
        toast.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-primary text-on-primary px-6 py-3 rounded-full font-label-sm text-xs uppercase tracking-widest shadow-xl transition-all duration-300 opacity-0 pointer-events-none';
        document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.remove('opacity-0', 'pointer-events-none');
    setTimeout(() => {
        toast.classList.add('opacity-0', 'pointer-events-none');
    }, 2800);
}

// Helper to activate tab query params
function activateSidebarTab(tabName) {
    // Scroll or focus tab
    console.log('Activating tab:', tabName);
}
