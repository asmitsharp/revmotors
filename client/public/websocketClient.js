class WebSocketClient {
    constructor() {
        this.ws = null;
        this.isConnected = false;
        this.isConnecting = false;
        this.clientId = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000;
        this.messageQueue = [];
        this.eventHandlers = {};
        
        // Server configuration
        this.serverUrl = 'ws://localhost:8080/ws';
        this.heartbeatInterval = null;
        this.connectionTimeout = null;
    }

    // Event handling
    on(event, handler) {
        if (!this.eventHandlers[event]) {
            this.eventHandlers[event] = [];
        }
        this.eventHandlers[event].push(handler);
    }

    off(event, handler) {
        if (this.eventHandlers[event]) {
            const index = this.eventHandlers[event].indexOf(handler);
            if (index > -1) {
                this.eventHandlers[event].splice(index, 1);
            }
        }
    }

    emit(event, data) {
        if (this.eventHandlers[event]) {
            this.eventHandlers[event].forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    console.error(`Error in event handler for ${event}:`, error);
                }
            });
        }
    }

    // Connection management
    async connect() {
        if (this.isConnected || this.isConnecting) {
            console.log('Already connected or connecting');
            return Promise.resolve();
        }

        return new Promise((resolve, reject) => {
            this.isConnecting = true;
            this.emit('connecting');

            console.log('🔄 Connecting to WebSocket server...');

            try {
                this.ws = new WebSocket(this.serverUrl);
                
                // Set connection timeout
                this.connectionTimeout = setTimeout(() => {
                    if (!this.isConnected) {
                        this.ws.close();
                        reject(new Error('Connection timeout'));
                    }
                }, 10000);

                this.ws.onopen = () => {
                    clearTimeout(this.connectionTimeout);
                    this.isConnected = true;
                    this.isConnecting = false;
                    this.reconnectAttempts = 0;
                    
                    console.log('✅ Connected to WebSocket server');
                    this.emit('connected');
                    
                    this.startHeartbeat();
                    this.processMessageQueue();
                    
                    resolve();
                };

                this.ws.onmessage = (event) => {
                    try {
                        const message = JSON.parse(event.data);
                        this.handleMessage(message);
                    } catch (error) {
                        console.error('Error parsing message:', error);
                        this.emit('error', { type: 'parse_error', error });
                    }
                };

                this.ws.onclose = (event) => {
                    clearTimeout(this.connectionTimeout);
                    this.isConnected = false;
                    this.isConnecting = false;
                    this.stopHeartbeat();
                    
                    console.log(`🔌 WebSocket connection closed: ${event.code} - ${event.reason}`);
                    this.emit('disconnected', { code: event.code, reason: event.reason });
                    
                    // Auto-reconnect if not a clean closure
                    if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
                        this.scheduleReconnect();
                    }
                };

                this.ws.onerror = (error) => {
                    clearTimeout(this.connectionTimeout);
                    console.error('❌ WebSocket error:', error);
                    this.emit('error', { type: 'connection_error', error });
                    
                    if (this.isConnecting) {
                        this.isConnecting = false;
                        reject(error);
                    }
                };

            } catch (error) {
                this.isConnecting = false;
                console.error('Failed to create WebSocket connection:', error);
                reject(error);
            }
        });
    }

    disconnect() {
        this.reconnectAttempts = this.maxReconnectAttempts; // Prevent auto-reconnect
        this.stopHeartbeat();
        
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.close(1000, 'Client disconnect');
        }
        
        this.isConnected = false;
        this.isConnecting = false;
        this.clientId = null;
        this.messageQueue = [];
    }

    // Message handling
    handleMessage(message) {
        console.log('📥 Received message:', message);

        switch (message.type) {
            case 'connection':
                this.clientId = message.clientId;
                console.log(`🆔 Client ID: ${this.clientId}`);
                this.emit('clientId', this.clientId);
                break;

            case 'conversation_started':
                this.emit('conversationStarted', message);
                break;

            case 'conversation_ended':
                this.emit('conversationEnded', message);
                break;

            case 'audio_response':
                this.emit('audioResponse', message.data);
                break;

            case 'text_response':
                this.emit('textResponse', message.text);
                break;

            case 'interrupted':
                this.emit('interrupted', message);
                break;

            case 'error':
                console.error('Server error:', message.message);
                this.emit('serverError', message);
                break;

            default:
                console.log(`Unknown message type: ${message.type}`);
                break;
        }
    }

    // Send messages
    send(message) {
        if (!this.isConnected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
            console.warn('WebSocket not connected, queueing message');
            this.messageQueue.push(message);
            return false;
        }

        try {
            this.ws.send(JSON.stringify(message));
            return true;
        } catch (error) {
            console.error('Error sending message:', error);
            this.emit('error', { type: 'send_error', error });
            return false;
        }
    }

    // Conversation control
    startConversation() {
        console.log('📤 Starting conversation');
        return this.send({ type: 'start_conversation' });
    }

    endConversation() {
        console.log('📤 Ending conversation');
        return this.send({ type: 'end_conversation' });
    }

    sendAudio(audioData, mimeType = 'audio/pcm') {
        return this.send({
            type: 'audio_data',
            data: audioData,
            mimeType: mimeType
        });
    }

    sendText(text) {
        console.log('📤 Sending text:', text);
        return this.send({
            type: 'text_input',
            text: text
        });
    }

    interrupt() {
        console.log('📤 Sending interrupt');
        return this.send({ type: 'interrupt' });
    }

    completeTurn() {
        console.log('📤 Completing user turn');
        return this.send({ type: 'complete_turn' });
    }

    // Utility methods
    processMessageQueue() {
        while (this.messageQueue.length > 0 && this.isConnected) {
            const message = this.messageQueue.shift();
            this.send(message);
        }
    }

    scheduleReconnect() {
        this.reconnectAttempts++;
        const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 30000);
        
        console.log(`🔄 Scheduling reconnect attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`);
        
        setTimeout(() => {
            if (!this.isConnected && this.reconnectAttempts <= this.maxReconnectAttempts) {
                this.connect().catch(error => {
                    console.error('Reconnect attempt failed:', error);
                    this.emit('reconnectFailed', { attempt: this.reconnectAttempts, error });
                });
            }
        }, delay);
    }

    startHeartbeat() {
        this.heartbeatInterval = setInterval(() => {
            if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
                // Send ping frame (most WebSocket implementations handle this automatically)
                try {
                    this.ws.send(JSON.stringify({ type: 'ping' }));
                } catch (error) {
                    console.warn('Failed to send heartbeat:', error);
                }
            }
        }, 30000); // 30 seconds
    }

    stopHeartbeat() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
    }

    // Status getters
    getConnectionStatus() {
        return {
            isConnected: this.isConnected,
            isConnecting: this.isConnecting,
            clientId: this.clientId,
            reconnectAttempts: this.reconnectAttempts,
            readyState: this.ws ? this.ws.readyState : null
        };
    }

    getReadyState() {
        if (!this.ws) return 'CLOSED';
        
        switch (this.ws.readyState) {
            case WebSocket.CONNECTING: return 'CONNECTING';
            case WebSocket.OPEN: return 'OPEN';
            case WebSocket.CLOSING: return 'CLOSING';
            case WebSocket.CLOSED: return 'CLOSED';
            default: return 'UNKNOWN';
        }
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = WebSocketClient;
}