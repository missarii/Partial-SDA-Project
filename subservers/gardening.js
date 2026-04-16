// subservers/gardening.js
import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import nodemailer from "nodemailer";
import jsonwebtoken from "jsonwebtoken";

const router = express.Router();

// ---------- NOTE ----------
// Admin-key requirement removed so approve/reject do NOT require x-admin-key.
// If you want to secure these endpoints later, implement JWT/session auth or
// an admin login instead of a static header key.
// --------------------------

// Middleware for authentication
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

// create transporter (you may replace with env vars)
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "onsolve.com.au@gmail.com",
    pass: "uinipjoddjcxorfh"
  }
});

// ---------- MULTER (Memory Storage for MongoDB) ----------
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit per file
});

// ---------- MONGOOSE MODEL ----------
const GardeningSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  providerName: String,
  serviceArea: String,
  contactPhone: String,
  contactEmail: String,
  type: { type: String, enum: ["General Gardening", "Landscaping", "Maintenance Plans"], default: "General Gardening" },
  services: [String],
  description: String,
  testimonials: String,
  photos: [String], // stored as /uploads/filename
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
const Gardening = mongoose.models.Gardening || mongoose.model("Gardening", GardeningSchema);

// ---------- ROUTES ----------

// health
router.get("/data", (req, res) => res.json({ message: "Gardening backend working" }));

// create a new post (JSON). No auth required for posting, as per HTML implementation.
router.post("/post", async (req, res) => {
  try {
    const data = req.body;
    const userEmail = data.posterEmail; // Get email from body

    if (!userEmail) {
      return res.status(400).json({ success: false, message: "posterEmail required" });
    }

    const doc = await Gardening.create({
      posterEmail: userEmail,
      providerName: data.providerName || "",
      serviceArea: data.serviceArea || "",
      contactPhone: data.contactPhone || "",
      contactEmail: data.contactEmail || "",
      type: data.type || "General Gardening",
      services: data.services || [],
      description: data.description || "",
      testimonials: data.testimonials || null,
      photos: []
    });

    res.json({ success: true, message: "Post created (pending approval)", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// upload photos for a post
router.post("/:id/photo", authenticate, upload.array("photos", 6), async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Gardening.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    if (doc.posterEmail !== req.user.email) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // Convert uploaded files to Base64 and store in MongoDB
    const base64Images = (req.files || []).map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return `data:${mimeType};base64,${base64}`;
    });

    doc.photos.push(...base64Images);
    doc.updatedAt = new Date();
    await doc.save();

    res.json({ success: true, message: "Photo(s) uploaded", photos: doc.photos });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Upload error" });
  }
});

// get public (approved) posts with optional filters
router.get("/public", async (req, res) => {
  try {
    const { search, serviceArea, type } = req.query;
    let query = { status: "approved" };

    // Text search on providerName, serviceArea, description
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { providerName: regex },
        { serviceArea: regex },
        { description: regex }
      ];
    }

    // Exact match filters
    if (serviceArea) query.serviceArea = new RegExp(serviceArea, 'i'); // Case-insensitive for serviceArea
    if (type) query.type = type;

    const list = await Gardening.find(query).sort({ createdAt: -1 });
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
    const list = await Gardening.find({ posterEmail: email }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// approve a post (admin only)
router.patch("/:id/approve", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const { id } = req.params;
    const doc = await Gardening.findById(id);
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
        subject: "Your gardening service was approved",
        text: `Your listing "${doc.providerName || "untitled"}" has been approved and is now public.`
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
    const doc = await Gardening.findById(id);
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
        subject: "Your gardening service was rejected",
        text: `Your listing "${doc.providerName || "untitled"}" has been rejected. Note from admin: ${doc.rejectionNote}`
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

// edit a post (poster can edit their own post)
router.patch("/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    const doc = await Gardening.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    if (doc.posterEmail !== req.user.email) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // allow edit only if it's the poster
    const allowed = [
      "providerName", "serviceArea", "contactPhone", "contactEmail", "type", "services", "description", "testimonials"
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

// delete a post (poster or admin). No auth required, as per HTML.
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    const doc = await Gardening.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // No auth check, as HTML doesn't send auth

    // Photos are stored in MongoDB, no file cleanup needed
    await Gardening.findByIdAndDelete(id);
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// delete a specific photo from a post
router.delete("/:id/photo", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { photoUrl } = req.body;
    if (!photoUrl) return res.status(400).json({ success: false, message: "photoUrl required" });

    const doc = await Gardening.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    // Allow deletion if it's the poster or an admin
    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // Remove from array (photos are Base64 strings in MongoDB)
    doc.photos = doc.photos.filter(p => p !== photoUrl);
    doc.updatedAt = new Date();
    await doc.save();

    res.json({ success: true, message: "Photo deleted", photos: doc.photos });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// get interested users for a post (poster or admin). No auth required, as per HTML.
router.get("/:id/interested", async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Gardening.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // No auth check, as HTML doesn't send auth

    res.json({ success: true, data: doc.interested || [] });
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
    const doc = await Gardening.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Admin can edit any field
    const allowed = [
      "providerName", "serviceArea", "contactPhone", "contactEmail", "type", "services", "description", "testimonials", "status", "rejectionNote"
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

// get all posts (admin only - for management)
router.get("/admin/all", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await Gardening.find({}).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// express interest on a post (public)
router.post("/:id/interest", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, message } = req.body;
    if (!name || (!email && !phone)) return res.status(400).json({ success: false, message: "Provide name and email or phone" });

    const doc = await Gardening.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    const entry = { name, email, phone, message };
    doc.interested.push(entry);
    await doc.save();

    // notify poster by email (best-effort)
    try {
      const mailText = `Someone is interested in your listing "${doc.providerName || "untitled"}"\n\nName: ${name}\nEmail: ${email || "N/A"}\nPhone: ${phone || "N/A"}\nMessage: ${message || ""}`;
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `Interest in your listing "${doc.providerName || "untitled"}"`,
        text: mailText
      });
    } catch (e) { console.warn("Email error", e.message); }

    res.json({ success: true, message: "Interest registered" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get single post
router.get("/:id", async (req, res) => {
  try {
    const doc = await Gardening.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    res.json({ success: true, data: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

export default router;
