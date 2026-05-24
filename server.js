// server.js (ESM - Node 20+) - Restart Triggered
import express from "express";
import mongoose from "mongoose";
import bodyParser from "body-parser";
import cors from "cors";
import bcrypt from "bcrypt";
import nodemailer from "nodemailer";
import cookieParser from "cookie-parser";
import jsonwebtoken from "jsonwebtoken";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";
const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(cookieParser());
// serve static public folder
app.use(express.static(path.join(__dirname, "public")));

// ----------------- JWT MIDDLEWARE -----------------
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
  if (!token) return res.status(401).json({ success: false, message: "Access token required" });

  jsonwebtoken.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ success: false, message: "Invalid token" });
    req.user = user;
    next();
  });
};
// ----------------- DB -----------------
const MONGO_URL = process.env.MONGO_URL || "mongodb+srv://missari:missari123@cluster0.2uqs2.mongodb.net/sda_revamp";
mongoose.connect(MONGO_URL, {
  autoIndex: true,
  serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
  socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
  bufferCommands: false, // Disable mongoose buffering
  maxPoolSize: 10, // Maintain up to 10 socket connections
})
  .then(async () => {
    console.log("MongoDB Connected");
    // Create admin user if not exists
    const adminEmail = "admin@onsolve.au";
    const adminExists = await User.findOne({ email: adminEmail });
    if (!adminExists) {
      const hashed = await bcrypt.hash("OnSolve@621126", 10);
      await User.create({ name: "Admin", email: adminEmail, password: hashed });
      console.log("Admin user created");
    }

    // ----------------- SUBSERVERS (defensive) -----------------
    const subservers = ["accommodation", "assistive", "cleaning", "early-childhood",
      "support", "gardening", "transport", "plan-manage", "therapy", "employment", "social"];
    for (const name of subservers) {
      try {
        // dynamic import so missing files don't crash the entire server
        const modulePath = `./subservers/${name}.js`;
        // eslint-disable-next-line no-await-in-loop
        const imported = await import(modulePath);
        const router = imported.default || imported.router || imported;
        app.use(`/${name}`, router);
        console.log(`Mounted /${name} from ${modulePath}`);
      } catch (err) {
        console.warn(`Could not load ./subservers/${name}.js — mounting placeholder. Error:`, err.message);
        // placeholder router returning 501 so the app doesn't crash
        const placeholder = express.Router();
        placeholder.all("/*", (req, res) => res.status(501).json({ error: `${name} subserver not implemented` }));
        app.use(`/${name}`, placeholder);
      }
    }
    // ----------------- START -----------------
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => console.log(`Server started on ${PORT}`));
  })
  .catch(err => {
    console.error("MongoDB connection error:", err);
    process.exit(1); // Exit if MongoDB connection fails
  });
