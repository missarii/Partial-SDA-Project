# 🏠 Accommodation Section Technical Manual

This document provides a technical overview of the **Accommodation & NDIS Support Housing** module, detailing the architecture, performance strategies, and full-stack implementation.

---

## 🛠 Technology Stack

### Frontend (Client-Side)
- **HTML5 & Vanilla CSS3**: Core structural and stylistic base using CSS Variables for theme management (Light/Dark mode).
- **Vanilla JavaScript (ES6+)**: Custom application logic for data binding and state management.
- **GSAP (GreenSock Animation Platform)**: Used for smooth entrance animations and micro-interactions.
- **FontAwesome & Google Fonts (Outfit)**: Premium iconography and typography.

### Backend (Server-Side)
- **Node.js & Express**: High-performance RESTful API architecture.
- **MongoDB & Mongoose**: Object Data Modeling (ODM) for property schemas and interested parties.
- **Multer**: Middleware for handling `multipart/form-data` uploads.
- **Nodemailer**: Automated email notifications for interest requests and admin approval/rejection.

---

## 🏗 Strategic Design

The accommodation section was designed with a **"Performance-First"** mindset to handle high-resolution image data efficiently.

### 1. The Smart Caching Layer
To prevent long loading times, we implemented a sophisticated `localStorage` caching strategy:
- **Persistence**: Data is stored for up to **7 days** on the user's device.
- **Validation**: On every load, the client performs a lightweight "Handshake" with the server (`GET /last-update`).
- **Conditional Fetch**: The full dataset is only downloaded if the server's `last-update` timestamp is newer than the cached data.

### 2. Payload Optimization (Image Slicing)
Since photos are stored as Base64 strings in MongoDB, downloading 10 photos for 50 listings would freeze the browser. 
- **Strategic Slice**: The public API uses MongoDB's `$slice` projection to return **only the first photo** for the grid view.
- **Lazy Loading**: Full-resolution photos are only fetched on demand when a user clicks into the "Details" portal.

### 3. Integrated Role Workflow
The system operates as a cohesive ecosystem:
- **Provider Portal**: Where agencies post properties and manage their existing listings.
- **Admin Dashboard**: A central hub for reviewing, approving, or rejecting posts with personalized feedback notes.
- **Public Marketplace**: The end-user interface for searching, filtering, and "Expressing Interest" in suitable homes.

---

## 🔄 How It Works Together (Data Flow)

```mermaid
sequenceDiagram
    participant P as Provider (User)
    participant A as Admin Panel
    participant DB as MongoDB
    participant LB as Public Listing
    participant V as Visitor

    P->>DB: Post Property (Status: Pending)
    A->>DB: Fetch Pending (Lean Load)
    A->>P: Approve/Reject (Email Notification)
    DB-->>LB: Data updated (Timestamp changed)
    V->>LB: Check Cache (LastUpdate mismatch)
    LB->>DB: Fetch Fresh Data (Optimized Slice)
    V->>P: Express Interest (Real-time Email)
```

---

## 📂 Key Architecture Files

- **`subservers/accommodation.js`**: The central API engine handling database interactions.
- **`public/accommodation.html`**: The main public marketplace interface.
- **`public/adminpanel/exc/acc_script.js`**: Logic for the admin moderation panel.
- **`public/postpage/external/accommodationpost_script.js`**: Logic for the property management portal.

---

> [!TIP]
> **Performance Note**: The current architecture allows for near-instant navigation. For any manual data synchronization, the **"Refresh"** button on any of these pages will bypass the cache and force a complete data re-sync from the server.
