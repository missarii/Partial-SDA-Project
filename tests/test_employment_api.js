import fetch from 'node-fetch';

const API_BASE = 'http://localhost:3000/employment';

async function testPublicPosts() {
    console.log('Testing GET /employment/public...');
    try {
        const res = await fetch(`${API_BASE}/public`);
        if (!res.ok) {
            console.error(`Failed: Server returned ${res.status} ${res.statusText}`);
            return;
        }
        const json = await res.json();
        console.log('Response:', JSON.stringify(json, null, 2));

        if (json.success && json.data.length > 0) {
            console.log('SUCCESS: API returned approved posts.');
        } else {
            console.log('WARNING: API returned no posts (or success=false).');
        }
    } catch (err) {
        console.error('Error fetching:', err);
    }
}

testPublicPosts();
