// subservers/assistive.js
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

// ---------- EMAIL TRANSPORTER ----------
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "onsolve.com.au@gmail.com",
    pass: "uinipjoddjcxorfh"
  }
});

// ---------- MONGOOSE MODEL ----------
const AssistiveSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  providerName: String,
  serviceArea: String,
  contactPhone: String,
  contactEmail: String,
  title: String,
  category: String,
  subType: String,
  brand: String,
  size: String,
  weight: String,
  colour: String,
  price: String,
  description: String,
  photos: [String],
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  rejectionNote: String,
  interested: [{
    name: String,
    email: String,
    phone: String,
    message: String,
    createdAt: { type: Date, default: Date.now }
  }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Assistive = mongoose.models.Assistive || mongoose.model("Assistive", AssistiveSchema);

// ---------- AUTH MIDDLEWARE ----------
const authenticate = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ success: false, message: "Token required" });
  try {
    const decoded = jsonwebtoken.verify(token, process.env.JWT_SECRET || "your-secret-key-change-in-production");
    req.user = decoded;
    next();
  } catch (err) {
    res.status(403).json({ success: false, message: "Invalid token" });
  }
};

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "Assistive backend working" }));

// Create post
router.post("/post", authenticate, async (req, res) => {
  try {
    const data = req.body;
    if (!data.posterEmail) return res.status(400).json({ success: false, message: "posterEmail required" });
    const doc = await Assistive.create({ ...data, photos: [] });
    res.json({ success: true, message: "Post created (pending approval)", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Upload photos
router.post("/:id/photo", upload.array("photos", 6), async (req, res) => {
  try {
    const doc = await Assistive.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Convert uploaded files to Base64 and store in MongoDB
    const base64Images = (req.files || []).map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return `data:${mimeType};base64,${base64}`;
    });

    doc.photos.push(...base64Images);
    doc.updatedAt = new Date();
    await doc.save();
    res.json({ success: true, photos: doc.photos });
  } catch (err) {
    res.status(500).json({ success: false });
  }
});

// Get pending
router.get("/pending", async (req, res) => {
  const list = await Assistive.find({ status: "pending" }).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Get approved (public) with optional filters
// Get approved (public) with optional filters
router.get("/public", async (req, res) => {
  try {
    const { search, serviceArea, category, maxPrice } = req.query;
    let query = { status: "approved" };

    // Text search on title, providerName, description
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { title: regex },
        { providerName: regex },
        { description: regex }
      ];
    }

    // Exact match filters
    if (category) query.category = category;
    if (serviceArea) query.serviceArea = new RegExp(serviceArea, 'i');

    // Fetch all matching approved posts first
    let list = await Assistive.find(query).sort({ createdAt: -1 });

    // Filter by price in memory to avoid MongoDB aggregation errors with mixed types
    if (maxPrice) {
      const maxPriceNum = parseFloat(maxPrice);
      if (!isNaN(maxPriceNum)) {
        list = list.filter(item => {
          if (!item.price) return true; // Include items without price
          // Remove non-numeric characters (except dot) to handle "$500", "500", "AUD 500"
          const priceVal = parseFloat(item.price.toString().replace(/[^0-9.]/g, ''));
          return isNaN(priceVal) || priceVal <= maxPriceNum;
        });
      }
    }

    res.json({ success: true, data: list });
  } catch (err) {
    console.error("Error in /public route:", err);
    res.status(500).json({ success: false, message: "Server error fetching posts" });
  }
});

// Get by email
router.get("/mine", async (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ success: false });
  const list = await Assistive.find({ posterEmail: email }).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Approve
router.patch("/:id/approve", async (req, res) => {
  const doc = await Assistive.findByIdAndUpdate(req.params.id, { status: "approved", rejectionNote: null, updatedAt: new Date() }, { new: true });
  if (!doc) return res.status(404).json({ success: false });
  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your Assistive Tech post was approved!",
      text: `Your listing "${doc.title}" is now live.`
    });
  } catch (e) { console.warn("Email failed", e); }
  res.json({ success: true, post: doc });
});

// Reject with note
router.patch("/:id/reject", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false });
  const { note } = req.body;
  const doc = await Assistive.findByIdAndUpdate(req.params.id, { status: "rejected", rejectionNote: note || "No note", updatedAt: new Date() }, { new: true });
  if (!doc) return res.status(404).json({ success: false });
  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: "Your Assistive Tech post was rejected",
      text: `Reason: ${note || "No reason provided"}`
    });
  } catch (e) { console.warn("Email failed", e); }
  res.json({ success: true, post: doc });
});

// Edit post (poster or admin)
router.patch("/:id", authenticate, async (req, res) => {
  const doc = await Assistive.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (req.body.posterEmail !== doc.posterEmail && req.user.email !== "admin@onsolve.au")
    return res.status(401).json({ success: false });

  Object.keys(req.body).forEach(key => {
    if (key !== "_id" && key !== "posterEmail" && key !== "status" && key !== "rejectionNote")
      doc[key] = req.body[key];
  });
  if (doc.status === "rejected") doc.status = "pending";
  doc.updatedAt = new Date();
  await doc.save();
  res.json({ success: true, post: doc });
});

// Delete post
router.delete("/:id", authenticate, async (req, res) => {
  const doc = await Assistive.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (req.body.posterEmail !== doc.posterEmail && req.user.email !== "admin@onsolve.au")
    return res.status(401).json({ success: false });

  // Photos are stored in MongoDB, no file cleanup needed
  await Assistive.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// Delete single photo
router.delete("/:id/photo", authenticate, async (req, res) => {
  const { photoUrl, posterEmail } = req.body;
  const doc = await Assistive.findById(req.params.id);
  if (!doc || (posterEmail !== doc.posterEmail && req.user.email !== "admin@onsolve.au"))
    return res.status(401).json({ success: false });

  // Remove from array (photos are Base64 strings in MongoDB)
  doc.photos = doc.photos.filter(p => p !== photoUrl);
  doc.updatedAt = new Date();
  await doc.save();
  res.json({ success: true, photos: doc.photos });
});

// Admin edit (full access)
router.patch("/:id/admin-edit", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false });
  const doc = await Assistive.findByIdAndUpdate(req.params.id, { ...req.body, updatedAt: new Date() }, { new: true });
  res.json({ success: true, post: doc });
});

// Get interested users
router.get("/:id/interested", async (req, res) => {
  const { posterEmail } = req.query;
  const doc = await Assistive.findById(req.params.id);
  if (!doc || (posterEmail !== doc.posterEmail && req.query.isAdmin !== "true"))
    return res.status(401).json({ success: false });
  res.json({ success: true, data: doc.interested || [] });
});

// Admin: get all
router.get("/admin/all", async (req, res) => {
  const list = await Assistive.find({}).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Public interest
router.post("/:id/interest", async (req, res) => {
  const { name, email, phone, message } = req.body;
  const doc = await Assistive.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (!doc.interested) doc.interested = [];
  doc.interested.push({ name, email, phone, message });
  await doc.save();
  try {
    await transporter.sendMail({
      from: "onsolve.com.au@gmail.com",
      to: doc.posterEmail,
      subject: `Interest in "${doc.title}"`,
      text: `Name: ${name}\nEmail: ${email}\nPhone: ${phone}\nMessage: ${message}`
    });
  } catch (e) { console.warn(e); }
  res.json({ success: true });
});

// Get single
router.get("/:id", async (req, res) => {
  const doc = await Assistive.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  res.json({ success: true, data: doc });
});

export default router;