// ----------------- MODEL -----------------
const UserSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String
}, { timestamps: true });
const User = mongoose.models.User || mongoose.model("User", UserSchema);
// ----------------- EMAIL OTP -----------------
// NOTE: use env vars for credentials in production
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER || "onsolve.com.au@gmail.com",
    pass: process.env.EMAIL_PASS || "uinipjoddjcxorfh"
  }
});
let OTP_STORE = {};        // signup OTP store
let RESET_OTP_STORE = {};  // password-reset OTP store (separate to avoid clashes)
// ----------------- SEND OTP -----------------
app.post("/send-otp", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: "Email required" });
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    OTP_STORE[email] = { otp, createdAt: Date.now() };
    console.log("OTP for", email, "is", otp);
    await transporter.sendMail({
      from: process.env.EMAIL_USER || "onsolve.com.au@gmail.com",
      to: email,
      subject: "Your OTP",
      text: `Your OTP is ${otp}. It expires in 10 minutes.`
    });
    return res.json({ success: true, message: "OTP sent!" });
  } catch (err) {
    console.error("send-otp error:", err);
    return res.status(500).json({ success: false, message: "Failed to send OTP" });
  }
});
// ----------------- SIGNUP -----------------
app.post("/signup", async (req, res) => {
  try {
    const { name, email, otp, password } = req.body;
    if (!name || !email || !otp || !password) {
      return res.status(400).json({ success: false, message: "All fields required" });
    }
    const record = OTP_STORE[email];
    if (!record || record.otp !== otp) {
      return res.json({ success: false, message: "Invalid or expired OTP" });
    }
    // optional expiry (10 minutes)
    if (Date.now() - record.createdAt > 10 * 60 * 1000) {
      delete OTP_STORE[email];
      return res.json({ success: false, message: "OTP expired" });
    }
    const hashed = await bcrypt.hash(password, 10);
    const existing = await User.findOne({ email });
    if (existing) return res.json({ success: false, message: "User already exists" });
    await User.create({ name, email, password: hashed });
    delete OTP_STORE[email];
    return res.json({ success: true, message: "Signup Success" });
  } catch (err) {
    console.error("signup error:", err);
    return res.status(500).json({ success: false, message: "Signup failed" });
  }
});
// ----------------- LOGIN -----------------
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: "Email & password required" });

    // Special case for admin
    if (email === "admin@onsolve.au" && password === "OnSolve@621126") {
      const token = jsonwebtoken.sign({ email: "admin@onsolve.au", name: "Admin", isAdmin: true }, JWT_SECRET, { expiresIn: '24h' });
      return res.json({ success: true, message: "Admin Login Success", name: "Admin", token });
    }

    const user = await User.findOne({ email });
    if (!user) return res.json({ success: false, message: "User not found" });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.json({ success: false, message: "Wrong password" });

    const token = jsonwebtoken.sign({ email: user.email, name: user.name, isAdmin: false }, JWT_SECRET, { expiresIn: '24h' });
    return res.json({ success: true, message: "Login Success", name: user.name, token });
  } catch (err) {
    console.error("login error:", err);
    return res.status(500).json({ success: false, message: "Login failed" });
  }
});
// ----------------- FORGOT PASSWORD — Send reset OTP -----------------
app.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: "Email required" });

    // Only allow reset for existing users
    const user = await User.findOne({ email });
    if (!user) return res.json({ success: false, message: "No account found with that email" });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    RESET_OTP_STORE[email] = { otp, createdAt: Date.now() };

    await transporter.sendMail({
      from: `"Unified Support" <${process.env.EMAIL_USER || "onsolve.com.au@gmail.com"}>`,
      to: email,
      subject: "Password Reset OTP — Unified Support",
      html: `
        <div style="font-family:Outfit,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#f8fafc;border-radius:16px;">
          <h2 style="color:#007bff;margin-bottom:8px;">Password Reset</h2>
          <p style="color:#343a40;font-size:1rem;margin-bottom:24px;">You requested a password reset for your Unified Support account.</p>
          <div style="background:#fff;border:1px solid #dee2e6;border-radius:12px;padding:24px;text-align:center;margin-bottom:24px;">
            <p style="font-size:0.85rem;color:#6c757d;margin-bottom:8px;letter-spacing:0.05em;">YOUR RESET CODE</p>
            <p style="font-size:2.4rem;font-weight:700;letter-spacing:0.18em;color:#007bff;margin:0;">${otp}</p>
            <p style="font-size:0.8rem;color:#adb5bd;margin-top:10px;">Expires in 10 minutes</p>
          </div>
          <p style="font-size:0.85rem;color:#6c757d;">If you didn't request this, you can safely ignore this email.</p>
        </div>
      `
    });

    return res.json({ success: true, message: "OTP sent to your email" });
  } catch (err) {
    console.error("forgot-password error:", err);
    return res.status(500).json({ success: false, message: "Failed to send OTP" });
  }
});

// ----------------- RESET PASSWORD — Verify OTP & set new password -----------------
app.post("/reset-password", async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ success: false, message: "Email, OTP and new password are required" });
    }

    const record = RESET_OTP_STORE[email];
    if (!record) return res.json({ success: false, message: "No OTP requested for this email" });
    if (record.otp !== otp) return res.json({ success: false, message: "Incorrect OTP" });
    if (Date.now() - record.createdAt > 10 * 60 * 1000) {
      delete RESET_OTP_STORE[email];
      return res.json({ success: false, message: "OTP has expired. Please request a new one." });
    }

    if (newPassword.length < 6) {
      return res.json({ success: false, message: "Password must be at least 6 characters" });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    const user = await User.findOneAndUpdate({ email }, { password: hashed });
    if (!user) return res.json({ success: false, message: "User not found" });

    delete RESET_OTP_STORE[email];
    return res.json({ success: true, message: "Password reset successfully! You can now login." });
  } catch (err) {
    console.error("reset-password error:", err);
    return res.status(500).json({ success: false, message: "Reset failed" });
  }
});

// ----------------- ME -----------------
app.get("/me", authenticateToken, (req, res) => {
  res.json({ success: true, name: req.user.name, email: req.user.email, isAdmin: req.user.isAdmin });
});
