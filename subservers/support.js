// subservers/support.js
import express from "express";
import multer from "multer";
import nodemailer from "nodemailer";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

const router = express.Router();

// ---------- MULTER (Memory Storage for MongoDB) ----------
const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  // allow common image types and pdf
  const allowed = /jpeg|jpg|png|gif|webp|pdf/;
  const ok = allowed.test((file.mimetype || '').toLowerCase());
  if (ok) cb(null, true); else cb(new Error("Only image/pdf uploads allowed"), false);
};

const upload = multer({ storage, limits: { fileSize: 12 * 1024 * 1024 }, fileFilter });

// ---------- EMAIL TRANSPORTER ----------
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER || "onsolve.com.au@gmail.com",
    pass: process.env.EMAIL_PASS || "uinipjoddjcxorfh"
  }
});

// ---------- MONGOOSE MODEL ----------
const SupportSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  title: String,
  name: String,
  location: String,
  address: String,
  serviceArea: String,
  availableHours: String,
  availability: String,
  contactPhone: String,
  contactEmail: String,
  ndisRegistered: String,
  languages: [String],
  types: [String],
  specialities: String,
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

const Support = mongoose.models.Support || mongoose.model("Support", SupportSchema);

// ---------- AUTHENTICATION MIDDLEWARE ----------
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: "Access token required" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "your-secret-key-change-in-production");
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
};

// ---------- ROUTES ----------

