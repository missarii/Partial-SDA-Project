// subservers/cleaning.js
import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import nodemailer from "nodemailer";
import jsonwebtoken from "jsonwebtoken";

const router = express.Router();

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
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
};

// ---------- MULTER (Memory Storage for MongoDB) ----------
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (_req, file, cb) => {
    if (/image\/(jpeg|jpg|png|webp)/i.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only images allowed"));
  }
});

// ---------- EMAIL ----------
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: "onsolve.com.au@gmail.com", pass: "uinipjoddjcxorfh" }
});

// ---------- MONGOOSE MODEL ----------
const CleaningSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  providerName: { type: String, required: true },
  serviceArea: String,
  contactPhone: String,
  contactEmail: String,
  services: [String], // e.g., ["Residential Cleaning", "SDA Cleaning"]
  description: String,
  testimonials: String,
  photos: [String],
  messages: [{
    name: String,
    email: String,
    phone: String,
    message: String,
    date: { type: Date, default: Date.now }
  }],
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  rejectionNote: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Cleaning = mongoose.models.Cleaning || mongoose.model("Cleaning", CleaningSchema);

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "Cleaning backend ready" }));

// Create post
router.post("/post", async (req, res) => {
  try {
    const data = req.body;
    if (!data.posterEmail || !data.providerName) return res.status(400).json({ success: false, message: "Missing required fields" });
    const doc = await Cleaning.create({ ...data, photos: [], messages: [] });
    res.json({ success: true, post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Upload photos (max 6)
router.post("/:id/photo", upload.array("photos", 6), async (req, res) => {
  try {
    const doc = await Cleaning.findById(req.params.id);
    if (!doc || !req.files) return res.status(400).json({ success: false });

    // Convert uploaded files to Base64 and store in MongoDB
    const base64Images = req.files.map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return `data:${mimeType};base64,${base64}`;
    });

    doc.photos = [...doc.photos, ...base64Images].slice(0, 6); // enforce max 6
    doc.updatedAt = new Date();
    await doc.save();

    res.json({ success: true, photos: doc.photos });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Submit interest/message
router.post("/:id/interest", async (req, res) => {
  try {
    const { name, email, phone, message } = req.body;
    const doc = await Cleaning.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Provider not found" });

    const newMessage = { name, email, phone, message, date: new Date() };
    doc.messages.push(newMessage);
    await doc.save();

    // Optional: Email the provider
    try {
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `New Inquiry for ${doc.providerName}`,
        text: `You have a new inquiry from ${name}.\n\nMessage: ${message}\n\nContact: ${email} | ${phone}`
      });
    } catch (e) { console.log("Email failed:", e); }

    res.json({ success: true, message: "Message sent successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Get pending
router.get("/pending", async (req, res) => {
  const list = await Cleaning.find({ status: "pending" }).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Get approved (public)
router.get("/public", async (req, res) => {
  const list = await Cleaning.find({ status: "approved" }).select("-messages").sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Get by email (user's own posts)
router.get("/mine", async (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ success: false });
  const list = await Cleaning.find({ posterEmail: email }).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Approve
router.patch("/:id/approve", async (req, res) => {
  const doc = await Cleaning.findByIdAndUpdate(req.params.id, { status: "approved", rejectionNote: null }, { new: true });
  if (!doc) return res.status(404).json({ success: false });

  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your Cleaning Service is LIVE!",
      text: `Great news! "${doc.providerName}" has been approved and is now visible to the public.`
    });
  } catch (e) { console.log("Email failed:", e); }

  res.json({ success: true });
});

// Reject
router.patch("/:id/reject", async (req, res) => {
  const { note } = req.body;
  const doc = await Cleaning.findByIdAndUpdate(req.params.id, { status: "rejected", rejectionNote: note || "No reason given" }, { new: true });
  if (!doc) return res.status(404).json({ success: false });

  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your Cleaning Service Post Was Rejected",
      text: `Reason: ${note || "No reason provided"}`
    });
  } catch (e) { }

  res.json({ success: true });
});

// Update post (user)
router.patch("/:id", async (req, res) => {
  const doc = await Cleaning.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (req.body.posterEmail !== doc.posterEmail) return res.status(401).json({ success: false });

  Object.assign(doc, req.body);
  if (doc.status === "rejected") doc.status = "pending"; // re-review
  doc.updatedAt = new Date();
  await doc.save();
  res.json({ success: true, post: doc });
});

// Delete post
router.delete("/:id", async (req, res) => {
  const doc = await Cleaning.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (req.body.posterEmail !== doc.posterEmail && !req.body.adminOverride)
    return res.status(401).json({ success: false });

  // Photos are stored in MongoDB, no file cleanup needed
  await Cleaning.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// Delete single photo
router.delete("/:id/photo", async (req, res) => {
  const { photoUrl, posterEmail } = req.body;
  const doc = await Cleaning.findById(req.params.id);
  if (!doc || posterEmail !== doc.posterEmail) return res.status(401).json({ success: false });

  // Remove from array (photos are Base64 strings in MongoDB)
  doc.photos = doc.photos.filter(u => u !== photoUrl);
  await doc.save();
  res.json({ success: true, photos: doc.photos });
});

// Admin: get all
router.get("/admin/all", async (req, res) => {
  const list = await Cleaning.find({}).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Admin edit
router.patch("/:id/admin-edit", async (req, res) => {
  const doc = await Cleaning.findByIdAndUpdate(req.params.id, { ...req.body, updatedAt: new Date() }, { new: true });
  res.json({ success: true, post: doc });
});

// Get single
router.get("/:id", async (req, res) => {
  const doc = await Cleaning.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  res.json({ success: true, data: doc });
});

export default router;