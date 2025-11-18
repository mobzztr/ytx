// content.js - Runs on YouTube pages to control playback speed

// State
let videoElement = null;
let currentVideoId = null;
let segments = [];
let speakers = {};
let currentSegmentIndex = -1;
let isMonitoring = false;
let monitoringInterval = null;
let overlay = null;

// Initialize
function init() {
  console.log('[Speaker Speed] Extension loaded');

  // Wait for video to load
  waitForVideo();

  // Listen for video changes (YouTube is a SPA)
  observeUrlChanges();

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener(handleMessage);
}

// Wait for video element to be available
function waitForVideo() {
  const checkVideo = setInterval(() => {
    videoElement = document.querySelector('video');

    if (videoElement) {
      clearInterval(checkVideo);
      console.log('[Speaker Speed] Video element found');

      // Get current video ID
      currentVideoId = getVideoId();

      if (currentVideoId) {
        loadSegmentsForVideo();
        createOverlay();
      }

      // Listen for video events
      videoElement.addEventListener('play', handleVideoPlay);
      videoElement.addEventListener('pause', handleVideoPause);
      videoElement.addEventListener('seeked', handleVideoSeeked);
    }
  }, 500);

  // Stop checking after 10 seconds
  setTimeout(() => clearInterval(checkVideo), 10000);
}

// Get YouTube video ID from URL
function getVideoId() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('v');
}

// Observe URL changes (YouTube SPA navigation)
function observeUrlChanges() {
  let lastUrl = location.href;

  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      handleUrlChange();
    }
  }).observe(document.body, { subtree: true, childList: true });
}

function handleUrlChange() {
  const newVideoId = getVideoId();

  if (newVideoId && newVideoId !== currentVideoId) {
    console.log('[Speaker Speed] Video changed:', newVideoId);
    currentVideoId = newVideoId;
    stopMonitoring();
    loadSegmentsForVideo();

    // Video element might change, re-attach listeners
    setTimeout(() => {
      videoElement = document.querySelector('video');
      if (videoElement) {
        videoElement.addEventListener('play', handleVideoPlay);
        videoElement.addEventListener('pause', handleVideoPause);
        videoElement.addEventListener('seeked', handleVideoSeeked);
      }
    }, 1000);
  } else if (!newVideoId) {
    // Not on a video page
    stopMonitoring();
    removeOverlay();
  }
}

// Load segments for current video from storage
async function loadSegmentsForVideo() {
  if (!currentVideoId) return;

  try {
    const data = await chrome.storage.local.get(['videoSegments', 'speakers']);
    speakers = data.speakers || {};

    const videoSegments = data.videoSegments || {};
    const videoData = videoSegments[currentVideoId];

    if (videoData && videoData.segments) {
      segments = videoData.segments;
      console.log('[Speaker Speed] Loaded segments:', segments.length);
      updateOverlay();
    } else {
      segments = [];
      console.log('[Speaker Speed] No segments for this video');
      updateOverlay();
    }

  } catch (error) {
    console.error('[Speaker Speed] Error loading segments:', error);
  }
}

// Handle messages from popup
function handleMessage(request, sender, sendResponse) {
  if (request.action === 'getVideoInfo') {
    // Return current video time
    sendResponse({
      time: videoElement ? videoElement.currentTime : 0,
      videoId: currentVideoId
    });
    return true;
  }

  if (request.action === 'updateSegments') {
    // Update segments from popup
    if (request.videoId === currentVideoId) {
      segments = request.segments || [];
      speakers = request.speakers || {};
      console.log('[Speaker Speed] Segments updated from popup');
      updateOverlay();
    }
    return true;
  }
}

// Video event handlers
function handleVideoPlay() {
  console.log('[Speaker Speed] Video playing');
  if (segments.length > 0) {
    startMonitoring();
  }
}

function handleVideoPause() {
  console.log('[Speaker Speed] Video paused');
  // Keep monitoring even when paused to show current segment
}

function handleVideoSeeked() {
  console.log('[Speaker Speed] Video seeked');
  if (segments.length > 0) {
    checkAndUpdateSpeed();
  }
}

// Monitoring
function startMonitoring() {
  if (isMonitoring) return;

  isMonitoring = true;
  console.log('[Speaker Speed] Started monitoring');

  // Check speed every 250ms
  monitoringInterval = setInterval(() => {
    checkAndUpdateSpeed();
  }, 250);
}

function stopMonitoring() {
  if (monitoringInterval) {
    clearInterval(monitoringInterval);
    monitoringInterval = null;
  }
  isMonitoring = false;
  currentSegmentIndex = -1;
}

// Check current time and update speed if needed
function checkAndUpdateSpeed() {
  if (!videoElement || segments.length === 0) return;

  const currentTime = videoElement.currentTime;
  const newSegmentIndex = findSegmentForTime(currentTime);

  if (newSegmentIndex !== currentSegmentIndex) {
    currentSegmentIndex = newSegmentIndex;

    if (currentSegmentIndex >= 0) {
      const segment = segments[currentSegmentIndex];
      const speaker = speakers[segment.speakerId];

      if (speaker) {
        const targetSpeed = speaker.defaultSpeed;
        console.log(`[Speaker Speed] Switching to ${speaker.name} at ${targetSpeed}x`);

        videoElement.playbackRate = targetSpeed;
        updateOverlay(speaker.name, targetSpeed);
      }
    } else {
      // No segment found, reset to normal speed
      videoElement.playbackRate = 1.0;
      updateOverlay(null, 1.0);
    }
  }
}

// Find which segment contains the given time
function findSegmentForTime(time) {
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const startTime = seg.startTime;
    const endTime = seg.endTime !== null ? seg.endTime : Infinity;

    if (time >= startTime && time < endTime) {
      return i;
    }
  }
  return -1; // No segment found
}

// Overlay UI
function createOverlay() {
  if (overlay) return;

  overlay = document.createElement('div');
  overlay.id = 'speaker-speed-overlay';
  overlay.className = 'speaker-speed-overlay';
  document.body.appendChild(overlay);

  updateOverlay();
}

function removeOverlay() {
  if (overlay && overlay.parentNode) {
    overlay.parentNode.removeChild(overlay);
    overlay = null;
  }
}

function updateOverlay(speakerName = null, speed = null) {
  if (!overlay) {
    createOverlay();
    return;
  }

  if (segments.length === 0) {
    overlay.innerHTML = `
      <div class="overlay-content">
        <div class="overlay-status">No segments marked</div>
      </div>
    `;
    overlay.style.display = 'block';
    return;
  }

  if (speakerName && speed) {
    overlay.innerHTML = `
      <div class="overlay-content">
        <div class="overlay-speaker">${escapeHtml(speakerName)}</div>
        <div class="overlay-speed">${speed}x</div>
      </div>
    `;
    overlay.style.display = 'block';
  } else {
    overlay.innerHTML = `
      <div class="overlay-content">
        <div class="overlay-status">${segments.length} segment${segments.length !== 1 ? 's' : ''} marked</div>
      </div>
    `;
    overlay.style.display = 'block';
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Start initialization
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