// Get posts for a specific user
router.get("/mine", async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ success: false, message: "Access token required" });

    const decoded = jwt.verify(token, process.env.JWT_SECRET || "your-secret-key-change-in-production");
    const email = decoded.email;
    const posts = await Support.find({ posterEmail: email }).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, data: posts });
  } catch (err) {
    console.error("Mine list error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Pending posts for admin
router.get("/pending", async (req, res) => {
  try {
    const posts = await Support.find({ status: "pending" }).sort({ createdAt: -1 });
    res.json({ success: true, data: posts });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Public: list approved posts with optional filters (return as { data: [...] } shaped for public page)
router.get("/public", async (req, res) => {
  try {
    const { search, location, ndisRegistered } = req.query;
    let query = { status: "approved" };

    // Text search on name, location, specialities, description
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { name: regex },
        { location: regex },
        { specialities: regex },
        { description: regex }
      ];
    }

    // Exact match filters
    if (ndisRegistered) query.ndisRegistered = ndisRegistered;
    if (location) query.location = new RegExp(location, 'i'); // Case-insensitive for location

    const posts = await Support.find(query).sort({ createdAt: -1 }).lean();
    const mapped = posts.map(post => ({
      _id: post._id,
      name: post.name || post.title || '',
      photo: (post.photos && post.photos.length) ? post.photos[0] : (post.photo || null),
      ndisRegistered: post.ndisRegistered || 'No',
      location: post.location || post.address || post.serviceArea || '',
      specialities: post.specialities || (Array.isArray(post.types) ? post.types.join(', ') : ''),
      description: post.description || '',
      languages: post.languages || [],
      availability: post.availability || '',
      photos: post.photos || [],
      createdAt: post.createdAt,
      updatedAt: post.updatedAt
    }));
    return res.json({ success: true, data: mapped });
  } catch (err) {
    console.error("Public list error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Admin or internal: list all posts (keep old shape for admin panel compatibility)
router.get("/", async (req, res) => {
  try {
    const posts = await Support.find({}).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, posts });
  } catch (err) {
    console.error("List all error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Get single post
router.get("/:id", async (req, res) => {
  try {
    const post = await Support.findById(req.params.id).lean();
    if (!post) return res.status(404).json({ success: false, error: "Not found" });
    return res.json({ success: true, post });
  } catch (err) {
    console.error("Get post error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Create new support listing (file-capable route) - keep for backward compatibility
router.post("/", upload.array("photos", 8), async (req, res) => {
  try {
    const body = req.body || {};

    // Convert uploaded files to Base64 and store in MongoDB
    const base64Images = (req.files || []).map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return `data:${mimeType};base64,${base64}`;
    });

    const types = (body.types || "").split(",").map(s => s.trim()).filter(Boolean);

    const doc = new Support({
      posterEmail: body.posterEmail,
      title: body.title,
      name: body.name,
      location: body.location,
      address: body.address,
      serviceArea: body.serviceArea,
      availableHours: body.availableHours,
      availability: body.availability,
      contactPhone: body.contactPhone,
      contactEmail: body.contactEmail,
      ndisRegistered: body.ndisRegistered,
      languages: body.languages ? (Array.isArray(body.languages) ? body.languages : String(body.languages).split(',').map(s => s.trim()).filter(Boolean)) : [],
      types,
      specialities: body.specialities || body.types,
      description: body.description,
      photos: base64Images
    });

    await doc.save();
    return res.status(201).json({ success: true, post: doc });
  } catch (err) {
    console.error("Create support error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Create new support listing (JSON-friendly endpoint used by frontend)
router.post("/post", async (req, res) => {
  try {
    const body = req.body || {};
    const types = (body.types || "").split(",").map(s => s.trim()).filter(Boolean);

    const doc = new Support({
      posterEmail: body.posterEmail,
      title: body.title,
      name: body.name,
      location: body.location,
      address: body.address,
      serviceArea: body.serviceArea,
      availableHours: body.availableHours,
      availability: body.availability,
      contactPhone: body.contactPhone,
      contactEmail: body.contactEmail,
      ndisRegistered: body.ndisRegistered,
      languages: body.languages ? (Array.isArray(body.languages) ? body.languages : String(body.languages).split(',').map(s => s.trim()).filter(Boolean)) : [],
      types,
      specialities: body.specialities || body.types,
      description: body.description,
      photos: []
    });

    await doc.save();
    return res.status(201).json({ success: true, post: doc });
  } catch (err) {
    console.error("Create support (post) error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Update post via PUT (existing)
router.put("/:id", upload.array("photos", 8), async (req, res) => {
  try {
    const body = req.body || {};
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });

    // update primitive fields
    ["title", "name", "location", "address", "serviceArea", "availableHours", "availability", "contactPhone", "contactEmail", "description", "posterEmail", "ndisRegistered", "specialities"].forEach(k => {
      if (body[k] !== undefined) post[k] = body[k];
    });
    if (body.languages !== undefined) post.languages = (body.languages || "").split(",").map(s => s.trim()).filter(Boolean);
    if (body.types !== undefined) post.types = (body.types || "").split(",").map(s => s.trim()).filter(Boolean);

    // Convert uploaded files to Base64 and append
    const base64Images = (req.files || []).map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return `data:${mimeType};base64,${base64}`;
    });
    if (base64Images.length) post.photos = (post.photos || []).concat(base64Images);

    post.updatedAt = new Date();
    await post.save();
    return res.json({ success: true, post });
  } catch (err) {
    console.error("Update post error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Update via PATCH (frontend uses PATCH)
router.patch("/:id", async (req, res) => {
  try {
    const body = req.body || {};
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });

    ["title", "name", "location", "address", "serviceArea", "availableHours", "availability", "contactPhone", "contactEmail", "description", "posterEmail", "ndisRegistered", "specialities"].forEach(k => {
      if (body[k] !== undefined) post[k] = body[k];
    });
    if (body.languages !== undefined) post.languages = Array.isArray(body.languages) ? body.languages : String(body.languages).split(',').map(s => s.trim()).filter(Boolean);
    if (body.types !== undefined) post.types = (body.types || "").split(",").map(s => s.trim()).filter(Boolean);

    post.updatedAt = new Date();
    await post.save();
    return res.json({ success: true, post });
  } catch (err) {
    console.error("Patch update error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Upload photos for a post
router.post("/:id/photo", upload.array("photos", 8), async (req, res) => {
  try {
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });

    // Convert uploaded files to Base64 and store in MongoDB
    const base64Images = (req.files || []).map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return `data:${mimeType};base64,${base64}`;
    });

    if (base64Images.length) {
      post.photos = (post.photos || []).concat(base64Images);
      post.updatedAt = new Date();
      await post.save();
    }
    return res.json({ success: true, photos: post.photos || [] });
  } catch (err) {
    console.error("Photo upload error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Delete photo only
router.delete("/:id/photo", async (req, res) => {
  try {
    const { photoUrl, posterEmail } = req.body || {};
    const doc = await Support.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, error: 'Not found' });
    // Only owner may delete
    if (posterEmail && doc.posterEmail !== posterEmail) return res.status(403).json({ success: false, error: 'Forbidden' });

    if (!photoUrl) return res.status(400).json({ success: false, error: 'photoUrl required' });

    // Remove from array (photos are Base64 strings in MongoDB)
    doc.photos = (doc.photos || []).filter(p => p !== photoUrl);
    await doc.save();
    return res.json({ success: true, photo: null });
  } catch (err) {
    console.error("Delete photo error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Delete post (and try to unlink files)
router.delete("/:id", authenticate, async (req, res) => {
  try {
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });
    if (post.posterEmail !== req.user.email) {
      return res.status(403).json({ success: false, error: "Unauthorized" });
    }

    // Photos are stored in MongoDB, no file cleanup needed
    await post.deleteOne();
    return res.json({ success: true });
  } catch (err) {
    console.error("Delete post error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Admin edit post (full edit capability)
router.patch("/:id/admin-edit", async (req, res) => {
  try {
    const body = req.body || {};
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });

    // Admin can edit any field
    const allowed = [
      "name", "location", "address", "serviceArea", "availableHours", "availability", "contactPhone", "contactEmail", "description", "posterEmail", "ndisRegistered", "specialities"
    ];
    for (const key of allowed) {
      if (body[key] !== undefined) post[key] = body[key];
    }
    post.updatedAt = new Date();
    await post.save();
    return res.json({ success: true, post });
  } catch (err) {
    console.error("Admin edit error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Admin: edit post title and description
router.patch("/:id/admin-edit", async (req, res) => {
  try {
    const { name, description } = req.body;
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: "Post not found" });

    if (name !== undefined) post.name = name;
    if (description !== undefined) post.description = description;
    post.updatedAt = new Date();
    await post.save();

    res.json({ success: true, post });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Approve post
router.post("/:id/approve", async (req, res) => {
  try {
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });
    post.status = "approved";
    post.rejectionNote = undefined;
    post.updatedAt = new Date();
    await post.save();

    // send email to poster
    if (post.posterEmail) {
      try {
        await transporter.sendMail({
          from: process.env.EMAIL_FROM || (process.env.EMAIL_USER || "onsolve.com.au@gmail.com"),
          to: post.posterEmail,
          subject: "Your Support Coordination listing has been approved",
          text: `Hi,\n\nYour listing titled "${post.title || post.name}" has been approved and is now visible on the platform.\n\nThanks,\nUnified Support Team`
        });
      } catch (e) { console.warn("Approval email failed:", e); }
    }

    return res.json({ success: true, post });
  } catch (err) {
    console.error("Approve error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Reject post
router.post("/:id/reject", async (req, res) => {
  try {
    const { note } = req.body || {};
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });
    post.status = "rejected";
    post.rejectionNote = note || "";
    post.updatedAt = new Date();
    await post.save();

    if (post.posterEmail) {
      try {
        await transporter.sendMail({
          from: process.env.EMAIL_FROM || (process.env.EMAIL_USER || "onsolve.com.au@gmail.com"),
          to: post.posterEmail,
          subject: "Your Support Coordination listing has been rejected",
          text: `Hi,\n\nYour listing titled "${post.title || post.name}" was rejected. Note: ${post.rejectionNote || 'No reason provided.'}\n\nYou may edit and resubmit your listing.\n\nThanks,\nUnified Support Team`
        });
      } catch (e) { console.warn("Rejection email failed:", e); }
    }

    return res.json({ success: true, post });
  } catch (err) {
    console.error("Reject error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Express interest on a post
router.post("/:id/interest", async (req, res) => {
  try {
    const { name, email, phone, message } = req.body || {};
    if (!name || !email) return res.status(400).json({ success: false, error: "Name and email required" });
    const post = await Support.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, error: "Not found" });

    const interestedEntry = { name, email, phone, message };
    post.interested = post.interested || [];
    post.interested.push(interestedEntry);
    await post.save();

    // notify poster by email
    if (post.posterEmail) {
      try {
        const html = `
          <p>Hi,</p>
          <p>You have a new enquiry for your listing "${post.title || post.name}"</p>
          <ul>
            <li><strong>Name:</strong> ${name}</li>
            <li><strong>Email:</strong> ${email}</li>
            <li><strong>Phone:</strong> ${phone || '-'} </li>
            <li><strong>Message:</strong> ${message || '-'} </li>
          </ul>
          <p>Thanks,<br/>Unified Support</p>
        `;
        await transporter.sendMail({
          from: process.env.EMAIL_FROM || (process.env.EMAIL_USER || "onsolve.com.au@gmail.com"),
          to: post.posterEmail,
          subject: `Interest received for your listing: ${post.title || post.name}`,
          html
        });
      } catch (e) { console.warn("Interest email failed:", e); }
    }

    return res.json({ success: true });
  } catch (err) {
    console.error("Interest error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});



export default router;
