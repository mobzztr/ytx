# YouTube Speaker Speed Controller

A Chrome extension that allows you to set different playback speeds for different speakers in YouTube videos.

## Problem

When watching podcasts or interviews with multiple speakers on YouTube, different people talk at different speeds. This extension lets you set your preferred playback speed for each speaker and automatically adjusts the video speed as different speakers talk.

## Features

- **Speaker Management**: Create and manage a list of speakers with their preferred playback speeds (0.25x - 3x)
- **Segment Marking**: Mark timestamp segments for each speaker while watching a video
- **Auto-Playback**: Automatically adjusts playback speed as the video progresses through different speaker segments
- **Persistent Storage**: All data is stored locally and persists across browser sessions
- **Visual Overlay**: On-screen indicator showing current speaker and playback speed

## Installation

### Load as Unpacked Extension (Development Mode)

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select the directory containing this extension (`ytx`)
5. The extension should now appear in your extensions list

### Verify Installation

- You should see the extension icon in your Chrome toolbar
- Click the icon to open the popup interface
- Navigate to any YouTube video to test functionality

## Usage

### 1. Create Speakers

1. Click the extension icon to open the popup
2. Navigate to the **Speakers** tab
3. Enter a speaker name (e.g., "Joe Rogan", "Guest 1")
4. Set their default playback speed (e.g., 1.5x, 2x)
5. Click **Add Speaker**

You can edit or delete speakers at any time.

### 2. Mark Segments While Watching

1. Open a YouTube video
2. Click the extension icon
3. The **Current Video** tab will show video information
4. As the video plays (or while paused):
   - Select a speaker from the dropdown
   - Click **Mark Segment** at the timestamp when that speaker starts talking
   - Repeat for each speaker change
5. The previous segment's end time is automatically set when you mark a new segment

**Tips:**
- You can pause the video to mark segments more precisely
- The current video time is displayed to help you mark segments accurately
- You can edit segment times manually after marking them

### 3. Auto-Playback

Once you've marked segments:

1. Play the video (or refresh the page)
2. The extension will automatically:
   - Detect which segment is playing
   - Adjust the playback speed to match the speaker's preferred speed
   - Show an overlay in the top-right indicating current speaker and speed

### 4. Edit Segments

From the Current Video tab:
- Click **Edit** on any segment to modify start/end times
- Click **Delete** to remove a segment
- Changes take effect immediately

## How It Works

### Technical Details

- **Video Detection**: Detects the YouTube video element and monitors playback
- **Speed Control**: Uses `video.playbackRate` to adjust playback speed
- **Time Monitoring**: Polls video time every 250ms to detect segment changes
- **Data Storage**: Uses `chrome.storage.local` for persistent data
- **SPA Handling**: Detects navigation in YouTube's single-page app architecture

### Data Structure

The extension stores two main objects:

```javascript
// Speakers
{
  "speaker_12345": {
    "name": "Speaker Name",
    "defaultSpeed": 1.5
  }
}

// Video Segments
{
  "youtubeVideoId": {
    "segments": [
      {
        "speakerId": "speaker_12345",
        "startTime": 0,
        "endTime": 120
      }
    ]
  }
}
```

## File Structure

```
ytx/
├── manifest.json          # Extension configuration
├── popup.html            # Popup UI structure
├── popup.js              # Popup logic and data management
├── styles.css            # Popup styles
├── content.js            # YouTube page interaction script
├── overlay.css           # On-screen overlay styles
├── icons/                # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md             # This file
```

## Keyboard Shortcuts

Currently, the extension does not have keyboard shortcuts, but you can:
- Use Chrome's extension shortcut settings to assign a hotkey to open the popup
- Navigate to `chrome://extensions/shortcuts` to configure

## Limitations

- Only works on YouTube video pages (`youtube.com/watch?v=...`)
- Segments must be marked manually (no automatic speaker detection)
- Speed changes may have a slight delay (250ms polling interval)
- If YouTube changes their player structure, the extension may need updates

## Troubleshooting

### Extension not working on YouTube

1. Refresh the YouTube page after installing the extension
2. Check that the extension is enabled in `chrome://extensions/`
3. Open browser console (F12) and look for `[Speaker Speed]` log messages

### Segments not saving

1. Check that you've selected a speaker before clicking "Mark Segment"
2. Verify that you're on a YouTube video page (URL contains `watch?v=`)
3. Try closing and reopening the popup

### Speed not changing automatically

1. Ensure you've marked at least 2 segments (each with start/end times)
2. Verify the video is playing (speed changes only apply during playback)
3. Check the overlay in the top-right shows the correct speaker
4. Try seeking to a different part of the video to trigger segment detection

### Overlay not showing

1. Refresh the YouTube page
2. Check that overlay styles aren't being blocked by another extension
3. Look for the overlay in the top-right corner (it may be transparent/small)

## Privacy

This extension:
- ✅ Only accesses YouTube video pages
- ✅ Stores all data locally on your device
- ✅ Does not send any data to external servers
- ✅ Does not track your viewing habits
- ✅ Is completely open source

## Future Enhancements

Possible features for future versions:
- Import/export segment data
- Keyboard shortcuts for marking segments
- Segment templates for regular shows
- Visual timeline showing all segments
- Automatic speaker detection using audio analysis
- Share segment data with other users
- Preset speed profiles (e.g., "Fast Podcast Mode")

## Development

To modify this extension:

1. Make changes to the source files
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Test your changes on a YouTube video

## License

This extension is provided as-is for personal use.

## Support

For issues or feature requests, please refer to the project repository or contact the developer.

---

**Note**: This extension is not affiliated with or endorsed by YouTube or Google.
