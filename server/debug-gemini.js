require('dotenv').config();
const GeminiLiveClient = require('./src/services/geminiLiveClient');

async function testGeminiConnection() {
  console.log('🧪 Testing Gemini Live API Connection');
  console.log('📋 API Key present:', !!process.env.GOOGLE_API_KEY);
  console.log('📋 Model:', process.env.GEMINI_MODEL);
  
  const client = new GeminiLiveClient(
    process.env.GOOGLE_API_KEY, 
    process.env.GEMINI_MODEL
  );
  
  try {
    console.log('🔄 Attempting to connect...');
    await client.connect();
    console.log('✅ Connection successful!');
    
    // Wait a moment then disconnect
    setTimeout(() => {
      client.disconnect();
      console.log('👋 Disconnected from Gemini');
      process.exit(0);
    }, 3000);
    
  } catch (error) {
    console.error('❌ Connection failed:', error);
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      type: error.type
    });
    process.exit(1);
  }
}

testGeminiConnection();