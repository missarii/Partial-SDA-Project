// subservers/plan-manage.js
import express from "express";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import jsonwebtoken from "jsonwebtoken";

const router = express.Router();

// ---------- EMAIL ----------
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: "onsolve.com.au@gmail.com", pass: "uinipjoddjcxorfh" }
});

// ---------- AUTHENTICATION MIDDLEWARE ----------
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

// ---------- MONGOOSE MODEL ----------
const PlanManagementSchema = new mongoose.Schema({
  posterEmail: { type: String, required: true },
  name: { type: String, required: true },
  businessName: { type: String, required: true },
  serviceArea: { type: String, required: true },
  registrationNumber: { type: String, required: true },
  contactPhone: { type: String, required: true },
  contactEmail: { type: String, required: true },
  description: { type: String, required: true },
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

const PlanManagement = mongoose.models.PlanManagement || mongoose.model("PlanManagement", PlanManagementSchema);

// ---------- ROUTES ----------
router.get("/data", (req, res) => res.json({ message: "Plan Management backend ready" }));

// Get approved posts for public
router.get("/public", async (req, res) => {
  try {
    const list = await PlanManagement.find({ status: "approved" }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Get pending posts (admin)
router.get("/pending", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await PlanManagement.find({ status: "pending" }).sort({ createdAt: -1 });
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

    const doc = await PlanManagement.create({
      posterEmail: userEmail,
      name: data.name || "",
      businessName: data.businessName || "",
      serviceArea: data.serviceArea || "",
      registrationNumber: data.registrationNumber || "",
      contactPhone: data.contactPhone || "",
      contactEmail: data.contactEmail || "",
      description: data.description || ""
    });

    res.json({ success: true, message: "Post created (pending approval)", post: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Get user's own posts
router.get("/mine", authenticate, async (req, res) => {
  try {
    const list = await PlanManagement.find({ posterEmail: req.user.email }).sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// get single post
router.get("/:id", authenticate, async (req, res) => {
  try {
    const doc = await PlanManagement.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false });
    // Allow access if user is the poster or admin
    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }
    res.json({ success: true, data: doc });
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
    const doc = await PlanManagement.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    if (doc.posterEmail !== req.user.email) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    // allow edit only if it's the poster
    const allowed = [
      "name", "businessName", "serviceArea", "registrationNumber", "contactPhone", "contactEmail", "description"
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
  try {
    const doc = await PlanManagement.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    // Check if user is the poster or admin
    if (doc.posterEmail !== req.user.email && req.user.email !== "admin@onsolve.au") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    await PlanManagement.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Post deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// get all posts (admin only - for management)
router.get("/admin/all", authenticate, async (req, res) => {
  if (req.user.email !== "admin@onsolve.au") return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const list = await PlanManagement.find({}).sort({ createdAt: -1 });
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
    const doc = await PlanManagement.findById(id);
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
        subject: "Your Plan Management Service is LIVE!",
        text: `Great news! "${doc.businessName || "untitled"}" has been approved and is now visible publicly on the platform.`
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
    const doc = await PlanManagement.findById(id);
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
        subject: "Your Plan Management Post Was Rejected",
        text: `Reason: ${note || "No reason provided"}`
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

// express interest on a post (public)
router.post("/:id/interest", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, message } = req.body;
    if (!name || (!email && !phone)) return res.status(400).json({ success: false, message: "Provide name and email or phone" });

    const doc = await PlanManagement.findById(id);
    if (!doc) return res.status(404).json({ success: false, message: "Post not found" });

    const entry = { name, email, phone, message };
    if (!doc.interested) doc.interested = [];
    doc.interested.push(entry);
    await doc.save();

    // notify poster by email (best-effort)
    try {
      const mailText = `Someone is interested in your listing "${doc.businessName || "untitled"}"\n\nName: ${name}\nEmail: ${email || "N/A"}\nPhone: ${phone || "N/A"}\nMessage: ${message || ""}`;
      await transporter.sendMail({
        from: "onsolve.com.au@gmail.com",
        to: doc.posterEmail,
        subject: `Interest in your listing "${doc.businessName || "untitled"}"`,
        text: mailText
      });
    } catch (e) { console.warn("Email error", e.message); }

    res.json({ success: true, message: "Interest registered" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// get interested users for a post (poster or admin)
router.get("/:id/interested", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await PlanManagement.findById(id);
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

export default router;
