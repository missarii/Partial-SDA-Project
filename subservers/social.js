// subservers/social.js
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
const SocialSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  activityName: { type: String, required: true },
  type: { type: String, enum: ["Sports Activities", "Arts & Culture", "Group Programs"], required: true },
  location: { type: String, required: true },
  date: { type: String, required: true }, // ISO date string
  contactPhone: String,
  contactEmail: String,
  features: String,
  description: { type: String, required: true },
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
const Social = mongoose.models.Social || mongoose.model("Social", SocialSchema);

// ---------- ROUTES ----------

// health
router.get("/data", (req, res) => res.json({ message: "Social Programs backend ready" }));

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

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "Social Programs backend ready" }));

// get pending posts (admin) - moved before parameterized routes
router.get("/pending", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await Social.find({ status: "pending" }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get public (approved) posts with optional filters - moved before parameterized routes
router.get("/public", async (req, res) => {
  try {
    console.log("Public route called with query:", req.query);
    const { search, type, location } = req.query;
    let query = { status: "approved" };

    // Text search on activityName, location, description
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { activityName: regex },
        { location: regex },
        { description: regex }
      ];
    }

    // Exact match filters
    if (type) query.type = type;
    if (location) query.location = new RegExp(location, 'i'); // Case-insensitive for location

    console.log("Query:", query);
    const list = await Social.find(query).sort({ createdAt: -1 });
    console.log("Found posts:", list.length);
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get posts by poster email - moved before parameterized routes
router.get("/mine", authenticate, async (req, res) => {
  try {
    const email = req.user.email;
    const list = await Social.find({ posterEmail: email }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get all posts (admin only - for management) - moved before parameterized routes
router.get("/admin/all", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await Social.find({}).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// create a new post (JSON).
router.post("/post", authenticate, async (req, res) => {
  try {
    const data = req.body;
    const userEmail = req.user.email;

    const doc = await Social.create({
      posterEmail: userEmail,
      activityName: data.activityName || "",
      type: data.type || "",
      location: data.location || "",
      date: data.date || "",
      contactPhone: data.contactPhone || "",
      contactEmail: data.contactEmail || "",
      features: data.features || "",
      description: data.description || "",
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
    const doc = await Social.findById(id);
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

// Get single post - parameterized route at the end
router.get("/:id", async (req, res) => {
  const doc = await Social.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false });
  res.json({ success: true, data: doc });
});

// edit a post (poster can edit their own post)
router.patch("/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    const doc = await Social.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    if (doc.posterEmail !== req.user.email) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // allow edit only if it's the poster
    const allowed = [
      "activityName", "type", "location", "date", "contactPhone", "contactEmail", "features", "description"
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

// delete a post (poster or admin)
router.delete("/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Social.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Allow deletion if it's the poster or an admin
    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // Photos are stored in MongoDB, no file cleanup needed
    await Social.findByIdAndDelete(id);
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

    const doc = await Social.findById(id);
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



// approve a post (admin only)
router.patch("/:id/approve", async (req, res) => {
  try {
    console.log("Approving post:", req.params.id);
    const doc = await Social.findById(req.params.id);
    if (!doc) {
      console.log("Post not found:", req.params.id);
      return res.status(404).json({ success: false });
    }
    console.log("Post status before:", doc.status);
    doc.status = "approved";
    doc.rejectionNote = null;
    doc.updatedAt = new Date();
    await doc.save();
    console.log("Post status after:", doc.status);
    res.json({ success: true });
  } catch (err) {
    console.error("Approve error:", err);
    res.status(500).json({ success: false });
  }
});

// reject a post with note
router.patch("/:id/reject", authenticate, async (req, res) => {
  try {
    if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
    const { id } = req.params;
    const { note } = req.body;
    const doc = await Social.findById(id);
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
        subject: "Your social program was rejected",
        text: `Your listing "${doc.activityName || "untitled"}" has been rejected. Note from admin: ${doc.rejectionNote}`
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

// admin edit post (full edit capability)
router.patch("/:id/admin-edit", authenticate, async (req, res) => {
  try {
    if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
    const { id } = req.params;
    const body = req.body;
    const doc = await Social.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Admin can edit any field
    const allowed = [
      "activityName", "type", "location", "date", "contactPhone", "contactEmail", "features", "description", "status", "rejectionNote"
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

// get interested users for a post (poster or admin)
router.get("/:id/interested", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Social.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Only poster or admin can view interested users
    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    res.json({ success: true, data: doc.interested || [] });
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

    const doc = await Social.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    const entry = { name, email, phone, message };
    doc.interested.push(entry);
    await doc.save();

    // notify poster by email (best-effort)
    try {
      const mailText = `Someone is interested in your listing "${doc.activityName || "untitled"}"\n\nName: ${name}\nEmail: ${email || "N/A"}\nPhone: ${phone || "N/A"}\nMessage: ${message || ""}`;
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `Interest in your listing "${doc.activityName || "untitled"}"`,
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
