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
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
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
  postType: { type: String, enum: ["therapist", "organisation"], default: "therapist" },
  fullName: { type: String, required: true }, // For Org: Primary Contact Person
  organisationName: String,
  abn: String,
  businessAddress: String,
  contactRole: String,
  website: String,
  ndisStatus: String,
  ndisProviderNumber: String,
  statesServiced: [String],
  serviceDeliveryMethod: [String],
  
  qualifications: String, // Optional for Org
  state: String, // For therapist (single), for Org we use statesServiced
  serviceLocation: String, // For therapist (suburb/city), for Org we use businessAddress
  contactNumber: { type: String, required: true },
  email: { type: String, required: true },
  aboutYou: { type: String, required: true }, // For Org: About the Organisation
  services: [{ type: String, required: true }],
  description: String, // Optional for Org
  fundingTypeAccepted: [{ type: String, required: true }],
  typeOfClients: [{ type: String, required: true }],
  photo: String, // For Org: Logo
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

// INDEXES
TherapySchema.index({ status: 1 });
TherapySchema.index({ createdAt: -1 });
TherapySchema.index({ updatedAt: -1 });

const Therapy = mongoose.models.Therapy || mongoose.model("Therapy", TherapySchema);

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "Therapy Services backend ready" }));

// get last update timestamp
router.get("/last-update", async (req, res) => {
  try {
    const latest = await Therapy.findOne({ status: "approved" }).sort({ updatedAt: -1 }).select("updatedAt").lean();
    const total = await Therapy.countDocuments({ status: "approved" });
    res.json({ 
      success: true, 
      timestamp: latest ? new Date(latest.updatedAt).getTime() : 0,
      total: total
    });
  } catch (err) {
    res.json({ success: false, timestamp: 0, total: 0 });
  }
});

// get mine last update timestamp and count
router.get("/mine/last-update", authenticate, async (req, res) => {
  try {
    const email = req.user.email;
    const latest = await Therapy.findOne({ posterEmail: email }).sort({ updatedAt: -1 }).select("updatedAt").lean();
    const total = await Therapy.countDocuments({ posterEmail: email });
    res.json({ 
      success: true, 
      timestamp: latest ? new Date(latest.updatedAt).getTime() : 0,
      total: total
    });
  } catch (err) {
    res.json({ success: false, timestamp: 0, total: 0 });
  }
});

