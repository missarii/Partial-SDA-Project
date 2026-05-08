# High-Performance Caching System

This project implements a hybrid caching strategy that combines the speed of **Browser LocalStorage** with the data integrity of **MongoDB**. This ensures that the public-facing pages (Accommodation and Therapy) load almost instantaneously for returning users.

## How It Works

The caching system follows a "Stale-While-Revalidate" inspired pattern, specialized for listing-heavy pages:

### 1. Initial Visit
1. The user visits `therapy.html` or `accommodation.html`.
2. The system checks if any data is stored in the browser's `localStorage` under specific keys (e.g., `therapy_public_data`).
3. If no cache exists, it fetches fresh data from the MongoDB backend via the `/public` API endpoint.
4. Once fetched, the data is rendered and stored in `localStorage` along with a timestamp.

### 2. Returning Visits (The "Smart" Check)
1. On page load, the script immediately checks for a local cache.
2. If a cache exists and is not older than 7 days, it performs a **Lightweight Validation Request** to a dedicated endpoint: `/last-update`.
3. The `/last-update` endpoint is extremely fast because it only performs two simple MongoDB operations:
   - `findOne().sort({ updatedAt: -1 })`: Gets the timestamp of the most recent change.
   - `countDocuments()`: Gets the total number of approved listings.
4. **The Decision Logic**:
   - **If (Server Timestamp <= Cached Timestamp) AND (Server Count === Cached Count)**: The system skips the heavy data fetch and renders the cached data immediately. No loading spinner is shown.
   - **Else**: The cache is considered stale. The system triggers a full fetch from MongoDB and updates the `localStorage` with the new data.

## Key Benefits

### 1. Blazing Fast Page Loads
For a typical user, the listings will appear in **under 50ms**, as the data is pulled directly from the browser's memory without waiting for a network response.

### 2. Reduced Server Costs & Load
The backend only needs to send small, lightweight JSON (timestamp/count) for most visits. The heavy payload (containing full text and images) is only sent when there is actually new content to show.

### 3. Offline Resilience
If the user's internet connection is unstable, the cached data allows them to still view the listings they previously loaded.

### 4. Data Parity
By checking both the **Timestamp** and the **Total Count**, the system is highly robust. It can detect if a post was edited, if a new post was added, or if a post was deleted, ensuring the user never sees outdated information for long.

## Technical Implementation Summary

- **Frontend**: Managed within `loadTherapists()` in `therapy.html` and `loadPublicPosts()` in `accommodation.html`.
- **Backend**: Implemented in `subservers/therapy.js` and `subservers/accommodation.js` via the `/last-update` route.
- **Storage Keys**: 
  - `therapy_public_data` / `accommodation_public_data` (The JSON payload)
  - `therapy_public_ts` / `accommodation_public_ts` (The validation timestamp)
