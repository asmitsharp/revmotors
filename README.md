# Real-Time Voice Chatbot with Gemini Live API

A real-time voice chatbot application using Google's Gemini Live API with server-to-server architecture for low-latency voice conversations.

## 🏗️ Architecture

```
┌─────────────────┐    WebSocket     ┌─────────────────┐    Server-to-Server    ┌─────────────────┐
│                 │ ◄──────────────► │                 │ ◄────────────────────► │                 │
│  Client (Web)   │                  │  Express Server │                        │  Gemini Live    │
│  - UI           │                  │  - WebSocket    │                        │  API            │
│  - Audio Stream │                  │  - Audio Proc   │                        │                 │
└─────────────────┘                  └─────────────────┘                        └─────────────────┘
```

### Key Features
- **Real-time voice conversation** with 1-2 second latency
- **User interruption handling** - stop AI mid-speech
- **Server-to-server** Gemini Live API integration
- **WebSocket-based** real-time audio streaming
- **Clean, simple UI** with microphone controls

## 📁 Project Structure

```
revmotors/
├── server/                    # Backend Express server
│   ├── src/
│   │   ├── services/         # Core business logic
│   │   │   ├── websocketServer.js
│   │   │   └── geminiService.js
│   │   ├── controllers/      # Request handlers
│   │   ├── routes/          # API routes
│   │   ├── middleware/      # Express middleware
│   │   ├── utils/           # Utility functions
│   │   └── server.js        # Main server file
│   ├── package.json
│   ├── .env.example
│   └── .gitignore
├── client/                   # Frontend client
│   ├── src/
│   │   ├── components/      # UI components
│   │   ├── services/        # Client services
│   │   └── utils/           # Client utilities
│   ├── public/              # Static assets
│   ├── package.json
│   └── .gitignore
├── docs/                    # Documentation
└── README.md
```

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- Google Cloud Account with Gemini API access
- Google API Key for Gemini Live API

### 1. Clone and Setup

```bash
# Navigate to project directory
cd revmotors

# Install server dependencies
cd server
npm install

# Install client dependencies  
cd ../client
npm install
```

### 2. Environment Configuration

```bash
# Copy environment template
cd ../server
cp .env.example .env
```

Edit `.env` file with your credentials:

```bash
# Server Configuration
PORT=8080
CLIENT_URL=http://localhost:3000

# Google Gemini API Configuration
GOOGLE_API_KEY=your_actual_api_key_here
GEMINI_MODEL=gemini-2.0-flash-live-001

# For production, use:
# GEMINI_MODEL=gemini-2.5-flash-preview-native-audio-dialog
```

### 3. Start Development Servers

**Terminal 1 - Backend Server:**
```bash
cd server
npm run dev
```

**Terminal 2 - Frontend Client:**
```bash
cd client  
npm run dev
```

### 4. Access Application

- Frontend: http://localhost:3000
- Backend API: http://localhost:8080
- WebSocket: ws://localhost:8080/ws
- Health Check: http://localhost:8080/health

## 🔧 API Endpoints

### HTTP Endpoints
- `GET /health` - Server health check
- `GET /api/status` - Server status and Gemini connection

### WebSocket Events

**Client → Server:**
- `start_conversation` - Initialize voice session
- `audio_data` - Send audio data for processing  
- `interrupt` - Stop AI speech mid-conversation
- `end_conversation` - End voice session

**Server → Client:**
- `connection` - Connection established
- `conversation_started` - Session ready
- `audio_response` - AI voice response
- `interrupted` - AI speech stopped
- `conversation_ended` - Session terminated
- `error` - Error message

## 🛠️ Development

### Server Scripts
```bash
npm run dev      # Start with nodemon (auto-reload)
npm start        # Start production server
npm test         # Run tests
```

### Client Scripts  
```bash
npm run dev      # Start webpack dev server
npm run build    # Build for production
npm start        # Serve built files
```

## 🔐 Security Considerations

- API keys stored in environment variables only
- CORS configured for specific client origins
- Helmet.js for security headers
- WebSocket connection validation
- Client session management

## 📊 Models

**Development:**
- Model: `gemini-2.0-flash-live-001`
- Features: Fast response, lower accuracy

**Production:**  
- Model: `gemini-2.5-flash-preview-native-audio-dialog`
- Features: Higher quality, native audio processing

## 🚨 Current Status

This is the **foundation phase** with:

✅ **Completed:**
- Project structure created
- Express server with WebSocket support  
- Environment configuration
- Basic service architecture
- Package dependencies configured

🔄 **Next Phase - Implementation:**
- Gemini Live API integration
- Audio processing pipeline
- Client-side UI development
- Real-time audio streaming
- User interruption handling

## 📝 Next Steps

1. **Implement Gemini Live API Integration**
   - Set up authentication
   - Configure audio streaming
   - Handle real-time responses

2. **Build Client Interface**
   - Microphone controls
   - Audio visualization
   - Connection status display

3. **Audio Pipeline**
   - WebRTC audio capture
   - Audio format conversion
   - Real-time streaming

4. **Testing & Optimization**
   - Latency optimization
   - Error handling
   - Performance testing

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.