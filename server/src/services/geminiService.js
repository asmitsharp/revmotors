const GeminiLiveClient = require('./geminiLiveClient');

class GeminiService {
  constructor() {
    this.isSessionActive = false;
    this.apiKey = process.env.GOOGLE_API_KEY;
    this.model = process.env.GEMINI_MODEL || 'gemini-2.0-flash-live-001';
    this.geminiClient = null;
    this.audioResponseCallback = null;
    this.textResponseCallback = null;
    this.sessions = new Map();
    this.shouldCompleteTurn = false;
    
    if (!this.apiKey) {
      console.warn('⚠️  GOOGLE_API_KEY not found in environment variables');
    }
    
    console.log(`🤖 Gemini service initialized with model: ${this.model}`);
  }

  isConnected() {
    return !!this.apiKey && this.isSessionActive && this.geminiClient?.getConnectionStatus().isConnected;
  }

  async startSession(clientId) {
    if (!this.apiKey) {
      throw new Error('Google API key not configured');
    }

    try {
      this.geminiClient = new GeminiLiveClient(this.apiKey, this.model);
      
      this.setupEventHandlers();
      
      await this.geminiClient.connect();
      
      this.isSessionActive = true;
      this.sessions.set(clientId, {
        startedAt: new Date(),
        isActive: true
      });
      
      console.log(`🎤 Gemini session started for client: ${clientId}`);
      return true;
    } catch (error) {
      console.error('Failed to start Gemini session:', error);
      throw error;
    }
  }

  async endSession(clientId) {
    try {
      if (this.geminiClient) {
        await this.geminiClient.disconnect();
        this.geminiClient = null;
      }
      
      this.sessions.delete(clientId);
      this.isSessionActive = false;
      
      console.log(`🛑 Gemini session ended for client: ${clientId}`);
      return true;
    } catch (error) {
      console.error('Error ending Gemini session:', error);
      throw error;
    }
  }

  async processAudio(audioData, mimeType = 'audio/pcm') {
    if (!this.isSessionActive || !this.geminiClient) {
      throw new Error('No active session');
    }

    try {
      console.log('🎵 Processing audio data with Gemini Live API...');
      
      // Check if this should be the completing chunk
      const isCompleting = this.shouldCompleteTurn;
      if (isCompleting) {
        console.log('🏁 Sending final audio chunk with turn completion');
        this.shouldCompleteTurn = false; // Reset flag
      }
      
      await this.geminiClient.sendAudio(audioData, mimeType, isCompleting);
      return { success: true, timestamp: new Date().toISOString() };
    } catch (error) {
      console.error('Error processing audio:', error);
      throw error;
    }
  }

  async completeTurn() {
    if (!this.isSessionActive || !this.geminiClient) {
      throw new Error('No active session');
    }

    try {
      console.log('✅ Completing user turn with realtimeInput format');
      
      // Send empty realtimeInput to signal turn completion
      const completionMessage = {
        realtimeInput: {
          mediaChunks: []
        }
      };
      
      await this.geminiClient.sendMessage(completionMessage);
      
      return { success: true, timestamp: new Date().toISOString() };
    } catch (error) {
      console.error('Error completing turn:', error);
      throw error;
    }
  }

  async sendText(text) {
    if (!this.isSessionActive || !this.geminiClient) {
      throw new Error('No active session');
    }

    try {
      console.log('📝 Sending text to Gemini Live API...');
      await this.geminiClient.sendTextInput(text);
      return { success: true, timestamp: new Date().toISOString() };
    } catch (error) {
      console.error('Error sending text:', error);
      throw error;
    }
  }

  setupEventHandlers() {
    if (!this.geminiClient) return;

    this.geminiClient.on('audioResponse', (audioData) => {
      console.log('🎵 Received audio response from Gemini');
      if (this.audioResponseCallback) {
        this.audioResponseCallback(audioData);
      }
    });

    this.geminiClient.on('textResponse', (text) => {
      console.log('📄 Received text response from Gemini');
      if (this.textResponseCallback) {
        this.textResponseCallback(text);
      }
    });

    this.geminiClient.on('turnComplete', () => {
      console.log('✅ Turn completed');
    });

    this.geminiClient.on('error', (error) => {
      console.error('❌ Gemini client error:', error);
    });

    this.geminiClient.on('disconnected', (info) => {
      console.log('🔌 Gemini client disconnected:', info);
      this.isSessionActive = false;
    });
  }

  setAudioResponseCallback(callback) {
    this.audioResponseCallback = callback;
  }

  setTextResponseCallback(callback) {
    this.textResponseCallback = callback;
  }

  async interrupt() {
    if (!this.isSessionActive || !this.geminiClient) {
      return false;
    }

    console.log('⏹️  Interrupting AI speech (placeholder for future implementation)');
    return true;
  }

  cleanup(clientId) {
    console.log(`🧹 Cleaning up resources for client ${clientId}`);
    
    if (this.sessions.has(clientId)) {
      this.endSession(clientId).catch(error => {
        console.error('Error during cleanup:', error);
      });
    }
  }

  getSessionInfo(clientId) {
    return {
      isActive: this.isSessionActive,
      clientSession: this.sessions.get(clientId),
      connectionStatus: this.geminiClient?.getConnectionStatus()
    };
  }
}

module.exports = GeminiService;