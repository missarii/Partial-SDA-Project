// subservers/early-childhood.js
import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import nodemailer from "nodemailer";
import jsonwebtoken from "jsonwebtoken";

const router = express.Router();

// ---------- MULTER (Memory Storage for MongoDB) ----------
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit per file
});

// ---------- EMAIL ----------
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: "onsolve.com.au@gmail.com", pass: "uinipjoddjcxorfh" }
});

// ---------- MONGOOSE MODEL ----------
const ECISchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  name: String,
  address: String,
  serviceArea: String,
  availableHours: String,
  contactPhone: String,
  contactEmail: String,
  types: [String], // e.g., ["Occupational Therapy", "Speech Therapy"]
  description: String,
  photos: [String],
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  rejectionNote: String,
  interested: [
    {
      name: String,
      email: String,
      phone: String,
      message: String,
      createdAt: { type: Date, default: Date.now }
    }
  ],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const ECI = mongoose.models.ECI || mongoose.model("ECI", ECISchema);

// ---------- AUTH MIDDLEWARE ----------
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: "Access token required" });

  try {
    const decoded = jsonwebtoken.verify(token, process.env.JWT_SECRET || "your-secret-key-change-in-production");
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ success: false, message: "Invalid token" });
  }
};

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "ECI backend ready" }));

// Create post
router.post("/post", authenticate, async (req, res) => {
  try {
    const data = req.body;
    data.posterEmail = req.user.email; // Override with authenticated user's email
    const doc = await ECI.create({ ...data, photos: [] });
    res.json({ success: true, post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Upload photo (append to array)
router.post("/:id/photo", upload.array("photos"), async (req, res) => {
  try {
    const doc = await ECI.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false });

    const files = req.files || (req.file ? [req.file] : []);
    if (files.length === 0) return res.status(400).json({ success: false });

    // Convert uploaded files to Base64 and store in MongoDB
    const base64Images = files.map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return `data:${mimeType};base64,${base64}`;
    });

    doc.photos = [...(doc.photos || []), ...base64Images];
    doc.updatedAt = new Date();
    await doc.save();
    res.json({ success: true, photos: doc.photos });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Submit interest
router.post("/:id/interest", async (req, res) => {
  try {
    const { name, email, phone, message } = req.body;
    const doc = await ECI.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false });

    if (!doc.interested) doc.interested = [];
    doc.interested.push({ name, email, phone, message });
    await doc.save();

    // Optional: Email notification to poster could go here

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Get interested users (poster or admin)
router.get("/:id/interested", authenticate, async (req, res) => {
  try {
    const doc = await ECI.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false });

    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    res.json({ success: true, data: doc.interested || [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get pending posts (admin)
router.get("/pending", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await ECI.find({ status: "pending" }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get public (approved) posts with optional filters
router.get("/public", async (req, res) => {
  try {
    const { search, serviceArea, types } = req.query;
    let query = { status: "approved" };

    // Text search on name, serviceArea, description
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { name: regex },
        { serviceArea: regex },
        { description: regex }
      ];
    }

    // Exact match filters
    if (types) query.types = types; // Match specific type
    if (serviceArea) query.serviceArea = new RegExp(serviceArea, 'i'); // Case-insensitive for serviceArea

    const list = await ECI.find(query).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get posts by poster email
router.get("/mine", authenticate, async (req, res) => {
  try {
    const email = req.user.email;
    const list = await ECI.find({ posterEmail: email }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Approve
router.patch("/:id/approve", async (req, res) => {
  const doc = await ECI.findByIdAndUpdate(req.params.id, { status: "approved", rejectionNote: null }, { new: true });
  if (!doc) return res.status(404).json({ success: false });
  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your ECI listing was approved!",
      text: `Great news! "${doc.name}" is now live.`
    });
  } catch (e) { }
  res.json({ success: true });
});

// Reject
router.patch("/:id/reject", async (req, res) => {
  const { note } = req.body;
  const doc = await ECI.findByIdAndUpdate(req.params.id, { status: "rejected", rejectionNote: note || "No reason" }, { new: true });
  if (!doc) return res.status(404).json({ success: false });
  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your ECI listing was rejected",
      text: `Reason: ${note || "No reason provided"}`
    });
  } catch (e) { }
  res.json({ success: true });
});

// edit a post (poster can edit their own post)
router.patch("/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    const doc = await ECI.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    if (doc.posterEmail !== req.user.email) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // allow edit only if it's the poster
    const allowed = [
      "name", "address", "serviceArea", "availableHours", "contactPhone", "contactEmail", "types", "description"
    ];
    for (const key of allowed) {
      if (body[key] !== undefined) doc[key] = body[key];
    }
    // if editing after rejection, set back to pending for re-review
    if (doc.status === "rejected") doc.status = "pending";
    doc.updatedAt = new Date();
    await doc.save();
    res.json({ success: true, message: "Updated", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Delete post
router.delete("/:id", authenticate, async (req, res) => {
  const doc = await ECI.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (req.user.email !== doc.posterEmail && req.user.email !== "admin@onsolve.au")
    return res.status(403).json({ success: false, message: "Unauthorized" });

  // Photos are stored in MongoDB, no file cleanup needed
  await ECI.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// Delete photo
router.delete("/:id/photo", async (req, res) => {
  const { photoUrl, posterEmail } = req.body;
  const doc = await ECI.findById(req.params.id);
  if (!doc || posterEmail !== doc.posterEmail) return res.status(401).json({ success: false });

  // Remove from array (photos are Base64 strings in MongoDB)
  doc.photos = doc.photos.filter(p => p !== photoUrl);
  await doc.save();
  res.json({ success: true, photos: doc.photos });
});

// get all posts (admin only - for management)
router.get("/admin/all", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await ECI.find({}).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// admin edit post (full edit capability)
router.patch("/:id/admin-edit", authenticate, async (req, res) => {
  try {
    if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
    const { id } = req.params;
    const body = req.body;
    const doc = await ECI.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Admin can edit any field
    const allowed = [
      "name", "address", "serviceArea", "availableHours", "contactPhone", "contactEmail", "types", "description", "status", "rejectionNote"
    ];
    for (const key of allowed) {
      if (body[key] !== undefined) doc[key] = body[key];
    }
    doc.updatedAt = new Date();
    await doc.save();
    res.json({ success: true, message: "Updated by admin", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Get single
router.get("/:id", async (req, res) => {
  const doc = await ECI.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  res.json({ success: true, data: doc });
});

export default router;