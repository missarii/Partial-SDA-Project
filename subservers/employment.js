import mongoose from 'mongoose';
import express from 'express';
import multer from 'multer';
import jsonwebtoken from 'jsonwebtoken';



const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";

// ---------- SCHEMA ----------
const EmploymentSchema = new mongoose.Schema({
    posterEmail: { type: String, required: true },
    employerName: { type: String, required: true },
    registrationNumber: String,
    bio: { type: String, required: true },
    contactPhone: { type: String, required: true },
    contactEmail: { type: String, required: true },
    location: { type: String, required: true },
    postType: { type: String, enum: ['Job Listing', 'Training Program'], default: 'Job Listing' },

    // Job Specific
    jobTitle: String,
    industry: String,
    workType: { type: String, enum: ['Full Time', 'Part Time'] },
    mode: { type: String, enum: ['Online', 'Physical', 'Hybrid'] },
    jobDescription: String,

    // Program Specific
    programName: String,
    startDateTime: Date,
    videoUrl: String,
    programDescription: String,

    // Media
    profilePhoto: String, // Single URL
    photos: [String],     // Gallery URLs

    // Status
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    rejectionNote: String,

    // Interested Users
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

const Employment = mongoose.models.Employment || mongoose.model('Employment', EmploymentSchema);

// ---------- MULTER (Memory Storage for MongoDB) ----------
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit per file
});

// ---------- MIDDLEWARE ----------
const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) return res.status(401).json({ success: false, message: "Access token required" });

    jsonwebtoken.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ success: false, message: "Invalid token" });
        req.user = user;
        next();
    });
};

const isAdmin = (req, res, next) => {
    if (req.user && (req.user.isAdmin || req.user.email === 'admin@onsolve.au')) {
        next();
    } else {
        res.status(403).json({ success: false, message: "Admin access required" });
    }
};

// ---------- ROUTES ----------

