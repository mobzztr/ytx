// popup.js - Main UI logic for the extension popup

// State
let currentVideoId = null;
let currentVideoTime = 0;
let speakers = {};
let videoSegments = {};

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  // Load data from storage
  await loadData();

  // Setup tab switching
  setupTabs();

  // Setup speaker management
  setupSpeakerManagement();

  // Setup segment marking
  setupSegmentMarking();

  // Get current video info from active tab
  await getCurrentVideoInfo();

  // Render UI
  renderSpeakers();
  renderSegments();
});

// Tab Management
function setupTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabName = btn.dataset.tab;

      // Update active states
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      document.getElementById(tabName).classList.add('active');
    });
  });
}

// Data Management
async function loadData() {
  const data = await chrome.storage.local.get(['speakers', 'videoSegments']);
  speakers = data.speakers || {};
  videoSegments = data.videoSegments || {};
}

async function saveSpeakers() {
  await chrome.storage.local.set({ speakers });
}

async function saveVideoSegments() {
  await chrome.storage.local.set({ videoSegments });
}

// Speaker Management
function setupSpeakerManagement() {
  const addBtn = document.getElementById('add-speaker-btn');
  const nameInput = document.getElementById('speaker-name');
  const speedInput = document.getElementById('speaker-speed');

  addBtn.addEventListener('click', async () => {
    const name = nameInput.value.trim();
    const speed = parseFloat(speedInput.value);

    if (!name) {
      alert('Please enter a speaker name');
      return;
    }

    if (speed < 0.25 || speed > 3) {
      alert('Speed must be between 0.25 and 3');
      return;
    }

    // Generate unique ID
    const speakerId = 'speaker_' + Date.now();

    // Add speaker
    speakers[speakerId] = {
      name: name,
      defaultSpeed: speed
    };

    await saveSpeakers();

    // Clear inputs
    nameInput.value = '';
    speedInput.value = '1.5';

    // Re-render
    renderSpeakers();
    updateSpeakerDropdown();
  });
}

function renderSpeakers() {
  const container = document.getElementById('speakers-container');
  const speakerIds = Object.keys(speakers);

  // Update count
  document.getElementById('speaker-count').textContent = `(${speakerIds.length})`;

  if (speakerIds.length === 0) {
    container.innerHTML = '<p class="notice">No speakers created yet</p>';
    return;
  }

  container.innerHTML = speakerIds.map(id => {
    const speaker = speakers[id];
    return `
      <div class="speaker-item" data-id="${id}">
        <div class="speaker-info">
          <div class="speaker-name">${escapeHtml(speaker.name)}</div>
          <div class="speaker-speed">Default speed: ${speaker.defaultSpeed}x</div>
        </div>
        <div class="speaker-actions">
          <button class="btn btn-small btn-secondary edit-speaker-btn" data-id="${id}">Edit</button>
          <button class="btn btn-small btn-danger delete-speaker-btn" data-id="${id}">Delete</button>
        </div>
      </div>
    `;
  }).join('');

  // Add event listeners
  container.querySelectorAll('.edit-speaker-btn').forEach(btn => {
    btn.addEventListener('click', () => editSpeaker(btn.dataset.id));
  });

  container.querySelectorAll('.delete-speaker-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteSpeaker(btn.dataset.id));
  });
}

function editSpeaker(speakerId) {
  const speaker = speakers[speakerId];
  const newName = prompt('Enter new name:', speaker.name);

  if (newName && newName.trim()) {
    speaker.name = newName.trim();
  }

  const newSpeed = prompt('Enter new default speed (0.25 - 3):', speaker.defaultSpeed);
  const speed = parseFloat(newSpeed);

  if (!isNaN(speed) && speed >= 0.25 && speed <= 3) {
    speaker.defaultSpeed = speed;
  }

  saveSpeakers();
  renderSpeakers();
  updateSpeakerDropdown();
}

