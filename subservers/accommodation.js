// subservers/accommodation.js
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
const AccommodationSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  title: String,
  location: String,
  state: String, // Australian state abbreviation e.g. VIC, NSW
  fundingEligibility: String,
  designCategory: String,
  silAvailability: String,
  respiteAvailability: String,
  stayLength: String,
  accessibilityFeatures: [String],
  contactPhone: String,
  description: String,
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

// INDEXES for performance and to prevent memory limit issues during sorting
AccommodationSchema.index({ status: 1 });
AccommodationSchema.index({ createdAt: -1 });
AccommodationSchema.index({ updatedAt: -1 });

const Accommodation = mongoose.models.Accommodation || mongoose.model("Accommodation", AccommodationSchema);

// MIGRATION: Ensure all existing documents have an updatedAt field.
(async () => {
  try {
    const result = await Accommodation.updateMany(
      { updatedAt: { $exists: false } },
      { $set: { updatedAt: new Date() } }
    );
    if (result.modifiedCount > 0) {
      console.log(`[MIGRATION] Updated ${result.modifiedCount} accommodation posts with missing updatedAt.`);
    }
  } catch (err) {
    console.warn("[MIGRATION] Failed to update missing updatedAt fields", err.message);
  }
})();

// ---------- ROUTES ----------

// health
router.get("/data", (req, res) => res.json({ message: "Accommodation backend working" }));

// get last update timestamp
router.get("/last-update", async (req, res) => {
  try {
    const latest = await Accommodation.findOne({ status: "approved" }).sort({ updatedAt: -1 }).select("updatedAt").lean();
    const total = await Accommodation.countDocuments({ status: "approved" });
    res.json({ 
      success: true, 
      timestamp: latest ? new Date(latest.updatedAt).getTime() : 0,
      total: total
    });
  } catch (err) {
    res.json({ success: false, timestamp: 0, total: total || 0 });
  }
});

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
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
};

// get mine last update timestamp and count
router.get("/mine/last-update", authenticate, async (req, res) => {
  try {
    const email = req.user.email;
    const latest = await Accommodation.findOne({ posterEmail: email }).sort({ updatedAt: -1 }).select("updatedAt").lean();
    const total = await Accommodation.countDocuments({ posterEmail: email });
    res.json({ 
      success: true, 
      timestamp: latest ? new Date(latest.updatedAt).getTime() : 0,
      total: total
    });
  } catch (err) {
    res.json({ success: false, timestamp: 0, total: 0 });
  }
});

