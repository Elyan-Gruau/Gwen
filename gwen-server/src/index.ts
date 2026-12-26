import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { UserService } from './features/auth/services/UserService.js';
import { UserFactionDeckService } from './features/auth/services/UserFactionDeckService.js';
import { GameService } from './features/game/services/GameService.js';
import { authenticateSocket } from './config/authentication.js';
import { environment } from './config/environment.js';
import { connectDatabase } from './persistence/connectDatabase.js';
import { initializeMatchmaking } from './features/matchmaking/utils/MatchmakingHelper.js';
import { GameplayGateway } from './features/game/gateways/GameplayGateway.js';

const { corsOrigin, port } = environment;
const app = createApp(corsOrigin);
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
});

// WebSockets setup
app.locals.io = io;
io.use(authenticateSocket);

// Initialize the database and start server
async function startServer() {
  try {
    await connectDatabase(environment);

    // Initialize services
    const userService = new UserService();
    const userFactionDeckService = new UserFactionDeckService();
    const gameService = new GameService();

    // Initialize matchmaking system
    initializeMatchmaking(io, userService, gameService, userFactionDeckService);

    // Initialize gameplay system
    new GameplayGateway(io);

    httpServer.listen(port, () => {
      console.log(`Server started on port ${port}`);
      console.log(`CORS origin: ${corsOrigin}`);
    });
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
}

void startServer();
