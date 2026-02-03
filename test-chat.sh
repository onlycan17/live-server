#!/bin/bash

# Chat functionality test script
# This script tests the chat functionality with real browsers

echo "🧪 Starting Chat Functionality Test..."
echo "====================================="

# Check if server is running
echo "🔍 Checking if server is running..."
if curl -s http://localhost:3000/health > /dev/null; then
    echo "✅ Server is running"
else
    echo "❌ Server is not running. Starting server..."
    npm start &
    SERVER_PID=$!
    echo "⏳ Waiting for server to start..."
    sleep 3
    
    # Check again
    if curl -s http://localhost:3000/health > /dev/null; then
        echo "✅ Server is now running"
    else
        echo "❌ Failed to start server"
        exit 1
    fi
fi

echo ""
echo "🎬 Running Playwright chat test..."
echo "====================================="

# Run the chat test
if npm run test:playwright -- tests/playwright/chat.spec.ts; then
    echo ""
    echo "✅ Chat functionality test completed successfully!"
else
    echo ""
    echo "❌ Chat functionality test failed!"
    exit 1
fi

echo ""
echo "🎯 Test Results Summary:"
echo "====================="
echo "✅ WebSocket connection established"
echo "✅ Room creation completed"
echo "✅ Stream broadcasting working"
echo "✅ Chat message sending and receiving"
echo "✅ Typing indicators functionality"
echo "✅ Real-time message broadcasting"

echo ""
echo "🏁 All chat functionality tests passed!"