import { Server } from "socket.io";
let io;

export const initWebSocket = (httpServer) => {
  console.log("Initializing WebSocket...");

  io = new Server(httpServer, {
    cors: { origin: "*" },
  });

  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.emit("connection_success", {
      status: "connected",
      message: "connection set hai!",
    });

    // Join Room Logic
    socket.on("join_session", (data) => {
      const { sessionId, type } = data;
      if (!sessionId) return console.log("No sessionId provided");

      socket.join(sessionId);
      console.log(
        `Socket ${socket.id} joined room: ${sessionId} | Type: ${type || "Standard"}`,
      );
    });

    // Disconnect Logic
    // Note: 'disconnect' event data nahi bheta, sirf reason bheta hai.
    socket.on("disconnecting", () => {
      console.log(`Socket ${socket.id} is leaving rooms:`, socket.rooms);
    });

    socket.on("disconnect", (reason) => {
      console.log(`Client disconnected. Reason: ${reason}`);
    });
    socket.on("leave_session", (data) => {
      console.log(` Client leaving room: ${data.sessionId}`);
      socket.leave(data.sessionId); // Socket ko room se bahar nikalo
    });
  });

  return io;
};

// Targeted Emit Function
export const emitToSession = (sessionId, event, data) => {
  if (io) {
    console.log(`Emitting [${data.phase} ${event}] to room [${sessionId}]`);
    io.to(sessionId).emit(event, { ...data, sessionId });
  } else {
    console.log("IO not initialized!");
  }
};
