// subservers/therapy.js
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
    return res.status(403).json({ success: false, message: "Invalid token" });
  }
};

// ---------- MULTER (Memory Storage for MongoDB) ----------
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/image\/(jpeg|jpg|png|webp|gif)/i.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only images allowed"));
  }
});

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: "onsolve.com.au@gmail.com", pass: "uinipjoddjcxorfh" }
});

const TherapySchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  fullName: { type: String, required: true },
  qualifications: { type: String, required: true },
  locationServed: { type: String, required: true },
  contactPhone: { type: String, required: true },
  contactEmail: { type: String, required: true },
  languages: [String],
  services: [{ type: String, required: true }], // e.g., "Occupational Therapy"
  description: { type: String, required: true },
  photo: String, // single profile photo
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

const Therapy = mongoose.models.Therapy || mongoose.model("Therapy", TherapySchema);

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "Therapy Services backend ready" }));

// get public (approved) posts with optional filters
router.get("/public", async (req, res) => {
  try {
    const { search, location, services } = req.query;
    let query = { status: "approved" };

    // Text search on fullName, qualifications, locationServed, description
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { fullName: regex },
        { qualifications: regex },
        { locationServed: regex },
        { description: regex }
      ];
    }

    // Exact match for location
    if (location) query.locationServed = new RegExp(location, 'i'); // Case-insensitive for location

    // Services filter (array contains)
    if (services) query.services = { $in: [services] };

    const list = await Therapy.find(query).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Create post
router.post("/post", authenticate, async (req, res) => {
  try {
    const data = req.body;
    data.posterEmail = req.user.email; // Override with authenticated user's email
    const required = ["fullName", "qualifications", "locationServed", "contactPhone", "contactEmail", "services", "description"];
    for (const field of required) if (!data[field] || (Array.isArray(data[field]) && data[field].length === 0))
      return res.status(400).json({ success: false, message: `Missing or empty ${field}` });

    const doc = await Therapy.create({ ...data, photo: null });
    res.json({ success: true, post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Upload single profile photo
router.post("/:id/photo", authenticate, upload.array("photos", 1), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) return res.status(400).json({ success: false, message: "No file uploaded" });
    const file = req.files[0];

    const doc = await Therapy.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false });
    if (doc.posterEmail !== req.user.email) return res.status(403).json({ success: false, message: "Unauthorized" });

    // Convert to Base64 and store in MongoDB (old photo is automatically replaced)
    const base64 = file.buffer.toString('base64');
    const mimeType = file.mimetype;
    doc.photo = `data:${mimeType};base64,${base64}`;
    doc.updatedAt = new Date();
    await doc.save();

    res.json({ success: true, photo: doc.photo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Get user's posts
router.get("/mine", authenticate, async (req, res) => {
  const list = await Therapy.find({ posterEmail: req.user.email }).sort({ createdAt: -1 });
  res.json({ success: true, data: list });
});

// Get single post
router.get("/:id", async (req, res) => {
  const doc = await Therapy.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  res.json({ success: true, data: doc });
});

// Update post
router.patch("/:id", authenticate, async (req, res) => {
  const doc = await Therapy.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  if (doc.posterEmail !== req.user.email) return res.status(403).json({ success: false, message: "Unauthorized" });

  Object.assign(doc, req.body);
  if (doc.status === "rejected") doc.status = "pending";
  doc.updatedAt = new Date();
  await doc.save();
  res.json({ success: true, post: doc });
});

// delete a post (poster or admin)
router.delete("/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Therapy.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Allow deletion if it's the poster or an admin
    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // Photos are stored in MongoDB, no file cleanup needed
    await Therapy.findByIdAndDelete(id);
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Delete photo only
router.delete("/:id/photo", authenticate, async (req, res) => {
  const { photoUrl } = req.body;
  const doc = await Therapy.findById(req.params.id);
  if (!doc || doc.posterEmail !== req.user.email) return res.status(403).json({ success: false, message: "Unauthorized" });

  // Remove photo from MongoDB (photos are Base64 strings)
  if (doc.photo === photoUrl) {
    doc.photo = null;
    await doc.save();
  }
  res.json({ success: true, photo: null });
});

// get all posts (admin only - for management)
router.get("/admin/all", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await Therapy.find({}).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// approve a post (admin only)
router.patch("/:id/approve", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const { id } = req.params;
    const doc = await Therapy.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    doc.status = "approved";
    doc.rejectionNote = null;
    doc.updatedAt = new Date();
    await doc.save();

    // optional email notify
    try {
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: "Your Therapy Services Profile is LIVE!",
        text: `Hi ${doc.fullName},\n\nWonderful news! Your therapy services in ${doc.locationServed} have been approved and are now visible to the public.\n\nThank you for being part of Unified Support!`
      });
    } catch (e) {
      console.warn("Email send failed", e.message);
    }

    res.json({ success: true, message: "Approved", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// reject a post with note
router.patch("/:id/reject", authenticate, async (req, res) => {
  try {
    if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
    const { id } = req.params;
    const { note } = req.body;
    const doc = await Therapy.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    doc.status = "rejected";
    doc.rejectionNote = note || "No note provided";
    doc.updatedAt = new Date();
    await doc.save();

    // optional email
    try {
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: "Your Therapy Services Post Was Rejected",
        text: `Reason: ${doc.rejectionNote}\n\nYou may edit and resubmit your profile.`
      });
    } catch (e) {
      console.warn("Email send failed", e.message);
    }

    res.json({ success: true, message: "Rejected", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// Submit interest (Public)
router.post("/:id/interest", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, message } = req.body;

    if (!name || (!email && !phone)) {
      return res.status(400).json({ success: false, message: "Name and contact info required" });
    }

    const doc = await Therapy.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    doc.interested.push({ name, email, phone, message });
    await doc.save();

    // Optional: Email the therapist immediately
    try {
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: "New Interest in your Therapy Services",
        text: `Hi ${doc.fullName},\n\n${name} is interested in your services.\n\nMessage: ${message}\nContact: ${email || ""} ${phone || ""}\n\nLog in to your dashboard to view full details.`
      });
    } catch (e) {
      console.warn("Email send failed", e.message);
    }

    res.json({ success: true, message: "Interest sent" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Get interests for a post (Authenticated, Poster only)
router.get("/:id/interest", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Therapy.findById(id);

    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });
    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Unauthorized" });

    res.json({ success: true, data: doc.interested });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

export default router;
