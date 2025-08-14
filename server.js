// Simple REST API server for GUABIROBA.FC app
// This server stores all data in a JSON file on disk and exposes endpoints
// for students, classes, enrollments, attendance, payments and users. It is
// intended as a starting point for a centralized backend so that multiple
// clients can share the same data. For simplicity, there is no authentication
// implemented here. In a production environment you should add proper
// authentication and authorization to protect access to the API.

import express from 'express';
import cors from 'cors';
import fs from 'fs-extra';
import { nanoid } from 'nanoid';

const app = express();
const PORT = process.env.PORT || 3000;
// Path to the JSON file used for persistence
const DB_FILE = new URL('./data.json', import.meta.url).pathname;

// Ensure the data file exists with default structure
async function ensureDataFile() {
  if (!(await fs.pathExists(DB_FILE))) {
    const initialData = {
      students: [],
      classes: [],
      enrollments: [],
      attendance: [],
      payments: [],
      users: []
    };
    await fs.writeJson(DB_FILE, initialData, { spaces: 2 });
  }
}

// Load all data from file
async function loadData() {
  await ensureDataFile();
  return await fs.readJson(DB_FILE);
}

// Save all data back to file
async function saveData(data) {
  await fs.writeJson(DB_FILE, data, { spaces: 2 });
}

// Middleware
app.use(cors());
app.use(express.json());

// Helper to create CRUD routes
function createCrudRoutes(entity) {
  const base = `/${entity}`;
  // GET all
  app.get(base, async (req, res) => {
    const data = await loadData();
    res.json(data[entity]);
  });
  // GET by id
  app.get(`${base}/:id`, async (req, res) => {
    const { id } = req.params;
    const data = await loadData();
    const item = data[entity].find(x => x.id === id);
    if (item) res.json(item);
    else res.status(404).json({ error: 'Not found' });
  });
  // POST create
  app.post(base, async (req, res) => {
    const body = req.body;
    const data = await loadData();
    const id = nanoid(8);
    const newItem = { id, ...body };
    data[entity].push(newItem);
    await saveData(data);
    res.status(201).json(newItem);
  });
  // PUT update
  app.put(`${base}/:id`, async (req, res) => {
    const { id } = req.params;
    const body = req.body;
    const data = await loadData();
    const idx = data[entity].findIndex(x => x.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Not found' });
    data[entity][idx] = { ...data[entity][idx], ...body };
    await saveData(data);
    res.json(data[entity][idx]);
  });
  // DELETE
  app.delete(`${base}/:id`, async (req, res) => {
    const { id } = req.params;
    const data = await loadData();
    const beforeLen = data[entity].length;
    data[entity] = data[entity].filter(x => x.id !== id);
    if (data[entity].length === beforeLen) {
      return res.status(404).json({ error: 'Not found' });
    }
    // also cascade deletes for enrollments, attendance, payments if deleting students or classes
    if (entity === 'students') {
      data.enrollments = data.enrollments.filter(e => e.studentId !== id);
      data.attendance = data.attendance.filter(e => e.studentId !== id);
      // Payments are keyed by studentId-month-year maybe; we simply remove related records
      data.payments = data.payments.filter(p => p.studentId !== id);
    } else if (entity === 'classes') {
      data.enrollments = data.enrollments.filter(e => e.classId !== id);
      data.attendance = data.attendance.filter(a => a.classId !== id);
    }
    await saveData(data);
    res.json({ ok: true });
  });
}

// Create CRUD routes for each entity
['students', 'classes', 'enrollments', 'attendance', 'payments', 'users'].forEach(createCrudRoutes);

// Start server
app.listen(PORT, () => {
  console.log(`Backend API is running on http://localhost:${PORT}`);
});