// create a new post (JSON).
router.post("/post", authenticate, async (req, res) => {
  try {
    const data = req.body;
    const userEmail = req.user.email;

    const doc = await Accommodation.create({
      posterEmail: userEmail,
      title: data.title || "",
      location: data.location || "",
      state: data.state || "",
      fundingEligibility: data.fundingEligibility || "",
      designCategory: data.designCategory || "",
      silAvailability: data.silAvailability || "No",
      respiteAvailability: data.respiteAvailability || "No",
      stayLength: data.stayLength || "",
      accessibilityFeatures: data.accessibilityFeatures || [],
      description: data.description || "",
      contactPhone: data.contactPhone || "",
      photos: [],
      createdAt: new Date(),
      updatedAt: new Date()
    });

    res.json({ success: true, message: "Post created (pending approval)", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// upload photos for a post
router.post("/:id/photo", authenticate, upload.array("photos", 10), async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Accommodation.findById(id);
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

// get pending posts (admin) — lean=true strips photos for fast list loading
router.get("/pending", authenticate, async (req, res) => {
  if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip  = (page - 1) * limit;

    const total = await Accommodation.countDocuments({ status: "pending" });
    let query = Accommodation.find({ status: "pending" }).sort({ createdAt: -1 }).skip(skip).limit(limit);

    // Strip photo data for list view — photos are huge Base64 strings
    if (req.query.lean !== "false") query = query.select("-photos");

    const list = await query.lean();

    // Attach photo count separately
    const ids = list.map(p => p._id);
    const photoCounts = await Accommodation.aggregate([
      { $match: { _id: { $in: ids } } },
      { $project: { photoCount: { $size: { $ifNull: ["$photos", []] } } } }
    ]);
    const countMap = {};
    photoCounts.forEach(p => { countMap[String(p._id)] = p.photoCount; });
    list.forEach(p => { p.photoCount = countMap[String(p._id)] || 0; });

    res.json({ success: true, data: list, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get public (approved) posts with optional filters and pagination
router.get("/public", async (req, res) => {
  try {
    const { search, designCategory, silAvailability, location, state, page = 1, limit = 12 } = req.query;
    let query = { status: "approved" };

    // Text search on title, location, description
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { title: regex },
        { location: regex },
        { description: regex }
      ];
    }

    // Exact match filters
    if (designCategory) query.designCategory = designCategory;
    if (silAvailability) query.silAvailability = silAvailability;
    if (location) query.location = new RegExp(location, 'i'); // Case-insensitive for location
    if (state) query.state = state; // Filter by state abbreviation

    // Pagination preparation
    const p = parseInt(page);
    const l = parseInt(limit);
    const skip = (p - 1) * l;

    const total = await Accommodation.countDocuments(query);
    
    // OPTIMIZATION: Use .select() and $slice: 1 to only return the PREVIEW (first photo).
    // Use .lean() for faster query execution.
    const list = await Accommodation.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(l)
      .select({ photos: { $slice: 1 } })
      .lean();
      
    res.json({ 
      success: true, 
      data: list,
      total,
      totalPages: Math.ceil(total / l),
      currentPage: p
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get posts by poster email
router.get("/mine", authenticate, async (req, res) => {
  try {
    const email  = req.user.email;
    const page   = parseInt(req.query.page)  || 0;   // 0 = all
    const limit  = parseInt(req.query.limit) || 10;
    const status = req.query.status && req.query.status !== "all" ? req.query.status : null;

    const filter = status ? { posterEmail: email, status } : { posterEmail: email };

    const totalCount = await Accommodation.countDocuments(filter);

    let query = Accommodation.find(filter)
      .sort({ createdAt: -1 })
      .select({ photos: { $slice: 1 } });

    if (page > 0) {
      query = query.skip((page - 1) * limit).limit(limit);
    }

    const list = await query.lean();
    const totalPages = page > 0 ? Math.ceil(totalCount / limit) : 1;

    res.json({ success: true, data: list, totalCount, totalPages, page: page || 1 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// approve a post (admin only)
router.patch("/:id/approve", authenticate, async (req, res) => {
  if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const { id } = req.params;
    const doc = await Accommodation.findById(id);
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
        subject: "Your accommodation was approved",
        text: `Your listing "${doc.title || "untitled"}" has been approved and is now public.`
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
    if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
    const { id } = req.params;
    const { note } = req.body;
    const doc = await Accommodation.findById(id);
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
        subject: "Your accommodation was rejected",
        text: `Your listing "${doc.title || "untitled"}" has been rejected. Note from admin: ${doc.rejectionNote}`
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
    const doc = await Accommodation.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    if (doc.posterEmail !== req.user.email) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // allow edit only if it's the poster
    const allowed = [
      "title", "location", "state", "fundingEligibility", "designCategory",
      "silAvailability", "respiteAvailability", "stayLength", "accessibilityFeatures", "description", "contactPhone"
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
    const doc = await Accommodation.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Allow deletion if it's the poster or an admin
    if (doc.posterEmail !== req.user.email && !req.user.isAdmin) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // Photos are stored in MongoDB, no file cleanup needed
    await Accommodation.findByIdAndDelete(id);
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

    const doc = await Accommodation.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    // Allow deletion if it's the poster or an admin
    if (doc.posterEmail !== req.user.email && !req.user.isAdmin) {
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

// admin edit post (full edit capability)
router.patch("/:id/admin-edit", authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
    const { id } = req.params;
    const body = req.body;
    const doc = await Accommodation.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Admin can edit any field
    const allowed = [
      "title", "location", "state", "fundingEligibility", "designCategory",
      "silAvailability", "respiteAvailability", "stayLength", "accessibilityFeatures",
      "description", "status", "rejectionNote", "contactPhone"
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
    const doc = await Accommodation.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Only poster or admin can view interested users
    if (doc.posterEmail !== req.user.email && !req.user.isAdmin) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    res.json({ success: true, data: doc.interested || [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// get all posts (admin only) — paginated & lean (no photo blobs) for the list view
router.get("/admin/all", authenticate, async (req, res) => {
  if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const page   = Math.max(1, parseInt(req.query.page)   || 1);
    const limit  = Math.min(50, parseInt(req.query.limit)  || 20);
    const skip   = (page - 1) * limit;
    const status = req.query.status; // optional filter: pending | approved | rejected
    const search = req.query.search;

    const filter = status ? { status } : {};
    if (search) {
      const regex = new RegExp(search, 'i');
      filter.$or = [{ title: regex }, { posterEmail: regex }, { location: regex }, { description: regex }];
    }
    const total  = await Accommodation.countDocuments(filter);

    let query = Accommodation.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);

    // CRITICAL: exclude photo Base64 blobs from list — they can be 10s of MB per post
    if (req.query.lean !== "false") query = query.select("-photos");

    const list = await query.lean();

    // Attach accurate photo counts via a lightweight aggregation
    const ids = list.map(p => p._id);
    if (ids.length > 0) {
      const photoCounts = await Accommodation.aggregate([
        { $match: { _id: { $in: ids } } },
        { $project: { photoCount: { $size: { $ifNull: ["$photos", []] } } } }
      ]);
      const countMap = {};
      photoCounts.forEach(p => { countMap[String(p._id)] = p.photoCount; });
      list.forEach(p => { p.photoCount = countMap[String(p._id)] || 0; });
    }

    res.json({ success: true, data: list, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// get photos for a single post (admin lazy-loads on demand)
router.get("/:id/photos", authenticate, async (req, res) => {
  if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const doc = await Accommodation.findById(req.params.id).select("photos").lean();
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    res.json({ success: true, photos: doc.photos || [] });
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

    const doc = await Accommodation.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    const entry = { name, email, phone, message };
    doc.interested.push(entry);
    await doc.save();

    // notify poster by email (best-effort)
    try {
      const mailText = `Someone is interested in your listing "${doc.title || "untitled"}"\n\nName: ${name}\nEmail: ${email || "N/A"}\nPhone: ${phone || "N/A"}\nMessage: ${message || ""}`;
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `Interest in your listing "${doc.title || "untitled"}"`,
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
    const doc = await Accommodation.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    res.json({ success: true, data: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

export default router;
