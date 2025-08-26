const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

class GeminiLiveClient {
  constructor(apiKey, model = 'gemini-2.0-flash-live-001') {
    this.apiKey = apiKey;
    this.model = model;
    this.ws = null;
    this.isConnected = false;
    this.isConnecting = false;
    this.sessionId = null;
    this.messageQueue = [];
    this.eventListeners = new Map();
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    
    this.setupConfig = {
      model: `models/${this.model}`,
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: "Aoede"
            }
          }
        }
      },
      systemInstruction: {
        parts: [{
          text: "You are a helpful voice assistant. Keep responses natural and conversational. Respond with audio."
        }]
      }
    };
  }

  async connect() {
    if (this.isConnected || this.isConnecting) {
      console.log('Already connected or connecting to Gemini Live API');
      return;
    }

    this.isConnecting = true;
    console.log('🔄 Connecting to Gemini Live API...');

    try {
      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${this.apiKey}`;
      
      console.log('🔗 Connecting to URL:', wsUrl.replace(this.apiKey, 'API_KEY_HIDDEN'));
      console.log('📋 Using model:', this.model);
      console.log('📋 Setup config:', JSON.stringify(this.setupConfig, null, 2));
      
      this.ws = new WebSocket(wsUrl);
      this.sessionId = uuidv4();
      
      this.setupWebSocketEvents();
      
      await this.waitForConnection();
      
      await this.sendSetupMessage();
      
      // Wait for setup completion before considering connection ready
      await this.waitForSetupComplete();
      
      console.log('✅ Connected to Gemini Live API successfully');
      this.reconnectAttempts = 0;
      
    } catch (error) {
      console.error('❌ Failed to connect to Gemini Live API:', error);
      this.isConnecting = false;
      throw error;
    }
  }

  setupWebSocketEvents() {
    this.ws.on('open', () => {
      console.log('🔌 WebSocket connection to Gemini opened');
      this.isConnected = true;
      this.isConnecting = false;
      this.emit('connected');
    });

    this.ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleIncomingMessage(message);
      } catch (error) {
        console.error('Error parsing message from Gemini:', error);
      }
    });

    this.ws.on('close', (code, reason) => {
      const reasonString = reason ? reason.toString() : 'No reason provided';
      console.log(`🔌 WebSocket connection to Gemini closed: ${code} - ${reasonString}`);
      
      // Log specific error codes
      if (code === 1006) {
        console.error('❌ Abnormal closure - likely authentication or API error');
      } else if (code === 1002) {
        console.error('❌ Protocol error - likely invalid request format');
      } else if (code === 1007) {
        console.error('❌ Invalid data - likely malformed message');
      }
      
      this.isConnected = false;
      this.isConnecting = false;
      this.emit('disconnected', { code, reason: reasonString });
      
      if (code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
        this.scheduleReconnect();
      }
    });

    this.ws.on('error', (error) => {
      console.error('❌ WebSocket error with Gemini:', error);
      console.error('Error details:', {
        message: error.message,
        code: error.code,
        type: error.type
      });
      this.isConnected = false;
      this.isConnecting = false;
      this.emit('error', error);
    });
  }

  async waitForConnection() {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Connection timeout'));
      }, 10000);

      this.ws.once('open', () => {
        clearTimeout(timeout);
        resolve();
      });

      this.ws.once('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  }

  async sendSetupMessage() {
    const setupMessage = {
      setup: this.setupConfig
    };

    console.log('📤 Sending setup message to Gemini');
    await this.sendMessage(setupMessage);
  }

  async waitForSetupComplete() {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Setup completion timeout'));
      }, 15000); // 15 seconds timeout

      const setupCompleteHandler = () => {
        clearTimeout(timeout);
        this.off('setupComplete', setupCompleteHandler);
        resolve();
      };

      this.on('setupComplete', setupCompleteHandler);
    });
  }

  async sendMessage(message) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('WebSocket is not connected'));
        return;
      }

      try {
        this.ws.send(JSON.stringify(message), (error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  async sendAudio(audioData, mimeType = 'audio/pcm', isComplete = false) {
    if (!this.isConnected) {
      throw new Error('Not connected to Gemini Live API');
    }

    // Debug audio data
    console.log('🎵 Preparing to send audio data to Gemini');
    console.log('📊 Audio data type:', typeof audioData);
    console.log('📊 Audio data length:', audioData ? audioData.length : 'null');
    console.log('📊 MIME type:', mimeType);
    console.log('📊 Turn complete:', isComplete);

    // Back to working realtimeInput format
    const audioMessage = {
      realtimeInput: {
        mediaChunks: [{
          mimeType: mimeType,
          data: audioData
        }]
      }
    };

    console.log('📤 Sending audio message structure:', {
      realtimeInput: {
        mediaChunks: [{
          mimeType: mimeType,
          data: `[${audioData ? audioData.length : 0} characters]`
        }]
      }
    });

    await this.sendMessage(audioMessage);
  }


  async sendTextInput(text) {
    if (!this.isConnected) {
      throw new Error('Not connected to Gemini Live API');
    }

    const textMessage = {
      realtimeInput: {
        mediaChunks: [{
          mimeType: 'text/plain',
          data: Buffer.from(text, 'utf8').toString('base64')
        }]
      }
    };

    console.log('📝 Sending text input to Gemini');
    await this.sendMessage(textMessage);
  }

  handleIncomingMessage(message) {
    console.log('📥 Received message from Gemini:', Object.keys(message));

    if (message.setupComplete) {
      console.log('✅ Gemini setup completed');
      this.emit('setupComplete');
      this.processMessageQueue();
    }

    if (message.serverContent) {
      this.handleServerContent(message.serverContent);
    }

    if (message.toolCall) {
      console.log('🔧 Received tool call from Gemini');
      this.emit('toolCall', message.toolCall);
    }

    if (message.error) {
      console.error('❌ Error from Gemini:', message.error);
      this.emit('apiError', message.error);
    }
  }

  handleServerContent(serverContent) {
    if (serverContent.modelTurn) {
      const turn = serverContent.modelTurn;
      
      if (turn.parts) {
        turn.parts.forEach(part => {
          if (part.text) {
            console.log('📄 Received text response from Gemini');
            this.emit('textResponse', part.text);
          }
          
          if (part.inlineData) {
            console.log('🎵 Received audio response from Gemini');
            this.emit('audioResponse', {
              mimeType: part.inlineData.mimeType,
              data: part.inlineData.data
            });
          }
        });
      }
    }

    if (serverContent.turnComplete) {
      console.log('✅ Turn completed by Gemini');
      this.emit('turnComplete');
    }
  }

  processMessageQueue() {
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      this.sendMessage(message).catch(error => {
        console.error('Error sending queued message:', error);
      });
    }
  }

  scheduleReconnect() {
    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    
    console.log(`🔄 Scheduling reconnect attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`);
    
    setTimeout(() => {
      if (!this.isConnected) {
        this.connect().catch(error => {
          console.error('Reconnect attempt failed:', error);
        });
      }
    }, delay);
  }

  async disconnect() {
    console.log('🔌 Disconnecting from Gemini Live API');
    
    this.reconnectAttempts = this.maxReconnectAttempts;
    
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.close(1000, 'Client disconnect');
    }
    
    this.isConnected = false;
    this.isConnecting = false;
    this.ws = null;
    this.sessionId = null;
    this.messageQueue = [];
  }

  on(event, listener) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(listener);
  }

  off(event, listener) {
    if (this.eventListeners.has(event)) {
      const listeners = this.eventListeners.get(event);
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  emit(event, data) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event).forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }

  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      isConnecting: this.isConnecting,
      sessionId: this.sessionId,
      reconnectAttempts: this.reconnectAttempts
    };
  }
}

module.exports = GeminiLiveClient;