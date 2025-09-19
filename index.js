const {v4: uuid} = require('uuid')

// server.js
const { Server } = require("socket.io");
const io = new Server(4000, {
  cors: { origin: "*" },
});
let latestData = Array.from({ length: 20 }).map((_,i) => ({
  id: uuid(), // generated once on the server
  type: "paragraph",
  children: [{ text: `` }],
}));

let locks = {}; //stores data of locked nodeID and username

io.on("connection", (socket) => {
  console.log("User connected:", socket.id); 
  


  io.emit("updated_lines", latestData); // sending the latest data when user login

  io.emit("inital_linelocks", locks); // sending current lock to user who logins later
  
  socket.on("line_locked", ({ nodeId, username }) => {
  
    locks[socket.id] = { nodeId, username }; // { V6rbeLx_1BAK4aXmAAAE: { lineIndex: 2, username: 'r' } }
    io.emit("line_locked", { nodeId, username });

  });
  
  socket.on("live_updates", (data) => {
 
    latestData = data;
    io.emit("live_updates", data); //live line updates
  });
  
  socket.on("line_unlocked", ({ nodeId }) => {
    console.log('inside line unlock event', nodeId)
    if (locks[socket.id] === nodeId) {
      delete locks[socket.id]; // Removing the user and nodeId from locks object
    }
    // console.log('inside unlocked',locks)

    io.emit("line_unlocked", { nodeId });
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
    if (locks[socket.id]) {
      const nodeId = locks[socket.id].nodeId;
      delete locks[socket.id];
      io.emit("line_unlocked", { nodeId });
    }
  });
});

console.log("Socket.IO server running on 4000");