async function deleteSpeaker(speakerId) {
  if (!confirm('Delete this speaker? This will also remove all segments using this speaker.')) {
    return;
  }

  // Remove speaker
  delete speakers[speakerId];
  await saveSpeakers();

  // Remove segments using this speaker
  for (const videoId in videoSegments) {
    const video = videoSegments[videoId];
    video.segments = video.segments.filter(seg => seg.speakerId !== speakerId);

    // Remove video entry if no segments left
    if (video.segments.length === 0) {
      delete videoSegments[videoId];
    }
  }
  await saveVideoSegments();

  renderSpeakers();
  renderSegments();
  updateSpeakerDropdown();
}

// Current Video Info
async function getCurrentVideoInfo() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab || !tab.url || !tab.url.includes('youtube.com/watch')) {
      showNoVideo();
      return;
    }

    // Extract video ID from URL
    const url = new URL(tab.url);
    const videoId = url.searchParams.get('v');

    if (!videoId) {
      showNoVideo();
      return;
    }

    currentVideoId = videoId;

    // Get current time from content script
    try {
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'getVideoInfo' });
      if (response && response.time !== undefined) {
        currentVideoTime = response.time;
      }
    } catch (e) {
      console.log('Could not get video time:', e);
    }

    showVideoInfo(videoId, tab.title);
    updateCurrentTime();

    // Start polling for current time
    startTimePolling(tab.id);

  } catch (error) {
    console.error('Error getting video info:', error);
    showNoVideo();
  }
}

function showNoVideo() {
  document.getElementById('no-video').style.display = 'block';
  document.getElementById('video-details').style.display = 'none';
  document.getElementById('segment-controls').style.display = 'none';
}

function showVideoInfo(videoId, title) {
  document.getElementById('no-video').style.display = 'none';
  document.getElementById('video-details').style.display = 'block';
  document.getElementById('segment-controls').style.display = 'block';

  // Clean title (remove " - YouTube" suffix)
  const cleanTitle = title.replace(/ - YouTube$/, '');
  document.getElementById('video-title').textContent = cleanTitle;
  document.getElementById('video-id').textContent = videoId;

  updateSpeakerDropdown();
}

let timePollingInterval = null;

function startTimePolling(tabId) {
  if (timePollingInterval) {
    clearInterval(timePollingInterval);
  }

  timePollingInterval = setInterval(async () => {
    try {
      const response = await chrome.tabs.sendMessage(tabId, { action: 'getVideoInfo' });
      if (response && response.time !== undefined) {
        currentVideoTime = response.time;
        updateCurrentTime();
      }
    } catch (e) {
      // Tab might be closed or navigated away
      clearInterval(timePollingInterval);
    }
  }, 500); // Poll every 500ms
}

function updateCurrentTime() {
  const timeStr = formatTime(currentVideoTime);
  document.getElementById('current-time').textContent = `Current time: ${timeStr}`;
}

// Segment Marking
function setupSegmentMarking() {
  const markBtn = document.getElementById('mark-segment-btn');

  markBtn.addEventListener('click', async () => {
    const speakerSelect = document.getElementById('speaker-select');
    const speakerId = speakerSelect.value;

    if (!speakerId) {
      alert('Please select a speaker');
      return;
    }

    if (!currentVideoId) {
      alert('No video detected');
      return;
    }

    // Initialize video segments if needed
    if (!videoSegments[currentVideoId]) {
      videoSegments[currentVideoId] = { segments: [] };
    }

    const segments = videoSegments[currentVideoId].segments;
    const startTime = Math.floor(currentVideoTime);

    // If there's a previous segment without an end time, set it now
    if (segments.length > 0) {
      const lastSegment = segments[segments.length - 1];
      if (lastSegment.endTime === null || lastSegment.endTime === undefined) {
        lastSegment.endTime = startTime;
      }
    }

    // Add new segment
    segments.push({
      speakerId: speakerId,
      startTime: startTime,
      endTime: null // Will be set when next segment is marked
    });

    await saveVideoSegments();
    renderSegments();

    // Notify content script to update
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      chrome.tabs.sendMessage(tab.id, {
        action: 'updateSegments',
        videoId: currentVideoId,
        segments: segments,
        speakers: speakers
      });
    }
  });
}

