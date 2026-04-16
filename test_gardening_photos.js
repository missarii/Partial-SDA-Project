// Test file to verify gardening photo upload flow
// Run this in browser console on postpage/gardeningpost.html after uploading photos

console.log("=== GARDENING PHOTO UPLOAD DEBUG ===");

// 1. Check if token exists
const token = localStorage.getItem("token");
console.log("1. Token exists:", !!token);

// 2. Check API endpoint
const API_BASE = "/gardening";
console.log("2. API Base:", API_BASE);

// 3. Test fetching user's posts
async function testFetchPosts() {
    try {
        const res = await fetch(`${API_BASE}/mine`, {
            headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        console.log("3. User's posts:", data);

        if (data.success && data.data.length > 0) {
            const firstPost = data.data[0];
            console.log("4. First post ID:", firstPost._id);
            console.log("5. First post photos:", firstPost.photos);
            console.log("6. Photos count:", firstPost.photos?.length || 0);

            if (firstPost.photos && firstPost.photos.length > 0) {
                console.log("✅ Photos are saved in database!");
                console.log("   Photo URLs:", firstPost.photos);
            } else {
                console.log("❌ No photos found in database");
            }
        } else {
            console.log("❌ No posts found");
        }
    } catch (err) {
        console.error("Error:", err);
    }
}

// 4. Test fetching public posts
async function testPublicPosts() {
    try {
        const res = await fetch(`${API_BASE}/public`);
        const data = await res.json();
        console.log("7. Public posts:", data);

        if (data.success && data.data.length > 0) {
            const approvedPosts = data.data;
            console.log("8. Approved posts count:", approvedPosts.length);

            approvedPosts.forEach((post, idx) => {
                console.log(`   Post ${idx + 1}:`, {
                    name: post.providerName,
                    photos: post.photos?.length || 0,
                    photoUrls: post.photos
                });
            });
        }
    } catch (err) {
        console.error("Error:", err);
    }
}

// Run tests
testFetchPosts();
setTimeout(() => testPublicPosts(), 1000);

console.log("=== END DEBUG ===");
