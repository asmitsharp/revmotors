const { WebSocketServer: WSServer } = require('ws');
const { v4: uuidv4 } = require('uuid');
const GeminiService = require('./geminiService');

class WebSocketServer {
  constructor(server) {
    this.wss = new WSServer({ server, path: '/ws' });
    this.clients = new Map();
    this.geminiService = new GeminiService();
    
    this.setupGeminiCallbacks();
    this.setupWebSocketServer();
    console.log('📡 WebSocket server initialized');
  }

  setupGeminiCallbacks() {
    this.geminiService.setAudioResponseCallback((audioData) => {
      this.broadcastToClients({
        type: 'audio_response',
        data: audioData
      });
    });

    this.geminiService.setTextResponseCallback((text) => {
      this.broadcastToClients({
        type: 'text_response',
        text: text
      });
    });
  }

  setupWebSocketServer() {
    this.wss.on('connection', (ws, req) => {
      const clientId = uuidv4();
      const clientInfo = {
        id: clientId,
        ws: ws,
        isActive: true,
        connectedAt: new Date(),
        lastActivity: new Date()
      };

      this.clients.set(clientId, clientInfo);
      console.log(`🔌 Client ${clientId} connected. Total clients: ${this.clients.size}`);

      ws.send(JSON.stringify({
        type: 'connection',
        clientId: clientId,
        message: 'Connected to voice chatbot server'
      }));

      ws.on('message', async (data) => {
        try {
          await this.handleMessage(clientId, data);
        } catch (error) {
          console.error(`Error handling message from ${clientId}:`, error);
          this.sendError(clientId, 'Message processing failed');
        }
      });

      ws.on('close', () => {
        this.handleClientDisconnect(clientId);
      });

      ws.on('error', (error) => {
        console.error(`WebSocket error for client ${clientId}:`, error);
        this.handleClientDisconnect(clientId);
      });

      ws.on('pong', () => {
        if (this.clients.has(clientId)) {
          this.clients.get(clientId).lastActivity = new Date();
        }
      });
    });

    this.startHealthCheck();
  }

  async handleMessage(clientId, data) {
    const client = this.clients.get(clientId);
    if (!client || !client.isActive) return;

    client.lastActivity = new Date();

    try {
      const message = JSON.parse(data);
      
      switch (message.type) {
        case 'audio_data':
          await this.handleAudioData(clientId, message);
          break;
          
        case 'start_conversation':
          await this.startConversation(clientId, message);
          break;
          
        case 'end_conversation':
          await this.endConversation(clientId);
          break;
          
        case 'interrupt':
          await this.handleInterrupt(clientId);
          break;
          
        case 'text_input':
          await this.handleTextInput(clientId, message);
          break;
          
        case 'complete_turn':
          await this.handleCompleteTurn(clientId);
          break;
          
        default:
          console.log(`Unknown message type: ${message.type}`);
      }
    } catch (error) {
      console.error('Error parsing message:', error);
      this.sendError(clientId, 'Invalid message format');
    }
  }

  async handleAudioData(clientId, message) {
    try {
      const audioData = message.data;
      const mimeType = message.mimeType || 'audio/pcm';
      
      console.log(`📥 Received audio data from client ${clientId}`);
      await this.geminiService.processAudio(audioData, mimeType);
      
    } catch (error) {
      console.error('Error handling audio data:', error);
      this.sendError(clientId, 'Audio processing failed');
    }
  }

  async startConversation(clientId) {
    try {
      console.log(`🎤 Starting conversation for client ${clientId}`);
      await this.geminiService.startSession(clientId);
      
      this.sendToClient(clientId, {
        type: 'conversation_started',
        message: 'Connected to Gemini Live API - Ready to chat!'
      });
    } catch (error) {
      console.error('Error starting conversation:', error);
      this.sendError(clientId, 'Failed to start conversation with Gemini');
    }
  }

  async endConversation(clientId) {
    try {
      console.log(`🛑 Ending conversation for client ${clientId}`);
      await this.geminiService.endSession(clientId);
      
      this.sendToClient(clientId, {
        type: 'conversation_ended',
        message: 'Conversation ended'
      });
    } catch (error) {
      console.error('Error ending conversation:', error);
      this.sendError(clientId, 'Error ending conversation');
    }
  }

  async handleInterrupt(clientId) {
    await this.geminiService.interrupt();
    
    this.sendToClient(clientId, {
      type: 'interrupted',
      message: 'AI speech interrupted'
    });
  }

  async handleTextInput(clientId, message) {
    try {
      const text = message.text;
      console.log(`📝 Received text input from client ${clientId}: ${text}`);
      
      await this.geminiService.sendText(text);
      
    } catch (error) {
      console.error('Error handling text input:', error);
      this.sendError(clientId, 'Text processing failed');
    }
  }

  async handleCompleteTurn(clientId) {
    try {
      console.log(`✅ Completing turn for client ${clientId}`);
      await this.geminiService.completeTurn();
      
    } catch (error) {
      console.error('Error completing turn:', error);
      this.sendError(clientId, 'Failed to complete turn');
    }
  }

  sendToClient(clientId, data) {
    const client = this.clients.get(clientId);
    if (client && client.isActive && client.ws.readyState === client.ws.OPEN) {
      client.ws.send(JSON.stringify(data));
    }
  }

  sendError(clientId, message) {
    this.sendToClient(clientId, {
      type: 'error',
      message: message
    });
  }

  broadcastToClients(data) {
    this.clients.forEach((client, clientId) => {
      if (client.isActive && client.ws.readyState === client.ws.OPEN) {
        this.sendToClient(clientId, data);
      }
    });
  }

  handleClientDisconnect(clientId) {
    if (this.clients.has(clientId)) {
      const client = this.clients.get(clientId);
      client.isActive = false;
      this.clients.delete(clientId);
      
      this.geminiService.cleanup(clientId);
      console.log(`🔌 Client ${clientId} disconnected. Total clients: ${this.clients.size}`);
    }
  }

  startHealthCheck() {
    setInterval(() => {
      this.clients.forEach((client, clientId) => {
        if (client.ws.readyState === client.ws.OPEN) {
          client.ws.ping();
        } else {
          this.handleClientDisconnect(clientId);
        }
      });
    }, 30000);
  }

  getActiveClients() {
    return Array.from(this.clients.values()).filter(client => client.isActive);
  }
}

module.exports = WebSocketServer;