function updateSpeakerDropdown() {
  const select = document.getElementById('speaker-select');
  const speakerIds = Object.keys(speakers);

  if (speakerIds.length === 0) {
    select.innerHTML = '<option value="">No speakers created yet</option>';
    select.disabled = true;
    return;
  }

  select.disabled = false;
  select.innerHTML = '<option value="">Select speaker...</option>' +
    speakerIds.map(id => {
      const speaker = speakers[id];
      return `<option value="${id}">${escapeHtml(speaker.name)} (${speaker.defaultSpeed}x)</option>`;
    }).join('');
}

function renderSegments() {
  const container = document.getElementById('segments-container');

  if (!currentVideoId || !videoSegments[currentVideoId]) {
    container.innerHTML = '<p class="notice">No segments marked yet</p>';
    document.getElementById('segment-count').textContent = '(0)';
    return;
  }

  const segments = videoSegments[currentVideoId].segments;
  document.getElementById('segment-count').textContent = `(${segments.length})`;

  if (segments.length === 0) {
    container.innerHTML = '<p class="notice">No segments marked yet</p>';
    return;
  }

  container.innerHTML = segments.map((seg, index) => {
    const speaker = speakers[seg.speakerId];
    const speakerName = speaker ? speaker.name : 'Unknown Speaker';
    const speed = speaker ? speaker.defaultSpeed : 1;
    const startStr = formatTime(seg.startTime);
    const endStr = seg.endTime !== null ? formatTime(seg.endTime) : 'End';

    return `
      <div class="segment-item" data-index="${index}">
        <div class="segment-info">
          <div class="segment-speaker">${escapeHtml(speakerName)} (${speed}x)</div>
          <div class="segment-time">${startStr} - ${endStr}</div>
        </div>
        <div class="segment-actions">
          <button class="btn btn-small btn-secondary edit-segment-btn" data-index="${index}">Edit</button>
          <button class="btn btn-small btn-danger delete-segment-btn" data-index="${index}">Delete</button>
        </div>
      </div>
    `;
  }).join('');

  // Add event listeners
  container.querySelectorAll('.edit-segment-btn').forEach(btn => {
    btn.addEventListener('click', () => editSegment(parseInt(btn.dataset.index)));
  });

  container.querySelectorAll('.delete-segment-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteSegment(parseInt(btn.dataset.index)));
  });
}

async function editSegment(index) {
  if (!currentVideoId || !videoSegments[currentVideoId]) return;

  const segment = videoSegments[currentVideoId].segments[index];

  // Edit start time
  const newStart = prompt('Enter start time in seconds:', segment.startTime);
  const startTime = parseInt(newStart);
  if (!isNaN(startTime) && startTime >= 0) {
    segment.startTime = startTime;
  }

  // Edit end time
  const currentEnd = segment.endTime !== null ? segment.endTime : '';
  const newEnd = prompt('Enter end time in seconds (leave empty for video end):', currentEnd);
  if (newEnd === '') {
    segment.endTime = null;
  } else {
    const endTime = parseInt(newEnd);
    if (!isNaN(endTime) && endTime > segment.startTime) {
      segment.endTime = endTime;
    }
  }

  await saveVideoSegments();
  renderSegments();

  // Notify content script
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    chrome.tabs.sendMessage(tab.id, {
      action: 'updateSegments',
      videoId: currentVideoId,
      segments: videoSegments[currentVideoId].segments,
      speakers: speakers
    });
  }
}

async function deleteSegment(index) {
  if (!currentVideoId || !videoSegments[currentVideoId]) return;

  if (!confirm('Delete this segment?')) {
    return;
  }

  videoSegments[currentVideoId].segments.splice(index, 1);

  // Remove video entry if no segments left
  if (videoSegments[currentVideoId].segments.length === 0) {
    delete videoSegments[currentVideoId];
  }

  await saveVideoSegments();
  renderSegments();

  // Notify content script
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    const segments = videoSegments[currentVideoId] ? videoSegments[currentVideoId].segments : [];
    chrome.tabs.sendMessage(tab.id, {
      action: 'updateSegments',
      videoId: currentVideoId,
      segments: segments,
      speakers: speakers
    });
  }
}

// Utility Functions
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Cleanup
window.addEventListener('unload', () => {
  if (timePollingInterval) {
    clearInterval(timePollingInterval);
  }
});
