
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const { createClient } = require("redis");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.error("MongoDB Error:", err));

// Redis Connection
const redisClient = createClient({
  url: process.env.REDIS_URL
});

redisClient.on("error", err => console.log("Redis Error:", err));

redisClient.connect()
  .then(() => console.log("Redis Connected"))
  .catch(err => console.error("Redis Connection Error:", err));

// Task Schema
const Task = mongoose.model("Task", new mongoose.Schema({
  title: { type: String, required: true },
  completed: { type: Boolean, default: false }
}));

// Home Route
app.get("/", (req, res) => {
  res.send("Task Manager API Running");
});

// Health Check
app.get("/api/health", (req, res) => {
  res.json({
    backend: "running",
    mongodb: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    redis: redisClient.isReady ? "connected" : "disconnected"
  });
});

// Get Tasks
app.get("/api/tasks", async (req, res) => {
  try {
    const cached = await redisClient.get("tasks");

    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const tasks = await Task.find();

    await redisClient.setEx("tasks", 60, JSON.stringify(tasks));

    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add Task
app.post("/api/tasks", async (req, res) => {
  try {
    const task = await Task.create({
      title: req.body.title
    });

    await redisClient.del("tasks");

    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete Task
app.delete("/api/tasks/:id", async (req, res) => {
  try {
    await Task.findByIdAndDelete(req.params.id);
    await redisClient.del("tasks");

    res.json({ message: "Task deleted" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start Server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