// 1. Public Get (Search & Filter)
router.get('/public', async (req, res) => {
    try {
        const { search, location, postType, industry, workType, mode } = req.query;
        let query = { status: 'approved' };

        if (search) {
            const regex = new RegExp(search, 'i');
            query.$or = [
                { jobTitle: regex },
                { programName: regex },
                { employerName: regex },
                { jobDescription: regex },
                { programDescription: regex }
            ];
        }
        if (location) query.location = new RegExp(location, 'i');
        if (postType) query.postType = postType;
        if (industry) query.industry = new RegExp(industry, 'i');
        if (workType) query.workType = workType;
        if (mode) query.mode = mode;

        const posts = await Employment.find(query).sort({ createdAt: -1 });
        res.json({ success: true, data: posts });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 2. Create Post
router.post('/post', verifyToken, async (req, res) => {
    try {
        const newPost = new Employment({
            ...req.body,
            posterEmail: req.user.email, // Enforce poster email from token
            status: 'pending'
        });
        await newPost.save();
        res.json({ success: true, post: newPost });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
});

// 3. Upload Photos
router.post('/:id/upload', verifyToken, upload.fields([{ name: 'profilePhoto', maxCount: 1 }, { name: 'photos', maxCount: 10 }]), async (req, res) => {
    try {
        const post = await Employment.findById(req.params.id);
        if (!post) return res.status(404).json({ success: false, message: "Post not found" });

        // Check ownership
        if (post.posterEmail !== req.user.email && !req.user.isAdmin) {
            return res.status(403).json({ success: false, message: "Unauthorized" });
        }

        // Convert profile photo to Base64
        if (req.files['profilePhoto']) {
            const file = req.files['profilePhoto'][0];
            const base64 = file.buffer.toString('base64');
            const mimeType = file.mimetype;
            post.profilePhoto = `data:${mimeType};base64,${base64}`;
        }

        // Convert gallery photos to Base64
        if (req.files['photos']) {
            const base64Images = req.files['photos'].map(file => {
                const base64 = file.buffer.toString('base64');
                const mimeType = file.mimetype;
                return `data:${mimeType};base64,${base64}`;
            });
            post.photos = [...(post.photos || []), ...base64Images];
        }

        await post.save();
        res.json({ success: true, data: post });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 4. Get My Posts
router.get('/mine', verifyToken, async (req, res) => {
    try {
        const posts = await Employment.find({ posterEmail: req.user.email }).sort({ createdAt: -1 });
        res.json({ success: true, data: posts });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 5. Get Single Post
router.get('/:id', async (req, res) => {
    try {
        const post = await Employment.findById(req.params.id);
        if (!post) return res.status(404).json({ success: false, message: "Post not found" });
        res.json({ success: true, data: post });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 6. Update Post
router.patch('/:id', verifyToken, async (req, res) => {
    try {
        const post = await Employment.findById(req.params.id);
        if (!post) return res.status(404).json({ success: false, message: "Post not found" });

        if (post.posterEmail !== req.user.email && !req.user.isAdmin) {
            return res.status(403).json({ success: false, message: "Unauthorized" });
        }

        // Update fields
        Object.assign(post, req.body);
        post.updatedAt = Date.now();

        // If user edits, set to pending if it was approved
        if (post.status === 'approved' && !req.user.isAdmin) {
            post.status = 'pending';
        }

        await post.save();
        res.json({ success: true, data: post });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 7. Delete Post
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const post = await Employment.findById(req.params.id);
        if (!post) return res.status(404).json({ success: false, message: "Post not found" });

        if (post.posterEmail !== req.user.email && !req.user.isAdmin) {
            return res.status(403).json({ success: false, message: "Unauthorized" });
        }

        await Employment.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: "Post deleted" });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 8. Delete Photo
router.delete('/:id/photo', verifyToken, async (req, res) => {
    try {
        const { photoUrl } = req.body;
        const post = await Employment.findById(req.params.id);
        if (!post) return res.status(404).json({ success: false, message: "Post not found" });

        if (post.posterEmail !== req.user.email && !req.user.isAdmin) {
            return res.status(403).json({ success: false, message: "Unauthorized" });
        }

        if (post.photos) {
            post.photos = post.photos.filter(p => p !== photoUrl);
        }
        await post.save();
        res.json({ success: true, data: post });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 9. Express Interest
router.post('/:id/interest', async (req, res) => {
    try {
        const { name, email, phone, message } = req.body;
        const post = await Employment.findById(req.params.id);
        if (!post) return res.status(404).json({ success: false, message: "Post not found" });

        if (!post.interested) post.interested = [];
        post.interested.push({ name, email, phone, message });
        await post.save();
        res.json({ success: true, message: "Interest sent" });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 10. Get Interested Users (Owner/Admin only)
router.get('/:id/interested', verifyToken, async (req, res) => {
    try {
        const post = await Employment.findById(req.params.id);
        if (!post) return res.status(404).json({ success: false, message: "Post not found" });

        if (post.posterEmail !== req.user.email && !req.user.isAdmin) {
            return res.status(403).json({ success: false, message: "Unauthorized" });
        }

        res.json({ success: true, data: post.interested || [] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// ---------- ADMIN ROUTES ----------

// 11. Get All Posts (Admin)
router.get('/admin/all', verifyToken, isAdmin, async (req, res) => {
    try {
        const posts = await Employment.find().sort({ createdAt: -1 });
        res.json({ success: true, data: posts });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 12. Approve Post
router.patch('/:id/approve', verifyToken, isAdmin, async (req, res) => {
    try {
        const post = await Employment.findByIdAndUpdate(req.params.id, { status: 'approved', rejectionNote: null }, { new: true });
        res.json({ success: true, data: post });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 13. Reject Post
router.patch('/:id/reject', verifyToken, isAdmin, async (req, res) => {
    try {
        const { note } = req.body;
        const post = await Employment.findByIdAndUpdate(req.params.id, { status: 'rejected', rejectionNote: note }, { new: true });
        res.json({ success: true, data: post });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 14. Admin Edit
router.patch('/:id/admin-edit', verifyToken, isAdmin, async (req, res) => {
    try {
        const post = await Employment.findByIdAndUpdate(req.params.id, req.body, { new: true });
        res.json({ success: true, data: post });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 15. Get Pending Posts (Admin/Fallback)
router.get('/pending', verifyToken, isAdmin, async (req, res) => {
    try {
        const posts = await Employment.find({ status: 'pending' }).sort({ createdAt: -1 });
        res.json({ success: true, data: posts });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

export default router;
