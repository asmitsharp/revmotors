const WebSocket = require('ws');
require('dotenv').config();

class TestClient {
  constructor() {
    this.ws = null;
  }

  async connect() {
    console.log('🔄 Connecting to server...');
    
    this.ws = new WebSocket('ws://localhost:8080/ws');
    
    this.ws.on('open', () => {
      console.log('✅ Connected to server');
    });
    
    this.ws.on('message', (data) => {
      const message = JSON.parse(data.toString());
      console.log('📥 Received:', message);
      
      if (message.type === 'connection') {
        console.log(`🆔 Client ID: ${message.clientId}`);
        this.startTest();
      }
    });
    
    this.ws.on('close', () => {
      console.log('🔌 Disconnected from server');
    });
    
    this.ws.on('error', (error) => {
      console.error('❌ WebSocket error:', error);
    });
  }
  
  startTest() {
    console.log('🚀 Starting test sequence...');
    
    // Test 1: Start conversation
    setTimeout(() => {
      console.log('📤 Sending start_conversation');
      this.send({ type: 'start_conversation' });
    }, 1000);
    
    // Test 2: Send text input
    setTimeout(() => {
      console.log('📤 Sending text input');
      this.send({ 
        type: 'text_input', 
        text: 'Hello, can you hear me?' 
      });
    }, 3000);
    
    // Test 3: Send mock audio data
    setTimeout(() => {
      console.log('📤 Sending mock audio data');
      const mockAudio = Buffer.from('mock-audio-data').toString('base64');
      this.send({ 
        type: 'audio_data', 
        data: mockAudio,
        mimeType: 'audio/pcm'
      });
    }, 5000);
    
    // Test 4: End conversation
    setTimeout(() => {
      console.log('📤 Sending end_conversation');
      this.send({ type: 'end_conversation' });
    }, 8000);
    
    // Close connection
    setTimeout(() => {
      console.log('👋 Closing connection');
      this.ws.close();
    }, 10000);
  }
  
  send(message) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }
}

if (!process.env.GOOGLE_API_KEY) {
  console.error('❌ Please set GOOGLE_API_KEY in your .env file');
  process.exit(1);
}

const testClient = new TestClient();
testClient.connect();