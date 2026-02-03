#!/bin/bash

# Test script for real camera functionality
# This script tests the complete workflow with real camera inputs

echo "🎥 Real Camera Test Script"
echo "=========================="

# Check if server is running
if ! curl -s http://localhost:3000/health > /dev/null; then
    echo "❌ Server is not running. Starting server..."
    npm start &
    sleep 5
    
    # Check again after starting
    if ! curl -s http://localhost:3000/health > /dev/null; then
        echo "❌ Failed to start server"
        exit 1
    fi
fi

echo "✅ Server is running"

# Check WebSocket connection
echo "🔌 Testing WebSocket connection..."
websocket_test=$(curl -s -I http://localhost:3000/ws | grep -i "upgrade")
if [[ -n "$websocket_test" ]]; then
    echo "✅ WebSocket endpoint is available"
else
    echo "⚠️ WebSocket endpoint might not be available"
fi

# Check server info
echo "📊 Getting server info..."
server_info=$(curl -s http://localhost:3000/server-info)
echo "Server Info: $server_info"

echo ""
echo "🧪 Manual Testing Instructions:"
echo "=============================="
echo "1. Open http://localhost:3000/real-camera-test.html in your browser"
echo "2. Click 'Test Camera Permission' to verify camera access"
echo "3. Click 'List Camera Devices' to see available cameras"
echo "4. Click 'Create Room' to create a streaming room"
echo "5. Click 'Start Real Stream' to test with actual camera feed"
echo ""
echo "🔧 For Broadcaster Testing:"
echo "1. Open http://localhost:3000/broadcaster.html"
echo "2. Use a real camera (not fake mode)"
echo "3. Create a room and start broadcasting"
echo ""
echo "📺 For Viewer Testing:"
echo "1. Open http://localhost:3000/viewer.html"
echo "2. Enter the room ID from the broadcaster"
echo "3. Watch the live stream"
echo ""
echo "📹 Expected Camera Requirements:"
echo "- Webcam or built-in camera"
echo "- Microphone (optional for audio)"
echo "- Chrome/Firefox/Safari browser"
echo "- Camera permission granted"
echo ""
echo "🚀 To test multiple viewers:"
echo "1. Start broadcaster with real camera"
echo "2. Open multiple viewer tabs"
echo "3. All should see the same stream"
echo ""
echo "✅ Test Checklist:"
echo "- [ ] Camera permission works"
echo "- [ ] Camera devices are detected"
echo "- [ ] Room creation succeeds"
echo "- [ ] Real video stream works"
echo "- [ ] Audio is captured"
echo "- [ ] Multiple viewers can watch"
echo "- [ ] Server logs show successful connections"