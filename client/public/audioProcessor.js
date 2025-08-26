class AudioProcessor {
    constructor() {
        this.audioContext = null;
        this.mediaStream = null;
        this.mediaRecorder = null;
        this.analyser = null;
        this.microphone = null;
        this.processor = null;
        this.isRecording = false;
        this.isInitialized = false;
        this.volume = 0.8;
        
        // Audio configuration
        this.sampleRate = 16000; // Gemini Live API prefers 16kHz
        this.bufferSize = 4096;
        this.channels = 1; // Mono audio
        
        // Recording chunks for fallback
        this.recordedChunks = [];
        this.eventHandlers = {};
        
        // Audio playback
        this.currentAudio = null;
        this.audioQueue = [];
        this.isPlaying = false;
        
        // Voice Activity Detection (VAD)
        this.vadEnabled = true;
        this.silenceThreshold = 0.01; // Adjust based on testing
        this.silenceDuration = 2000; // 2 seconds of silence to auto-stop
        this.minSpeechDuration = 500; // Minimum 0.5 seconds of speech before allowing auto-stop
        this.silenceStart = null;
        this.speechStart = null;
        this.lastAudioLevel = 0;
        this.vadCheckInterval = null;
        this.isSpeechDetected = false;
    }

    // Event handling
    on(event, handler) {
        if (!this.eventHandlers[event]) {
            this.eventHandlers[event] = [];
        }
        this.eventHandlers[event].push(handler);
    }

    emit(event, data) {
        if (this.eventHandlers[event]) {
            this.eventHandlers[event].forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    console.error(`Error in audio event handler for ${event}:`, error);
                }
            });
        }
    }

    // Initialize audio system
    async initialize() {
        if (this.isInitialized) {
            return true;
        }

        try {
            console.log('🎤 Initializing audio system...');

            // Check for Web Audio API support
            if (!window.AudioContext && !window.webkitAudioContext) {
                throw new Error('Web Audio API is not supported in this browser');
            }

            // Request microphone permissions
            await this.requestMicrophonePermission();
            
            // Initialize audio context
            await this.initializeAudioContext();
            
            // Set up audio processing
            await this.setupAudioProcessing();
            
            this.isInitialized = true;
            console.log('✅ Audio system initialized successfully');
            this.emit('initialized');
            
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize audio system:', error);
            this.emit('error', { type: 'initialization', error });
            throw error;
        }
    }

    async requestMicrophonePermission() {
        console.log('🎤 Requesting microphone permission...');
        
        try {
            this.mediaStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    sampleRate: this.sampleRate,
                    channelCount: this.channels,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });
            
            console.log('✅ Microphone permission granted');
            return this.mediaStream;
        } catch (error) {
            console.error('❌ Microphone permission denied:', error);
            throw new Error('Microphone access denied. Please allow microphone access and try again.');
        }
    }

    async initializeAudioContext() {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        this.audioContext = new AudioContextClass();
        
        // Resume audio context if suspended (required by some browsers)
        if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }
        
        console.log(`🔊 Audio context initialized (Sample rate: ${this.audioContext.sampleRate}Hz)`);
    }

    async setupAudioProcessing() {
        if (!this.mediaStream || !this.audioContext) {
            throw new Error('Media stream or audio context not initialized');
        }

        // Create microphone source
        this.microphone = this.audioContext.createMediaStreamSource(this.mediaStream);
        
        // Create analyser for visualization
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.8;
        
        // Connect microphone to analyser
        this.microphone.connect(this.analyser);
        
        // Set up MediaRecorder for audio capture
        this.setupMediaRecorder();
        
        console.log('🎵 Audio processing pipeline established');
    }

    setupMediaRecorder() {
        try {
            // Try to use MediaRecorder with preferred format
            const options = {
                mimeType: 'audio/webm;codecs=opus',
                audioBitsPerSecond: 16000
            };
            
            // Fallback to default if preferred format not supported
            if (!MediaRecorder.isTypeSupported(options.mimeType)) {
                options.mimeType = 'audio/webm';
            }
            
            this.mediaRecorder = new MediaRecorder(this.mediaStream, options);
            
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.recordedChunks.push(event.data);
                    this.processAudioChunk(event.data);
                }
            };
            
            this.mediaRecorder.onstart = () => {
                console.log('🔴 Recording started');
                this.emit('recordingStarted');
            };
            
            this.mediaRecorder.onstop = () => {
                console.log('⏹️ Recording stopped');
                this.emit('recordingStopped');
            };
            
            this.mediaRecorder.onerror = (error) => {
                console.error('MediaRecorder error:', error);
                this.emit('error', { type: 'recording', error });
            };
            
        } catch (error) {
            console.error('Failed to setup MediaRecorder:', error);
            throw error;
        }
    }

    // Recording control
    async startRecording() {
        if (!this.isInitialized) {
            await this.initialize();
        }
        
        if (this.isRecording) {
            console.warn('Recording already in progress');
            return;
        }

        try {
            // Resume audio context if needed
            if (this.audioContext.state === 'suspended') {
                await this.audioContext.resume();
            }
            
            // Clear previous chunks
            this.recordedChunks = [];
            
            // Start recording
            this.mediaRecorder.start(100); // Capture data every 100ms
            this.isRecording = true;
            
            // Start audio level monitoring for visualization
            this.startAudioLevelMonitoring();
            
            console.log('🎤 Started recording audio');
        } catch (error) {
            console.error('Failed to start recording:', error);
            this.emit('error', { type: 'start_recording', error });
        }
    }

    stopRecording() {
        if (!this.isRecording) {
            return;
        }

        try {
            this.mediaRecorder.stop();
            this.isRecording = false;
            this.stopAudioLevelMonitoring();
            
            console.log('⏹️ Stopped recording audio');
        } catch (error) {
            console.error('Failed to stop recording:', error);
            this.emit('error', { type: 'stop_recording', error });
        }
    }

    // Audio chunk processing
    async processAudioChunk(chunk) {
        try {
            // Convert blob to array buffer
            const arrayBuffer = await chunk.arrayBuffer();
            
            // Convert to base64 for WebSocket transmission
            const base64Data = await this.arrayBufferToBase64(arrayBuffer);
            
            // Emit audio data for transmission
            this.emit('audioData', {
                data: base64Data,
                mimeType: chunk.type || 'audio/webm',
                size: arrayBuffer.byteLength
            });
            
        } catch (error) {
            console.error('Failed to process audio chunk:', error);
            this.emit('error', { type: 'chunk_processing', error });
        }
    }

    // Audio playback
    async playAudio(audioData) {
        try {
            console.log('🔊 Playing AI audio response');
            
            if (this.currentAudio && !this.currentAudio.ended) {
                this.currentAudio.pause();
            }
            
            // Decode base64 audio data
            let audioBlob;
            if (typeof audioData === 'string') {
                // Base64 encoded audio
                const binaryString = atob(audioData);
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                audioBlob = new Blob([bytes], { type: 'audio/mpeg' });
            } else if (audioData.data) {
                // Structured audio response
                const binaryString = atob(audioData.data);
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                audioBlob = new Blob([bytes], { type: audioData.mimeType || 'audio/mpeg' });
            }
            
            // Create audio URL and play
            const audioUrl = URL.createObjectURL(audioBlob);
            this.currentAudio = new Audio(audioUrl);
            this.currentAudio.volume = this.volume;
            
            this.currentAudio.onplay = () => {
                this.isPlaying = true;
                this.emit('playbackStarted');
            };
            
            this.currentAudio.onended = () => {
                this.isPlaying = false;
                URL.revokeObjectURL(audioUrl);
                this.emit('playbackEnded');
            };
            
            this.currentAudio.onerror = (error) => {
                this.isPlaying = false;
                URL.revokeObjectURL(audioUrl);
                console.error('Audio playback error:', error);
                this.emit('error', { type: 'playback', error });
            };
            
            await this.currentAudio.play();
            
        } catch (error) {
            console.error('Failed to play audio:', error);
            this.emit('error', { type: 'playback', error });
        }
    }

    stopPlayback() {
        if (this.currentAudio && !this.currentAudio.ended) {
            this.currentAudio.pause();
            this.currentAudio.currentTime = 0;
            this.isPlaying = false;
            this.emit('playbackStopped');
        }
    }

    // Audio visualization with VAD
    startAudioLevelMonitoring() {
        if (!this.analyser) return;
        
        const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
        
        const updateLevel = () => {
            if (!this.isRecording) return;
            
            this.analyser.getByteFrequencyData(dataArray);
            
            // Calculate average audio level
            const average = dataArray.reduce((sum, value) => sum + value, 0) / dataArray.length;
            const normalizedLevel = average / 255;
            
            this.lastAudioLevel = normalizedLevel;
            
            // Voice Activity Detection
            if (this.vadEnabled) {
                this.processVoiceActivity(normalizedLevel);
            }
            
            this.emit('audioLevel', normalizedLevel);
            
            requestAnimationFrame(updateLevel);
        };
        
        updateLevel();
    }

    // Voice Activity Detection Algorithm
    processVoiceActivity(audioLevel) {
        const now = Date.now();
        const isSpeaking = audioLevel > this.silenceThreshold;
        
        // Debug audio levels every 500ms
        if (now % 500 < 50) {
            console.log(`🎵 Audio level: ${audioLevel.toFixed(4)}, threshold: ${this.silenceThreshold}, speaking: ${isSpeaking}`);
        }
        
        if (isSpeaking) {
            // Speech detected
            if (!this.isSpeechDetected) {
                this.isSpeechDetected = true;
                this.speechStart = now;
                this.silenceStart = null;
                console.log('🎤 Speech detected, level:', audioLevel.toFixed(4));
                this.emit('speechStart');
            }
        } else {
            // Silence detected
            if (this.isSpeechDetected && !this.silenceStart) {
                this.silenceStart = now;
                console.log(`🤫 Silence detected (level: ${audioLevel.toFixed(4)}), monitoring...`);
            }
            
            // Check if silence duration exceeded
            if (this.silenceStart && (now - this.silenceStart) >= this.silenceDuration) {
                // Ensure we had enough speech before auto-stopping
                const speechDuration = this.silenceStart - (this.speechStart || now);
                
                console.log(`📊 Speech duration: ${speechDuration}ms, min required: ${this.minSpeechDuration}ms`);
                
                if (speechDuration >= this.minSpeechDuration) {
                    console.log(`🛑 Auto-stopping after ${speechDuration}ms of speech and ${now - this.silenceStart}ms of silence`);
                    this.handleAutoStop();
                } else {
                    console.log(`🔄 Speech too short (${speechDuration}ms), need ${this.minSpeechDuration}ms - continuing to monitor`);
                    // Don't reset completely - just extend the silence period
                    this.silenceStart = now; // Reset silence timer but keep speech detection active
                }
            }
        }
    }

    handleAutoStop() {
        // Reset VAD state for next detection cycle
        this.isSpeechDetected = false;
        this.silenceStart = null;
        this.speechStart = null;
        
        // Emit auto-stop event (but keep recording active)
        console.log('🎯 VAD triggered turn completion (keeping recording active)');
        this.emit('autoStop');
    }

    // Enable/disable VAD
    setVADEnabled(enabled) {
        this.vadEnabled = enabled;
        console.log(`🎛️ VAD ${enabled ? 'enabled' : 'disabled'}`);
    }

    // Configure VAD parameters
    configureVAD(options = {}) {
        this.silenceThreshold = options.silenceThreshold || this.silenceThreshold;
        this.silenceDuration = options.silenceDuration || this.silenceDuration;
        this.minSpeechDuration = options.minSpeechDuration || this.minSpeechDuration;
        
        console.log('🎛️ VAD configured:', {
            silenceThreshold: this.silenceThreshold,
            silenceDuration: this.silenceDuration,
            minSpeechDuration: this.minSpeechDuration
        });
    }

    stopAudioLevelMonitoring() {
        // Audio level monitoring stops automatically when isRecording becomes false
    }

    // Utility methods
    async arrayBufferToBase64(buffer) {
        return new Promise((resolve) => {
            const blob = new Blob([buffer]);
            const reader = new FileReader();
            reader.onload = () => {
                const base64 = reader.result.split(',')[1];
                resolve(base64);
            };
            reader.readAsDataURL(blob);
        });
    }

    setVolume(volume) {
        this.volume = Math.max(0, Math.min(1, volume));
        if (this.currentAudio) {
            this.currentAudio.volume = this.volume;
        }
    }

    // Cleanup
    cleanup() {
        console.log('🧹 Cleaning up audio resources');
        
        this.stopRecording();
        this.stopPlayback();
        
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(track => track.stop());
        }
        
        if (this.audioContext && this.audioContext.state !== 'closed') {
            this.audioContext.close();
        }
        
        this.isInitialized = false;
        this.isRecording = false;
        this.isPlaying = false;
        
        this.emit('cleanup');
    }

    // Status getters
    getStatus() {
        return {
            isInitialized: this.isInitialized,
            isRecording: this.isRecording,
            isPlaying: this.isPlaying,
            volume: this.volume,
            audioContextState: this.audioContext ? this.audioContext.state : 'not-initialized',
            mediaStreamActive: this.mediaStream ? this.mediaStream.active : false
        };
    }

    getAudioLevel() {
        if (!this.analyser || !this.isRecording) return 0;
        
        const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
        this.analyser.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((sum, value) => sum + value, 0) / dataArray.length;
        return average / 255;
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AudioProcessor;
}