// get public (approved) posts with optional filters
router.get("/public", async (req, res) => {
  try {
    const { search, location, state, services } = req.query;
    let query = { status: "approved" };

    // Text search on fullName, qualifications, serviceLocation, description, aboutYou
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { fullName: regex },
        { organisationName: regex },
        { qualifications: regex },
        { serviceLocation: regex },
        { businessAddress: regex },
        { description: regex },
        { aboutYou: regex }
      ];
    }

    // Exact match for location
    if (location) query.serviceLocation = new RegExp(location, 'i'); // Case-insensitive for location

    // State filter
    if (state) query.state = state;

    // Services filter (array contains)
    if (services) query.services = { $in: [services] };

    // Pagination
    const p = parseInt(req.query.page) || 1;
    const l = parseInt(req.query.limit) || 12;
    const skip = (p - 1) * l;

    const total = await Therapy.countDocuments(query);
    const list = await Therapy.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(l)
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

// Create post
router.post("/post", authenticate, async (req, res) => {
  try {
    const data = req.body;
    data.posterEmail = req.user.email; 
    
    let required = ["fullName", "contactNumber", "email", "aboutYou", "services", "fundingTypeAccepted", "typeOfClients"];
    
    if (data.postType === "organisation") {
      required = [...required, "organisationName", "abn", "businessAddress", "contactRole", "ndisStatus", "statesServiced", "serviceDeliveryMethod"];
    } else {
      // Default to therapist
      data.postType = "therapist";
      required = [...required, "qualifications", "state", "serviceLocation", "description"];
    }

    for (const field of required) {
      if (!data[field] || (Array.isArray(data[field]) && data[field].length === 0)) {
        return res.status(400).json({ success: false, message: `Missing or empty ${field}` });
      }
    }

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
  try {
    const email = req.user.email;
    const page  = parseInt(req.query.page) || 0;  // 0 = all
    const limit = parseInt(req.query.limit) || 10;

    const totalCount = await Therapy.countDocuments({ posterEmail: email });

    let query = Therapy.find({ posterEmail: email }).sort({ createdAt: -1 });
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
    if (doc.posterEmail !== req.user.email && !req.user.isAdmin) {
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
  if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const page   = Math.max(1, parseInt(req.query.page)   || 1);
    const limit  = Math.min(50, parseInt(req.query.limit)  || 20);
    const skip   = (page - 1) * limit;
    const status = req.query.status;
    const search = req.query.search;

    const filter = status ? { status } : {};
    if (search) {
      const regex = new RegExp(search, 'i');
      filter.$or = [
        { fullName: regex },
        { organisationName: regex },
        { posterEmail: regex },
        { serviceLocation: regex },
        { businessAddress: regex },
        { description: regex }
      ];
    }
    const total  = await Therapy.countDocuments(filter);

    let query = Therapy.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);

    // Exclude photo blobs from list view if lean requested
    if (req.query.lean !== "false") query = query.select("-photo");

    const list = await query.lean();

    res.json({ success: true, data: list, total, page, limit, pages: Math.ceil(total / limit) });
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
    const doc = await Therapy.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Admin can edit any field
    const allowed = [
      "postType", "fullName", "organisationName", "abn", "businessAddress", "contactRole", "website",
      "ndisStatus", "ndisProviderNumber", "statesServiced", "serviceDeliveryMethod",
      "qualifications", "state", "serviceLocation", "contactNumber", "email",
      "aboutYou", "services", "description", "fundingTypeAccepted", "typeOfClients", "status", "rejectionNote"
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

// approve a post (admin only)
router.patch("/:id/approve", authenticate, async (req, res) => {
  if (!req.user.isAdmin) return res.status(403).json({ success: false, message: "Admin access required" });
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
      const isOrg = doc.postType === 'organisation';
      const displayName = isOrg ? doc.organisationName : doc.fullName;
      const displayLocation = isOrg ? doc.businessAddress : `${doc.serviceLocation} (${doc.state || ''})`;
      
      const emailBody = `Hi ${doc.fullName},

Wonderful news! Your ${isOrg ? 'organisation' : 'therapy services'} profile is now LIVE on Unified Support.

Profile Details:
- Name: ${displayName}
- Type: ${isOrg ? 'Organisation' : 'Individual Therapist'}
${isOrg ? `- ABN: ${doc.abn || 'N/A'}\n- NDIS Status: ${doc.ndisStatus || 'N/A'}\n- Business Address: ${doc.businessAddress}` : `- Qualifications: ${doc.qualifications || 'N/A'}\n- Service Location: ${displayLocation}`}
- Contact: ${doc.contactNumber}
- Services Offered: ${doc.services?.join(", ") || 'N/A'}

You can now view your listing publicly on our platform.

Thank you for being part of Unified Support!`;

      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `LIVE: Your ${isOrg ? 'Organisation' : 'Therapy'} Profile - ${displayName}`,
        text: emailBody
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
    const doc = await Therapy.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    doc.status = "rejected";
    doc.rejectionNote = note || "No note provided";
    doc.updatedAt = new Date();
    await doc.save();

    // optional email
    try {
      const isOrg = doc.postType === 'organisation';
      const displayName = isOrg ? doc.organisationName : doc.fullName;

      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `Update regarding your profile: ${displayName}`,
        text: `Hi ${doc.fullName},

Thank you for submitting your ${isOrg ? 'organisation' : 'therapy services'} profile to Unified Support.

After reviewing your submission for "${displayName}", we unfortunately cannot approve it at this time for the following reason:

Reason: ${doc.rejectionNote}

You can log in to your dashboard, edit your profile based on the feedback above, and resubmit it for review.

Thank you for your understanding.

Best regards,
The Unified Support Team`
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
    if (doc.posterEmail !== req.user.email && !req.user.isAdmin) return res.status(403).json({ success: false, message: "Unauthorized" });

    res.json({ success: true, data: doc.interested });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

export default router;
