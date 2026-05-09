// subservers/transport.js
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
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB per file
  fileFilter: (_req, file, cb) => {
    if (/image\/(jpeg|jpg|png|webp|gif)/i.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only images allowed"));
  }
});

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: "onsolve.com.au@gmail.com", pass: "uinipjoddjcxorfh" }
});

const TransportSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  name: { type: String, required: true },
  type: { type: String, enum: ["Accessible Transport", "Community Transport", "Vehicle Modifications"], required: true },
  description: { type: String, required: true },
  features: { type: String, required: true },
  serviceArea: { type: String, required: true },
  contactPhone: { type: String, required: true },
  contactEmail: { type: String, required: true },
  photos: [String], // up to 6 photos
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  rejectionNote: String,
  interested: [{
    name: String,
    email: String,
    phone: String,
    message: String,
    date: { type: Date, default: Date.now }
  }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Transport = mongoose.models.Transport || mongoose.model("Transport", TransportSchema);

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "Transport Services backend ready" }));

// Get public (approved) posts with optional filters
router.get("/public", async (req, res) => {
  try {
    const { search, type, serviceArea } = req.query;
    let query = { status: "approved" };

    // Text search on name, description, features, serviceArea
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { name: regex },
        { description: regex },
        { features: regex },
        { serviceArea: regex }
      ];
    }

    // Exact match filters
    if (type) query.type = type;
    if (serviceArea) query.serviceArea = new RegExp(serviceArea, 'i'); // Case-insensitive for serviceArea

    const list = await Transport.find(query).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Create post
router.post("/post", async (req, res) => {
  try {
    const data = req.body;
    const required = ["posterEmail", "name", "type", "description", "features", "serviceArea", "contactPhone", "contactEmail"];
    for (const f of required) if (!data[f]) return res.status(400).json({ success: false, message: `Missing ${f}` });

    const doc = await Transport.create({ ...data, photos: [], interested: [] });
    res.json({ success: true, post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Upload up to 6 photos
router.post("/:id/photo", upload.array("photos", 6), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) return res.status(400).json({ success: false, message: "No files uploaded" });
    const doc = await Transport.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false });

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

// Get user's posts
router.get("/mine", authenticate, async (req, res) => {
  try {
    const email = req.user.email;
    const list = await Transport.find({ posterEmail: email }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Get single post
router.get("/:id", async (req, res) => {
  const doc = await Transport.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  res.json({ success: true, data: doc });
});

// Update post
router.patch("/:id", async (req, res) => {
  const doc = await Transport.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (req.body.posterEmail !== doc.posterEmail) return res.status(401).json({ success: false });

  Object.assign(doc, req.body);
  if (doc.status === "rejected") doc.status = "pending";
  doc.updatedAt = new Date();
  await doc.save();
  res.json({ success: true, post: doc });
});

// Admin Edit (Title/Desc/etc)
router.patch("/:id/admin-edit", async (req, res) => {
  const doc = await Transport.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });

  if (req.body.name) doc.name = req.body.name;
  if (req.body.description) doc.description = req.body.description;
  if (req.body.features) doc.features = req.body.features;

  doc.updatedAt = new Date();
  await doc.save();
  res.json({ success: true, post: doc });
});

// Delete post
router.delete("/:id", async (req, res) => {
  const doc = await Transport.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (req.body.posterEmail !== doc.posterEmail && !req.body.adminOverride)
    return res.status(401).json({ success: false });

  // Photos are stored in MongoDB, no file cleanup needed
  await Transport.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// Delete single photo
router.delete("/:id/photo", async (req, res) => {
  const { photoUrl, posterEmail } = req.body;
  const doc = await Transport.findById(req.params.id);
  if (!doc || posterEmail !== doc.posterEmail) return res.status(401).json({ success: false });

  // Remove from array (photos are Base64 strings in MongoDB)
  doc.photos = doc.photos.filter(p => p !== photoUrl);
  await doc.save();
  res.json({ success: true, photos: doc.photos });
});

// Admin: Get all
router.get("/admin/all", async (req, res) => {
  const list = await Transport.find({}).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Admin: Approve
router.patch("/:id/approve", async (req, res) => {
  const doc = await Transport.findByIdAndUpdate(req.params.id, { status: "approved", rejectionNote: null }, { new: true });
  if (!doc) return res.status(404).json({ success: false });

  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your Transport Service is LIVE!",
      text: `Hi ${doc.name},\n\nGreat news! Your transport service in ${doc.serviceArea} has been approved and is now visible to the public.\n\nThank you for helping the community move!`
    });
  } catch (e) { console.log("Email failed:", e); }

  res.json({ success: true });
});

// Admin: Reject
router.patch("/:id/reject", async (req, res) => {
  const { note } = req.body;
  const doc = await Transport.findByIdAndUpdate(req.params.id, {
    status: "rejected",
    rejectionNote: note || "No reason provided"
  }, { new: true });
  if (!doc) return res.status(404).json({ success: false });

  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your Transport Service Post Was Rejected",
      text: `Reason: ${note || "No reason provided"}\n\nYou may edit and resubmit your listing.`
    });
  } catch (e) { }

  res.json({ success: true });
});

// Express interest on a post (public)
router.post("/:id/interest", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, message } = req.body;
    if (!name || (!email && !phone)) return res.status(400).json({ success: false, message: "Provide name and email or phone" });

    const doc = await Transport.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    // Add to interested array
    if (!doc.interested) doc.interested = [];
    doc.interested.push({ name, email, phone, message });
    await doc.save();

    // notify poster by email (best-effort)
    try {
      const mailText = `Someone is interested in your transport service "${doc.name}"\n\nName: ${name}\nEmail: ${email || "N/A"}\nPhone: ${phone || "N/A"}\nMessage: ${message || ""}`;
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `Interest in your transport service "${doc.name}"`,
        text: mailText
      });
    } catch (e) { console.warn("Email error", e.message); }

    res.json({ success: true, message: "Interest registered" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

export default router;
