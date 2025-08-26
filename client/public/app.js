class VoiceChatApp {
    constructor() {
        // Core components
        this.wsClient = new WebSocketClient();
        this.audioProcessor = new AudioProcessor();
        
        // UI elements
        this.micButton = null;
        this.connectionStatus = null;
        this.connectionText = null;
        this.conversationArea = null;
        this.recordingIndicator = null;
        this.aiSpeakingIndicator = null;
        this.audioVisualizer = null;
        this.volumeSlider = null;
        this.clearBtn = null;
        this.errorMessage = null;
        this.errorText = null;
        this.errorClose = null;
        
        // State
        this.isConversationActive = false;
        this.isRecording = false;
        this.isAISpeaking = false;
        this.isProcessing = false;
        this.audioLevelAnimation = null;
        
        // VAD configuration - more reliable with background noise
        this.vadConfig = {
            silenceThreshold: 0.10,  // Well above background noise (was seeing 0.09+ spikes)
            silenceDuration: 2500,   // 2.5 seconds to be more reliable
            minSpeechDuration: 200   // Lower minimum - just need some speech detected
        };

        // Initialize when DOM is ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.initialize());
        } else {
            this.initialize();
        }
    }

    async initialize() {
        console.log('🚀 Initializing Voice Chat App');
        
        try {
            // Get UI elements
            this.initializeUIElements();
            
            // Set up event listeners
            this.setupEventListeners();
            
            // Initialize WebSocket connection
            await this.connectToServer();
            
            console.log('✅ Voice Chat App initialized successfully');
        } catch (error) {
            console.error('❌ Failed to initialize app:', error);
            this.showError('Failed to initialize the application. Please refresh the page.');
        }
    }

    initializeUIElements() {
        this.micButton = document.getElementById('micButton');
        this.connectionStatus = document.getElementById('connectionStatus');
        this.connectionText = document.getElementById('connectionText');
        this.conversationArea = document.getElementById('conversationArea');
        this.recordingIndicator = document.getElementById('recordingIndicator');
        this.aiSpeakingIndicator = document.getElementById('aiSpeakingIndicator');
        this.audioVisualizer = document.getElementById('audioVisualizer');
        this.volumeSlider = document.getElementById('volumeSlider');
        this.clearBtn = document.getElementById('clearBtn');
        this.errorMessage = document.getElementById('errorMessage');
        this.errorText = document.getElementById('errorText');
        this.errorClose = document.getElementById('errorClose');
        
        // Validate all elements exist
        const requiredElements = [
            'micButton', 'connectionStatus', 'connectionText', 'conversationArea',
            'recordingIndicator', 'aiSpeakingIndicator', 'audioVisualizer',
            'volumeSlider', 'clearBtn', 'errorMessage', 'errorText', 'errorClose'
        ];
        
        const missingElements = requiredElements.filter(id => !this[id]);
        if (missingElements.length > 0) {
            throw new Error(`Missing UI elements: ${missingElements.join(', ')}`);
        }
    }

    setupEventListeners() {
        // Microphone button
        this.micButton.addEventListener('click', () => this.toggleRecording());
        
        // Clear chat button
        this.clearBtn.addEventListener('click', () => this.clearConversation());
        
        // Volume control
        this.volumeSlider.addEventListener('input', (e) => {
            const volume = e.target.value / 100;
            this.audioProcessor.setVolume(volume);
        });
        
        // Error message close
        this.errorClose.addEventListener('click', () => this.hideError());
        
        // WebSocket events
        this.setupWebSocketEvents();
        
        // Audio processor events
        this.setupAudioProcessorEvents();
        
        // Keyboard shortcuts (Space bar now toggles continuous mode)
        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space' && !e.repeat && e.target.tagName !== 'INPUT') {
                e.preventDefault();
                this.toggleRecording();
            }
        });
    }

    setupWebSocketEvents() {
        this.wsClient.on('connecting', () => {
            this.updateConnectionStatus('connecting', 'Connecting...');
        });
        
        this.wsClient.on('connected', () => {
            this.updateConnectionStatus('connected', 'Connected');
        });
        
        this.wsClient.on('disconnected', () => {
            this.updateConnectionStatus('disconnected', 'Disconnected');
            this.isConversationActive = false;
            this.updateUIState();
        });
        
        this.wsClient.on('clientId', (clientId) => {
            console.log(`🆔 Received client ID: ${clientId}`);
        });
        
        this.wsClient.on('conversationStarted', (message) => {
            this.isConversationActive = true;
            this.addMessageToChat('system', message.message);
            this.updateUIState();
        });
        
        this.wsClient.on('conversationEnded', (message) => {
            this.isConversationActive = false;
            this.addMessageToChat('system', message.message);
            this.updateUIState();
        });
        
        this.wsClient.on('audioResponse', (audioData) => {
            this.handleAudioResponse(audioData);
        });
        
        this.wsClient.on('textResponse', (text) => {
            this.addMessageToChat('ai', text);
        });
        
        this.wsClient.on('interrupted', (message) => {
            this.addMessageToChat('system', message.message);
            this.setAISpeaking(false);
        });
        
        this.wsClient.on('serverError', (error) => {
            this.showError(`Server error: ${error.message}`);
        });
        
        this.wsClient.on('error', (error) => {
            console.error('WebSocket error:', error);
            this.showError('Connection error occurred. Attempting to reconnect...');
        });
    }

    setupAudioProcessorEvents() {
        this.audioProcessor.on('initialized', () => {
            console.log('🎤 Audio processor initialized');
        });
        
        this.audioProcessor.on('recordingStarted', () => {
            this.setRecording(true);
        });
        
        this.audioProcessor.on('recordingStopped', () => {
            this.setRecording(false);
        });
        
        this.audioProcessor.on('audioData', (data) => {
            if (this.wsClient.isConnected) {
                this.wsClient.sendAudio(data.data, data.mimeType);
            }
        });
        
        this.audioProcessor.on('audioLevel', (level) => {
            this.updateAudioVisualization(level);
        });
        
        this.audioProcessor.on('playbackStarted', () => {
            this.setAISpeaking(true);
        });
        
        this.audioProcessor.on('playbackEnded', () => {
            this.setAISpeaking(false);
        });
        
        // Voice Activity Detection events
        this.audioProcessor.on('speechStart', () => {
            console.log('🎤 Speech started');
            this.addMessageToChat('system', 'Listening...');
        });
        
        this.audioProcessor.on('autoStop', () => {
            console.log('🛑 Auto-stop triggered by VAD');
            this.handleAutoStop();
        });
        
        this.audioProcessor.on('error', (error) => {
            console.error('Audio processor error:', error);
            this.showError(`Audio error: ${error.error.message || 'Unknown audio error'}`);
        });
    }

    // Connection management
    async connectToServer() {
        try {
            await this.wsClient.connect();
        } catch (error) {
            console.error('Failed to connect to server:', error);
            this.showError('Failed to connect to server. Please check if the server is running.');
        }
    }

    // Recording control - now toggles continuous conversation mode
    async toggleRecording() {
        if (this.isRecording) {
            // Stop continuous conversation mode
            await this.stopRecording();
            this.addMessageToChat('system', 'Conversation paused. Click microphone to resume.');
        } else {
            // Start continuous conversation mode
            await this.startRecording();
            this.addMessageToChat('system', 'Continuous conversation started. Speak naturally, I\'ll detect when you\'re done.');
        }
    }

    async startRecording() {
        if (!this.wsClient.isConnected) {
            this.showError('Not connected to server. Please wait for connection.');
            return;
        }

        try {
            // Start conversation if not active and wait for confirmation
            if (!this.isConversationActive) {
                console.log('🔄 Starting conversation, waiting for confirmation...');
                this.addMessageToChat('system', 'Starting conversation with AI...');
                
                this.wsClient.startConversation();
                
                // Wait for conversation_started before proceeding
                await this.waitForConversationStart();
                console.log('✅ Conversation confirmed, ready to record');
            }
            
            // Initialize audio if needed
            if (!this.audioProcessor.isInitialized) {
                await this.audioProcessor.initialize();
                // Configure VAD with our settings
                this.audioProcessor.configureVAD(this.vadConfig);
            }
            
            // Start recording
            await this.audioProcessor.startRecording();
            
        } catch (error) {
            console.error('Failed to start recording:', error);
            this.showError('Failed to start recording. Please check microphone permissions.');
        }
    }

    waitForConversationStart() {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Conversation start timeout'));
            }, 10000); // 10 seconds timeout

            const conversationStartHandler = () => {
                clearTimeout(timeout);
                this.wsClient.off('conversationStarted', conversationStartHandler);
                resolve();
            };

            this.wsClient.on('conversationStarted', conversationStartHandler);
        });
    }

    async stopRecording() {
        try {
            this.audioProcessor.stopRecording();
            
            // Signal turn completion to Gemini
            if (this.wsClient.isConnected && this.isConversationActive) {
                console.log('🏁 Signaling turn completion to Gemini');
                this.wsClient.completeTurn();
            }
        } catch (error) {
            console.error('Failed to stop recording:', error);
        }
    }

    async handleAutoStop() {
        try {
            console.log('🎯 Handling VAD auto-stop');
            
            // Set processing state
            this.setProcessing(true);
            this.addMessageToChat('system', 'Processing your message...');
            
            // Signal turn completion to Gemini
            if (this.wsClient.isConnected && this.isConversationActive) {
                console.log('🏁 Auto-signaling turn completion to Gemini');
                this.wsClient.completeTurn();
            }
            
            // Keep recording active for continuous conversation
            // Processing state will be cleared when AI responds or after timeout
            setTimeout(() => {
                if (this.isProcessing) {
                    this.setProcessing(false);
                    console.log('⏰ Processing timeout - ready for next input');
                }
            }, 10000); // 10 second timeout
            
        } catch (error) {
            console.error('Failed to handle auto-stop:', error);
            this.setProcessing(false);
            this.showError('Failed to process your message.');
        }
    }

    // Audio response handling
    async handleAudioResponse(audioData) {
        try {
            // Clear processing state when AI responds
            this.setProcessing(false);
            await this.audioProcessor.playAudio(audioData);
        } catch (error) {
            console.error('Failed to play audio response:', error);
            this.setProcessing(false);
            this.showError('Failed to play AI response audio.');
        }
    }

    // UI State Management
    updateConnectionStatus(status, text) {
        this.connectionStatus.className = `status-indicator ${status}`;
        this.connectionText.textContent = text;
    }

    setRecording(isRecording) {
        this.isRecording = isRecording;
        this.updateUIState();
    }

    setAISpeaking(isAISpeaking) {
        this.isAISpeaking = isAISpeaking;
        this.updateUIState();
    }

    updateUIState() {
        // Microphone button states
        this.micButton.classList.toggle('recording', this.isRecording && !this.isProcessing);
        this.micButton.classList.toggle('processing', this.isProcessing);
        this.micButton.classList.toggle('disabled', !this.wsClient.isConnected);
        
        // Recording indicator
        this.recordingIndicator.classList.toggle('active', this.isRecording && !this.isProcessing);
        
        // AI speaking indicator
        this.aiSpeakingIndicator.classList.toggle('active', this.isAISpeaking);
        
        // Audio visualizer
        this.audioVisualizer.classList.toggle('active', this.isRecording);
    }

    setProcessing(isProcessing) {
        this.isProcessing = isProcessing;
        this.updateUIState();
    }

    updateAudioVisualization(level) {
        // Update wave bars based on audio level
        const waveBars = this.audioVisualizer.querySelectorAll('.wave-bar');
        waveBars.forEach((bar, index) => {
            const height = Math.max(10, level * 40 * (0.5 + Math.random() * 0.5));
            bar.style.height = `${height}px`;
        });
    }

    // Chat management
    addMessageToChat(type, message) {
        const messageElement = document.createElement('div');
        messageElement.className = `chat-message ${type}`;
        
        const messageContent = document.createElement('span');
        messageContent.textContent = message;
        messageElement.appendChild(messageContent);
        
        // Add timestamp for non-system messages
        if (type !== 'system') {
            const timestamp = document.createElement('small');
            timestamp.className = 'timestamp';
            timestamp.textContent = new Date().toLocaleTimeString();
            messageElement.appendChild(timestamp);
        }
        
        this.conversationArea.appendChild(messageElement);
        
        // Scroll to bottom
        this.conversationArea.scrollTop = this.conversationArea.scrollHeight;
    }

    clearConversation() {
        // Clear all messages except system welcome message
        const messages = this.conversationArea.querySelectorAll('.chat-message:not(.system):not(:first-child)');
        messages.forEach(message => message.remove());
    }

    // Error handling
    showError(message) {
        this.errorText.textContent = message;
        this.errorMessage.classList.add('show');
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            this.hideError();
        }, 5000);
    }

    hideError() {
        this.errorMessage.classList.remove('show');
    }

    // Cleanup
    cleanup() {
        console.log('🧹 Cleaning up Voice Chat App');
        
        if (this.audioLevelAnimation) {
            cancelAnimationFrame(this.audioLevelAnimation);
        }
        
        this.audioProcessor.cleanup();
        this.wsClient.disconnect();
    }

    // Status getters
    getStatus() {
        return {
            wsClient: this.wsClient.getConnectionStatus(),
            audioProcessor: this.audioProcessor.getStatus(),
            isConversationActive: this.isConversationActive,
            isRecording: this.isRecording,
            isAISpeaking: this.isAISpeaking
        };
    }
}

// Initialize the app
let app;

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (app) {
        app.cleanup();
    }
});

// Start the application
document.addEventListener('DOMContentLoaded', () => {
    app = new VoiceChatApp();
});

// Export for debugging
if (typeof window !== 'undefined') {
    window.VoiceChatApp = VoiceChatApp;
    window.getAppStatus = () => app ? app.getStatus() : null;
}